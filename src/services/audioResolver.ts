import { Capacitor } from '@capacitor/core';
import { Track } from '../data/tracks';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { resolveArchiveDirectMp3Url } from './audioSourceEngine';
import type { AudioFailureTier } from '../utils/playbackIssuesStore';
import {
  decodeHtmlEntitiesSafe,
  normalizeTrackMatchText,
  scoreTrackCandidate,
  verifyCachedMatch,
} from '../utils/trackMatchScorer';

export interface AudioResolutionDiagnostics {
  trackId: string;
  failedTiers: AudioFailureTier[];
  reason: string;
  updatedAt: number;
}

const resolutionDiagnosticsByTrackId = new Map<string, AudioResolutionDiagnostics>();

export function recordAudioTierFailure(
  trackId: string,
  tier: AudioFailureTier,
  reason?: string
): void {
  if (!trackId) return;
  const existing = resolutionDiagnosticsByTrackId.get(trackId);
  const failedTiers = Array.from(
    new Set<AudioFailureTier>([...(existing?.failedTiers || []), tier])
  );
  resolutionDiagnosticsByTrackId.set(trackId, {
    trackId,
    failedTiers,
    reason: reason || existing?.reason || `${tier} lookup failed`,
    updatedAt: Date.now(),
  });
}

export function clearAudioResolutionDiagnostics(trackId: string): void {
  if (!trackId) return;
  resolutionDiagnosticsByTrackId.delete(trackId);
}

export function getLastAudioResolutionDiagnostics(
  trackId: string
): AudioResolutionDiagnostics | null {
  return resolutionDiagnosticsByTrackId.get(trackId) || null;
}

export type ResolvedStreamSource =
  | 'jiosaavn'
  | 'audius'
  | 'direct'
  | 'archive'
  | 'offline'
  | 'preview';

export interface ResolvedAudioStreamResult {
  streamUrl: string;
  source: ResolvedStreamSource;
  quality: string;
  artworkUrl?: string;
  title?: string;
  artist?: string;
  durationSeconds?: number;
  matchedTitle?: string;
  matchedArtist?: string;
  score?: number;
  timestamp?: number;
  manualLock?: boolean;
}

export interface CachedStreamEntry extends ResolvedAudioStreamResult {
  cachedAt: number;
  timestamp?: number;
  matchedTitle?: string;
  matchedArtist?: string;
  score?: number;
  manualLock?: boolean;
}

export interface VerifiedAudioCandidate extends ResolvedAudioStreamResult {
  id: string;
  score: number;
  matchedTitle: string;
  matchedArtist: string;
}

const LEGACY_STREAM_CACHE_KEY = 'kafal_stream_cache_v1';
const MANUAL_LOCK_META_KEY = 'kafal_manual_version_meta_v2';
const IN_MEMORY_MAX_ENTRIES = 120;
const JIOSAAVN_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min in-memory only (never persisted)
const AUDIUS_CACHE_TTL_MS = 20 * 60 * 1000; // 20 min in-memory only (never persisted)
const TIER1_BUDGET_MS = 4500;
const TIER2_TIMEOUT_MS = 3800;
const AUDIUS_APP_NAME = 'KafalFM';

export function getStreamLinkMaxAgeMs(source?: ResolvedStreamSource): number {
  if (source === 'offline' || source === 'direct' || source === 'archive') {
    return Number.POSITIVE_INFINITY;
  }
  if (source === 'audius') return AUDIUS_CACHE_TTL_MS;
  return JIOSAAVN_CACHE_TTL_MS;
}

export function isResolvedStreamFresh(
  entry: ResolvedAudioStreamResult | null | undefined,
  safetyBufferMs = 60_000
): boolean {
  if (!entry || !entry.streamUrl) return false;
  if (entry.streamUrl.startsWith('blob:') || entry.streamUrl.startsWith('data:')) {
    return true;
  }
  if (entry.manualLock) return true;
  const maxAge = getStreamLinkMaxAgeMs(entry.source);
  if (!Number.isFinite(maxAge)) return true;
  const ts = entry.timestamp || 0;
  if (ts <= 0) return false;
  return Date.now() - ts < Math.max(0, maxAge - safetyBufferMs);
}

