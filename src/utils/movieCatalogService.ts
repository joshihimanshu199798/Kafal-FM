/**
 * Kafal FM — Local Movie Library Store & Cache Cleaner
 *
 * - External movie/TV metadata APIs have been removed so zero remote movie poster
 *   or metadata requests fire on load.
 * - Automatically purges obsolete cached catalog records and strips legacy poster URLs
 *   from localStorage/IndexedDB without touching personal local videos (kafal_local_media_v1),
 *   music libraries, Spotify imports, LRCLIB caches, or YouTube Music fallback caches.
 * - Persists Watchlist, Queue, Watch History, Completed Movies, Continue Watching,
 *   Favourite Genres, Preferred Languages, and Recent Searches.
 */

import type {
  MovieCatalogItem,
  MovieDiscoverResponse,
  MovieDiscoverShelf,
  MovieLicenseInfo,
  MovieSearchFilters,
  MovieSearchResponse,
  MovieUserPreferences,
  MovieWatchHistoryEntry,
  MovieWatchProgressEntry,
  MovieWatchlistEntry,
  MovieQueueEntry,
} from '../types/movie';
import { isBlockedLegacyMovieUrl } from './artworkFallback';

export const MOVIES_DB_NAME = 'kafal_movies_cache_v1';
export const MOVIES_DB_VERSION = 2;

export const STORES = {
  discover: 'discover_cache',
  search: 'search_cache',
  details: 'movie_details',
  watchlist: 'watchlist',
  progress: 'watch_progress',
  downloadsMeta: 'downloads_meta',
  downloadBlobs: 'download_blobs',
  history: 'watch_history',
  queue: 'watch_queue',
  prefs: 'user_prefs',
} as const;

const OBSOLETE_PURGE_FLAG = 'kafal_movies_purged_removed_catalog_v2';
const PROTECTED_LOCAL_STORAGE_KEYS = new Set([
  'kafal_local_media_v1',
  'kafal_yt_fallback_cache_v1',
  OBSOLETE_PURGE_FLAG,
]);

let dbPromise: Promise<IDBDatabase> | null = null;
let purgeDone = false;

export function openMoviesDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(MOVIES_DB_NAME, MOVIES_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.discover)) {
        db.createObjectStore(STORES.discover, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.search)) {
        db.createObjectStore(STORES.search, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.details)) {
        db.createObjectStore(STORES.details, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.watchlist)) {
        db.createObjectStore(STORES.watchlist, { keyPath: 'movieId' });
      }
      if (!db.objectStoreNames.contains(STORES.progress)) {
        db.createObjectStore(STORES.progress, { keyPath: 'movieId' });
      }
      if (!db.objectStoreNames.contains(STORES.downloadsMeta)) {
        db.createObjectStore(STORES.downloadsMeta, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.downloadBlobs)) {
        db.createObjectStore(STORES.downloadBlobs, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.history)) {
        db.createObjectStore(STORES.history, { keyPath: 'movieId' });
      }
      if (!db.objectStoreNames.contains(STORES.queue)) {
        db.createObjectStore(STORES.queue, { keyPath: 'movieId' });
      }
      if (!db.objectStoreNames.contains(STORES.prefs)) {
        db.createObjectStore(STORES.prefs, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Failed to open movie database'));
    };
  });
  return dbPromise;
}

export async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openMoviesDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function idbPut<T>(storeName: string, value: T): Promise<void> {
  try {
    const db = await openMoviesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('IndexedDB write failed'));
    });
  } catch (err) {
    if (storeName === STORES.downloadBlobs || storeName === STORES.downloadsMeta) {
      throw err;
    }
  }
}

