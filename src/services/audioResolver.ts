import { Track } from '../data/tracks';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { resolveArchiveDirectMp3Url } from './audioSourceEngine';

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
}

export interface CachedStreamEntry extends ResolvedAudioStreamResult {
  cachedAt: number;
}

const STREAM_CACHE_KEY = 'kafal_stream_cache_v1';
const CACHE_MAX_ENTRIES = 250;
const JIOSAAVN_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const AUDIUS_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const TIER1_BUDGET_MS = 3500;
const TIER2_TIMEOUT_MS = 4500;
const AUDIUS_APP_NAME = 'KafalFM';

const JIOSAAVN_SEARCH_MIRRORS: Array<(query: string) => string> = [
  (q) =>
    `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(q)}&limit=10`,
  (q) =>
    `https://saavn.dev/api/search/songs?query=${encodeURIComponent(q)}&limit=10`,
];

const inFlightResolutions = new Map<
  string,
  Promise<ResolvedAudioStreamResult | null>
>();

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec) || 32))
    .trim();
}

function normalizeMatchText(input: string): string {
  return decodeHtmlEntities(input || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\u0900-\u097f\u0a00-\u0a7f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  return normalizeMatchText(input)
    .split(' ')
    .filter((w) => w.length >= 2);
}

function tokenOverlapScore(a: string, b: string): number {
  const normA = normalizeMatchText(a);
  const normB = normalizeMatchText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (normA.includes(normB) || normB.includes(normA)) {
    const ratio =
      Math.min(normA.length, normB.length) / Math.max(normA.length, normB.length);
    return Math.max(0.75, ratio);
  }
  const tokensA = tokenize(normA);
  const tokensB = new Set(tokenize(normB));
  if (tokensA.length === 0 || tokensB.size === 0) return 0;
  let hits = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) hits += 1;
  }
  return hits / Math.max(tokensA.length, tokensB.size);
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
      host.includes('audius')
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
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STREAM_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, CachedStreamEntry>)
      : {};
  } catch {
    return {};
  }
}