// Strictly in-memory ephemeral URL cache — raw stream URLs are NEVER written to localStorage or IndexedDB
const inMemoryStreamCache = new Map<string, CachedStreamEntry>();
let legacyCachePurged = false;

function purgeLegacyStreamUrlCacheOnce(): void {
  if (legacyCachePurged || typeof window === 'undefined') return;
  legacyCachePurged = true;
  try {
    localStorage.removeItem(LEGACY_STREAM_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getActiveSaavnMirrors(): Array<(query: string) => string> {
  const isNative = (() => {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  })();

  const publicMirrors: Array<(query: string) => string> = [
    (q) =>
      `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=10`,
    (q) =>
      `https://saavn.dev/api/search/songs?query=${encodeURIComponent(q)}&limit=10`,
  ];

  // Relative /api/jiosaavn-search does not exist inside Capacitor Android APK WebView
  if (isNative) {
    return publicMirrors;
  }
  return [
    (q) => `/api/jiosaavn-search?query=${encodeURIComponent(q)}&limit=8`,
    ...publicMirrors,
  ];
}

const inFlightResolutions = new Map<
  string,
  Promise<ResolvedAudioStreamResult | null>
>();

function decodeHtmlEntities(input: string): string {
  return decodeHtmlEntitiesSafe(input);
}

function normalizeMatchText(input: string): string {
  return normalizeTrackMatchText(input);
}

function toSafeHttpsUrl(value?: string | null): string {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice('http://'.length)}`;
  }
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:audio/')
  ) {
    return trimmed;
  }
  return '';
}

export function isShortPreviewAudioUrl(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return /audio-ssl\.itunes\.apple\.com|mzstatic\.com.*(?:aac\.p\.m4a|preview)|p\.scdn\.co\/mp3-preview|cdns-preview-|dzcdn\.net\/.*preview|deezer\.com.*preview|\/preview\.(?:mp3|m4a)/i.test(
    trimmed
  );
}

export function supportsCorsAudioStream(streamUrl: string | null | undefined): boolean {
  if (!streamUrl || typeof streamUrl !== 'string') return false;
  const trimmed = streamUrl.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('/')
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      typeof window !== 'undefined' &&
      parsed.origin === window.location.origin
    ) {
      return true;
    }
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'archive.org' ||
      host.endsWith('.archive.org') ||
      host === 'audius.co' ||
      host.endsWith('.audius.co') ||
      host.includes('audius') ||
      host === 'aac.saavncdn.com' ||
      host.endsWith('.saavncdn.com')
    );
  } catch {
    return false;
  }
}

function buildStreamCacheKey(track: Track): string {
  const parsed = parseTrackEntities(track);
  const title = normalizeMatchText(parsed.cleanTitle || track.title);
  const artist = normalizeMatchText(parsed.primaryArtist || track.artist);
  if (title && artist) return `${artist}::${title}`;
  return (track.id || title || 'track').toLowerCase();
}

function readStreamCacheMap(): Record<string, CachedStreamEntry> {
  purgeLegacyStreamUrlCacheOnce();
  const out: Record<string, CachedStreamEntry> = {};
  inMemoryStreamCache.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

function writeStreamCacheEntry(
  key: string,
  entry: CachedStreamEntry
): void {
  if (!key || !entry.streamUrl) return;
  purgeLegacyStreamUrlCacheOnce();
  inMemoryStreamCache.set(key, entry);
  if (inMemoryStreamCache.size > IN_MEMORY_MAX_ENTRIES) {
    const oldestKey = inMemoryStreamCache.keys().next().value;
    if (oldestKey) inMemoryStreamCache.delete(oldestKey);
  }
}

function persistManualLockMetadataOnly(key: string, entry: CachedStreamEntry): void {
  if (typeof window === 'undefined' || !key) return;
  try {
    const raw = localStorage.getItem(MANUAL_LOCK_META_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    // Persist metadata ONLY — never raw stream URLs
    map[key] = {
      source: entry.source,
      quality: entry.quality,
      matchedTitle: entry.matchedTitle || entry.title || '',
      matchedArtist: entry.matchedArtist || entry.artist || '',
      durationSeconds: entry.durationSeconds,
      timestamp: entry.timestamp || Date.now(),
      manualLock: true,
    };
    localStorage.setItem(MANUAL_LOCK_META_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getCachedResolvedStream(track: Track): CachedStreamEntry | null {
  const key = buildStreamCacheKey(track);
  const map = readStreamCacheMap();
  const entry = map[key];
  if (!entry || !entry.streamUrl) return null;

  const savedAt = entry.timestamp || entry.cachedAt || 0;
  const ttl = entry.manualLock
    ? 90 * 24 * 60 * 60 * 1000
    : entry.source === 'audius'
      ? AUDIUS_CACHE_TTL_MS
      : JIOSAAVN_CACHE_TTL_MS;

  if (Date.now() - savedAt > ttl) {
    invalidateCachedResolvedStream(track);
    return null;
  }

  // Self-healing verification: delete stale wrong cached entries automatically
  if (!entry.manualLock) {
    const parsed = parseTrackEntities(track);
    const matchedTitle = entry.matchedTitle || entry.title || '';
    const matchedArtist = entry.matchedArtist || entry.artist || '';
    const isStillValid = verifyCachedMatch(
      {
        title: parsed.cleanTitle || track.title,
        artist: parsed.primaryArtist || track.artist,
        durationSeconds: track.durationSeconds,
      },
      {
        matchedTitle,
        matchedArtist,
        durationSeconds: entry.durationSeconds,
      }
    );
    if (!isStillValid) {
      invalidateCachedResolvedStream(track);
      return null;
    }
  }

  return entry;
}

/**
 * Locks a user-selected exact audio version into kafal_stream_cache_v1.
 */
export function lockManualAudioCandidate(
  track: Track,
  candidate: ResolvedAudioStreamResult
): ResolvedAudioStreamResult {
  const now = Date.now();
  const locked: ResolvedAudioStreamResult = {
    ...candidate,
    matchedTitle: candidate.matchedTitle || candidate.title || track.title,
    matchedArtist: candidate.matchedArtist || candidate.artist || track.artist,
    score: candidate.score ?? 1,
    timestamp: now,
    manualLock: true,
  };
  const key = buildStreamCacheKey(track);
  const cachedEntry: CachedStreamEntry = {
    ...locked,
    cachedAt: now,
    timestamp: now,
    manualLock: true,
  };
  writeStreamCacheEntry(key, cachedEntry);
  persistManualLockMetadataOnly(key, cachedEntry);
  return locked;
}

export function invalidateCachedResolvedStream(track: Track): void {
  const key = buildStreamCacheKey(track);
  inMemoryStreamCache.delete(key);
}

interface RawSaavnMediaItem {
  quality?: string;
  link?: string;
  url?: string;
}

interface RawSaavnSongResult {
  id?: string;
  name?: string;
  title?: string;
  duration?: number | string;
  language?: string;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
  };
  image?: RawSaavnMediaItem[];
  downloadUrl?: RawSaavnMediaItem[];
}

function extractSaavnArtistNames(song: RawSaavnSongResult): string {
  if (Array.isArray(song.artists?.primary) && song.artists.primary.length > 0) {
    return song.artists.primary
      .map((a) => decodeHtmlEntities(a.name || ''))
      .filter(Boolean)
      .join(', ');
  }
  return decodeHtmlEntities(song.primaryArtists || '');
}

function pickBestSaavnDownloadUrl(
  items: RawSaavnMediaItem[] | undefined,
  preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps'
): { url: string; quality: string } | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  const candidates = items
    .map((item) => ({
      quality: String(item?.quality || '').trim().toLowerCase(),
      url: toSafeHttpsUrl(item?.link || item?.url),
    }))
    .filter((c) => Boolean(c.url));
  if (candidates.length === 0) return null;

  const order =
    preferredQuality === '96kbps'
      ? ['160kbps', '96kbps', '320kbps', '48kbps', '12kbps']
      : ['320kbps', '160kbps', '96kbps', '48kbps', '12kbps'];

  for (const q of order) {
    const match = candidates.find((c) => c.quality === q);
    if (match) return match;
  }
  return candidates[candidates.length - 1];
}

function pickBestSaavnArtwork(items: RawSaavnMediaItem[] | undefined): string {
  if (!Array.isArray(items) || items.length === 0) return '';
  const candidates = items
    .map((item) => ({
      quality: String(item?.quality || '').trim().toLowerCase(),
      url: toSafeHttpsUrl(item?.link || item?.url),
    }))
    .filter((c) => Boolean(c.url));
  if (candidates.length === 0) return '';

  return (
    candidates.find((c) => c.quality.includes('500'))?.url ||
    candidates.find((c) => c.quality.includes('300'))?.url ||
    candidates.find((c) => c.quality.includes('150'))?.url ||
    candidates[candidates.length - 1].url
  );
}

function scoreSaavnCandidate(
  song: RawSaavnSongResult,
  targetTitle: string,
  targetArtist: string,
  targetLang: string,
  targetDurationSeconds?: number
): { accepted: boolean; score: number; titleScore: number; artistScore: number } {
  const candTitle = decodeHtmlEntities(song.name || song.title || '');
  const candArtist = extractSaavnArtistNames(song);
  const dur = Number(song.duration || 0);

  const breakdown = scoreTrackCandidate(
    {
      title: targetTitle,
      artist: targetArtist,
      durationSeconds: targetDurationSeconds,
    },
    {
      title: candTitle,
      artist: candArtist,
      durationSeconds: Number.isFinite(dur) && dur > 0 ? dur : undefined,
      language: song.language,
    }
  );

  if (!breakdown.accepted) {
    return {
      accepted: false,
      score: breakdown.score,
      titleScore: breakdown.titleScore,
      artistScore: breakdown.artistScore,
    };
  }

  let score = breakdown.score;
  // Subtle regional language boost ONLY after strict title+artist+duration gates pass
  const songLang = String(song.language || '').toLowerCase();
  const targetLangLow = targetLang.toLowerCase();
  if (
    songLang &&
    targetLangLow &&
    (songLang.includes(targetLangLow) ||
      targetLangLow.includes(songLang) ||
      (/garhwali|kumaoni|jaunsari|uttarakhand/.test(targetLangLow) &&
        /garhwali|kumaoni|pahadi|hindi/.test(songLang)))
  ) {
    score = Math.min(1, Number((score + 0.04).toFixed(3)));
  }

  return {
    accepted: true,
    score,
    titleScore: breakdown.titleScore,
    artistScore: breakdown.artistScore,
  };
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number
): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function searchSaavnCandidates(
  cleanTitle: string,
  primaryArtist: string,
  langLabel: string,
  preferredQuality: '96kbps' | '192kbps' | '320kbps',
  targetDurationSeconds?: number,
  forceQueryTitle?: string,
  limit = 5
): Promise<VerifiedAudioCandidate[]> {
  const startedAt = Date.now();
  const primaryQuery = forceQueryTitle
    ? forceQueryTitle
    : [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim();
  const titleOnlyQuery = cleanTitle.trim();
  const queries =
    primaryQuery && titleOnlyQuery && primaryQuery !== titleOnlyQuery
      ? [primaryQuery, titleOnlyQuery]
      : [primaryQuery || titleOnlyQuery];

  const collected: VerifiedAudioCandidate[] = [];
  const seenUrls = new Set<string>();
  const mirrors = getActiveSaavnMirrors();

  const scoreMirrorResults = (
    results: RawSaavnSongResult[]
  ): VerifiedAudioCandidate[] => {
    const hits: VerifiedAudioCandidate[] = [];
    for (const item of results) {
      const dl = pickBestSaavnDownloadUrl(item.downloadUrl, preferredQuality);
      if (!dl || seenUrls.has(dl.url)) continue;
      const evalRes = scoreSaavnCandidate(
        item,
        cleanTitle,
        primaryArtist,
        langLabel,
        targetDurationSeconds
      );
      if (!evalRes.accepted) continue;
      const durationNum = Number(item.duration || 0);
      if (
        Number.isFinite(durationNum) &&
        durationNum > 0 &&
        durationNum <= 38 &&
        (!targetDurationSeconds || targetDurationSeconds >= 50)
      ) {
        continue;
      }
      seenUrls.add(dl.url);
      const artworkUrl = pickBestSaavnArtwork(item.image);
      const matchedTitle = decodeHtmlEntities(item.name || item.title || cleanTitle);
      const matchedArtist = extractSaavnArtistNames(item) || primaryArtist;
      hits.push({
        id: `saavn:${item.id || dl.url}`,
        streamUrl: dl.url,
        source: 'jiosaavn',
        quality: dl.quality || preferredQuality,
        artworkUrl: artworkUrl || undefined,
        title: matchedTitle,
        artist: matchedArtist,
        matchedTitle,
        matchedArtist,
        score: evalRes.score,
        timestamp: Date.now(),
        durationSeconds:
          Number.isFinite(durationNum) && durationNum > 0
            ? Math.round(durationNum)
            : undefined,
      });
    }
    return hits.sort((a, b) => b.score - a.score);
  };

  for (const query of queries) {
    if (!query) continue;
    const elapsed = Date.now() - startedAt;
    const remainingBudget = TIER1_BUDGET_MS - elapsed;
    if (remainingBudget <= 250) break;

    const perMirrorTimeout = Math.min(3500, remainingBudget);

    // Race all available mirrors concurrently — first healthy mirror with a verified match wins immediately
    const mirrorPromises = mirrors.map(async (buildUrl) => {
      const json = await fetchJsonWithTimeout<{
        data?: { results?: RawSaavnSongResult[] };
        results?: RawSaavnSongResult[];
      }>(buildUrl(query), perMirrorTimeout);

      const results = Array.isArray(json?.data?.results)
        ? json.data.results
        : Array.isArray(json?.results)
          ? json.results
          : null;

      if (!results || results.length === 0) {
        throw new Error('mirror-empty');
      }
      const verified = scoreMirrorResults(results);
      if (verified.length === 0) {
        throw new Error('mirror-no-verified-match');
      }
      return verified;
    });

    try {
      const firstHits = await Promise.any(mirrorPromises);
      collected.push(...firstHits);
      if (collected.length > 0) break;
    } catch {
      // Try next query (title-only, still strictly scored on title + artist + duration)
    }
  }

  return collected.sort((a, b) => b.score - a.score).slice(0, limit);
}

async function resolveFromJioSaavnTier1(
  cleanTitle: string,
  primaryArtist: string,
  langLabel: string,
  preferredQuality: '96kbps' | '192kbps' | '320kbps',
  targetDurationSeconds?: number,
  forceQueryTitle?: string
): Promise<ResolvedAudioStreamResult | null> {
  const matches = await searchSaavnCandidates(
    cleanTitle,
    primaryArtist,
    langLabel,
    preferredQuality,
    targetDurationSeconds,
    forceQueryTitle,
    1
  );
  return matches[0] || null;
}

interface RawAudiusTrack {
  id?: string;
  title?: string;
  duration?: number;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
  user?: {
    name?: string;
    handle?: string;
  };
}

async function searchAudiusCandidates(
  cleanTitle: string,
  primaryArtist: string,
  targetDurationSeconds?: number,
  forceQueryTitle?: string,
  limit = 5
): Promise<VerifiedAudioCandidate[]> {
  const primaryQuery = forceQueryTitle
    ? forceQueryTitle
    : [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim();
  const titleOnlyQuery = cleanTitle.trim();
  const queries =
    primaryQuery && titleOnlyQuery && primaryQuery !== titleOnlyQuery
      ? [primaryQuery, titleOnlyQuery]
      : [primaryQuery || titleOnlyQuery];

  const collected: VerifiedAudioCandidate[] = [];
  const seenIds = new Set<string>();

  for (const q of queries) {
    if (!q) continue;
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}`;
    const json = await fetchJsonWithTimeout<{ data?: RawAudiusTrack[] }>(
      url,
      TIER2_TIMEOUT_MS
    );
    const tracks = Array.isArray(json?.data) ? json.data : [];
    if (tracks.length === 0) continue;

    for (const item of tracks) {
      if (!item?.id || !item?.title || seenIds.has(item.id)) continue;
      const candArtist = item.user?.name || item.user?.handle || '';
      const breakdown = scoreTrackCandidate(
        {
          title: cleanTitle,
          artist: primaryArtist,
          durationSeconds: targetDurationSeconds,
        },
        {
          title: item.title,
          artist: candArtist,
          durationSeconds:
            typeof item.duration === 'number' && item.duration > 0
              ? item.duration
              : undefined,
        }
      );
      if (!breakdown.accepted) continue;
      if (
        typeof item.duration === 'number' &&
        item.duration > 0 &&
        item.duration <= 38 &&
        (!targetDurationSeconds || targetDurationSeconds >= 50)
      ) {
        continue;
      }
      seenIds.add(item.id);
      const artworkUrl = toSafeHttpsUrl(
        item.artwork?.['480x480'] ||
          item.artwork?.['1000x1000'] ||
          item.artwork?.['150x150']
      );
      collected.push({
        id: `audius:${item.id}`,
        streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
        source: 'audius',
        quality: 'stream',
        artworkUrl: artworkUrl || undefined,
        title: item.title,
        artist: candArtist || primaryArtist,
        matchedTitle: item.title,
        matchedArtist: candArtist || primaryArtist,
        score: breakdown.score,
        timestamp: Date.now(),
        durationSeconds:
          typeof item.duration === 'number' && item.duration > 0
            ? Math.round(item.duration)
            : undefined,
      });
    }

    if (collected.length > 0 && collected[0].score >= 0.85) break;
  }

  return collected.sort((a, b) => b.score - a.score).slice(0, limit);
}

async function resolveFromAudiusTier2(
  cleanTitle: string,
  primaryArtist: string,
  targetDurationSeconds?: number,
  forceQueryTitle?: string
): Promise<ResolvedAudioStreamResult | null> {
  const matches = await searchAudiusCandidates(
    cleanTitle,
    primaryArtist,
    targetDurationSeconds,
    forceQueryTitle,
    1
  );
  return matches[0] || null;
}

/**
 * Searches verified HTML5 <audio> candidates across JioSaavn and Audius
 * for the "Wrong Song? Pick Version" sheet. Zero unverified results returned.
 */
export async function searchVerifiedAudioCandidates(
  track: Track,
  preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps',
  limit = 5
): Promise<VerifiedAudioCandidate[]> {
  const parsed = parseTrackEntities(track);
  const cleanTitle = decodeHtmlEntities(parsed.cleanTitle || track.title);
  const primaryArtist = decodeHtmlEntities(parsed.primaryArtist || track.artist || '');
  const langLabel = getTrackLanguageLabel(track) || track.language || '';

  const [saavnRes, audiusRes] = await Promise.allSettled([
    searchSaavnCandidates(
      cleanTitle,
      primaryArtist,
      langLabel,
      preferredQuality,
      track.durationSeconds,
      undefined,
      limit
    ),
    searchAudiusCandidates(
      cleanTitle,
      primaryArtist,
      track.durationSeconds,
      undefined,
      limit
    ),
  ]);

  const combined = [
    ...(saavnRes.status === 'fulfilled' ? saavnRes.value : []),
    ...(audiusRes.status === 'fulfilled' ? audiusRes.value : []),
  ];

  return combined
    .sort((a, b) => {
      // Slight preference for JioSaavn HTML5 audio when scores are nearly tied
      const bonusA = a.source === 'jiosaavn' ? 0.03 : 0;
      const bonusB = b.source === 'jiosaavn' ? 0.03 : 0;
      return b.score + bonusB - (a.score + bonusA);
    })
    .slice(0, limit);
}

/**
 * Resolves a direct HTML5 <audio>-playable URL for any Kafal FM track via:
 * 1) Explicit local file (`blob:`), data URI, direct HTTP(S) audio URL, or Archive.org MP3
 * 2) `localStorage` stream cache (`kafal_stream_cache_v1`)
 * 3) Tier 1: Keyless JioSaavn JSON mirrors (3.5s budget, 320kbps/160kbps `.mp4`/`.m4a` + 500x500 artwork)
 * 4) Tier 2: Keyless Audius REST API (`https://api.audius.co/v1/tracks/search` -> direct stream)
 */
export async function resolveTrackAudioStream(
  track: Track,
  options?: {
    preferredQuality?: '96kbps' | '192kbps' | '320kbps';
    skipCache?: boolean;
    forceQueryTitle?: string;
  }
): Promise<ResolvedAudioStreamResult | null> {
  if (!track) return null;

  const preferredQuality = options?.preferredQuality || '320kbps';

  // Fast Path A: Local File Object URL, inline data URI, or explicit direct audio URL
  if (track.audioUrl) {
    const rawUrl = track.audioUrl.trim();
    if (rawUrl.startsWith('archive://')) {
      const id = rawUrl.replace(/^archive:\/\//i, '').trim();
      const archiveMp3 = await resolveArchiveDirectMp3Url(id);
      if (archiveMp3) {
        return {
          streamUrl: archiveMp3,
          source: 'archive',
          quality: 'mp3',
          artworkUrl: track.thumbnailUrl,
          title: track.title,
          artist: track.artist,
          durationSeconds: track.durationSeconds,
        };
      }
    } else if (
      (rawUrl.startsWith('blob:') ||
        rawUrl.startsWith('data:audio/') ||
        rawUrl.startsWith('http://') ||
        rawUrl.startsWith('https://')) &&
      !isShortPreviewAudioUrl(rawUrl)
    ) {
      const safe = toSafeHttpsUrl(rawUrl) || rawUrl;
      return {
        streamUrl: safe,
        source:
          track.audioSource === 'audius' || safe.includes('audius.co')
            ? 'audius'
            : track.audioSource === 'archive' || safe.includes('archive.org')
              ? 'archive'
              : 'direct',
        quality: rawUrl.startsWith('blob:') ? 'local' : 'direct',
        artworkUrl: track.thumbnailUrl,
        title: track.title,
        artist: track.artist,
        durationSeconds: track.durationSeconds,
      };
    }
  }

  const cacheKey = buildStreamCacheKey(track);

  // Fast Path B: Cached URL in kafal_stream_cache_v1
  if (!options?.skipCache && !options?.forceQueryTitle) {
    const cached = getCachedResolvedStream(track);
    if (cached) {
      return {
        streamUrl: cached.streamUrl,
        source: cached.source,
        quality: cached.quality,
        artworkUrl: cached.artworkUrl,
        title: cached.title,
        artist: cached.artist,
        durationSeconds: cached.durationSeconds,
      };
    }
  }

  const dedupeKey = `${cacheKey}::${preferredQuality}::${options?.forceQueryTitle || ''}`;
  const existingPromise = inFlightResolutions.get(dedupeKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<ResolvedAudioStreamResult | null> => {
    const parsed = parseTrackEntities(track);
    const cleanTitle = decodeHtmlEntities(parsed.cleanTitle || track.title);
    const primaryArtist = decodeHtmlEntities(
      parsed.primaryArtist || track.artist || ''
    );
    const langLabel = getTrackLanguageLabel(track) || track.language || '';

    clearAudioResolutionDiagnostics(track.id);

    const withRaceTimeout = <T,>(promise: Promise<T>, label: string, ms = 3500): Promise<T> => {
      return new Promise<T>((resolve, reject) => {
        const timer = globalThis.setTimeout(() => {
          recordAudioTierFailure(
            track.id,
            label === 'jiosaavn' ? 'jiosaavn' : 'audius',
            `${label} timed out after ${ms}ms`
          );
          reject(new Error(`${label}-timeout-${ms}ms`));
        }, ms);
        promise.then(
          (val) => {
            globalThis.clearTimeout(timer);
            resolve(val);
          },
          (err) => {
            globalThis.clearTimeout(timer);
            reject(err);
          }
        );
      });
    };

    // Race primary (JioSaavn) and open fallback (Audius) concurrently with Promise.any()
    // so the fastest full-length audio source wins immediately.
    const primaryRace = withRaceTimeout(
      resolveFromJioSaavnTier1(
        cleanTitle,
        primaryArtist,
        langLabel,
        preferredQuality,
        track.durationSeconds,
        options?.forceQueryTitle
      ).then((res) => {
        if (!res?.streamUrl) {
          recordAudioTierFailure(
            track.id,
            'jiosaavn',
            `JioSaavn returned no strict verified match for "${cleanTitle}" by "${primaryArtist}"`
          );
          throw new Error('jiosaavn-miss');
        }
        return res;
      }),
      'jiosaavn',
      2600
    );

    const fallbackRace = withRaceTimeout(
      resolveFromAudiusTier2(
        cleanTitle,
        primaryArtist,
        track.durationSeconds,
        options?.forceQueryTitle
      ).then((res) => {
        if (!res?.streamUrl) {
          recordAudioTierFailure(
            track.id,
            'audius',
            `Audius returned no strict verified match for "${cleanTitle}" by "${primaryArtist}"`
          );
          throw new Error('audius-miss');
        }
        return res;
      }),
      'audius',
      2600
    );

    try {
      const winner = await Promise.any([primaryRace, fallbackRace]);
      if (winner?.streamUrl && !isShortPreviewAudioUrl(winner.streamUrl)) {
        clearAudioResolutionDiagnostics(track.id);
        const now = Date.now();
        writeStreamCacheEntry(cacheKey, {
          ...winner,
          cachedAt: now,
          timestamp: now,
        });
        return winner;
      }
    } catch {
      // Both primary and fallback missed or timed out — fall through to full-length YouTube player.
    }

    // Never return a 30-second preview clip here; return null so YouTubePlayerEngine
    // plays the FULL-LENGTH song immediately via the 0-opacity background YouTube player.
    recordAudioTierFailure(
      track.id,
      'preview',
      'No full-length direct stream matched — using full YouTube background audio'
    );

    return null;
  })().finally(() => {
    inFlightResolutions.delete(dedupeKey);
  });

  inFlightResolutions.set(dedupeKey, task);
  return task;
}

/**
 * Resolves the next track's direct audio URL ahead of time (called when current track >= 80%)
 * so gapless next-track handoff is instant with zero resolver delay.
 */
export async function preloadNextTrackAudio(
  nextTrack: Track | null | undefined,
  preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps'
): Promise<ResolvedAudioStreamResult | null> {
  if (!nextTrack) return null;
  return resolveTrackAudioStream(nextTrack, { preferredQuality });
}
