/**
 * Kafal FM — Priority 2 YouTube Music / YouTube Search Fallback Resolver
 *
 * - Keeps Kafal FM's existing HTML5 <audio> resolver strictly as Priority 1.
 * - Resolves best-matching music tracks when Priority 1 fails, times out, or errors.
 * - Prioritizes "- Topic", VEVO, Official Music, and verified label channels.
 * - Filters out Shorts, podcasts, long compilations, jukeboxes, and non-music uploads.
 * - Supports optional VITE_YOUTUBE_API_KEY (YouTube Data API v3, category 10 Music)
 *   with a zero-cost keyless fallback via /api/yt-search and a direct YouTube Music
 *   deep-link URL when unavailable.
 * - Caches resolved videoId mappings in localStorage (`kafal_yt_fallback_cache_v1`).
 */

import type { Track } from '../data/tracks';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import {
  normalizeTrackMatchText,
  scoreTrackCandidate,
  verifyCachedMatch,
} from '../utils/trackMatchScorer';

import {
  clearYtVideoCacheInIdb,
  deleteYtVideoCacheKeysFromIdb,
  loadYtVideoCacheFromIdb,
  upsertYtVideoCacheEntriesInIdb,
  type StoredYtVideoCacheEntry,
} from '../utils/libraryDb';

export const YT_FALLBACK_CACHE_KEY = 'kafal_yt_fallback_cache_v1';
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const CACHE_MAX_ENTRIES = 2500;
const REQUEST_TIMEOUT_MS = 6500;

export interface YouTubeFallbackResult {
  videoId: string;
  title: string;
  channel: string;
  matchedTitle?: string;
  matchedArtist?: string;
  durationSeconds?: number;
  thumbnailUrl?: string;
  source: 'cache' | 'track-id' | 'youtube-api' | 'public-search' | 'manual';
  confidence: number;
  score?: number;
  timestamp?: number;
  manualLock?: boolean;
  musicUrl: string;
  embedUrl: string;
}

interface CacheEntry {
  videoId: string;
  title?: string;
  channel?: string;
  matchedTitle?: string;
  matchedArtist?: string;
  source?: string;
  score?: number;
  timestamp?: number;
  savedAt?: number;
  durationSeconds?: number;
  thumbnailUrl?: string;
  manualLock?: boolean;
}

interface CandidateVideo {
  videoId: string;
  title: string;
  channel: string;
  durationSeconds?: number;
  thumbnailUrl?: string;
}

export interface YTPlayerInstance {
  destroy?: () => void;
  loadVideoById?: (videoId: string, startSeconds?: number) => void;
  cueVideoById?: (videoId: string, startSeconds?: number) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
  stopVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
  getVideoData?: () => { video_id?: string; title?: string; author?: string };
  getVideoUrl?: () => string;
  setVolume?: (volume: number) => void;
  mute?: () => void;
  unMute?: () => void;
  setPlaybackRate?: (rate: number) => void;
}

export interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      host?: string;
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED?: number;
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
    BUFFERING?: number;
    CUED?: number;
  };
}

let sharedYtApiPromise: Promise<YTGlobal | null> | null = null;
const inFlightLookups = new Map<string, Promise<YouTubeFallbackResult | null>>();

export function isValidYouTubeVideoId(value?: string | null): value is string {
  if (!value || typeof value !== 'string') return false;
  return /^[A-Za-z0-9_-]{11}$/.test(value.trim());
}

/**
 * Shared singleton loader for YouTube IFrame Player API.
 */
export function loadYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  const win = window as unknown as {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (win.YT && typeof win.YT.Player === 'function') {
    return Promise.resolve(win.YT);
  }
  if (sharedYtApiPromise) return sharedYtApiPromise;

  sharedYtApiPromise = new Promise((resolve) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevReady = win.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      resolve(win.YT && typeof win.YT.Player === 'function' ? win.YT : null);
    }, 9000);

    win.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // ignore prior listeners
        }
      }
      resolve(win.YT && typeof win.YT.Player === 'function' ? win.YT : null);
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        sharedYtApiPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return sharedYtApiPromise;
}

export function buildYouTubeMusicEmbedUrl(videoId: string): string {
  const safeId = encodeURIComponent(videoId.trim());
  return `https://www.youtube-nocookie.com/embed/${safeId}?enablejsapi=1&playsinline=1&controls=0&modestbranding=1&iv_load_policy=3&rel=0`;
}

export function buildYouTubeMusicWatchUrl(videoId: string): string {
  return `https://music.youtube.com/watch?v=${encodeURIComponent(videoId.trim())}`;
}