function writeStreamCacheEntry(
  key: string,
  entry: CachedStreamEntry
): void {
  if (typeof window === 'undefined' || !key || !entry.streamUrl) return;
  try {
    const map = readStreamCacheMap();
    map[key] = entry;
    const keys = Object.keys(map);
    if (keys.length > CACHE_MAX_ENTRIES) {
      const sorted = keys.sort(
        (a, b) => (map[a]?.cachedAt || 0) - (map[b]?.cachedAt || 0)
      );
      for (const oldKey of sorted.slice(0, keys.length - CACHE_MAX_ENTRIES)) {
        delete map[oldKey];
      }
    }
    localStorage.setItem(STREAM_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function getCachedResolvedStream(track: Track): CachedStreamEntry | null {
  const key = buildStreamCacheKey(track);
  const entry = readStreamCacheMap()[key];
  if (!entry || !entry.streamUrl) return null;
  const ttl =
    entry.source === 'audius' ? AUDIUS_CACHE_TTL_MS : JIOSAAVN_CACHE_TTL_MS;
  if (Date.now() - (entry.cachedAt || 0) > ttl) {
    return null;
  }
  return entry;
}

export function invalidateCachedResolvedStream(track: Track): void {
  if (typeof window === 'undefined') return;
  try {
    const key = buildStreamCacheKey(track);
    const map = readStreamCacheMap();
    if (key in map) {
      delete map[key];
      localStorage.setItem(STREAM_CACHE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore
  }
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
  targetLang: string
): number {
  const candTitle = decodeHtmlEntities(song.name || song.title || '');
  const candArtist = extractSaavnArtistNames(song);
  const titleScore = tokenOverlapScore(targetTitle, candTitle);
  const artistScore = targetArtist
    ? tokenOverlapScore(targetArtist, candArtist)
    : 0.4;

  let score = titleScore * 0.65 + artistScore * 0.35;

  // Penalize covers, karaoke, slowed/reverb, instrumentals unless explicitly requested
  const normTarget = normalizeMatchText(targetTitle);
  const normCand = normalizeMatchText(`${song.name || ''} ${song.title || ''}`);
  const noisyMods = [
    'karaoke',
    'instrumental',
    'slowed',
    'reverb',
    'lofi',
    'ringtone',
    'cover',
    'mashup',
  ];
  for (const mod of noisyMods) {
    if (normCand.includes(mod) && !normTarget.includes(mod)) {
      score -= 0.28;
    }
  }

  // Slight regional language boost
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
    score += 0.1;
  }

  const dur = Number(song.duration || 0);
  if (dur > 0 && dur < 45) {
    score -= 0.25;
  }

  return score;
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

async function resolveFromJioSaavnTier1(
  cleanTitle: string,
  primaryArtist: string,
  langLabel: string,
  preferredQuality: '96kbps' | '192kbps' | '320kbps',
  forceQueryTitle?: string
): Promise<ResolvedAudioStreamResult | null> {
  const startedAt = Date.now();
  const primaryQuery = forceQueryTitle
    ? forceQueryTitle
    : [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim();
  const titleOnlyQuery = cleanTitle.trim();
  const queries =
    primaryQuery && titleOnlyQuery && primaryQuery !== titleOnlyQuery
      ? [primaryQuery, titleOnlyQuery]
      : [primaryQuery || titleOnlyQuery];

  for (const query of queries) {
    if (!query) continue;
    for (const buildUrl of JIOSAAVN_SEARCH_MIRRORS) {
      const elapsed = Date.now() - startedAt;
      const remainingBudget = TIER1_BUDGET_MS - elapsed;
      if (remainingBudget <= 250) return null;

      const json = await fetchJsonWithTimeout<{
        data?: { results?: RawSaavnSongResult[] };
        results?: RawSaavnSongResult[];
      }>(buildUrl(query), Math.min(2600, remainingBudget));

      const results = Array.isArray(json?.data?.results)
        ? json.data.results
        : Array.isArray(json?.results)
          ? json.results
          : null;

      if (!results) {
        // Mirror unreachable/failed -> try next mirror
        continue;
      }

      if (results.length === 0) {
        // Working mirror returned 0 songs for this query -> break to fallback query or Tier 2
        break;
      }

      let bestResult: RawSaavnSongResult | null = null;
      let bestScore = -1;

      for (const item of results) {
        const dl = pickBestSaavnDownloadUrl(item.downloadUrl, preferredQuality);
        if (!dl) continue;
        const s = scoreSaavnCandidate(item, cleanTitle, primaryArtist, langLabel);
        if (s > bestScore) {
          bestScore = s;
          bestResult = item;
        }
      }

      // Require decent confidence so unrelated hits don't masquerade as the song
      const minThreshold = query === titleOnlyQuery && primaryArtist ? 0.42 : 0.28;
      if (bestResult && bestScore >= minThreshold) {
        const dl = pickBestSaavnDownloadUrl(bestResult.downloadUrl, preferredQuality);
        if (dl) {
          const artworkUrl = pickBestSaavnArtwork(bestResult.image);
          const durationNum = Number(bestResult.duration || 0);
          return {
            streamUrl: dl.url,
            source: 'jiosaavn',
            quality: dl.quality || preferredQuality,
            artworkUrl: artworkUrl || undefined,
            title: decodeHtmlEntities(bestResult.name || bestResult.title || cleanTitle),
            artist: extractSaavnArtistNames(bestResult) || primaryArtist,
            durationSeconds:
              Number.isFinite(durationNum) && durationNum > 0
                ? Math.round(durationNum)
                : undefined,
          };
        }
      }

      // Mirror responded cleanly; no need to hammer remaining mirrors for the same query
      break;
    }
  }

  return null;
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

async function resolveFromAudiusTier2(
  cleanTitle: string,
  primaryArtist: string,
  forceQueryTitle?: string
): Promise<ResolvedAudioStreamResult | null> {
  const primaryQuery = forceQueryTitle
    ? forceQueryTitle
    : [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim();
  const titleOnlyQuery = cleanTitle.trim();
  const queries =
    primaryQuery && titleOnlyQuery && primaryQuery !== titleOnlyQuery
      ? [primaryQuery, titleOnlyQuery]
      : [primaryQuery || titleOnlyQuery];

  for (const q of queries) {
    if (!q) continue;
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(q)}&app_name=${AUDIUS_APP_NAME}`;
    const json = await fetchJsonWithTimeout<{ data?: RawAudiusTrack[] }>(
      url,
      TIER2_TIMEOUT_MS
    );
    const tracks = Array.isArray(json?.data) ? json.data : [];
    if (tracks.length === 0) continue;

    let best: RawAudiusTrack | null = null;
    let bestScore = -1;

    for (const item of tracks) {
      if (!item?.id || !item?.title) continue;
      if (typeof item.duration === 'number' && item.duration > 0 && item.duration < 30) {
        continue;
      }
      const candArtist = item.user?.name || item.user?.handle || '';
      const tScore = tokenOverlapScore(cleanTitle, item.title);
      const aScore = primaryArtist ? tokenOverlapScore(primaryArtist, candArtist) : 0.35;
      const combined = tScore * 0.7 + aScore * 0.3;
      if (combined > bestScore) {
        bestScore = combined;
        best = item;
      }
    }

    if (best?.id && bestScore >= 0.35) {
      const artworkUrl = toSafeHttpsUrl(
        best.artwork?.['480x480'] ||
          best.artwork?.['1000x1000'] ||
          best.artwork?.['150x150']
      );
      return {
        streamUrl: `https://api.audius.co/v1/tracks/${encodeURIComponent(best.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
        source: 'audius',
        quality: 'stream',
        artworkUrl: artworkUrl || undefined,
        title: best.title,
        artist: best.user?.name || best.user?.handle || primaryArtist,
        durationSeconds:
          typeof best.duration === 'number' && best.duration > 0
            ? Math.round(best.duration)
            : undefined,
      };
    }
  }

  return null;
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
      rawUrl.startsWith('blob:') ||
      rawUrl.startsWith('data:audio/') ||
      rawUrl.startsWith('http://') ||
      rawUrl.startsWith('https://')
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

    // Tier 1: Keyless JioSaavn Mirrors (Indian & Regional full tracks + fallback within 3.5s)
    const tier1 = await resolveFromJioSaavnTier1(
      cleanTitle,
      primaryArtist,
      langLabel,
      preferredQuality,
      options?.forceQueryTitle
    );
    if (tier1) {
      writeStreamCacheEntry(cacheKey, {
        ...tier1,
        cachedAt: Date.now(),
      });
      return tier1;
    }

    // Tier 2: Keyless Audius REST API (Global / Indie full tracks)
    const tier2 = await resolveFromAudiusTier2(
      cleanTitle,
      primaryArtist,
      options?.forceQueryTitle
    );
    if (tier2) {
      writeStreamCacheEntry(cacheKey, {
        ...tier2,
        cachedAt: Date.now(),
      });
      return tier2;
    }

    // Last-resort preview URL if both full-track endpoints returned no match
    const previewSafe = toSafeHttpsUrl(track.previewUrl);
    if (previewSafe) {
      return {
        streamUrl: previewSafe,
        source: 'preview',
        quality: 'preview',
        artworkUrl: track.thumbnailUrl,
        title: cleanTitle,
        artist: primaryArtist,
        durationSeconds: track.durationSeconds,
      };
    }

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
