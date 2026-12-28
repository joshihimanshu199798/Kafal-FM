import { ArtistProfile, Track } from '../data/tracks';
import { extractCleanYouTubeId, sanitizeImageUrl } from './artworkFallback';
import {
  logRejectedAlbumCover,
  verifyStrictAlbumCandidate,
} from './albumMatchVerification';
import { canUseSameOriginApi } from './capacitorRuntime';

export const DEFAULT_COVER_IMAGE = './pwa-512x512.png';

const IDB_NAME = 'kafal_artwork_cache_v3';
const IDB_VERSION = 1;
const IDB_STORE = 'covers';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const BG_REQUEST_TIMEOUT_MS = 1500;
const MAX_CONCURRENT_UPGRADES = 4;

interface ArtworkCacheEntry {
  key: string;
  url: string | null; // null represents a cached "no result" miss
  source?: string;
  updatedAt: number;
  expiresAt: number;
}

// In-memory cache hydrated once from IndexedDB on startup for 0ms synchronous reads
const memoryCache = new Map<string, ArtworkCacheEntry>();
const inFlightUpgrades = new Map<string, Promise<string | null>>();
const preloadedUrls = new Set<string>();
const subscribers = new Set<() => void>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydratedOnce = false;
let activeUpgrades = 0;
const upgradeQueue: Array<() => void> = [];

function openArtworkDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function normalizeKeyPart(val?: string | null): string {
  return (val || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function computeSongTokenOverlap(expected: string, candidate: string): number {
  const a = normalizeKeyPart(expected);
  const b = normalizeKeyPart(candidate);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const toksA = new Set(a.split(' ').filter((w) => w.length >= 2));
  const toksB = new Set(b.split(' ').filter((w) => w.length >= 2));
  if (toksA.size === 0 || toksB.size === 0) return a.includes(b) || b.includes(a) ? 0.75 : 0;
  let hits = 0;
  for (const t of toksA) {
    if (toksB.has(t)) hits += 1;
  }
  const recall = hits / toksA.size;
  const precision = hits / toksB.size;
  return recall * 0.65 + precision * 0.35;
}

export function buildArtworkCacheKeys(input: {
  id?: string | null;
  title?: string | null;
  artist?: string | null;
  youtubeId?: string | null;
}): { primaryKey: string; taKey: string; ytKey: string; fallbackFlightKey: string } {
  const id = (input.id || '').trim();
  const titleNorm = normalizeKeyPart(input.title);
  const artistNorm = normalizeKeyPart(input.artist);
  const yt = extractCleanYouTubeId(input.youtubeId);

  const primaryKey = id ? `id:${id}` : '';
  const taKey = titleNorm && artistNorm ? `ta:${titleNorm}|${artistNorm}` : '';
  const ytKey = yt ? `yt:${yt}` : '';
  const fallbackFlightKey = titleNorm ? `flight:${titleNorm}|${artistNorm}` : '';
  return { primaryKey, taKey, ytKey, fallbackFlightKey };
}

export function buildYouTubeHqUrl(videoId?: string | null): string {
  const clean = extractCleanYouTubeId(videoId);
  return clean ? `https://i.ytimg.com/vi/${clean}/hqdefault.jpg` : '';
}

export function buildYouTubeMqUrl(videoId?: string | null): string {
  const clean = extractCleanYouTubeId(videoId);
  return clean ? `https://i.ytimg.com/vi/${clean}/mqdefault.jpg` : '';
}

export function isYouTubePlaceholderDimensions(
  naturalWidth: number,
  naturalHeight: number,
  src?: string
): boolean {
  if (!naturalWidth || !naturalHeight) return true;
  const isYt = Boolean(src && /ytimg\.com|img\.youtube\.com/i.test(src));
  return isYt && naturalWidth === 120 && naturalHeight === 90;
}

function readValidCacheEntry(key: string): ArtworkCacheEntry | null {
  if (!key) return null;
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(key);
    return null;
  }
  return entry;
}

function persistCacheEntry(entry: ArtworkCacheEntry): void {
  memoryCache.set(entry.key, entry);
  void openArtworkDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(entry);
    } catch {
      // ignore quota or closed DB errors
    }
  });
}

/**
 * Reads the entire 30-day IndexedDB artwork cache into memory ONCE on startup
 * so repeat opens render best covers synchronously with zero network lookups.
 */
