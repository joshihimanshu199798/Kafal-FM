/**
 * Free API Enrichment Layer (7-day IndexedDB cache, background-only, zero keys)
 * - Deezer public API (no key) via /api/reco/deezer-artist: related artists & artist top tracks
 * - iTunes Search/Lookup API (no key) via /api/reco/itunes-album: album full track lists
 * - Resolves similar songs back to playable YouTube video IDs via /api/yt-resolve-playable
 *   and skips any song that cannot be matched to a playable YouTube ID.
 * - Falls back silently (returns null) on any network/HTTP error so the local
 *   scoring engine handles recommendations seamlessly with zero user-facing errors.
 */

import { Track } from '../data/tracks';
import { attachInstantArtwork } from './instantArtworkResolver';

const DB_NAME = 'kafal_reco_enrich_v1';
const STORE_NAME = 'entries';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface FreeRelatedArtist {
  name: string;
  imageUrl?: string;
  fans?: number;
  source: 'deezer';
}

export interface FreeSimilarTrackSeed {
  title: string;
  artist: string;
  albumTitle?: string;
  durationSeconds?: number;
  coverUrl?: string;
  youtubeId?: string;
  source: 'deezer';
}

export interface FreeArtistEnrichmentEntry {
  artistName: string;
  relatedArtists: FreeRelatedArtist[];
  topTracks: FreeSimilarTrackSeed[];
  fetchedAt: number;
  expiresAt: number;
}

export interface FreeTrackEnrichmentEntry {
  key: string;
  title: string;
  artist: string;
  similarTracks: FreeSimilarTrackSeed[];
  matchedPlayableTracks: Track[];
  fetchedAt: number;
  expiresAt: number;
}

export interface FreeItunesAlbumResult {
  album: {
    collectionId: string;
    title: string;
    artist: string;
    releaseYear?: number;
    genre?: string;
    coverUrl?: string;
  } | null;
  tracks: Array<{
    title: string;
    artist: string;
    trackNumber: number;
    durationSeconds?: number;
  }>;
  fetchedAt: number;
  expiresAt: number;
}

interface StoredRecoRecord {
  key: string;
  value: unknown;
  expiresAt: number;
}

const memoryCache = new Map<string, StoredRecoRecord>();
const inFlight = new Map<string, Promise<unknown>>();
const subscribers = new Set<() => void>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let hydrated = false;

function normalizeKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function canUseApi(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location?.protocol || '';
  return proto === 'http:' || proto === 'https:';
}

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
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

function notifySubscribers(): void {
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribeFreeRecoEnrichment(cb: () => void): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export async function hydrateFreeRecoCache(): Promise<number> {
  if (hydrated) return memoryCache.size;
  hydrated = true;
  const db = await openDb();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const now = Date.now();
        let count = 0;
        const rows = Array.isArray(req.result) ? (req.result as StoredRecoRecord[]) : [];
        for (const row of rows) {
          if (row?.key && row.expiresAt > now) {
            memoryCache.set(row.key, row);
            count += 1;
          }
        }
        if (count > 0) notifySubscribers();
        resolve(count);
      };
      req.onerror = () => resolve(0);
    } catch {
      resolve(0);
    }
  });
}

function writeRecord(key: string, value: unknown): void {
  const record: StoredRecoRecord = {
    key,
    value,
    expiresAt: Date.now() + SEVEN_DAYS_MS,
  };
  memoryCache.set(key, record);
  void openDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
    } catch {
      // ignore IDB write errors
    }
  });
}

function readRecord<T>(key: string): T | null {
  const rec = memoryCache.get(key);
  if (!rec) return null;
  if (Date.now() > rec.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return rec.value as T;
}

/**
 * Synchronous lookup of cached Deezer related artist names (7-day cache)
 * returned as a map of `lowercaseArtistName -> relatedArtistNames[]`.
 */
export function getCachedRelatedArtistsMap(): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const now = Date.now();
  memoryCache.forEach((rec, key) => {
    if (!key.startsWith('artist:') || rec.expiresAt <= now) return;
    const entry = rec.value as FreeArtistEnrichmentEntry | undefined;
    if (!entry?.relatedArtists?.length) return;
    const clean = normalizeKey(entry.artistName);
    if (!clean) return;
    result[clean] = entry.relatedArtists.map((r) => r.name);
  });
  return result;
}

export function getCachedArtistEnrichment(
  artistName: string
): FreeArtistEnrichmentEntry | null {
  const clean = normalizeKey(artistName);
  if (!clean) return null;
  return readRecord<FreeArtistEnrichmentEntry>(`artist:${clean}`);
}

export function getCachedTrackEnrichment(
  title: string,
  artist: string
): FreeTrackEnrichmentEntry | null {
  const key = `track:${normalizeKey(artist)}::${normalizeKey(title)}`;
  return readRecord<FreeTrackEnrichmentEntry>(key);
}