export async function idbDelete(storeName: string, key: string): Promise<void> {
  try {
    const db = await openMoviesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function idbClearStore(storeName: string): Promise<void> {
  try {
    const db = await openMoviesDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).clear();
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openMoviesDb();
    return await new Promise<T[]>((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

function sanitizeMovieSnapshot(movie: MovieCatalogItem): MovieCatalogItem {
  const cleanPoster = isBlockedLegacyMovieUrl(movie.posterUrl) ? undefined : movie.posterUrl;
  const cleanBackdrop = isBlockedLegacyMovieUrl(movie.backdropUrl) ? undefined : movie.backdropUrl;
  const cleanCast = Array.isArray(movie.castDetails)
    ? movie.castDetails.map((c) =>
        isBlockedLegacyMovieUrl(c.profileUrl) ? { ...c, profileUrl: undefined } : c
      )
    : movie.castDetails;
  const cleanWatchProviders = Array.isArray(movie.watchProviders)
    ? movie.watchProviders.map((p) =>
        isBlockedLegacyMovieUrl(p.logoUrl) ? { ...p, logoUrl: undefined } : p
      )
    : movie.watchProviders;

  if (
    cleanPoster === movie.posterUrl &&
    cleanBackdrop === movie.backdropUrl &&
    cleanCast === movie.castDetails &&
    cleanWatchProviders === movie.watchProviders
  ) {
    return movie;
  }

  return {
    ...movie,
    posterUrl: cleanPoster,
    backdropUrl: cleanBackdrop,
    castDetails: cleanCast,
    watchProviders: cleanWatchProviders,
  };
}

/**
 * Clears obsolete catalog caches and strips legacy removed movie-database URLs
 * from localStorage and saved movie library records once.
 * Strictly preserves user watchlist entries, watch history, queue, downloads,
 * local videos (kafal_local_media_v1), music libraries, Spotify imports, and lyrics.
 */
export async function purgeObsoleteArchiveCaches(): Promise<void> {
  if (purgeDone) return;
  purgeDone = true;
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(OBSOLETE_PURGE_FLAG) === '1') {
      return;
    }

    // Remove any cached localStorage entries containing legacy removed movie poster URLs
    if (typeof localStorage !== 'undefined') {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || PROTECTED_LOCAL_STORAGE_KEYS.has(key)) continue;
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes('tmdb') || lowerKey.includes('themoviedb')) {
          keysToRemove.push(key);
          continue;
        }
        const val = localStorage.getItem(key);
        if (val && isBlockedLegacyMovieUrl(val)) {
          keysToRemove.push(key);
        }
      }
      for (const k of keysToRemove) {
        localStorage.removeItem(k);
      }
    }

    // Clear obsolete discovery/search/details IndexedDB stores
    await Promise.all([
      idbClearStore(STORES.discover),
      idbClearStore(STORES.search),
      idbClearStore(STORES.details),
    ]);

    // Strip any legacy blocked poster URLs stored inside saved user library records
    const [wlRows, qRows, histRows, progRows] = await Promise.all([
      idbGetAll<MovieWatchlistEntry>(STORES.watchlist),
      idbGetAll<MovieQueueEntry>(STORES.queue),
      idbGetAll<MovieWatchHistoryEntry>(STORES.history),
      idbGetAll<MovieWatchProgressEntry>(STORES.progress),
    ]);

    for (const row of wlRows) {
      const cleaned = sanitizeMovieSnapshot(row.movie);
      if (cleaned !== row.movie) {
        await idbPut<MovieWatchlistEntry>(STORES.watchlist, { ...row, movie: cleaned });
      }
    }
    for (const row of qRows) {
      const cleaned = sanitizeMovieSnapshot(row.movie);
      if (cleaned !== row.movie) {
        await idbPut<MovieQueueEntry>(STORES.queue, { ...row, movie: cleaned });
      }
    }
    for (const row of histRows) {
      const cleanedSnap = sanitizeMovieSnapshot(row.movieSnapshot);
      const cleanPoster = isBlockedLegacyMovieUrl(row.posterUrl) ? undefined : row.posterUrl;
      if (cleanedSnap !== row.movieSnapshot || cleanPoster !== row.posterUrl) {
        await idbPut<MovieWatchHistoryEntry>(STORES.history, {
          ...row,
          posterUrl: cleanPoster,
          movieSnapshot: cleanedSnap,
        });
      }
    }
    for (const row of progRows) {
      const cleanedSnap = row.movieSnapshot ? sanitizeMovieSnapshot(row.movieSnapshot) : undefined;
      const cleanPoster = isBlockedLegacyMovieUrl(row.posterUrl) ? undefined : row.posterUrl;
      if (cleanedSnap !== row.movieSnapshot || cleanPoster !== row.posterUrl) {
        await idbPut<MovieWatchProgressEntry>(STORES.progress, {
          ...row,
          posterUrl: cleanPoster,
          movieSnapshot: cleanedSnap,
        });
      }
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(OBSOLETE_PURGE_FLAG, '1');
    }
  } catch {
    // ignore
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void purgeObsoleteArchiveCaches();
  }, 0);
}

/** Clears ONLY metadata/search caches — never touches user-owned local files or saved library. */
export async function clearMovieCatalogCache(): Promise<void> {
  await Promise.all([
    idbClearStore(STORES.discover),
    idbClearStore(STORES.search),
    idbClearStore(STORES.details),
  ]);
}