export async function hydrateInstantArtworkCache(): Promise<number> {
  if (hydratedOnce) return memoryCache.size;
  hydratedOnce = true;

  const db = await openArtworkDb();
  if (!db) return 0;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const now = Date.now();
        const rows = (req.result as ArtworkCacheEntry[]) || [];
        let loaded = 0;
        for (const row of rows) {
          if (row && row.key && row.expiresAt > now) {
            memoryCache.set(row.key, row);
            loaded += 1;
          }
        }
        if (loaded > 0) {
          subscribers.forEach((cb) => cb());
        }
        resolve(loaded);
      };
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

export function subscribeInstantArtworkCache(cb: () => void): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export interface InstantArtworkInput {
  id?: string | null;
  title?: string | null;
  artist?: string | null;
  thumbnailUrl?: string | null;
  coverUrl?: string | null;
  youtubeId?: string | null;
  coverYoutubeId?: string | null;
}

/**
 * Returns a cached upgraded best cover URL if present (and not a miss).
 */
export function getCachedUpgradedArtwork(input: InstantArtworkInput): string | null {
  const { primaryKey, taKey } = buildArtworkCacheKeys({
    id: input.id,
    title: input.title,
    artist: input.artist,
    youtubeId: input.youtubeId || input.coverYoutubeId,
  });

  // Strict priority: track id first, then exact normalized title+artist.
  // Never share by youtubeId so donor/shared video IDs can never cross-contaminate song covers.
  for (const key of [primaryKey, taKey]) {
    const entry = readValidCacheEntry(key);
    if (entry && entry.url) return entry.url;
  }
  return null;
}

function hasCachedArtworkMiss(input: InstantArtworkInput): boolean {
  const { primaryKey, taKey } = buildArtworkCacheKeys({
    id: input.id,
    title: input.title,
    artist: input.artist,
    youtubeId: input.youtubeId || input.coverYoutubeId,
  });
  for (const key of [primaryKey, taKey]) {
    const entry = readValidCacheEntry(key);
    if (entry && entry.url === null) return true;
  }
  return false;
}

/**
 * CENTRAL SYNCHRONOUS ARTWORK RESOLVER (used everywhere on first paint):
 * Priority order:
 * 1. Cached best cover (from 30-day IndexedDB / memory cache)
 * 2. track.thumbnailUrl or album.coverUrl (accepts ytimg.com!)
 * 3. https://i.ytimg.com/vi/{youtubeId}/hqdefault.jpg built from youtubeId
 * 4. DEFAULT_COVER_IMAGE (last resort only)
 */
export function getInstantArtwork(
  track: InstantArtworkInput | null | undefined,
  options?: { albumCoverUrl?: string | null }
): string {
  if (!track) {
    const fallbackAlbum = sanitizeImageUrl(options?.albumCoverUrl);
    return fallbackAlbum || DEFAULT_COVER_IMAGE;
  }

  // 1. Cached best cover
  const cachedBest = getCachedUpgradedArtwork(track);
  if (cachedBest) return cachedBest;

  // 2. track.thumbnailUrl or album coverUrl
  const directThumb = sanitizeImageUrl(track.thumbnailUrl);
  if (directThumb) return directThumb;

  const albumThumb = sanitizeImageUrl(track.coverUrl || options?.albumCoverUrl);
  if (albumThumb) return albumThumb;

  // 3. Direct YouTube hqdefault URL built synchronously from youtubeId
  const ytUrl = buildYouTubeHqUrl(track.youtubeId || track.coverYoutubeId);
  if (ytUrl) return ytUrl;

  // 4. Default cover image (last resort only)
  return DEFAULT_COVER_IMAGE;
}

/**
 * Synchronous portrait resolver for artists (never waits on network).
 */
export function getInstantArtistArtwork(
  artist: Pick<ArtistProfile, 'id' | 'name' | 'photoUrl' | 'photoVideoId'> | null | undefined,
  extendedCoverUrl?: string | null
): string {
  if (!artist) return DEFAULT_COVER_IMAGE;
  const cached = getCachedUpgradedArtwork({
    id: `artist:${artist.id}`,
    title: artist.name,
    artist: artist.name,
    youtubeId: artist.photoVideoId,
  });
  if (cached) return cached;

  const photo = sanitizeImageUrl(artist.photoUrl);
  if (photo) return photo;

  const extCover = sanitizeImageUrl(extendedCoverUrl);
  if (extCover) return extCover;

  const yt = buildYouTubeHqUrl(artist.photoVideoId);
  if (yt) return yt;

  return DEFAULT_COVER_IMAGE;
}

