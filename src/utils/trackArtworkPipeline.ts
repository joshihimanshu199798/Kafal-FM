import { Track } from '../data/tracks';
import { getCanonicalTrackKey } from '../playback/trackKey';
import { extractCleanYouTubeId, sanitizeImageUrl } from './artworkFallback';
import { isCompilationOrBannerRelease } from './squareArtworkResolver';
import { parseTrackEntities } from './trackMetadataParser';

/**
 * BitChord-inspired zero-cost, no-API-key artwork resolution, matching,
 * caching, and high-res upgrade pipeline for Kafal FM.
 *
 * - Strictly keyed by canonical `trackKey` (never by stale queue index)
 * - Upgrades googleusercontent.com / mzstatic.com / dzcdn.net / scdn.co / saavncdn.com
 * - Detects missing, low-res, or 16:9 ytimg.com video thumbnails
 * - Falls back to free public iTunes Search API with strict title + artist + duration (±8s) scoring
 * - Persists hits (7d TTL) and misses (24h TTL) in IndexedDB + compact localStorage mirror
 * - Deduplicates in-flight requests, honors requestSeq/AbortSignal, caps concurrency to 3
 */

const IDB_NAME = 'kafal_track_artwork_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'resolved_covers';
const LS_MIRROR_KEY = 'kafal_track_artwork_mirror_v1';
const MAX_LS_MIRROR_ENTRIES = 180;

const HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days for resolved square covers
const MISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours for negative/miss cache
const REQUEST_TIMEOUT_MS = 4000;
const MAX_CONCURRENT_LOOKUPS = 3;

export type ResolvedArtworkSource =
  | 'cache'
  | 'original-square'
  | 'googleusercontent-upgraded'
  | 'itunes-1000'
  | 'itunes-600'
  | 'youtube-fallback'
  | 'miss';

export interface ResolvedArtworkResult {
  trackKey: string;
  /** Primary high-res URL to display (null if unresolved / miss) */
  url: string | null;
  /** Ordered fallback chain if primary URL fails onError (e.g. 1000x1000 -> 600x600 -> original) */
  fallbackUrls: string[];
  isSquare: boolean;
  source: ResolvedArtworkSource;
  matchedTitle?: string;
  matchedArtist?: string;
  score?: number;
}

interface StoredArtworkRecord {
  trackKey: string;
  url: string | null;
  fallbackUrls: string[];
  isSquare: boolean;
  source: ResolvedArtworkSource;
  matchedTitle?: string;
  matchedArtist?: string;
  score?: number;
  updatedAt: number;
  expiresAt: number;
}

export interface ResolveTrackArtworkOptions {
  /** Force skipping cache when audio resolves to an alternate/fallback match */
  forceRefresh?: boolean;
  /** Optional caller request sequence ID for fast-skip cancellation */
  requestSeq?: number;
  /** Optional getter to verify caller sequence is still current before returning */
  getCurrentSeq?: () => number;
  /** Optional AbortSignal for fast-skip cancellation */
  signal?: AbortSignal;
  /** Optional hint when the image element detected a non-square loaded aspect ratio */
  forceFallbackDueToAspect?: boolean;
  /** Override track metadata when re-verifying against resolved audio stream metadata */
  resolvedTitle?: string;
  resolvedArtist?: string;
  resolvedDurationSec?: number;
}

const memoryCache = new Map<string, StoredArtworkRecord>();
const inFlightByKey = new Map<string, Promise<ResolvedArtworkResult>>();
const subscribers = new Set<(trackKey?: string) => void>();

let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydrated = false;
let hydrationPromise: Promise<number> | null = null;
let lsPersistTimer: number | null = null;
let activeLookups = 0;
const lookupWaitQueue: Array<() => void> = [];

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'trackKey' });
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

function hydrateMirrorFromLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LS_MIRROR_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as StoredArtworkRecord[];
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const row of parsed) {
      if (row && row.trackKey && row.expiresAt > now) {
        if (!memoryCache.has(row.trackKey)) {
          memoryCache.set(row.trackKey, row);
        }
      }
    }
  } catch {
    // ignore corrupt localStorage mirror
  }
}

function scheduleLocalStorageMirrorFlush(): void {
  if (typeof window === 'undefined') return;
  if (lsPersistTimer !== null) return;
  lsPersistTimer = window.setTimeout(() => {
    lsPersistTimer = null;
    try {
      const now = Date.now();
      const hits: StoredArtworkRecord[] = [];
      memoryCache.forEach((entry) => {
        if (entry.expiresAt > now && entry.url && entry.isSquare) {
          hits.push(entry);
        }
      });
      hits.sort((a, b) => b.updatedAt - a.updatedAt);
      const compact = hits.slice(0, MAX_LS_MIRROR_ENTRIES);
      window.localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota errors
    }
  }, 550);
}

function persistRecord(record: StoredArtworkRecord): void {
  memoryCache.set(record.trackKey, record);
  if (record.url && record.isSquare) {
    scheduleLocalStorageMirrorFlush();
  }
  void openDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
    } catch {
      // ignore quota or closed DB errors
    }
  });
}

function notifySubscribers(trackKey?: string): void {
  subscribers.forEach((cb) => {
    try {
      cb(trackKey);
    } catch {
      // ignore listener errors
    }
  });
}

/**
 * Hydrates the compact localStorage mirror synchronously on import so
 * first-paint repeat opens have instant 0ms square cover access.
 */
hydrateMirrorFromLocalStorage();

/**
 * Hydrates the full 7-day/24h IndexedDB artwork cache into memory on startup.
 */
export async function hydrateTrackArtworkCache(): Promise<number> {
  if (hydrated) return memoryCache.size;
  if (hydrationPromise) return hydrationPromise;
  hydrated = true;

  hydrationPromise = (async () => {
    hydrateMirrorFromLocalStorage();
    const db = await openDb();
    if (!db) return memoryCache.size;

    return new Promise<number>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => {
          const now = Date.now();
          const rows = (req.result as StoredArtworkRecord[]) || [];
          let loaded = 0;
          for (const row of rows) {
            if (row && row.trackKey && row.expiresAt > now) {
              memoryCache.set(row.trackKey, row);
              loaded += 1;
            }
          }
          if (loaded > 0) {
            notifySubscribers();
          }
          resolve(loaded);
        };
        req.onerror = () => resolve(memoryCache.size);
      } catch {
        resolve(memoryCache.size);
      }
    });
  })();

  return hydrationPromise;
}

export function subscribeResolvedArtwork(
  cb: (trackKey?: string) => void
): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export function clearTrackArtworkCache(): void {
  memoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LS_MIRROR_KEY);
    } catch {
      // ignore
    }
  }
  void openDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
    } catch {
      // ignore
    }
  });
}

function readValidRecord(trackKey: string): StoredArtworkRecord | null {
  if (!trackKey) return null;
  const entry = memoryCache.get(trackKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryCache.delete(trackKey);
    return null;
  }
  return entry;
}

function runWithConcurrencyCap<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeLookups += 1;
      task()
        .then(resolve, reject)
        .finally(() => {
          activeLookups -= 1;
          const next = lookupWaitQueue.shift();
          if (next) next();
        });
    };
    if (activeLookups < MAX_CONCURRENT_LOOKUPS) {
      start();
    } else {
      lookupWaitQueue.push(start);
    }
  });
}

const NOISE_PHRASES_RE =
  /\((?:[^)]*(?:official|video|audio|lyric|lyrical|visualizer|visualiser|4k|hd|8k|full\s*song|music\s*video|remaster(?:ed)?|remix|version|ft\.?|feat\.?|prod\.?)[^)]*)\)|\[(?:[^\]]*(?:official|video|audio|lyric|lyrical|visualizer|visualiser|4k|hd|8k|full\s*song|music\s*video|remaster(?:ed)?|remix|version|ft\.?|feat\.?|prod\.?)[^\]]*)\]/gi;