// =========================================================================
// External Movie Catalog (Disabled — Zero Network Requests)
// =========================================================================

export interface MoviesApiStatus {
  configured: boolean;
  provider: string;
  region: string;
  attribution: string;
  note?: string;
}

const DISABLED_CATALOG_MESSAGE =
  'External movie and series catalog metadata is disabled in Kafal FM. Music, Music Videos, My Videos, offline downloads, and your saved library remain fully available.';

export async function fetchMoviesStatus(): Promise<MoviesApiStatus> {
  return {
    configured: false,
    provider: 'Local Library Only',
    region: 'Local',
    attribution: 'Kafal FM Local Video Library',
    note: DISABLED_CATALOG_MESSAGE,
  };
}

export async function fetchMovieGenres(): Promise<Array<{ id: number; name: string }>> {
  return [];
}

export type DiscoverApiPayload = MovieDiscoverResponse & {
  fromCache?: boolean;
  offlineFallback?: boolean;
};

export async function fetchDiscoverShelves(
  _forceRefresh = false
): Promise<DiscoverApiPayload> {
  await purgeObsoleteArchiveCaches();
  return {
    configured: false,
    region: 'Local',
    attribution: 'Kafal FM Local Video Library',
    featured: [],
    shelves: [],
    sourcesQueried: [],
    fetchedAt: Date.now(),
    fromCache: false,
    message: DISABLED_CATALOG_MESSAGE,
  };
}

export async function searchMovies(
  _filters: MovieSearchFilters,
  _forceRefresh = false
): Promise<MovieSearchResponse> {
  await purgeObsoleteArchiveCaches();
  return {
    configured: false,
    items: [],
    totalEstimate: 0,
    page: 1,
    totalPages: 0,
    sourcesQueried: [],
    message: DISABLED_CATALOG_MESSAGE,
  };
}

export async function hydrateMovieDetails(
  movie: MovieCatalogItem,
  _targetProviderId?: string,
  _forceRefresh = false
): Promise<MovieCatalogItem> {
  return sanitizeMovieSnapshot(movie);
}

// =========================================================================
// Watchlist, Queue, History, Completed, Progress & User Preferences
// =========================================================================

export async function loadWatchlist(): Promise<MovieWatchlistEntry[]> {
  const rows = await idbGetAll<MovieWatchlistEntry>(STORES.watchlist);
  return rows
    .map((r) => ({ ...r, movie: sanitizeMovieSnapshot(r.movie) }))
    .sort((a, b) => b.addedAt - a.addedAt);
}

export async function toggleWatchlist(movie: MovieCatalogItem): Promise<boolean> {
  const existing = await idbGet<MovieWatchlistEntry>(STORES.watchlist, movie.id);
  if (existing) {
    await idbDelete(STORES.watchlist, movie.id);
    return false;
  }
  await idbPut<MovieWatchlistEntry>(STORES.watchlist, {
    movieId: movie.id,
    addedAt: Date.now(),
    movie,
  });
  return true;
}

export async function removeFromWatchlist(movieId: string): Promise<void> {
  await idbDelete(STORES.watchlist, movieId);
}

export async function loadWatchQueue(): Promise<MovieQueueEntry[]> {
  const rows = await idbGetAll<MovieQueueEntry>(STORES.queue);
  return rows
    .map((r) => ({ ...r, movie: sanitizeMovieSnapshot(r.movie) }))
    .sort((a, b) => a.addedAt - b.addedAt);
}

export async function toggleWatchQueue(movie: MovieCatalogItem): Promise<boolean> {
  const existing = await idbGet<MovieQueueEntry>(STORES.queue, movie.id);
  if (existing) {
    await idbDelete(STORES.queue, movie.id);
    return false;
  }
  await idbPut<MovieQueueEntry>(STORES.queue, {
    movieId: movie.id,
    addedAt: Date.now(),
    movie,
  });
  return true;
}

export async function loadWatchHistory(): Promise<MovieWatchHistoryEntry[]> {
  const rows = await idbGetAll<MovieWatchHistoryEntry>(STORES.history);
  return rows
    .map((r) => ({
      ...r,
      posterUrl: isBlockedLegacyMovieUrl(r.posterUrl) ? undefined : r.posterUrl,
      movieSnapshot: sanitizeMovieSnapshot(r.movieSnapshot),
    }))
    .sort((a, b) => b.watchedAt - a.watchedAt);
}