/**
 * Stamps a real usable thumbnailUrl onto any song object at ingestion time
 * (search results, synced feeds, user-added tracks).
 */
export function attachInstantArtwork<T extends InstantArtworkInput>(track: T): T {
  const existing = sanitizeImageUrl(track.thumbnailUrl);
  if (existing) return { ...track, thumbnailUrl: existing } as T;
  const ytUrl = buildYouTubeHqUrl(track.youtubeId || track.coverYoutubeId);
  if (ytUrl) return { ...track, thumbnailUrl: ytUrl } as T;
  return track;
}

/**
 * Immediately warms browser image cache for a list of URLs before cards render.
 */
export function preloadArtwork(urls: Array<string | null | undefined>): void {
  if (typeof Image === 'undefined') return;
  for (const raw of urls) {
    const clean = sanitizeImageUrl(raw);
    if (!clean || clean === DEFAULT_COVER_IMAGE || preloadedUrls.has(clean)) {
      continue;
    }
    preloadedUrls.add(clean);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = clean;
    } catch {
      // ignore image preload errors
    }
  }
  if (preloadedUrls.size > 600) {
    const first = preloadedUrls.values().next().value;
    if (first) preloadedUrls.delete(first);
  }
}

/**
 * Prefetches instant artwork URLs for the next items in a queue or horizontal shelf.
 */
export function prefetchTrackArtwork(
  tracks: Array<Partial<Track> | null | undefined>,
  limit = 6
): void {
  const urls: string[] = [];
  for (let i = 0; i < Math.min(tracks.length, limit); i += 1) {
    const t = tracks[i];
    if (!t) continue;
    const url = getInstantArtwork(t);
    if (url && url !== DEFAULT_COVER_IMAGE) urls.push(url);
  }
  preloadArtwork(urls);
}

function runUpgradeSlot<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      activeUpgrades += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeUpgrades -= 1;
          const next = upgradeQueue.shift();
          if (next) next();
        });
    };
    if (activeUpgrades < MAX_CONCURRENT_UPGRADES) {
      run();
    } else {
      upgradeQueue.push(run);
    }
  });
}

function preloadAndVerifyImage(url: string, timeoutMs = 2500): Promise<boolean> {
  if (typeof Image === 'undefined') return Promise.resolve(true);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => {
      if (isYouTubePlaceholderDimensions(img.naturalWidth, img.naturalHeight, url)) {
        finish(false);
        return;
      }
      preloadedUrls.add(url);
      finish(true);
    };
    img.onerror = () => finish(false);
    img.src = url;
  });
}

function saveResultAcrossKeys(
  keys: { primaryKey: string; taKey: string },
  url: string | null,
  source?: string
): void {
  const now = Date.now();
  const expiresAt = now + THIRTY_DAYS_MS;
  for (const key of [keys.primaryKey, keys.taKey]) {
    if (!key) continue;
    persistCacheEntry({ key, url, source, updatedAt: now, expiresAt });
  }
}

/**
 * Background-only square cover upgrade:
 * - Calls /api/artwork-search (Deezer / iTunes / JioSaavn)
 * - 1500ms timeout, max 4 concurrent requests
 * - Persists hits AND misses in IndexedDB for 30 days
 * - Preloads the returned image with new Image() before resolving so UI crossfades smoothly
 * - Never blocks first paint
 */
