/**
 * Kafal FM — IndexedDB Library & VideoId Cache Storage
 *
 * Moves large playlists, custom tracks, imported Spotify playlists, Spotify sync state,
 * and resolved YouTube videoId caches out of localStorage so large libraries never hit
 * quota limits or block the main UI thread.
 *
 * Small preferences, theme mode, language selection, and settings stay in localStorage.
 * Existing localStorage data is automatically migrated once on startup and then cleaned up.
 */

import type { Track } from '../data/tracks';

const LIBRARY_DB_NAME = 'kafal_fm_library_v1';
const LIBRARY_DB_VERSION = 1;

export const STORE_CUSTOM_PLAYLISTS = 'custom_playlists';
export const STORE_CUSTOM_TRACKS = 'custom_tracks';
export const STORE_IMPORTED_PLAYLISTS = 'imported_playlists';
export const STORE_YT_VIDEO_CACHE = 'yt_video_cache';
export const STORE_KV_META = 'kv_meta';

const LEGACY_CUSTOM_PLAYLISTS_KEY = 'kafal_fm_custom_playlists_v2';
const LEGACY_CUSTOM_TRACKS_KEY = 'kafal_fm_custom_tracks_v2';
const LEGACY_IMPORTED_PLAYLISTS_KEY = 'kafal_imported_playlists_v1';
const LEGACY_SPOTIFY_SYNC_KEY = 'kafal_spotify_sync_v1';
const LEGACY_YT_CACHE_KEY = 'kafal_yt_fallback_cache_v1';
const MIGRATION_FLAG_KEY = 'kafal_library_idb_migrated_v1';