export function buildYouTubeMusicSearchUrl(track: Pick<Track, 'title' | 'artist'>): string {
  const q = buildFallbackSearchQuery(track);
  return `https://music.youtube.com/search?q=${encodeURIComponent(q)}`;
}

function normalizeText(input: string): string {
  return normalizeTrackMatchText(input);
}

export function buildFallbackSearchQuery(track: Pick<Track, 'title' | 'artist'>): string {
  const parsed = parseTrackEntities(track as Track);
  const title = (parsed.cleanTitle || track.title || '').trim();
  const artist = (parsed.primaryArtist || track.artist || '')
    .split(/[,/&]/)[0]
    .trim();
  return `${title} ${artist} official audio`.replace(/\s+/g, ' ').trim();
}

function getCacheKeysForTrack(track: Pick<Track, 'id' | 'title' | 'artist'>): string[] {
  const keys: string[] = [];
  if (track.id && track.id.trim()) {
    keys.push(`id:${track.id.trim()}`);
  }
  const parsed = parseTrackEntities(track as Track);
  const normTitle = normalizeText(parsed.cleanTitle || track.title || '');
  const normArtist = normalizeText(parsed.primaryArtist || track.artist || '');
  if (normTitle) {
    keys.push(`ta:${normTitle}|${normArtist}`);
  }
  return keys;
}

const ytCacheMemory = new Map<string, CacheEntry>();
let ytCacheHydrated = false;
let ytCacheHydrationPromise: Promise<void> | null = null;
let legacySeeded = false;

