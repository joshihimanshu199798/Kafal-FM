import { Track } from '../data/tracks';
import { getCanonicalTrackKey } from '../playback/trackKey';
import { parseTrackEntities } from '../utils/trackMetadataParser';

/**
 * Canonical Local-First Track record stored in IndexedDB (`kafal_library_v1`).
 * Never overwritten by mismatched API lookups.
 */
export interface LibraryTrack {
  trackKey: string;
  title: string;
  artist: string;
  albumId: string;
  language: string;
  releaseDate?: string;
  durationSec: number;
  artworkUrl: string;
  glowColors?: { primary: string; secondary: string };
  playCount?: number;
  lastPlayedAt?: number;
  youtubeId?: string;
  region?: string;
  folkForm?: string;
  sourceTrackId?: string;
}

/**
 * Canonical Local-First Album / Playlist record stored in IndexedDB.
 */
export interface LibraryAlbum {
  albumId: string;
  title: string;
  artist: string;
  language: string;
  artworkUrl: string;
  isCustom?: boolean;
  trackKeys: string[];
  updatedAt: number;
  mosaicUrls?: string[];
  glowColors?: { primary: string; secondary: string };
  isSmart?: boolean;
  smartKind?: 'fresh-drops' | 'heavy-rotation' | 'language';
}

export interface EnrichmentCacheEntry<T = unknown> {
  key: string;
  kind: 'lore' | 'import' | 'metadata';
  data: T;
  updatedAt: number;
  expiresAt: number;
}

export interface SmartAutoAlbumsResult {
  freshDrops: LibraryAlbum[];
  heavyRotation: LibraryAlbum | null;
  languageCollections: LibraryAlbum[];
}