export interface StoredYtVideoCacheEntry {
  cacheKey: string;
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

export interface StoredKvRecord<T = unknown> {
  key: string;
  value: T;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let migrationPromise: Promise<void> | null = null;

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

export function openLibraryDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(LIBRARY_DB_NAME, LIBRARY_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CUSTOM_PLAYLISTS)) {
          db.createObjectStore(STORE_CUSTOM_PLAYLISTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_TRACKS)) {
          db.createObjectStore(STORE_CUSTOM_TRACKS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_IMPORTED_PLAYLISTS)) {
          db.createObjectStore(STORE_IMPORTED_PLAYLISTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_YT_VIDEO_CACHE)) {
          db.createObjectStore(STORE_YT_VIDEO_CACHE, { keyPath: 'cacheKey' });
        }
        if (!db.objectStoreNames.contains(STORE_KV_META)) {
          db.createObjectStore(STORE_KV_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Strips ephemeral/expiring stream URLs so IndexedDB only stores lightweight metadata
 * (title, artist, thumbnail, cached videoId, etc.). Never caches raw stream URLs.
 */
export function sanitizeTrackMetadataForStorage(track: Track): Track {
  if (!track || typeof track !== 'object') return track;
  const rawAudio = typeof track.audioUrl === 'string' ? track.audioUrl.trim() : '';
  const rawPreview = typeof track.previewUrl === 'string' ? track.previewUrl.trim() : '';
  const isPreviewHost = (u: string) =>
    /audio-ssl\.itunes\.apple\.com|mzstatic\.com.*preview|p\.scdn\.co|cdns-preview-|deezer\.com.*preview|\/preview\.(?:mp3|m4a)/i.test(u);
  const keepAudio =
    Boolean(rawAudio) &&
    !rawAudio.startsWith('blob:') &&
    !isPreviewHost(rawAudio) &&
    track.audioSource === 'stream' &&
    !/saavn|aac\.saavncdn|googlevideo\.com|expires=|signature=|token=/i.test(rawAudio);
  const keepPreview =
    Boolean(rawPreview) &&
    !rawPreview.startsWith('blob:') &&
    !isPreviewHost(rawPreview) &&
    !/saavn|aac\.saavncdn|googlevideo\.com|expires=|signature=|token=/i.test(rawPreview);

  if (
    (keepAudio || !track.audioUrl) &&
    (keepPreview || !track.previewUrl)
  ) {
    return track;
  }

  return {
    ...track,
    audioUrl: keepAudio ? track.audioUrl : undefined,
    previewUrl: keepPreview ? track.previewUrl : undefined,
  };
}

export async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openLibraryDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | null> {
  const db = await openLibraryDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPutMany<T>(
  storeName: string,
  records: T[],
  options?: { clearFirst?: boolean; chunkSize?: number }
): Promise<boolean> {
  const db = await openLibraryDb();
  if (!db) return false;
  const chunkSize = Math.max(10, options?.chunkSize ?? 100);

  if (options?.clearFirst) {
    const cleared = await idbClearStore(storeName);
    if (!cleared) return false;
  }

  if (records.length === 0) return true;

  for (let i = 0; i < records.length; i += chunkSize) {
    const slice = records.slice(i, i + chunkSize);
    const ok = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        for (const rec of slice) {
          if (rec && typeof rec === 'object') {
            store.put(rec);
          }
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
    if (!ok) return false;
    // Yield between chunks on huge libraries so Android WebView stays responsive
    if (i + chunkSize < records.length) {
      await new Promise((r) => globalThis.setTimeout(r, 0));
    }
  }
  return true;
}

export async function idbDeleteKeys(
  storeName: string,
  keys: IDBValidKey[]
): Promise<boolean> {
  if (keys.length === 0) return true;
  const db = await openLibraryDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const k of keys) {
        store.delete(k);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbClearStore(storeName: string): Promise<boolean> {
  const db = await openLibraryDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function saveKvMeta<T>(key: string, value: T): Promise<boolean> {
  const record: StoredKvRecord<T> = {
    key,
    value,
    updatedAt: Date.now(),
  };
  return idbPutMany(STORE_KV_META, [record]);
}

export async function loadKvMeta<T>(key: string): Promise<T | null> {
  const rec = await idbGet<StoredKvRecord<T>>(STORE_KV_META, key);
  return rec ? rec.value : null;
}

function safeParseLocalJson<T>(key: string): T | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeRemoveLocalKey(key: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * One-time automatic migration of bulky playlist, custom track, imported playlist,
 * Spotify sync, and YouTube videoId cache records from localStorage into IndexedDB.
 * Removes migrated bulky keys from localStorage only after IndexedDB write succeeds.
 */
export function ensureLibraryMigratedToIdb(): Promise<void> {
  if (migrationPromise) return migrationPromise;
  if (!isIndexedDbAvailable() || typeof window === 'undefined') {
    return Promise.resolve();
  }

  migrationPromise = (async () => {
    try {
      const alreadyMigrated =
        window.localStorage.getItem(MIGRATION_FLAG_KEY) === '1';

      // Even if marked migrated, still sweep any legacy keys left over from older versions
      const legacyPlaylists = safeParseLocalJson<Array<{ id: string }>>(
        LEGACY_CUSTOM_PLAYLISTS_KEY
      );
      if (Array.isArray(legacyPlaylists) && legacyPlaylists.length > 0) {
        const valid = legacyPlaylists.filter((p) => p && typeof p.id === 'string');
        const ok = await idbPutMany(STORE_CUSTOM_PLAYLISTS, valid);
        if (ok) safeRemoveLocalKey(LEGACY_CUSTOM_PLAYLISTS_KEY);
      } else if (alreadyMigrated) {
        safeRemoveLocalKey(LEGACY_CUSTOM_PLAYLISTS_KEY);
      }

      const legacyTracks = safeParseLocalJson<Track[]>(LEGACY_CUSTOM_TRACKS_KEY);
      if (Array.isArray(legacyTracks) && legacyTracks.length > 0) {
        const valid = legacyTracks
          .filter((t) => t && typeof t.id === 'string')
          .map(sanitizeTrackMetadataForStorage);
        const ok = await idbPutMany(STORE_CUSTOM_TRACKS, valid, { chunkSize: 80 });
        if (ok) safeRemoveLocalKey(LEGACY_CUSTOM_TRACKS_KEY);
      } else if (alreadyMigrated) {
        safeRemoveLocalKey(LEGACY_CUSTOM_TRACKS_KEY);
      }

      const legacyImported = safeParseLocalJson<Array<{ id: string }>>(
        LEGACY_IMPORTED_PLAYLISTS_KEY
      );
      if (Array.isArray(legacyImported) && legacyImported.length > 0) {
        const valid = legacyImported.filter((p) => p && typeof p.id === 'string');
        const ok = await idbPutMany(STORE_IMPORTED_PLAYLISTS, valid);
        if (ok) safeRemoveLocalKey(LEGACY_IMPORTED_PLAYLISTS_KEY);
      } else if (alreadyMigrated) {
        safeRemoveLocalKey(LEGACY_IMPORTED_PLAYLISTS_KEY);
      }

      const legacySpotifySync = safeParseLocalJson<Record<string, unknown>>(
        LEGACY_SPOTIFY_SYNC_KEY
      );
      if (legacySpotifySync && typeof legacySpotifySync === 'object') {
        const ok = await saveKvMeta('spotify_sync_state', legacySpotifySync);
        if (ok) safeRemoveLocalKey(LEGACY_SPOTIFY_SYNC_KEY);
      } else if (alreadyMigrated) {
        safeRemoveLocalKey(LEGACY_SPOTIFY_SYNC_KEY);
      }

      const legacyYtCache = safeParseLocalJson<Record<string, Omit<StoredYtVideoCacheEntry, 'cacheKey'>>>(
        LEGACY_YT_CACHE_KEY
      );
      if (legacyYtCache && typeof legacyYtCache === 'object' && !Array.isArray(legacyYtCache)) {
        const entries: StoredYtVideoCacheEntry[] = Object.entries(legacyYtCache)
          .filter(([, val]) => Boolean(val && typeof val.videoId === 'string'))
          .map(([cacheKey, val]) => ({ ...val, cacheKey }));
        if (entries.length > 0) {
          const ok = await idbPutMany(STORE_YT_VIDEO_CACHE, entries, { chunkSize: 120 });
          if (ok) safeRemoveLocalKey(LEGACY_YT_CACHE_KEY);
        } else {
          safeRemoveLocalKey(LEGACY_YT_CACHE_KEY);
        }
      }

      const db = await openLibraryDb();
      if (db) {
        window.localStorage.setItem(MIGRATION_FLAG_KEY, '1');
      }
    } catch {
      // Leave legacy data intact if IndexedDB is blocked (e.g. private browsing restrictions)
    }
  })();

  return migrationPromise;
}

// ---------- High-level helpers for Custom Playlists & Custom Tracks ----------

export async function loadCustomPlaylistsFromIdb<T extends { id: string; createdAt?: number }>(): Promise<T[]> {
  await ensureLibraryMigratedToIdb();
  const rows = await idbGetAll<T>(STORE_CUSTOM_PLAYLISTS);
  if (rows.length > 0) {
    return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  // Fallback if IDB is unavailable
  const fallback = safeParseLocalJson<T[]>(LEGACY_CUSTOM_PLAYLISTS_KEY);
  return Array.isArray(fallback) ? fallback : [];
}

export async function saveCustomPlaylistsToIdb<T extends { id: string }>(
  playlists: T[]
): Promise<boolean> {
  const valid = playlists.filter((p) => p && typeof p.id === 'string');
  const existing = await idbGetAll<{ id: string }>(STORE_CUSTOM_PLAYLISTS);
  const keepIds = new Set(valid.map((p) => p.id));
  const toDelete = existing.map((p) => p.id).filter((id) => !keepIds.has(id));
  if (toDelete.length > 0) {
    await idbDeleteKeys(STORE_CUSTOM_PLAYLISTS, toDelete);
  }
  return idbPutMany(STORE_CUSTOM_PLAYLISTS, valid, { chunkSize: 60 });
}

export async function upsertCustomPlaylistInIdb<T extends { id: string }>(
  playlist: T
): Promise<boolean> {
  if (!playlist || typeof playlist.id !== 'string') return false;
  return idbPutMany(STORE_CUSTOM_PLAYLISTS, [playlist]);
}

export async function loadCustomTracksFromIdb(): Promise<Track[]> {
  await ensureLibraryMigratedToIdb();
  const rows = await idbGetAll<Track>(STORE_CUSTOM_TRACKS);
  if (rows.length > 0) {
    return rows.map(sanitizeTrackMetadataForStorage);
  }
  const fallback = safeParseLocalJson<Track[]>(LEGACY_CUSTOM_TRACKS_KEY);
  return Array.isArray(fallback) ? fallback.map(sanitizeTrackMetadataForStorage) : [];
}

export async function saveCustomTracksToIdb(tracks: Track[]): Promise<boolean> {
  const valid = tracks
    .filter((t) => t && typeof t.id === 'string')
    .map(sanitizeTrackMetadataForStorage);
  const existing = await idbGetAll<{ id: string }>(STORE_CUSTOM_TRACKS);
  const keepIds = new Set(valid.map((t) => t.id));
  const toDelete = existing.map((t) => t.id).filter((id) => !keepIds.has(id));
  if (toDelete.length > 0) {
    await idbDeleteKeys(STORE_CUSTOM_TRACKS, toDelete);
  }
  return idbPutMany(STORE_CUSTOM_TRACKS, valid, { chunkSize: 80 });
}

export async function upsertCustomTracksBatchInIdb(tracks: Track[]): Promise<boolean> {
  const valid = tracks
    .filter((t) => t && typeof t.id === 'string')
    .map(sanitizeTrackMetadataForStorage);
  if (valid.length === 0) return true;
  return idbPutMany(STORE_CUSTOM_TRACKS, valid, { chunkSize: 50 });
}

// ---------- High-level helpers for YouTube videoId cache ----------

export async function loadYtVideoCacheFromIdb(): Promise<StoredYtVideoCacheEntry[]> {
  await ensureLibraryMigratedToIdb();
  return idbGetAll<StoredYtVideoCacheEntry>(STORE_YT_VIDEO_CACHE);
}

export async function upsertYtVideoCacheEntriesInIdb(
  entries: StoredYtVideoCacheEntry[]
): Promise<boolean> {
  if (entries.length === 0) return true;
  return idbPutMany(STORE_YT_VIDEO_CACHE, entries, { chunkSize: 100 });
}

export async function deleteYtVideoCacheKeysFromIdb(
  keys: string[]
): Promise<boolean> {
  return idbDeleteKeys(STORE_YT_VIDEO_CACHE, keys);
}

export async function clearYtVideoCacheInIdb(): Promise<boolean> {
  return idbClearStore(STORE_YT_VIDEO_CACHE);
}