async function resolvePlayableYouTubeId(
  title: string,
  artist: string
): Promise<{ videoId: string; thumbnailUrl?: string; durationSeconds?: number } | null> {
  if (!canUseApi()) return null;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 5000);
  try {
    const url = `/api/yt-resolve-playable?title=${encodeURIComponent(
      title
    )}&artist=${encodeURIComponent(artist)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      videoId?: string;
      playable?: boolean;
      thumbnail?: string;
      durationSeconds?: number;
    };
    const vid = String(data?.videoId || '').trim();
    if (!vid || vid.length < 6 || data?.playable === false) return null;
    return {
      videoId: vid,
      thumbnailUrl: data.thumbnail,
      durationSeconds:
        typeof data.durationSeconds === 'number' && data.durationSeconds >= 45
          ? data.durationSeconds
          : undefined,
    };
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

/**
 * Fetches related artists & top tracks from Deezer (zero keys required)
 * via Express server route, cached in IndexedDB for 7 days.
 * Fails silently (returns null) so local scoring takes over cleanly.
 */
export function enrichArtistInBackground(
  artistName: string
): Promise<FreeArtistEnrichmentEntry | null> {
  const clean = normalizeKey(artistName);
  if (!clean || clean.length < 2 || !canUseApi()) return Promise.resolve(null);

  const cacheKey = `artist:${clean}`;
  const cached = readRecord<FreeArtistEnrichmentEntry>(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(cacheKey);
  if (existing) return existing as Promise<FreeArtistEnrichmentEntry | null>;

  const promise = (async (): Promise<FreeArtistEnrichmentEntry | null> => {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(
        `/api/reco/deezer-artist?name=${encodeURIComponent(artistName.trim())}`,
        { signal: controller.signal }
      );
      if (!res.ok) return null;

      const dz = (await res.json()) as {
        transientError?: boolean;
        relatedArtists?: Array<{ name: string; imageUrl?: string; fans?: number }>;
        topTracks?: Array<{
          title: string;
          artist: string;
          albumTitle?: string;
          durationSeconds?: number;
          coverUrl?: string;
        }>;
      } | null;

      if (!dz || dz.transientError) {
        return null;
      }

      const relatedMap = new Map<string, FreeRelatedArtist>();
      const topTracks: FreeSimilarTrackSeed[] = [];

      for (const rel of dz.relatedArtists || []) {
        const rk = normalizeKey(rel.name);
        if (rk && !relatedMap.has(rk)) {
          relatedMap.set(rk, { ...rel, source: 'deezer' });
        }
      }
      for (const t of dz.topTracks || []) {
        topTracks.push({ ...t, source: 'deezer' });
      }

      const now = Date.now();
      const entry: FreeArtistEnrichmentEntry = {
        artistName: artistName.trim(),
        relatedArtists: Array.from(relatedMap.values()).slice(0, 16),
        topTracks: topTracks.slice(0, 10),
        fetchedAt: now,
        expiresAt: now + SEVEN_DAYS_MS,
      };
      writeRecord(cacheKey, entry);
      if (entry.relatedArtists.length > 0 || entry.topTracks.length > 0) {
        notifySubscribers();
      }
      return entry;
    } catch {
      return null;
    } finally {
      globalThis.clearTimeout(timer);
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, promise);
  return promise;
}

/**
 * Fetches similar tracks using Deezer artist top tracks + top tracks from Deezer's
 * related artists (no API key required, 7-day IndexedDB cache), matches up to 5
 * back to playable YouTube IDs via /api/yt-resolve-playable, and silently skips any
 * unplayable track or transient failure so the local scoring engine takes over cleanly.
 */
export function enrichTrackSimilarityInBackground(
  seedTrack: Pick<Track, 'id' | 'title' | 'artist' | 'language' | 'languageId' | 'region'>
): Promise<FreeTrackEnrichmentEntry | null> {
  const title = (seedTrack.title || '').trim();
  const artist = (seedTrack.artist || '').trim();
  if (!title || !artist || !canUseApi()) return Promise.resolve(null);

  const cacheKey = `track:${normalizeKey(artist)}::${normalizeKey(title)}`;
  const cached = readRecord<FreeTrackEnrichmentEntry>(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(cacheKey);
  if (existing) return existing as Promise<FreeTrackEnrichmentEntry | null>;

  const promise = (async (): Promise<FreeTrackEnrichmentEntry | null> => {
    try {
      const artEntry = await enrichArtistInBackground(artist);
      if (!artEntry) {
        return null;
      }

      const candidates: FreeSimilarTrackSeed[] = [];
      const seen = new Set<string>();
      const pushUnique = (item: FreeSimilarTrackSeed) => {
        const k = `${normalizeKey(item.artist)}::${normalizeKey(item.title)}`;
        if (!item.title || !item.artist || seen.has(k)) return;
        if (k === `${normalizeKey(artist)}::${normalizeKey(title)}`) return;
        seen.add(k);
        candidates.push(item);
      };

      // Blend seed artist's Deezer top tracks with top tracks from up to 2 related artists
      for (const t of (artEntry.topTracks || []).slice(0, 3)) {
        pushUnique(t);
      }

      const topRelated = (artEntry.relatedArtists || []).slice(0, 2);
      if (topRelated.length > 0) {
        const relResults = await Promise.allSettled(
          topRelated.map((rel) => enrichArtistInBackground(rel.name))
        );
        for (const res of relResults) {
          if (res.status === 'fulfilled' && res.value) {
            for (const rt of (res.value.topTracks || []).slice(0, 2)) {
              pushUnique(rt);
            }
          }
        }
      }

      for (const t of artEntry.topTracks || []) {
        pushUnique(t);
      }

      if (candidates.length === 0) {
        return null;
      }

      // Resolve up to 5 candidates back to playable YouTube IDs; skip unplayable ones
      const matchedPlayableTracks: Track[] = [];
      const toResolve = candidates.slice(0, 6);
      const resolvedList = await Promise.all(
        toResolve.map(async (c) => {
          const yt = await resolvePlayableYouTubeId(c.title, c.artist);
          if (!yt?.videoId) return null;
          const track: Track = attachInstantArtwork({
            id: `reco-${yt.videoId}`,
            title: c.title,
            devanagariTitle: c.title,
            artist: c.artist,
            artistId: `reco-art-${normalizeKey(c.artist).replace(/[^a-z0-9]+/g, '-')}`,
            albumId: `reco-alb-${normalizeKey(c.albumTitle || c.title).replace(/[^a-z0-9]+/g, '-')}`,
            albumTitle: c.albumTitle || `${c.artist} Essentials`,
            releaseYear: String(new Date().getFullYear()),
            valley: '',
            era: 'Modern Indie',
            region: seedTrack.region || 'Global',
            language: seedTrack.language || 'Hindi',
            languageId: seedTrack.languageId,
            folkForm: 'Recommended',
            instruments: [],
            youtubeId: yt.videoId,
            thumbnailUrl: c.coverUrl || yt.thumbnailUrl,
            license: 'YouTube-Stream',
            allowOffline: false,
            durationSeconds: yt.durationSeconds || c.durationSeconds || 210,
            moods: ['roadtrip'],
            culturalNote: '',
            lyrics: { devanagari: [], romanized: [], meaning: [] },
            credits: {
              leadSingers: c.artist,
              coSingers: '',
              lyricist: '',
              composer: '',
              arranger: '',
              studio: '',
              label: '',
              director: '',
              cast: '',
            },
            behindTheScenes: { originAndInspiration: '', makingAndAnecdotes: '' },
            glossary: [],
            musicology: {
              folkFormDescription: '',
              bpm: 112,
              taal: '4/4',
              raagInfluence: '',
              instrumentRoles: [],
            },
            mediaAppearances: [],
            isInternetDiscovered: true,
          });
          return track;
        })
      );

      for (const t of resolvedList) {
        if (t && matchedPlayableTracks.length < 5) {
          matchedPlayableTracks.push(t);
        }
      }

      const now = Date.now();
      const entry: FreeTrackEnrichmentEntry = {
        key: cacheKey,
        title,
        artist,
        similarTracks: candidates.slice(0, 10),
        matchedPlayableTracks,
        fetchedAt: now,
        expiresAt: now + SEVEN_DAYS_MS,
      };
      writeRecord(cacheKey, entry);
      if (matchedPlayableTracks.length > 0) notifySubscribers();
      return entry;
    } catch {
      return null;
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, promise);
  return promise;
}

/**
 * Fetches album metadata + track list from iTunes Search/Lookup API via server proxy,
 * cached in IndexedDB for 7 days. Fails silently (returns null) on any error.
 */
export async function fetchEnrichedItunesAlbum(
  title: string,
  artist: string,
  collectionId?: string
): Promise<FreeItunesAlbumResult | null> {
  if (!canUseApi() || (!title && !collectionId)) return null;
  const cacheKey = collectionId
    ? `it-album-id:${collectionId}`
    : `it-album:${normalizeKey(artist)}::${normalizeKey(title)}`;
  const cached = readRecord<FreeItunesAlbumResult>(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 6000);
  try {
    const qs = new URLSearchParams();
    if (collectionId) qs.set('collectionId', collectionId);
    if (title) qs.set('title', title);
    if (artist) qs.set('artist', artist);
    const res = await fetch(`/api/reco/itunes-album?${qs.toString()}`, {
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      transientError?: boolean;
      album: FreeItunesAlbumResult['album'];
      tracks: FreeItunesAlbumResult['tracks'];
    };
    if (!data || data.transientError) return null;
    const now = Date.now();
    const entry: FreeItunesAlbumResult = {
      album: data.album || null,
      tracks: Array.isArray(data.tracks) ? data.tracks : [],
      fetchedAt: now,
      expiresAt: now + SEVEN_DAYS_MS,
    };
    writeRecord(cacheKey, entry);
    return entry;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