export async function markMovieWatched(
  movie: MovieCatalogItem,
  completed = true
): Promise<void> {
  await idbPut<MovieWatchHistoryEntry>(STORES.history, {
    movieId: movie.id,
    title: movie.title,
    posterUrl: movie.posterUrl,
    year: movie.year,
    language: movie.language,
    completed,
    watchedAt: Date.now(),
    movieSnapshot: movie,
  });
}

export async function removeWatchHistoryItem(movieId: string): Promise<void> {
  await idbDelete(STORES.history, movieId);
}

export async function clearWatchHistory(): Promise<void> {
  await idbClearStore(STORES.history);
}

export async function loadWatchProgressList(): Promise<MovieWatchProgressEntry[]> {
  const rows = await idbGetAll<MovieWatchProgressEntry>(STORES.progress);
  return rows
    .filter((entry) => entry.positionSec > 5 && entry.percent < 97)
    .map((r) => ({
      ...r,
      posterUrl: isBlockedLegacyMovieUrl(r.posterUrl) ? undefined : r.posterUrl,
      movieSnapshot: r.movieSnapshot ? sanitizeMovieSnapshot(r.movieSnapshot) : undefined,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveWatchProgress(entry: MovieWatchProgressEntry): Promise<void> {
  await idbPut<MovieWatchProgressEntry>(STORES.progress, entry);
  if (entry.movieSnapshot && entry.percent >= 92) {
    await markMovieWatched(entry.movieSnapshot, true);
  }
}

export async function removeWatchProgress(movieId: string): Promise<void> {
  await idbDelete(STORES.progress, movieId);
}

const DEFAULT_PREFS: MovieUserPreferences = {
  personalizationEnabled: true,
  preferredLanguages: ['hi', 'en', 'pa', 'ta', 'te'],
  favoriteGenres: [],
  recentSearches: [],
};

interface PrefsRecord extends MovieUserPreferences {
  key: string;
}

export async function loadMovieUserPrefs(): Promise<MovieUserPreferences> {
  const rec = await idbGet<PrefsRecord>(STORES.prefs, 'default');
  if (!rec) return { ...DEFAULT_PREFS };
  return {
    personalizationEnabled:
      typeof rec.personalizationEnabled === 'boolean' ? rec.personalizationEnabled : true,
    preferredLanguages: Array.isArray(rec.preferredLanguages)
      ? rec.preferredLanguages
      : DEFAULT_PREFS.preferredLanguages,
    favoriteGenres: Array.isArray(rec.favoriteGenres) ? rec.favoriteGenres : [],
    recentSearches: Array.isArray(rec.recentSearches) ? rec.recentSearches : [],
  };
}

export async function saveMovieUserPrefs(
  prefs: MovieUserPreferences
): Promise<void> {
  await idbPut<PrefsRecord>(STORES.prefs, {
    key: 'default',
    ...prefs,
  });
}

export async function recordRecentMovieSearch(term: string): Promise<string[]> {
  const clean = term.trim();
  if (clean.length < 2) return (await loadMovieUserPrefs()).recentSearches;
  const prefs = await loadMovieUserPrefs();
  const next = [clean, ...prefs.recentSearches.filter((s) => s.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
  await saveMovieUserPrefs({ ...prefs, recentSearches: next });
  return next;
}

/**
 * Builds personalized recommendation shelves STRICTLY from real catalog movies
 * + user watch history, watchlist, preferred languages, and favourite genres.
 * Zero fabricated ratings or popularity.
 */
export function buildPersonalizedShelves(params: {
  catalog: MovieCatalogItem[];
  watchlist: MovieWatchlistEntry[];
  history: MovieWatchHistoryEntry[];
  prefs: MovieUserPreferences;
}): MovieDiscoverShelf[] {
  const { catalog, watchlist, history, prefs } = params;
  if (!prefs.personalizationEnabled || catalog.length === 0) return [];

  const shelves: MovieDiscoverShelf[] = [];
  const used = new Set<string>();

  const claim = (list: MovieCatalogItem[], max = 12): MovieCatalogItem[] => {
    const out: MovieCatalogItem[] = [];
    for (const m of list) {
      if (used.has(m.id)) continue;
      used.add(m.id);
      out.push(m);
      if (out.length >= max) break;
    }
    return out;
  };

  // Seed genres & languages from user preferences + history + watchlist
  const favGenres = new Set(prefs.favoriteGenres.map((g) => g.toLowerCase()));
  const seedItems = [...history.map((h) => h.movieSnapshot), ...watchlist.map((w) => w.movie)];
  for (const s of seedItems) {
    s.genres.forEach((g) => favGenres.add(g.toLowerCase()));
  }
  const prefLangs = new Set(prefs.preferredLanguages.map((l) => l.toLowerCase()));

  // 1. Recommended For You (scored by favourite genres + preferred languages + real popularity)
  if (favGenres.size > 0 || prefLangs.size > 0) {
    const watchedIds = new Set(history.map((h) => h.movieId));
    const scored = catalog
      .filter((m) => !watchedIds.has(m.id))
      .map((m) => {
        const gMatches = m.genres.filter((g) => favGenres.has(g.toLowerCase())).length;
        const lMatch = m.languageCode && prefLangs.has(m.languageCode.toLowerCase()) ? 2 : 0;
        return { m, score: gMatches * 3 + lMatch };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.m.popularityScore - a.m.popularityScore)
      .map((x) => x.m);
    const rec = claim(scored, 12);
    if (rec.length > 0) {
      shelves.push({
        id: 'recommended-for-you',
        title: 'Recommended For You',
        subtitle: 'Based on your genres, languages & watch history',
        items: rec,
      });
    }
  }

  // 2. Because You Watched...
  const lastWatched = history[0]?.movieSnapshot;
  if (lastWatched) {
    const lwGenres = new Set(lastWatched.genres.map((g) => g.toLowerCase()));
    const matches = catalog.filter(
      (m) =>
        m.id !== lastWatched.id &&
        (m.languageCode === lastWatched.languageCode ||
          m.genres.some((g) => lwGenres.has(g.toLowerCase())))
    );
    const picked = claim(matches, 12);
    if (picked.length > 0) {
      shelves.push({
        id: 'because-you-watched',
        title: `Because You Watched ${lastWatched.title}`,
        subtitle: 'More titles matching its language and genre',
        items: picked,
      });
    }
  }

  // 3. Popular In Your Languages
  if (prefLangs.size > 0) {
    const inLangs = catalog
      .filter((m) => m.languageCode && prefLangs.has(m.languageCode.toLowerCase()))
      .sort((a, b) => b.popularityScore - a.popularityScore);
    const picked = claim(inLangs, 12);
    if (picked.length > 0) {
      shelves.push({
        id: 'popular-in-languages',
        title: 'Popular In Your Languages',
        subtitle: 'Picked for your preferred languages',
        items: picked,
      });
    }
  }

  return shelves;
}

// =========================================================================
// License Validation & Format Helpers
// =========================================================================

export interface DownloadLicenseValidation {
  allowed: boolean;
  reason?: string;
}

export function validateDownloadLicense(
  license: MovieLicenseInfo
): DownloadLicenseValidation {
  if (!license) {
    return {
      allowed: false,
      reason: 'License information is missing. Offline download is disabled.',
    };
  }
  if (!license.verified) {
    return {
      allowed: false,
      reason:
        license.downloadRestrictionReason ||
        'License status could not be verified. Offline download is disabled.',
    };
  }
  if (license.type === 'licensed-provider' || license.type === 'official-free-stream') {
    return {
      allowed: false,
      reason:
        license.downloadRestrictionReason ||
        'Use the official provider app for DRM-protected offline downloads.',
    };
  }
  if (license.type === 'unknown' || !license.downloadAllowed) {
    return {
      allowed: false,
      reason:
        license.downloadRestrictionReason ||
        'This source does not grant offline download rights.',
    };
  }
  return { allowed: true };
}

export function getLicenseShortLabel(license: MovieLicenseInfo): string {
  switch (license.type) {
    case 'public-domain':
      return 'Public Domain';
    case 'cc0':
      return 'CC0';
    case 'creative-commons':
      return license.label || 'Creative Commons';
    case 'open-licensed':
      return license.label || 'Open License';
    case 'user-owned':
      return 'Your File';
    case 'licensed-provider':
      return license.label || 'Licensed Provider';
    case 'official-free-stream':
      return 'Official Stream';
    default:
      return 'Unverified';
  }
}

export function getLicenseToneClass(license: MovieLicenseInfo): string {
  if (license.verified && license.downloadAllowed) return 'text-emerald-300';
  if (license.type === 'licensed-provider' || license.type === 'official-free-stream') {
    return 'text-purple-300';
  }
  return 'text-[var(--text-muted)]';
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let unit = 0;
  while (val >= 1024 && unit < units.length - 1) {
    val /= 1024;
    unit += 1;
  }
  return `${val >= 10 || unit === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[unit]}`;
}

export function formatRuntime(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 1) return `${Math.round(seconds)}s`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}