const TRAILING_NOISE_RE =
  /\b(?:official\s+(?:music\s+)?video|official\s+audio|official\s+visualizer|lyric(?:al)?\s+video|full\s+(?:video|audio|song)|music\s+video|4k\s*(?:video|hd)?|8k|ultra\s*hd|hd\s+video|remix|remastered|out\s+now)\b/gi;

/**
 * Strips promotional noise from a lookup title without altering display metadata.
 */
export function cleanLookupQuery(rawTitle?: string, rawArtist?: string): {
  queryTitle: string;
  queryArtist: string;
  wantsRemix: boolean;
  wantsLive: boolean;
  wantsAcoustic: boolean;
  wantsLofi: boolean;
} {
  const originalTitle = String(rawTitle || '').trim();
  const lowerOriginal = originalTitle.toLowerCase();
  const wantsRemix = /\b(remix|flip|mashup|edit)\b/i.test(lowerOriginal);
  const wantsLive = /\b(live|concert|session|unplugged)\b/i.test(lowerOriginal);
  const wantsAcoustic = /\bacoustic\b/i.test(lowerOriginal);
  const wantsLofi = /\b(lofi|lo-fi|slowed|reverb)\b/i.test(lowerOriginal);

  const cleanedTitle = originalTitle
    .replace(NOISE_PHRASES_RE, ' ')
    .replace(TRAILING_NOISE_RE, ' ')
    .replace(/[|•·–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanedArtist = String(rawArtist || '')
    .replace(/\b(vevo|official|music|records|topic|channel|presents|entertainment)\b/gi, ' ')
    .replace(/[|•·–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    queryTitle: cleanedTitle || originalTitle,
    queryArtist: /^(various artists?|unknown(?: artist)?|kafal fm|music)$/i.test(cleanedArtist)
      ? ''
      : cleanedArtist,
    wantsRemix,
    wantsLive,
    wantsAcoustic,
    wantsLofi,
  };
}

function normalizeMatchTokens(raw?: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .replace(NOISE_PHRASES_RE, ' ')
    .replace(/[^a-z0-9\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter((t) => t.length >= 2);
}

function computeOverlapScore(expectedRaw: string, candidateRaw: string): number {
  const expTokens = normalizeMatchTokens(expectedRaw);
  const candTokens = normalizeMatchTokens(candidateRaw);
  if (expTokens.length === 0 || candTokens.length === 0) return 0;

  const expStr = expTokens.join(' ');
  const candStr = candTokens.join(' ');
  if (expStr === candStr) return 1;

  const candSet = new Set(candTokens);
  let hits = 0;
  for (const tok of expTokens) {
    if (candSet.has(tok)) hits += 1;
  }
  const recall = hits / expTokens.length;
  const precision = hits / candTokens.length;
  let score = recall * 0.65 + precision * 0.35;

  if (expStr.length >= 4 && (candStr.includes(expStr) || expStr.includes(candStr))) {
    score = Math.max(score, 0.86);
  }
  return Math.min(1, score);
}

/**
 * Returns true if the URL is a 16:9 / low-res YouTube video thumbnail or missing placeholder.
 */
export function isLowResOrVideoThumbnailUrl(url?: string | null): boolean {
  const clean = sanitizeImageUrl(url);
  if (!clean) return true;
  if (/ytimg\.com|img\.youtube\.com/i.test(clean)) {
    return true;
  }
  if (/\/(?:default|mqdefault|hqdefault|sddefault|maxresdefault)\.(?:jpg|webp)/i.test(clean)) {
    return true;
  }
  if (/\/(?:50x50|60x60|100x100|120x90)(?:bb|\.|[-_])/i.test(clean)) {
    return true;
  }
  if (/googleusercontent\.com/i.test(clean) && /=w(?:[1-9]\d|[12]\d\d)-h(?:[1-9]\d|[12]\d\d)/i.test(clean)) {
    return true;
  }
  if (/googleusercontent\.com/i.test(clean) && /=s(?:[1-9]\d|[12]\d\d)\b/i.test(clean)) {
    return true;
  }
  return false;
}

/**
 * Upgrades Googleusercontent / YouTube Music artwork suffixes to crisp 1000x1000 square.
 * Always preserves the original URL for safe `onError` fallback.
 */
export function upgradeGoogleUserContentUrl(rawUrl: string): {
  upgradedUrl: string;
  fallbackUrl: string | null;
} {
  const clean = sanitizeImageUrl(rawUrl);
  if (!clean) return { upgradedUrl: '', fallbackUrl: null };
  if (!/googleusercontent\.com/i.test(clean)) {
    return { upgradedUrl: clean, fallbackUrl: null };
  }

  let upgraded = clean;
  if (/=w\d+-h\d+[^&]*/i.test(clean)) {
    upgraded = clean.replace(/=w\d+-h\d+[^&]*/i, '=w1000-h1000-l90-rj');
  } else if (/=s\d+[^&]*/i.test(clean)) {
    upgraded = clean.replace(/=s\d+[^&]*/i, '=s1000');
  } else if (!/=w\d+|=s\d+/i.test(clean)) {
    upgraded = `${clean}=w1000-h1000-l90-rj`;
  }

  return {
    upgradedUrl: upgraded,
    fallbackUrl: upgraded !== clean ? clean : null,
  };
}

/**
 * Upgrades Apple mzstatic URLs to `1000x1000bb` with `600x600bb` fallback.
 */
export function upgradeItunesArtworkUrl(rawUrl?: string | null): {
  url1000: string;
  url600: string;
} | null {
  const clean = sanitizeImageUrl(rawUrl);
  if (!clean || !/mzstatic\.com/i.test(clean)) return null;
  const pattern = /\/\d+x\d+[^/]*\.(jpg|jpeg|png|webp)(\?.*)?$/i;
  if (!pattern.test(clean)) return null;
  return {
    url1000: clean.replace(pattern, '/1000x1000bb.jpg'),
    url600: clean.replace(pattern, '/600x600bb.jpg'),
  };
}

/**
 * Normalizes any known music-first square CDN URL to its highest safe resolution,
 * returning both primary URL and ordered fallback chain.
 */
export function normalizeMusicArtworkUrl(rawUrl?: string | null): {
  primaryUrl: string;
  fallbackUrls: string[];
  isMusicSquare: boolean;
  source: ResolvedArtworkSource;
} | null {
  const clean = sanitizeImageUrl(rawUrl);
  if (!clean) return null;

  if (/ytimg\.com|img\.youtube\.com/i.test(clean)) {
    return {
      primaryUrl: clean,
      fallbackUrls: [],
      isMusicSquare: false,
      source: 'youtube-fallback',
    };
  }

  if (/googleusercontent\.com/i.test(clean)) {
    const { upgradedUrl, fallbackUrl } = upgradeGoogleUserContentUrl(clean);
    return {
      primaryUrl: upgradedUrl,
      fallbackUrls: fallbackUrl ? [fallbackUrl] : [],
      isMusicSquare: true,
      source: fallbackUrl ? 'googleusercontent-upgraded' : 'original-square',
    };
  }

  const itunes = upgradeItunesArtworkUrl(clean);
  if (itunes) {
    return {
      primaryUrl: itunes.url1000,
      fallbackUrls: [itunes.url600, clean].filter((u, i, a) => u !== itunes.url1000 && a.indexOf(u) === i),
      isMusicSquare: true,
      source: 'itunes-1000',
    };
  }

  if (/dzcdn\.net/i.test(clean)) {
    const up = clean.replace(
      /\/\d+x\d+-\d+-\d+-\d+-\d+\.(jpg|jpeg|png|webp)(\?.*)?$/i,
      '/1000x1000-000000-80-0-0.jpg'
    );
    return {
      primaryUrl: up,
      fallbackUrls: up !== clean ? [clean] : [],
      isMusicSquare: true,
      source: 'original-square',
    };
  }

  if (/scdn\.co/i.test(clean)) {
    const up = clean
      .replace(/ab67616d00004851/i, 'ab67616d0000b273')
      .replace(/ab67616d00001e02/i, 'ab67616d0000b273');
    return {
      primaryUrl: up,
      fallbackUrls: up !== clean ? [clean] : [],
      isMusicSquare: true,
      source: 'original-square',
    };
  }

  if (/saavncdn\.com/i.test(clean)) {
    const up = clean.replace(/-(?:50x50|150x150)\.(jpg|jpeg|png|webp)$/i, '-500x500.$1');
    return {
      primaryUrl: up,
      fallbackUrls: up !== clean ? [clean] : [],
      isMusicSquare: true,
      source: 'original-square',
    };
  }

  return {
    primaryUrl: clean,
    fallbackUrls: [],
    isMusicSquare: true,
    source: 'original-square',
  };
}

export function buildCanonicalKeyForInput(
  track: Partial<Track> | null | undefined
): string {
  if (!track) return '';
  const canonical = getCanonicalTrackKey(track as Track);
  if (canonical) return canonical;
  const parsed = parseTrackEntities(track as Track);
  const t = normalizeMatchTokens(parsed.cleanTitle || track.title).join('-');
  const a = normalizeMatchTokens(parsed.primaryArtist || track.artist).join('-');
  if (!t && !a) return '';
  return `meta:${a}:${t}`;
}

/**
 * Synchronous 0ms cache lookup keyed strictly by canonical `trackKey`.
 */
export function getCachedResolvedArtwork(
  track: Partial<Track> | null | undefined
): ResolvedArtworkResult | null {
  const trackKey = buildCanonicalKeyForInput(track);
  if (!trackKey) return null;
  const rec = readValidRecord(trackKey);
  if (!rec) return null;
  return {
    trackKey: rec.trackKey,
    url: rec.url,
    fallbackUrls: rec.fallbackUrls || [],
    isSquare: rec.isSquare,
    source: rec.source === 'miss' ? 'miss' : 'cache',
    matchedTitle: rec.matchedTitle,
    matchedArtist: rec.matchedArtist,
    score: rec.score,
  };
}

interface ItunesSearchResultItem {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  artworkUrl60?: string;
  kind?: string;
}

async function queryItunesFallback(params: {
  title: string;
  artist: string;
  durationSec?: number;
  signal?: AbortSignal;
}): Promise<{
  url1000: string;
  url600: string;
  matchedTitle: string;
  matchedArtist: string;
  score: number;
} | null> {
  const { queryTitle, queryArtist, wantsRemix, wantsLive, wantsAcoustic, wantsLofi } =
    cleanLookupQuery(params.title, params.artist);
  const term = `${queryTitle} ${queryArtist}`.trim();
  if (!term) return null;

  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  if (params.signal) {
    if (params.signal.aborted) return null;
    params.signal.addEventListener('abort', onParentAbort, { once: true });
  }
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=15`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;

    const json = (await res.json()) as { results?: ItunesSearchResultItem[] };
    const items = Array.isArray(json.results) ? json.results : [];
    if (items.length === 0) return null;

    let best: {
      url1000: string;
      url600: string;
      matchedTitle: string;
      matchedArtist: string;
      score: number;
    } | null = null;

    for (const item of items) {
      const upgraded = upgradeItunesArtworkUrl(item.artworkUrl100 || item.artworkUrl60);
      if (!upgraded) continue;

      const candTitle = item.trackName || '';
      const candArtist = item.artistName || '';
      const candCollection = item.collectionName || '';
      if (!candTitle) continue;

      // Reject generic chart/banner/compilation covers
      if (isCompilationOrBannerRelease(candCollection, candArtist, queryTitle)) {
        continue;
      }

      const titleScore = computeOverlapScore(queryTitle, candTitle);
      const artistScore = queryArtist ? computeOverlapScore(queryArtist, candArtist) : 0.65;

      // Strict floor: prevent mismatched songs & covers
      if (titleScore < 0.56) continue;
      if (queryArtist && artistScore < 0.38) continue;

      // Reject unrelated remix/live/acoustic/lofi covers unless requested
      const lowerCand = `${candTitle} ${candCollection}`.toLowerCase();
      let variantPenalty = 0;
      if (!wantsRemix && /\b(remix|mashup|dj mix|flip)\b/i.test(lowerCand)) variantPenalty += 0.35;
      if (!wantsLive && /\b(live at|live from|\blive\b)\b/i.test(lowerCand)) variantPenalty += 0.25;
      if (!wantsAcoustic && /\bacoustic\b/i.test(lowerCand)) variantPenalty += 0.16;
      if (!wantsLofi && /\b(lofi|lo-fi|slowed|reverb|8d|karaoke|instrumental|tribute)\b/i.test(lowerCand)) {
        variantPenalty += 0.4;
      }

      // Duration proximity guard (±8s bonus, >25s penalty when both durations exist)
      let durationAdj = 0;
      if (
        typeof params.durationSec === 'number' &&
        params.durationSec >= 40 &&
        typeof item.trackTimeMillis === 'number' &&
        item.trackTimeMillis > 0
      ) {
        const candSec = item.trackTimeMillis / 1000;
        const diff = Math.abs(candSec - params.durationSec);
        if (diff <= 8) {
          durationAdj = 0.16;
        } else if (diff <= 15) {
          durationAdj = 0.04;
        } else if (diff >= 30) {
          durationAdj = -0.28;
        } else {
          durationAdj = -0.12;
        }
      }

      // Slight preference for official singles/EPs over unrelated movie compilations
      const singleBonus = /\s-\s*(single|ep)$/i.test(candCollection) ? 0.06 : 0;

      const totalScore =
        titleScore * 0.56 + artistScore * 0.44 + durationAdj + singleBonus - variantPenalty;

      // Confidence threshold: keep existing artwork rather than picking a wrong cover
      if (totalScore < 0.62) continue;

      if (!best || totalScore > best.score) {
        best = {
          url1000: upgraded.url1000,
          url600: upgraded.url600,
          matchedTitle: candTitle,
          matchedArtist: candArtist,
          score: totalScore,
        };
      }
    }

    return best;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    if (params.signal) {
      params.signal.removeEventListener('abort', onParentAbort);
    }
  }
}

/**
 * Primary BitChord-inspired artwork resolver.
 * - Normalizes & upgrades square music-first artwork (googleusercontent =w1000-h1000, mzstatic 1000x1000bb, etc.)
 * - Detects missing/low-res/16:9 ytimg.com video thumbnails and falls back to public iTunes Search API
 * - Strictly keyed by canonical `trackKey`, deduplicates in-flight calls, respects requestSeq/AbortSignal
 * - Persists hits (7d) & misses (24h) in IndexedDB + compact localStorage mirror
 */
export async function resolveTrackArtwork(
  track: Partial<Track> | null | undefined,
  options: ResolveTrackArtworkOptions = {}
): Promise<ResolvedArtworkResult> {
  const trackKey = buildCanonicalKeyForInput(track);
  const rawThumb = sanitizeImageUrl(track?.thumbnailUrl);
  const cleanYtId =
    extractCleanYouTubeId(track?.youtubeId) || extractCleanYouTubeId(rawThumb);
  const ytFallbackUrl = cleanYtId ? `https://i.ytimg.com/vi/${cleanYtId}/hqdefault.jpg` : null;

  const isStale = () => {
    if (options.signal?.aborted) return true;
    if (
      typeof options.requestSeq === 'number' &&
      typeof options.getCurrentSeq === 'function' &&
      options.requestSeq !== options.getCurrentSeq()
    ) {
      return true;
    }
    return false;
  };

  if (!track || !trackKey) {
    return {
      trackKey: trackKey || '',
      url: ytFallbackUrl || rawThumb,
      fallbackUrls: [],
      isSquare: false,
      source: 'miss',
    };
  }

  // 1. Check track's own square music-first artwork (unless caller flagged non-square aspect)
  const normalizedExisting = normalizeMusicArtworkUrl(rawThumb);
  if (
    !options.forceRefresh &&
    !options.forceFallbackDueToAspect &&
    normalizedExisting &&
    normalizedExisting.isMusicSquare &&
    !isLowResOrVideoThumbnailUrl(rawThumb)
  ) {
    return {
      trackKey,
      url: normalizedExisting.primaryUrl,
      fallbackUrls: normalizedExisting.fallbackUrls,
      isSquare: true,
      source: normalizedExisting.source,
    };
  }

  // 2. Check IndexedDB / memory cache keyed by canonical trackKey
  if (!options.forceRefresh) {
    const cached = readValidRecord(trackKey);
    if (cached) {
      if (cached.url) {
        return {
          trackKey,
          url: cached.url,
          fallbackUrls: cached.fallbackUrls || [],
          isSquare: cached.isSquare,
          source: 'cache',
          matchedTitle: cached.matchedTitle,
          matchedArtist: cached.matchedArtist,
          score: cached.score,
        };
      }
      // Cached negative miss (24h TTL) -> keep existing artwork without hitting network
      return {
        trackKey,
        url: normalizedExisting?.primaryUrl || rawThumb || ytFallbackUrl,
        fallbackUrls: normalizedExisting?.fallbackUrls || [],
        isSquare: false,
        source: 'miss',
      };
    }
  }

  // 3. Deduplicate in-flight requests per canonical trackKey
  const existingFlight = inFlightByKey.get(trackKey);
  if (existingFlight && !options.forceRefresh) {
    const res = await existingFlight;
    return res;
  }

  const parsed = parseTrackEntities(track as Track);
  const lookupTitle = (options.resolvedTitle || parsed.cleanTitle || track.title || '').trim();
  const lookupArtist = (options.resolvedArtist || parsed.primaryArtist || track.artist || '').trim();
  const lookupDuration =
    typeof options.resolvedDurationSec === 'number' && options.resolvedDurationSec > 0
      ? options.resolvedDurationSec
      : typeof track.durationSeconds === 'number' && track.durationSeconds > 0
        ? track.durationSeconds
        : undefined;

  if (!lookupTitle) {
    return {
      trackKey,
      url: normalizedExisting?.primaryUrl || rawThumb || ytFallbackUrl,
      fallbackUrls: normalizedExisting?.fallbackUrls || [],
      isSquare: Boolean(normalizedExisting?.isMusicSquare),
      source: 'youtube-fallback',
    };
  }

  const flight = runWithConcurrencyCap(async (): Promise<ResolvedArtworkResult> => {
    try {
      if (isStale()) {
        return {
          trackKey,
          url: normalizedExisting?.primaryUrl || rawThumb || ytFallbackUrl,
          fallbackUrls: normalizedExisting?.fallbackUrls || [],
          isSquare: false,
          source: 'miss',
        };
      }

      const itunesHit = await queryItunesFallback({
        title: lookupTitle,
        artist: lookupArtist,
        durationSec: lookupDuration,
        signal: options.signal,
      });

      if (itunesHit) {
        const fallbackChain = [
          itunesHit.url600,
          normalizedExisting?.primaryUrl,
          rawThumb,
          ytFallbackUrl,
        ].filter((u, i, arr): u is string => Boolean(u) && u !== itunesHit.url1000 && arr.indexOf(u) === i);

        const now = Date.now();
        persistRecord({
          trackKey,
          url: itunesHit.url1000,
          fallbackUrls: fallbackChain,
          isSquare: true,
          source: 'itunes-1000',
          matchedTitle: itunesHit.matchedTitle,
          matchedArtist: itunesHit.matchedArtist,
          score: itunesHit.score,
          updatedAt: now,
          expiresAt: now + HIT_TTL_MS,
        });
        notifySubscribers(trackKey);

        return {
          trackKey,
          url: itunesHit.url1000,
          fallbackUrls: fallbackChain,
          isSquare: true,
          source: 'itunes-1000',
          matchedTitle: itunesHit.matchedTitle,
          matchedArtist: itunesHit.matchedArtist,
          score: itunesHit.score,
        };
      }

      // If no confident iTunes match, keep existing artwork (upgraded googleusercontent if available)
      // and cache a 24h miss so we don't thrash the public API.
      if (!isStale()) {
        const now = Date.now();
        persistRecord({
          trackKey,
          url: null,
          fallbackUrls: [],
          isSquare: false,
          source: 'miss',
          updatedAt: now,
          expiresAt: now + MISS_TTL_MS,
        });
      }

      return {
        trackKey,
        url: normalizedExisting?.primaryUrl || rawThumb || ytFallbackUrl,
        fallbackUrls: normalizedExisting?.fallbackUrls || [],
        isSquare: Boolean(normalizedExisting?.isMusicSquare && !options.forceFallbackDueToAspect),
        source: normalizedExisting?.isMusicSquare ? normalizedExisting.source : 'youtube-fallback',
      };
    } catch {
      return {
        trackKey,
        url: normalizedExisting?.primaryUrl || rawThumb || ytFallbackUrl,
        fallbackUrls: normalizedExisting?.fallbackUrls || [],
        isSquare: false,
        source: 'youtube-fallback',
      };
    } finally {
      inFlightByKey.delete(trackKey);
    }
  });

  inFlightByKey.set(trackKey, flight);
  return flight;
}

/**
 * Track-Audio Cover Guard:
 * When playback resolves to a fallback/alternate stream with a different title/artist,
 * verify whether any cached cover still matches — and if not, re-resolve using the
 * resolved stream metadata under the canonical `trackKey` so mismatched art never sticks.
 */
export async function verifyArtworkForResolvedTrack(
  track: Track,
  resolvedMeta: {
    title?: string;
    artist?: string;
    durationSeconds?: number;
  },
  options?: {
    requestSeq?: number;
    getCurrentSeq?: () => number;
    signal?: AbortSignal;
  }
): Promise<ResolvedArtworkResult> {
  const trackKey = getCanonicalTrackKey(track);
  const cached = trackKey ? readValidRecord(trackKey) : null;
  const resolvedTitle = (resolvedMeta.title || '').trim();
  const resolvedArtist = (resolvedMeta.artist || '').trim();

  if (cached && cached.url && resolvedTitle) {
    const titleMatch = computeOverlapScore(resolvedTitle, cached.matchedTitle || track.title);
    const artistMatch = resolvedArtist
      ? computeOverlapScore(resolvedArtist, cached.matchedArtist || track.artist)
      : 1;
    if (titleMatch >= 0.56 && artistMatch >= 0.35) {
      return {
        trackKey,
        url: cached.url,
        fallbackUrls: cached.fallbackUrls || [],
        isSquare: cached.isSquare,
        source: 'cache',
        matchedTitle: cached.matchedTitle,
        matchedArtist: cached.matchedArtist,
        score: cached.score,
      };
    }
  }

  return resolveTrackArtwork(track, {
    forceRefresh: true,
    resolvedTitle: resolvedTitle || undefined,
    resolvedArtist: resolvedArtist || undefined,
    resolvedDurationSec: resolvedMeta.durationSeconds,
    requestSeq: options?.requestSeq,
    getCurrentSeq: options?.getCurrentSeq,
    signal: options?.signal,
  });
}