const DB_NAME = 'kafal_library_v1';
const DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_ALBUMS = 'albums';
const STORE_ENRICHMENT = 'enrichment';
const PLAY_COUNTS_LS_KEY = 'kafal_local_play_counts_v1';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openLibraryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_TRACKS)) {
          const ts = db.createObjectStore(STORE_TRACKS, { keyPath: 'trackKey' });
          ts.createIndex('albumId', 'albumId', { unique: false });
          ts.createIndex('language', 'language', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_ALBUMS)) {
          const as = db.createObjectStore(STORE_ALBUMS, { keyPath: 'albumId' });
          as.createIndex('updatedAt', 'updatedAt', { unique: false });
          as.createIndex('language', 'language', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_ENRICHMENT)) {
          db.createObjectStore(STORE_ENRICHMENT, { keyPath: 'key' });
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

/**
 * Strips noise tags such as `(Official Video)`, `[4K]`, `Lyrical`, `Full Audio`,
 * `ft.` / `feat.`, and punctuation to deterministically group songs into clean
 * albums locally without any network call.
 */
export function stripMetadataNoise(raw?: string | null): string {
  return (raw || '')
    .replace(/\([^)]*(?:official|video|audio|lyric|lyrical|full|4k|hd|mv|from|remaster|visualizer|live|song|remix|version|ost|film|prod\.?|ft\.?|feat\.?)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*(?:official|video|audio|lyric|lyrical|full|4k|hd|mv|from|remaster|visualizer|live|song|remix|version|ost|film|prod\.?|ft\.?|feat\.?)[^\]]*\]/gi, ' ')
    .replace(/\b(?:official\s+(?:music\s+)?video|official\s+audio|lyrical\s+video|full\s+audio|full\s+song|full\s+video|music\s+video|4k\s+video|hd\s+video)\b/gi, ' ')
    .replace(/\s*(?:ft\.?|feat\.?|featuring)\s+.*$/i, '')
    .replace(/\s*[|•]\s*.*$/g, '')
    .replace(/[^a-zA-Z0-9\u0900-\u0D7F\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeAlbumKey(albumTitle?: string | null, artist?: string | null): string {
  const cleanAlbum = stripMetadataNoise(albumTitle).toLowerCase() || 'singles';
  const cleanArtist =
    stripMetadataNoise(
      (artist || '').split(/[,&]|(?:\s+(?:feat\.?|ft\.?|x)\s+)/i)[0]
    ).toLowerCase() || 'various';
  const slug = `${cleanAlbum}::${cleanArtist}`
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 96);
  return `alb_${slug}`;
}

export function readLocalPlayCounts(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PLAY_COUNTS_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeLocalPlayCounts(map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAY_COUNTS_LS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function toLibraryTrack(track: Track): LibraryTrack {
  const parsed = parseTrackEntities(track);
  const cleanTitle = stripMetadataNoise(parsed.cleanTitle || track.title) || track.title;
  const cleanArtist =
    stripMetadataNoise(parsed.primaryArtist || track.artist) || track.artist;
  const explicitAlbumId = (track.albumId || '').trim();
  const explicitAlbumTitle = (track.albumTitle || track.album || '').trim();
  const resolvedAlbumId = explicitAlbumId
    ? explicitAlbumId
    : explicitAlbumTitle
      ? normalizeAlbumKey(explicitAlbumTitle, cleanArtist)
      : '';
  const language = (track.languageLabel || track.language || track.region || '')
    .toString()
    .trim();
  const trackKey = getCanonicalTrackKey(track);
  return {
    trackKey,
    title: cleanTitle,
    artist: cleanArtist,
    albumId: resolvedAlbumId,
    language,
    releaseDate:
      track.releaseDate ||
      (typeof track.releaseYear === 'number' && track.releaseYear > 1900
        ? `${track.releaseYear}-01-01`
        : undefined),
    durationSec:
      typeof track.durationSeconds === 'number' && Number.isFinite(track.durationSeconds)
        ? Math.max(0, Math.round(track.durationSeconds))
        : 0,
    artworkUrl: track.thumbnailUrl || '',
    youtubeId: track.youtubeId,
    region: track.region,
    folkForm: track.folkForm,
    sourceTrackId: track.id,
  };
}

/**
 * Safely upserts canonical tracks into IndexedDB without ever overwriting an
 * existing `glowColors`, `playCount`, or `lastPlayedAt` with empty values.
 */
export async function upsertLibraryTracks(tracks: Track[]): Promise<void> {
  if (!tracks || tracks.length === 0) return;
  const db = await openLibraryDb();
  if (!db) return;

  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      const store = tx.objectStore(STORE_TRACKS);
      for (const t of tracks) {
        const next = toLibraryTrack(t);
        if (!next.trackKey) continue;
        const getReq = store.get(next.trackKey);
        getReq.onsuccess = () => {
          const prev = getReq.result as LibraryTrack | undefined;
          if (!prev) {
            store.put(next);
            return;
          }
          store.put({
            ...prev,
            title: prev.title || next.title,
            artist: prev.artist || next.artist,
            albumId: prev.albumId || next.albumId,
            language: prev.language || next.language,
            releaseDate: next.releaseDate || prev.releaseDate,
            durationSec: next.durationSec > 0 ? next.durationSec : prev.durationSec,
            artworkUrl: prev.artworkUrl || next.artworkUrl,
            glowColors: prev.glowColors || next.glowColors,
            playCount: prev.playCount || 0,
            lastPlayedAt: prev.lastPlayedAt || 0,
            sourceTrackId: next.sourceTrackId || prev.sourceTrackId,
          });
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getAllLibraryTracks(): Promise<LibraryTrack[]> {
  const db = await openLibraryDb();
  if (!db) return [];
  return new Promise<LibraryTrack[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
      req.onsuccess = () => resolve((req.result as LibraryTrack[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function getAllLibraryAlbums(): Promise<LibraryAlbum[]> {
  const db = await openLibraryDb();
  if (!db) return [];
  return new Promise<LibraryAlbum[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_ALBUMS, 'readonly');
      const req = tx.objectStore(STORE_ALBUMS).getAll();
      req.onsuccess = () => {
        const list = (req.result as LibraryAlbum[]) || [];
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function putLibraryAlbum(album: LibraryAlbum): Promise<void> {
  if (!album?.albumId) return;
  const db = await openLibraryDb();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ALBUMS, 'readwrite');
      tx.objectStore(STORE_ALBUMS).put({
        ...album,
        updatedAt: album.updatedAt || Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteLibraryAlbum(albumId: string): Promise<void> {
  if (!albumId) return;
  const db = await openLibraryDb();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_ALBUMS, 'readwrite');
      tx.objectStore(STORE_ALBUMS).delete(albumId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function recordLocalTrackPlay(trackKey: string): void {
  if (!trackKey) return;
  const counts = readLocalPlayCounts();
  counts[trackKey] = (counts[trackKey] || 0) + 1;
  writeLocalPlayCounts(counts);

  void openLibraryDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      const store = tx.objectStore(STORE_TRACKS);
      const req = store.get(trackKey);
      req.onsuccess = () => {
        const rec = req.result as LibraryTrack | undefined;
        if (rec) {
          store.put({
            ...rec,
            playCount: (rec.playCount || 0) + 1,
            lastPlayedAt: Date.now(),
          });
        }
      };
    } catch {
      // ignore IDB write errors
    }
  });
}

export function cacheTrackGlowColors(
  trackKey: string,
  primary: string,
  secondary: string
): void {
  if (!trackKey || !primary) return;
  void openLibraryDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_TRACKS, 'readwrite');
      const store = tx.objectStore(STORE_TRACKS);
      const req = store.get(trackKey);
      req.onsuccess = () => {
        const rec = req.result as LibraryTrack | undefined;
        if (rec) {
          store.put({
            ...rec,
            glowColors: { primary, secondary: secondary || primary },
          });
        }
      };
    } catch {
      // ignore
    }
  });
}

export async function getCachedEnrichment<T>(key: string): Promise<T | null> {
  if (!key) return null;
  const db = await openLibraryDb();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_ENRICHMENT, 'readonly');
      const req = tx.objectStore(STORE_ENRICHMENT).get(key);
      req.onsuccess = () => {
        const entry = req.result as EnrichmentCacheEntry<T> | undefined;
        if (!entry || entry.expiresAt <= Date.now()) {
          resolve(null);
          return;
        }
        resolve(entry.data);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setCachedEnrichment<T>(
  key: string,
  kind: 'lore' | 'import' | 'metadata',
  data: T,
  ttlMs = 7 * 24 * 60 * 60 * 1000
): Promise<void> {
  if (!key) return;
  const db = await openLibraryDb();
  if (!db) return;
  return new Promise<void>((resolve) => {
    try {
      const now = Date.now();
      const tx = db.transaction(STORE_ENRICHMENT, 'readwrite');
      const entry: EnrichmentCacheEntry<T> = {
        key,
        kind,
        data,
        updatedAt: now,
        expiresAt: now + ttlMs,
      };
      tx.objectStore(STORE_ENRICHMENT).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Generates up to 4 unique artwork URLs for a 2x2 cover mosaic.
 */
export function buildAlbumMosaicUrls(tracks: Track[]): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const t of tracks) {
    const u = (t.thumbnailUrl || '').trim();
    if (!u || seen.has(u)) continue;
    seen.add(u);
    urls.push(u);
    if (urls.length === 4) break;
  }
  return urls;
}

/**
 * Zero-API local album grouper using deterministic `normalizeAlbumKey`.
 */
export function autoGroupTracksIntoAlbums(tracks: Track[]): LibraryAlbum[] {
  const groups = new Map<
    string,
    { album: LibraryAlbum; tracks: Track[] }
  >();

  for (const t of tracks) {
    const parsed = parseTrackEntities(t);
    const cleanArtist =
      stripMetadataNoise(parsed.primaryArtist || t.artist) || (t.artist || '').trim();
    const explicitAlbumId = (t.albumId || '').trim();
    const rawTitle = (t.albumTitle || t.album || '').trim();
    // Never invent an album for tracks missing both albumId and album name
    if (!explicitAlbumId && !rawTitle) continue;
    const cleanTitle = rawTitle ? stripMetadataNoise(rawTitle) || rawTitle : '';
    const albumId = explicitAlbumId
      ? `id_${explicitAlbumId.toLowerCase()}`
      : normalizeAlbumKey(rawTitle, cleanArtist);
    const lang = (t.languageLabel || t.language || t.region || '').toString().trim();
    const key = getCanonicalTrackKey(t);

    const existing = groups.get(albumId);
    if (!existing) {
      groups.set(albumId, {
        album: {
          albumId,
          title: cleanTitle,
          artist: cleanArtist,
          language: lang,
          artworkUrl: t.thumbnailUrl || '',
          isCustom: false,
          trackKeys: [key],
          updatedAt: Date.now(),
        },
        tracks: [t],
      });
    } else if (!existing.album.trackKeys.includes(key)) {
      existing.album.trackKeys.push(key);
      existing.tracks.push(t);
      if (!existing.album.artworkUrl && t.thumbnailUrl) {
        existing.album.artworkUrl = t.thumbnailUrl;
      }
    }
  }

  return Array.from(groups.values())
    .map(({ album, tracks: groupTracks }) => ({
      ...album,
      mosaicUrls: buildAlbumMosaicUrls(groupTracks),
    }))
    .filter((a) => a.trackKeys.length >= 2)
    .sort((a, b) => b.trackKeys.length - a.trackKeys.length);
}

function getReleaseTimestamp(track: Track): number {
  if (track.releaseDate) {
    const ts = Date.parse(track.releaseDate);
    if (Number.isFinite(ts)) return ts;
  }
  if (typeof track.releaseYear === 'number' && track.releaseYear > 1900) {
    return Date.UTC(track.releaseYear, 0, 1);
  }
  return 0;
}

/**
 * Computes Smart Auto-Albums strictly locally from stored tracks & play counts:
 * - Fresh Drops (prioritize newest releaseDate per language)
 * - Heavy Rotation (most played locally)
 * - Language Collections (respects selectedLanguages with All Languages toggle)
 */
export function computeSmartAutoAlbums(
  tracks: Track[],
  playCounts: Record<string, number>,
  selectedLanguages: string[],
  includeAllLanguages: boolean
): SmartAutoAlbumsResult {
  if (!tracks || tracks.length === 0) {
    return { freshDrops: [], heavyRotation: null, languageCollections: [] };
  }

  const filterSet = new Set(
    selectedLanguages.map((l) => l.trim().toLowerCase()).filter(Boolean)
  );
  const matchesPref = (t: Track): boolean => {
    if (includeAllLanguages || filterSet.size === 0) return true;
    const lang = (t.language || t.languageLabel || t.region || '')
      .toString()
      .trim()
      .toLowerCase();
    if (!lang) return true;
    return filterSet.has(lang);
  };

  const scoped = tracks.filter(matchesPref);
  const byLang = new Map<string, Track[]>();
  for (const t of scoped) {
    const lang = (t.languageLabel || t.language || t.region || 'Featured')
      .toString()
      .trim();
    const list = byLang.get(lang) || [];
    list.push(t);
    byLang.set(lang, list);
  }

  const now = Date.now();
  const freshDrops: LibraryAlbum[] = [];
  const languageCollections: LibraryAlbum[] = [];

  for (const [lang, list] of byLang.entries()) {
    const sortedNewest = [...list].sort(
      (a, b) => getReleaseTimestamp(b) - getReleaseTimestamp(a)
    );
    const freshSlice = sortedNewest.slice(0, 18);
    if (freshSlice.length > 0) {
      freshDrops.push({
        albumId: `smart_fresh_${lang.toLowerCase().replace(/\s+/g, '_')}`,
        title: `Fresh Drops · ${lang}`,
        artist: 'Newest releases',
        language: lang,
        artworkUrl: freshSlice[0].thumbnailUrl || '',
        mosaicUrls: buildAlbumMosaicUrls(freshSlice),
        trackKeys: freshSlice.map((t) => getCanonicalTrackKey(t)),
        updatedAt: now,
        isSmart: true,
        smartKind: 'fresh-drops',
      });
    }

    if (list.length >= 2) {
      languageCollections.push({
        albumId: `smart_lang_${lang.toLowerCase().replace(/\s+/g, '_')}`,
        title: `${lang} Collection`,
        artist: `${list.length} tracks`,
        language: lang,
        artworkUrl: list[0].thumbnailUrl || '',
        mosaicUrls: buildAlbumMosaicUrls(list),
        trackKeys: list.map((t) => getCanonicalTrackKey(t)),
        updatedAt: now,
        isSmart: true,
        smartKind: 'language',
      });
    }
  }

  const heavyRanked = scoped
    .map((t) => ({ track: t, plays: playCounts[getCanonicalTrackKey(t)] || 0 }))
    .filter((entry) => entry.plays > 0)
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 24)
    .map((entry) => entry.track);

  const heavyRotation: LibraryAlbum | null =
    heavyRanked.length > 0
      ? {
          albumId: 'smart_heavy_rotation',
          title: 'Heavy Rotation',
          artist: 'Your most played locally',
          language: includeAllLanguages ? 'All' : selectedLanguages.join(', ') || 'All',
          artworkUrl: heavyRanked[0].thumbnailUrl || '',
          mosaicUrls: buildAlbumMosaicUrls(heavyRanked),
          trackKeys: heavyRanked.map((t) => getCanonicalTrackKey(t)),
          updatedAt: now,
          isSmart: true,
          smartKind: 'heavy-rotation',
        }
      : null;

  return {
    freshDrops: freshDrops.slice(0, 8),
    heavyRotation,
    languageCollections: languageCollections.sort(
      (a, b) => b.trackKeys.length - a.trackKeys.length
    ),
  };
}