export async function upgradeArtworkInBackground(params: {
  id?: string | null;
  title?: string | null;
  artist?: string | null;
  youtubeId?: string | null;
  kind?: 'song' | 'album' | 'artist' | 'mix';
}): Promise<string | null> {
  const title = (params.title || '').trim();
  const artist = (params.artist || '').trim();
  if (!title && !artist) return null;

  const cachedHit = getCachedUpgradedArtwork(params);
  if (cachedHit) return cachedHit;

  if (hasCachedArtworkMiss(params)) return null;

  if (!canUseSameOriginApi()) return null;

  const isAlbumQuery = params.kind === 'album';
  const isSongQuery = !params.kind || params.kind === 'song';
  const keys = buildArtworkCacheKeys(params);
  // Strictly isolate covers by track ID and exact title+artist (never by shared youtubeId)
  const cacheKeys = { primaryKey: keys.primaryKey, taKey: isAlbumQuery ? '' : keys.taKey };
  const flightKey = cacheKeys.primaryKey || cacheKeys.taKey || keys.fallbackFlightKey;
  if (!flightKey) return null;

  const existing = inFlightUpgrades.get(flightKey);
  if (existing) return existing;

  const promise = runUpgradeSlot(async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), BG_REQUEST_TIMEOUT_MS);
    try {
      const apiUrl = `/api/artwork-search?title=${encodeURIComponent(
        title
      )}&artist=${encodeURIComponent(artist)}&kind=${encodeURIComponent(
        params.kind || 'song'
      )}`;
      const res = await fetch(apiUrl, { signal: controller.signal });
      if (!res.ok) {
        return null;
      }
      const json = (await res.json()) as {
        candidates?: Array<{
          url?: string;
          title?: string;
          artist?: string;
          album?: string;
          source?: string;
        }>;
        rejected?: Array<{
          source?: string;
          albumTitle?: string;
          artist?: string;
          candidateAlbum?: string;
          candidateArtist?: string;
          candidateUrl?: string;
          titleSimilarity?: number;
          artistSimilarity?: number;
          reason?: string;
        }>;
      };

      if (isAlbumQuery && Array.isArray(json.rejected)) {
        for (const r of json.rejected) {
          logRejectedAlbumCover({
            source: r.source || 'server',
            albumTitle: r.albumTitle || title,
            artist: r.artist || artist,
            candidateAlbum: r.candidateAlbum || '',
            candidateArtist: r.candidateArtist || '',
            candidateUrl: r.candidateUrl,
            titleSimilarity: typeof r.titleSimilarity === 'number' ? r.titleSimilarity : 0,
            artistSimilarity: typeof r.artistSimilarity === 'number' ? r.artistSimilarity : 0,
            reason: r.reason || 'rejected by server strict matcher',
            timestamp: Date.now(),
          });
        }
      }

      const best = (json.candidates || []).find((c) => {
        const clean = sanitizeImageUrl(c?.url);
        if (!clean) return false;
        if (isAlbumQuery) {
          const verdict = verifyStrictAlbumCandidate({
            source: c?.source || 'artwork-search',
            albumTitle: title,
            artist,
            candidateAlbum: c?.album || c?.title,
            candidateArtist: c?.artist,
            candidateUrl: clean,
          });
          return verdict.accepted;
        }
        if (isSongQuery && title) {
          const candTitle = c?.title || c?.album || '';
          const titleSim = computeSongTokenOverlap(title, candTitle);
          if (titleSim < 0.62) return false;
          if (artist && !/^(various artists?|unknown|kafal fm|music)$/i.test(artist)) {
            const artistSim = computeSongTokenOverlap(artist, c?.artist || '');
            if (artistSim < 0.48) return false;
          }
        }
        return true;
      });
      const bestUrl = sanitizeImageUrl(best?.url);

      if (!bestUrl) {
        // For albums, cache ONLY verified matches — never cache empty/unverified album lookups
        if (!isAlbumQuery) {
          saveResultAcrossKeys(cacheKeys, null, 'miss');
        }
        return null;
      }

      const loadedOk = await preloadAndVerifyImage(bestUrl);
      if (!loadedOk) {
        return null;
      }

      saveResultAcrossKeys(cacheKeys, bestUrl, best?.source || 'artwork-search');
      subscribers.forEach((cb) => cb());
      return bestUrl;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
      inFlightUpgrades.delete(flightKey);
    }
  });

  inFlightUpgrades.set(flightKey, promise);
  return promise;
}

/**
 * Warms instant artwork + background square-cover upgrades for the first 30 catalog songs
 * shown on Explore without blocking the main thread.
 */
export function warmArtworkCacheForTracks(
  tracks: Array<Partial<Track>>,
  limit = 30
): void {
  const slice = tracks.slice(0, limit);
  prefetchTrackArtwork(slice, limit);
  if (typeof window === 'undefined') return;

  window.setTimeout(() => {
    slice.forEach((track) => {
      if (!track?.title) return;
      if (getCachedUpgradedArtwork(track) || hasCachedArtworkMiss(track)) return;
      void upgradeArtworkInBackground({
        id: track.id,
        title: track.title,
        artist: track.artist,
        youtubeId: track.youtubeId,
        kind: 'song',
      });
    });
  }, 450);
}