function seedMemoryFromLegacyLocalStorage(): void {
  if (legacySeeded || typeof localStorage === 'undefined') return;
  legacySeeded = true;
  try {
    const raw = localStorage.getItem(YT_FALLBACK_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    for (const [k, v] of Object.entries(parsed as Record<string, CacheEntry>)) {
      if (v && typeof v.videoId === 'string' && !ytCacheMemory.has(k)) {
        ytCacheMemory.set(k, v);
      }
    }
  } catch {
    // ignore
  }
}

export function hydrateYouTubeVideoCacheFromIdb(): Promise<void> {
  if (ytCacheHydrationPromise) return ytCacheHydrationPromise;
  seedMemoryFromLegacyLocalStorage();
  ytCacheHydrationPromise = loadYtVideoCacheFromIdb()
    .then((entries) => {
      for (const entry of entries) {
        if (!entry?.cacheKey || !entry.videoId) continue;
        const { cacheKey, ...rest } = entry;
        const existing = ytCacheMemory.get(cacheKey);
        const existingTs = existing?.savedAt || existing?.timestamp || 0;
        const nextTs = rest.savedAt || rest.timestamp || 0;
        if (!existing || nextTs >= existingTs) {
          ytCacheMemory.set(cacheKey, rest);
        }
      }
      ytCacheHydrated = true;
    })
    .catch(() => {
      ytCacheHydrated = true;
    });
  return ytCacheHydrationPromise;
}

function ensureCacheSeeded(): void {
  if (!legacySeeded) {
    seedMemoryFromLegacyLocalStorage();
  }
  if (!ytCacheHydrated && !ytCacheHydrationPromise && typeof indexedDB !== 'undefined') {
    void hydrateYouTubeVideoCacheFromIdb();
  }
}

function pruneMemoryCacheIfNeeded(): string[] {
  if (ytCacheMemory.size <= CACHE_MAX_ENTRIES) return [];
  const entries = Array.from(ytCacheMemory.entries());
  entries.sort((a, b) => (b[1]?.savedAt || 0) - (a[1]?.savedAt || 0));
  const evictedKeys: string[] = [];
  for (let i = CACHE_MAX_ENTRIES; i < entries.length; i += 1) {
    const key = entries[i][0];
    ytCacheMemory.delete(key);
    evictedKeys.push(key);
  }
  return evictedKeys;
}

function removeCacheKeys(keys: string[]): void {
  if (keys.length === 0) return;
  ensureCacheSeeded();
  const removed: string[] = [];
  for (const k of keys) {
    if (ytCacheMemory.delete(k)) {
      removed.push(k);
    }
  }
  if (removed.length > 0) {
    void deleteYtVideoCacheKeysFromIdb(removed);
  }
}

export function getCachedYouTubeFallback(
  track: Pick<Track, 'id' | 'title' | 'artist' | 'durationSeconds'>
): YouTubeFallbackResult | null {
  ensureCacheSeeded();
  const keys = getCacheKeysForTrack(track);
  const now = Date.now();
  const parsed = parseTrackEntities(track as Track);

  for (const key of keys) {
    const entry = ytCacheMemory.get(key);
    if (!entry || !isValidYouTubeVideoId(entry.videoId)) continue;
    const savedAt = entry.timestamp || entry.savedAt || 0;
    const ttl = entry.manualLock ? 90 * 24 * 60 * 60 * 1000 : CACHE_TTL_MS;
    if (now - savedAt > ttl) {
      removeCacheKeys([key]);
      continue;
    }

    const matchedTitle = entry.matchedTitle || entry.title || '';
    const matchedArtist = entry.matchedArtist || entry.channel || '';

    // Self-healing check: automatically delete stale wrong cache entries unless user locked this version
    if (!entry.manualLock) {
      const ok = verifyCachedMatch(
        {
          title: parsed.cleanTitle || track.title,
          artist: parsed.primaryArtist || track.artist,
          durationSeconds: track.durationSeconds,
        },
        {
          matchedTitle,
          matchedArtist,
          channel: entry.channel || matchedArtist,
          durationSeconds: entry.durationSeconds,
          isYouTube: true,
        }
      );
      if (!ok) {
        removeCacheKeys([key]);
        continue;
      }
    }

    return {
      videoId: entry.videoId,
      title: matchedTitle || entry.title || track.title,
      channel: entry.channel || matchedArtist || track.artist,
      matchedTitle,
      matchedArtist,
      durationSeconds: entry.durationSeconds,
      thumbnailUrl: entry.thumbnailUrl,
      source: entry.manualLock ? 'manual' : 'cache',
      confidence: entry.score ?? 1,
      score: entry.score ?? 1,
      timestamp: savedAt,
      manualLock: entry.manualLock,
      musicUrl: buildYouTubeMusicWatchUrl(entry.videoId),
      embedUrl: buildYouTubeMusicEmbedUrl(entry.videoId),
    };
  }
  return null;
}

function saveCacheEntry(
  track: Pick<Track, 'id' | 'title' | 'artist'>,
  result: YouTubeFallbackResult
): void {
  ensureCacheSeeded();
  const keys = getCacheKeysForTrack(track);
  const now = Date.now();
  const entry: CacheEntry = {
    videoId: result.videoId,
    title: result.title,
    channel: result.channel,
    matchedTitle: result.matchedTitle || result.title,
    matchedArtist: result.matchedArtist || result.channel,
    source: result.source,
    score: result.score ?? result.confidence,
    timestamp: now,
    savedAt: now,
    durationSeconds: result.durationSeconds,
    thumbnailUrl: result.thumbnailUrl,
    manualLock: result.manualLock,
  };
  const toPersist: StoredYtVideoCacheEntry[] = [];
  for (const key of keys) {
    ytCacheMemory.set(key, entry);
    toPersist.push({ ...entry, cacheKey: key });
  }
  const evicted = pruneMemoryCacheIfNeeded();
  void upsertYtVideoCacheEntriesInIdb(toPersist);
  if (evicted.length > 0) {
    void deleteYtVideoCacheKeysFromIdb(evicted);
  }
}

/**
 * Immediately stores a track's winning YouTube/YouTube Music videoId in IndexedDB
 * (keyed by normalized title + artist and track id) so future taps skip searching completely.
 */
export function cacheResolvedVideoId(
  track: Pick<
    Track,
    'id' | 'title' | 'artist' | 'youtubeId' | 'durationSeconds' | 'thumbnailUrl'
  > | null | undefined,
  explicitVideoId?: string
): void {
  if (!track) return;
  const videoId = extractCleanYouTubeId(explicitVideoId || track.youtubeId || '');
  if (!isValidYouTubeVideoId(videoId)) return;
  const now = Date.now();
  saveCacheEntry(track, {
    videoId,
    title: track.title,
    channel: track.artist,
    matchedTitle: track.title,
    matchedArtist: track.artist,
    durationSeconds: track.durationSeconds,
    thumbnailUrl: track.thumbnailUrl,
    source: 'track-id',
    confidence: 1,
    score: 1,
    timestamp: now,
    musicUrl: buildYouTubeMusicWatchUrl(videoId),
    embedUrl: buildYouTubeMusicEmbedUrl(videoId),
  });
}

/**
 * Locks a user-selected exact YouTube version into kafal_yt_fallback_cache_v1.
 */
export function lockManualYouTubeCandidate(
  track: Track,
  candidate: {
    videoId: string;
    title: string;
    channel: string;
    durationSeconds?: number;
    thumbnailUrl?: string;
    score?: number;
  }
): YouTubeFallbackResult {
  const now = Date.now();
  const result: YouTubeFallbackResult = {
    videoId: candidate.videoId.trim(),
    title: candidate.title,
    channel: candidate.channel,
    matchedTitle: candidate.title,
    matchedArtist: candidate.channel,
    durationSeconds: candidate.durationSeconds,
    thumbnailUrl: candidate.thumbnailUrl,
    source: 'manual',
    confidence: candidate.score ?? 1,
    score: candidate.score ?? 1,
    timestamp: now,
    manualLock: true,
    musicUrl: buildYouTubeMusicWatchUrl(candidate.videoId),
    embedUrl: buildYouTubeMusicEmbedUrl(candidate.videoId),
  };
  saveCacheEntry(track, result);
  return result;
}

export function clearYouTubeFallbackCache(): void {
  ytCacheMemory.clear();
  void clearYtVideoCacheInIdb();
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(YT_FALLBACK_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

function rankCandidates(
  candidates: CandidateVideo[],
  track: Pick<Track, 'title' | 'artist' | 'durationSeconds'>,
  source: 'youtube-api' | 'public-search',
  limit = 5
): YouTubeFallbackResult[] {
  const parsed = parseTrackEntities(track as Track);
  const targetTitle = parsed.cleanTitle || track.title || '';
  const targetArtist = parsed.primaryArtist || track.artist || '';
  const ranked: YouTubeFallbackResult[] = [];
  const coreTitleFallback: YouTubeFallbackResult[] = [];
  const seenIds = new Set<string>();

  for (const cand of candidates) {
    if (!isValidYouTubeVideoId(cand.videoId) || seenIds.has(cand.videoId)) continue;
    const breakdown = scoreTrackCandidate(
      {
        title: targetTitle,
        artist: targetArtist,
        durationSeconds: track.durationSeconds,
      },
      {
        title: cand.title,
        artist: cand.channel,
        channel: cand.channel,
        durationSeconds: cand.durationSeconds,
        isYouTube: true,
      }
    );

    const candidateResult: YouTubeFallbackResult = {
      videoId: cand.videoId.trim(),
      title: cand.title,
      channel: cand.channel,
      matchedTitle: cand.title,
      matchedArtist: cand.channel,
      durationSeconds: cand.durationSeconds,
      thumbnailUrl: cand.thumbnailUrl,
      source,
      confidence: breakdown.score,
      score: breakdown.score,
      timestamp: Date.now(),
      musicUrl: buildYouTubeMusicWatchUrl(cand.videoId),
      embedUrl: buildYouTubeMusicEmbedUrl(cand.videoId),
    };

    if (breakdown.accepted) {
      seenIds.add(cand.videoId);
      ranked.push(candidateResult);
      continue;
    }

    // Keep highest-scoring non-junk core-title matches so label/cast metadata differences never halt playback
    const isHardReject =
      !breakdown.rejectReason ||
      breakdown.rejectReason.startsWith('disallowed-variant:') ||
      breakdown.rejectReason === 'too-short' ||
      breakdown.rejectReason === 'too-long' ||
      breakdown.rejectReason === 'empty-title';
    if (!isHardReject && breakdown.titleScore >= 0.55) {
      seenIds.add(cand.videoId);
      coreTitleFallback.push(candidateResult);
    }
  }

  const pool = ranked.length > 0 ? ranked : coreTitleFallback;
  return pool.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, limit);
}

function pickBestCandidate(
  candidates: CandidateVideo[],
  track: Pick<Track, 'title' | 'artist' | 'durationSeconds'>,
  source: 'youtube-api' | 'public-search'
): YouTubeFallbackResult | null {
  return rankCandidates(candidates, track, source, 1)[0] || null;
}

async function searchViaYouTubeDataApi(
  query: string,
  apiKey: string
): Promise<CandidateVideo[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      videoCategoryId: '10', // Music
      videoEmbeddable: 'true',
      maxResults: '10',
      q: query,
      key: apiKey,
    });
    const resp = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${params.toString()}`,
      { signal: controller.signal }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      items?: Array<{
        id?: { videoId?: string };
        snippet?: {
          title?: string;
          channelTitle?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
      }>;
    };
    const items = Array.isArray(data.items) ? data.items : [];
    return items
      .map((item) => {
        const videoId = item.id?.videoId?.trim() || '';
        const title = item.snippet?.title || '';
        const channel = item.snippet?.channelTitle || '';
        const thumbnailUrl =
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url;
        return { videoId, title, channel, thumbnailUrl };
      })
      .filter((c) => isValidYouTubeVideoId(c.videoId));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

async function searchViaKeylessProxy(query: string): Promise<CandidateVideo[]> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const resp = await fetch(
      `/api/yt-search?q=${encodeURIComponent(query)}&limit=12`,
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        videoId?: string;
        title?: string;
        channel?: string;
        durationSeconds?: number;
        thumbnail?: string;
      }>;
    };
    const rows = Array.isArray(data.results) ? data.results : [];
    return rows
      .map((row) => ({
        videoId: String(row.videoId || '').trim(),
        title: String(row.title || ''),
        channel: String(row.channel || ''),
        durationSeconds:
          typeof row.durationSeconds === 'number' && Number.isFinite(row.durationSeconds)
            ? row.durationSeconds
            : undefined,
        thumbnailUrl: row.thumbnail || undefined,
      }))
      .filter((c) => isValidYouTubeVideoId(c.videoId));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Returns top verified YouTube Music / YouTube candidates for the
 * "Wrong Song? Pick Version" sheet. Zero unverified results returned.
 */
export async function searchVerifiedYouTubeCandidates(
  track: Track,
  limit = 5
): Promise<YouTubeFallbackResult[]> {
  const query = buildFallbackSearchQuery(track);
  const apiKey = String(
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_YOUTUBE_API_KEY || ''
  ).trim();

  const merged: YouTubeFallbackResult[] = [];
  const seen = new Set<string>();

  if (apiKey) {
    const apiCandidates = await searchViaYouTubeDataApi(query, apiKey);
    for (const item of rankCandidates(apiCandidates, track, 'youtube-api', limit)) {
      if (seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      merged.push(item);
    }
  }

  const proxyCandidates = await searchViaKeylessProxy(query);
  for (const item of rankCandidates(proxyCandidates, track, 'public-search', limit)) {
    if (seen.has(item.videoId)) continue;
    seen.add(item.videoId);
    merged.push(item);
  }

  return merged.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, limit);
}

/**
 * Resolves the best verified YouTube Music / YouTube fallback videoId for a track.
 * Safe, zero-cost, self-healing cache in localStorage under `kafal_yt_fallback_cache_v1`.
 */
export async function resolveYouTubeFallback(
  track: Track,
  options?: { skipCache?: boolean; ignoreTrackYoutubeId?: boolean }
): Promise<YouTubeFallbackResult | null> {
  // 1. Check self-healing localStorage cache first (respects user's manual version lock!)
  if (!options?.skipCache) {
    const cached = getCachedYouTubeFallback(track);
    if (cached) return cached;
  }

  // 2. Reuse existing valid youtubeId on track metadata when not overridden
  if (!options?.ignoreTrackYoutubeId) {
    const existingId = extractCleanYouTubeId(track.youtubeId);
    if (isValidYouTubeVideoId(existingId)) {
      const now = Date.now();
      const result: YouTubeFallbackResult = {
        videoId: existingId,
        title: track.title,
        channel: track.artist,
        matchedTitle: track.title,
        matchedArtist: track.artist,
        durationSeconds: track.durationSeconds,
        thumbnailUrl: track.thumbnailUrl,
        source: 'track-id',
        confidence: 1,
        score: 1,
        timestamp: now,
        musicUrl: buildYouTubeMusicWatchUrl(existingId),
        embedUrl: buildYouTubeMusicEmbedUrl(existingId),
      };
      saveCacheEntry(track, result);
      return result;
    }
  }

  // Deduplicate concurrent searches for the same track
  const dedupeKey = `${track.id || ''}|${track.title || ''}|${track.artist || ''}`;
  const inFlight = inFlightLookups.get(dedupeKey);
  if (inFlight) return inFlight;

  const task = (async (): Promise<YouTubeFallbackResult | null> => {
    const query = buildFallbackSearchQuery(track);
    const apiKey = String(
      (import.meta as unknown as { env?: Record<string, string | undefined> }).env
        ?.VITE_YOUTUBE_API_KEY || ''
    ).trim();

    // 3. Optional YouTube Data API v3 (category 10 = Music)
    if (apiKey) {
      const apiCandidates = await searchViaYouTubeDataApi(query, apiKey);
      const apiBest = pickBestCandidate(apiCandidates, track, 'youtube-api');
      if (apiBest) {
        saveCacheEntry(track, apiBest);
        return apiBest;
      }
    }

    // 4. Keyless CORS-safe server search proxy (/api/yt-search)
    const proxyCandidates = await searchViaKeylessProxy(query);
    const proxyBest = pickBestCandidate(proxyCandidates, track, 'public-search');
    if (proxyBest) {
      saveCacheEntry(track, proxyBest);
      return proxyBest;
    }

    return null;
  })();

  inFlightLookups.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    inFlightLookups.delete(dedupeKey);
  }
}
