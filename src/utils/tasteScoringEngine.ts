import { DiscoveryMood, Track } from '../data/tracks';
import {
  deriveDiscoveryMoods,
  deriveTrackEnergy,
  deriveTrackIsTrending,
  deriveTrackSubgenre,
} from './musicDnaEnricher';
import { parseTrackEntities } from './trackMetadataParser';
import { readRecentPlayedIds, recordRecentPlayedId } from './exploreImpressions';

export const TASTE_PROFILE_STORAGE_KEY = 'kafal_taste_profile_v1';
export const TASTE_PROFILE_DB_NAME = 'kafal_taste_profile_db_v1';
export const TASTE_PROFILE_DB_STORE = 'profile';
export const TASTE_PROFILE_RECORD_KEY = 'primary';

export const TASTE_SIGNAL_LIKE = 3;
export const TASTE_SIGNAL_COMPLETE_70 = 2;
export const TASTE_SIGNAL_EARLY_SKIP_10S = -3;

// Exact Spotify-style local similarity scoring weights
export const SCORE_SAME_ARTIST = 5;
export const SCORE_SAME_LANGUAGE = 3;
export const SCORE_SAME_ALBUM = 4;
export const SCORE_SAME_GENRE_MOOD = 2;
export const SCORE_RELEASE_WITHIN_2_YEARS = 1;

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const MAX_TASTE_ENTRIES = 160;
const MAX_RECENT_HISTORY = 40;
const MAX_PLAYED_TIMESTAMPS = 240;

export interface TasteProfile {
  trackScores: Record<string, number>;
  artistScores: Record<string, number>;
  languageScores: Record<string, number>;
  albumScores: Record<string, number>;
  moodScores: Record<string, number>;
  subgenreScores: Record<string, number>;
  recentPlayedIds: string[];
  lastPlayedAt: Record<string, number>;
  updatedAt: number;
}

function emptyTasteProfile(): TasteProfile {
  return {
    trackScores: {},
    artistScores: {},
    languageScores: {},
    albumScores: {},
    moodScores: {},
    subgenreScores: {},
    recentPlayedIds: readRecentPlayedIds().slice(0, MAX_RECENT_HISTORY),
    lastPlayedAt: {},
    updatedAt: Date.now(),
  };
}

function normalizeKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

function getPrimaryArtistKey(track: Pick<Track, 'title' | 'artist' | 'credits'>): string {
  const parsed = parseTrackEntities(track as Track);
  return normalizeKey(parsed.primaryArtist || track.artist);
}

function getTrackLangKey(track: Partial<Track>): string {
  return normalizeKey(track.languageId || track.language);
}

function getTrackAlbumKey(track: Partial<Track>): string {
  return normalizeKey(track.albumId || track.albumTitle);
}

function getTrackTags(track: Track): Set<string> {
  const tags = new Set<string>();
  const folk = normalizeKey(track.folkForm);
  if (folk && folk !== 'recommended' && folk !== 'song') tags.add(folk);
  const sub = normalizeKey(track.subgenre);
  if (sub) tags.add(sub);
  for (const m of track.moods || []) {
    const mk = normalizeKey(m);
    if (mk) tags.add(mk);
  }
  for (const m of track.discoveryMoods || []) {
    const mk = normalizeKey(m);
    if (mk) tags.add(mk);
  }
  return tags;
}

function pruneScoreMap(
  map: Record<string, number>,
  limit = MAX_TASTE_ENTRIES
): Record<string, number> {
  const entries = Object.entries(map).filter(
    ([key, value]) => key.length > 0 && Number.isFinite(value) && value !== 0
  );
  if (entries.length <= limit) {
    return Object.fromEntries(entries);
  }
  entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return Object.fromEntries(entries.slice(0, limit));
}

function pruneTimestampMap(
  map: Record<string, number>,
  limit = MAX_PLAYED_TIMESTAMPS
): Record<string, number> {
  const entries = Object.entries(map).filter(
    ([key, ts]) => key.length > 0 && Number.isFinite(ts) && ts > 0
  );
  if (entries.length <= limit) return Object.fromEntries(entries);
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, limit));
}

function clampScore(value: number): number {
  return Math.max(-24, Math.min(48, Math.round(value * 10) / 10));
}

function sanitizeProfile(raw: Partial<TasteProfile> | null | undefined): TasteProfile {
  const recent = readRecentPlayedIds().slice(0, MAX_RECENT_HISTORY);
  if (!raw || typeof raw !== 'object') {
    return { ...emptyTasteProfile(), recentPlayedIds: recent };
  }
  return {
    trackScores: pruneScoreMap(
      raw.trackScores && typeof raw.trackScores === 'object' ? raw.trackScores : {}
    ),
    artistScores: pruneScoreMap(
      raw.artistScores && typeof raw.artistScores === 'object' ? raw.artistScores : {},
      100
    ),
    languageScores: pruneScoreMap(
      raw.languageScores && typeof raw.languageScores === 'object'
        ? raw.languageScores
        : {},
      32
    ),
    albumScores: pruneScoreMap(
      raw.albumScores && typeof raw.albumScores === 'object' ? raw.albumScores : {},
      80
    ),
    moodScores: pruneScoreMap(
      raw.moodScores && typeof raw.moodScores === 'object' ? raw.moodScores : {},
      28
    ),
    subgenreScores: pruneScoreMap(
      raw.subgenreScores && typeof raw.subgenreScores === 'object'
        ? raw.subgenreScores
        : {},
      64
    ),
    recentPlayedIds:
      recent.length > 0
        ? recent
        : Array.isArray(raw.recentPlayedIds)
          ? raw.recentPlayedIds.slice(0, MAX_RECENT_HISTORY)
          : [],
    lastPlayedAt: pruneTimestampMap(
      raw.lastPlayedAt && typeof raw.lastPlayedAt === 'object' ? raw.lastPlayedAt : {}
    ),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

// ---------------------------------------------------------------------------
// IndexedDB Storage (with synchronous in-memory + localStorage mirror)
// ---------------------------------------------------------------------------
let memoryProfile: TasteProfile | null = null;
let idbPromise: Promise<IDBDatabase | null> | null = null;
let idbHydrated = false;

function openTasteDb(): Promise<IDBDatabase | null> {
  if (idbPromise) return idbPromise;
  if (typeof indexedDB === 'undefined') {
    idbPromise = Promise.resolve(null);
    return idbPromise;
  }
  idbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(TASTE_PROFILE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(TASTE_PROFILE_DB_STORE)) {
          db.createObjectStore(TASTE_PROFILE_DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function persistTasteProfileToIdb(profile: TasteProfile): void {
  void openTasteDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(TASTE_PROFILE_DB_STORE, 'readwrite');
      tx.objectStore(TASTE_PROFILE_DB_STORE).put(profile, TASTE_PROFILE_RECORD_KEY);
    } catch {
      // ignore IndexedDB quota/write errors
    }
  });
}

/**
 * Hydrates the persistent IndexedDB taste profile into memory once on startup.
 * Merges with any existing localStorage profile so nothing is ever lost.
 */
export async function hydrateTasteProfileFromIndexedDB(): Promise<TasteProfile> {
  const local = readTasteProfile();
  if (idbHydrated) return memoryProfile || local;
  idbHydrated = true;
  const db = await openTasteDb();
  if (!db) {
    memoryProfile = local;
    return local;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TASTE_PROFILE_DB_STORE, 'readonly');
      const req = tx.objectStore(TASTE_PROFILE_DB_STORE).get(TASTE_PROFILE_RECORD_KEY);
      req.onsuccess = () => {
        const stored = req.result as Partial<TasteProfile> | undefined;
        if (stored && (Number(stored.updatedAt) || 0) >= (local.updatedAt || 0)) {
          const merged = sanitizeProfile({
            ...local,
            ...stored,
            lastPlayedAt: { ...local.lastPlayedAt, ...(stored.lastPlayedAt || {}) },
          });
          memoryProfile = merged;
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(
                TASTE_PROFILE_STORAGE_KEY,
                JSON.stringify(merged)
              );
            } catch {
              // ignore
            }
          }
          resolve(merged);
        } else {
          memoryProfile = local;
          persistTasteProfileToIdb(local);
          resolve(local);
        }
      };
      req.onerror = () => {
        memoryProfile = local;
        resolve(local);
      };
    } catch {
      memoryProfile = local;
      resolve(local);
    }
  });
}

export function readTasteProfile(): TasteProfile {
  if (memoryProfile) return memoryProfile;
  if (typeof window === 'undefined') return emptyTasteProfile();
  try {
    const raw = window.localStorage.getItem(TASTE_PROFILE_STORAGE_KEY);
    if (!raw) {
      memoryProfile = emptyTasteProfile();
      return memoryProfile;
    }
    const parsed = JSON.parse(raw) as Partial<TasteProfile>;
    memoryProfile = sanitizeProfile(parsed);
    return memoryProfile;
  } catch {
    memoryProfile = emptyTasteProfile();
    return memoryProfile;
  }
}

function writeTasteProfile(profile: TasteProfile): TasteProfile {
  const sanitized = sanitizeProfile({ ...profile, updatedAt: Date.now() });
  memoryProfile = sanitized;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        TASTE_PROFILE_STORAGE_KEY,
        JSON.stringify(sanitized)
      );
    } catch {
      // ignore storage quota errors
    }
  }
  persistTasteProfileToIdb(sanitized);
  return sanitized;
}

export function clearTasteProfileStore(): TasteProfile {
  const empty = emptyTasteProfile();
  memoryProfile = empty;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(TASTE_PROFILE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  persistTasteProfileToIdb(empty);
  return empty;
}

function applySignalToProfile(
  track: Track,
  delta: number
): TasteProfile {
  const current = readTasteProfile();
  const profile: TasteProfile = {
    trackScores: { ...current.trackScores },
    artistScores: { ...current.artistScores },
    languageScores: { ...current.languageScores },
    albumScores: { ...current.albumScores },
    moodScores: { ...current.moodScores },
    subgenreScores: { ...current.subgenreScores },
    recentPlayedIds: [...current.recentPlayedIds],
    lastPlayedAt: { ...current.lastPlayedAt },
    updatedAt: Date.now(),
  };

  const trackKey = track.id;
  const artistKey = getPrimaryArtistKey(track);
  const langKey = getTrackLangKey(track);
  const albumKey = getTrackAlbumKey(track);
  const subgenreKey = normalizeKey(deriveTrackSubgenre(track));
  const folkKey = normalizeKey(track.folkForm);
  const discoveryMoods =
    track.discoveryMoods && track.discoveryMoods.length > 0
      ? track.discoveryMoods
      : deriveDiscoveryMoods(
          track,
          deriveTrackEnergy(track),
          deriveTrackIsTrending(track)
        );

  if (trackKey) {
    profile.trackScores[trackKey] = clampScore(
      (profile.trackScores[trackKey] || 0) + delta
    );
  }
  if (artistKey) {
    profile.artistScores[artistKey] = clampScore(
      (profile.artistScores[artistKey] || 0) + delta * 0.85
    );
  }
  if (langKey) {
    profile.languageScores[langKey] = clampScore(
      (profile.languageScores[langKey] || 0) + delta * 0.65
    );
  }
  if (albumKey) {
    profile.albumScores[albumKey] = clampScore(
      (profile.albumScores[albumKey] || 0) + delta * 0.5
    );
  }
  if (subgenreKey) {
    profile.subgenreScores[subgenreKey] = clampScore(
      (profile.subgenreScores[subgenreKey] || 0) + delta * 0.5
    );
  }
  if (folkKey && folkKey !== subgenreKey) {
    profile.subgenreScores[folkKey] = clampScore(
      (profile.subgenreScores[folkKey] || 0) + delta * 0.5
    );
  }
  for (const mood of discoveryMoods) {
    const moodKey = normalizeKey(mood);
    if (!moodKey) continue;
    profile.moodScores[moodKey] = clampScore(
      (profile.moodScores[moodKey] || 0) + delta * 0.45
    );
  }

  return writeTasteProfile(profile);
}

/** +3 when a track is liked, -3 when unliked */
export function recordTasteLikeSignal(
  track: Track | null | undefined,
  isLiked: boolean
): TasteProfile {
  if (!track) return readTasteProfile();
  return applySignalToProfile(
    track,
    isLiked ? TASTE_SIGNAL_LIKE : -TASTE_SIGNAL_LIKE
  );
}

/** +2 when a song plays past 70% / to the end */
export function recordTasteComplete70Signal(
  track: Track | null | undefined
): TasteProfile {
  if (!track) return readTasteProfile();
  return applySignalToProfile(track, TASTE_SIGNAL_COMPLETE_70);
}

/** -3 when a song is skipped within the first 10 seconds */
export function recordTasteEarlySkipSignal(
  track: Track | null | undefined
): TasteProfile {
  if (!track) return readTasteProfile();
  return applySignalToProfile(track, TASTE_SIGNAL_EARLY_SKIP_10S);
}

/** Syncs recentPlayedIds (last 40) AND exact play timestamps (for 24h exclusion) into IndexedDB */
export function recordTastePlayedTrack(
  track: Track | null | undefined,
  nowMs = Date.now()
): TasteProfile {
  const current = readTasteProfile();
  if (!track?.id) return current;
  const updatedRecent = recordRecentPlayedId(track.id).slice(0, MAX_RECENT_HISTORY);
  const next: TasteProfile = {
    ...current,
    recentPlayedIds: updatedRecent,
    lastPlayedAt: { ...current.lastPlayedAt, [track.id]: nowMs },
  };
  return writeTasteProfile(next);
}

/** Returns true if a track was played within the last 24 hours */
export function isPlayedWithinLast24Hours(
  trackId: string,
  profile: TasteProfile,
  externalLastPlayedAt?: Record<string, number>,
  nowMs = Date.now()
): boolean {
  const ts = Math.max(
    Number(profile.lastPlayedAt?.[trackId]) || 0,
    Number(externalLastPlayedAt?.[trackId]) || 0
  );
  if (ts <= 0) return false;
  return nowMs - ts < TWENTY_FOUR_HOURS_MS;
}

/**
 * Exact Spotify-style local similarity scorer between a candidate song and a seed/anchor song:
 * - Same artist: +5
 * - Same language: +3
 * - Same album: +4
 * - Same genre/mood tag: +2
 * - Release year within 2 years: +1
 * Plus taste-profile affinity & optional Deezer related-artist boost.
 */
export function scoreTrackSimilarity(
  candidate: Track,
  seed: Track,
  profile?: TasteProfile,
  relatedArtistsMap?: Record<string, string[]>
): { score: number; reason: string } {
  let score = 0;
  let reason = 'Similar vibe';

  const candArtist = getPrimaryArtistKey(candidate);
  const seedArtist = getPrimaryArtistKey(seed);
  const candLang = getTrackLangKey(candidate);
  const seedLang = getTrackLangKey(seed);
  const candAlbum = getTrackAlbumKey(candidate);
  const seedAlbum = getTrackAlbumKey(seed);

  if (candArtist && seedArtist && candArtist === seedArtist) {
    score += SCORE_SAME_ARTIST;
    reason = `More from ${parseTrackEntities(candidate).primaryArtist || candidate.artist}`;
  } else if (candArtist && seedArtist && relatedArtistsMap) {
    const peers = relatedArtistsMap[seedArtist] || [];
    if (peers.some((p) => normalizeKey(p) === candArtist)) {
      score += 3.5;
      reason = `Similar artist to ${parseTrackEntities(seed).primaryArtist || seed.artist}`;
    }
  } else if (
    candArtist &&
    seed.similarArtists?.some((p) => normalizeKey(p) === candArtist)
  ) {
    score += 3.5;
    reason = `Similar artist to ${parseTrackEntities(seed).primaryArtist || seed.artist}`;
  }

  if (candLang && seedLang && candLang === seedLang) {
    score += SCORE_SAME_LANGUAGE;
  }

  if (candAlbum && seedAlbum && candAlbum === seedAlbum) {
    score += SCORE_SAME_ALBUM;
    if (candidate.albumTitle) {
      reason = `From ${candidate.albumTitle}`;
    }
  }

  const candTags = getTrackTags(candidate);
  const seedTags = getTrackTags(seed);
  let matchedTag = '';
  for (const tag of candTags) {
    if (seedTags.has(tag)) {
      score += SCORE_SAME_GENRE_MOOD;
      if (!matchedTag) matchedTag = tag;
      break; // count genre/mood match at exact +2 weight
    }
  }
  if (matchedTag && reason === 'Similar vibe') {
    reason = `Shared ${matchedTag} style`;
  }

  const candYear = Number(candidate.releaseYear) || 0;
  const seedYear = Number(seed.releaseYear) || 0;
  if (candYear > 0 && seedYear > 0 && Math.abs(candYear - seedYear) <= 2) {
    score += SCORE_RELEASE_WITHIN_2_YEARS;
  }

  if (profile) {
    score += (profile.trackScores[candidate.id] || 0) * 0.4;
    score += (profile.artistScores[candArtist] || 0) * 0.25;
    score += (profile.languageScores[candLang] || 0) * 0.2;
  }

  return { score, reason };
}

/**
 * Computes a unified taste-affinity score for any catalog track using the exact
 * requested rule weights against the user's IndexedDB taste profile:
 * - Matching top/liked artist: +5
 * - Matching preferred language: +3
 * - Matching liked/played album: +4
 * - Matching genre/mood tags: +2
 * - Release year within 2 years of current year: +1
 * Plus direct feedback weights (like/complete boosts, <10s skip penalty).
 */
export function scoreTrackWithTasteProfile(
  track: Track,
  profile: TasteProfile,
  options: {
    selectedArtistNamesLower?: Set<string>;
    preferredLanguagesLower?: Set<string>;
    activeMood?: 'All' | DiscoveryMood;
    currentYear?: number;
  } = {}
): number {
  const artistKey = getPrimaryArtistKey(track);
  const langKey = getTrackLangKey(track);
  const albumKey = getTrackAlbumKey(track);
  const subgenreKey = normalizeKey(deriveTrackSubgenre(track));
  const discoveryMoods =
    track.discoveryMoods && track.discoveryMoods.length > 0
      ? track.discoveryMoods
      : deriveDiscoveryMoods(
          track,
          deriveTrackEnergy(track),
          deriveTrackIsTrending(track)
        );
  const currentYear = options.currentYear || new Date().getFullYear();

  let score = 0;

  // Same/favorite artist (+5 base match + learned weight)
  const artWeight = profile.artistScores[artistKey] || 0;
  if (options.selectedArtistNamesLower?.has(artistKey) || artWeight > 0) {
    score += SCORE_SAME_ARTIST;
  } else if (
    track.similarArtists &&
    options.selectedArtistNamesLower &&
    track.similarArtists.some((peer) =>
      options.selectedArtistNamesLower!.has(normalizeKey(peer))
    )
  ) {
    score += 3.0;
  }
  score += artWeight * 1.2;

  // Same/preferred language (+3 base match + learned weight)
  const langWeight = profile.languageScores[langKey] || 0;
  if (options.preferredLanguagesLower?.has(langKey) || langWeight > 0) {
    score += SCORE_SAME_LANGUAGE;
  }
  score += langWeight * 0.8;

  // Same/favorite album (+4 base match + learned weight)
  const albWeight = profile.albumScores[albumKey] || 0;
  if (albWeight > 0) {
    score += SCORE_SAME_ALBUM;
  }
  score += albWeight * 0.7;

  // Same genre / mood tags (+2 base match + learned weight)
  const subWeight = profile.subgenreScores[subgenreKey] || 0;
  const moodWeightSum = discoveryMoods.reduce(
    (sum, m) => sum + (profile.moodScores[normalizeKey(m)] || 0),
    0
  );
  if (subWeight > 0 || moodWeightSum > 0) {
    score += SCORE_SAME_GENRE_MOOD;
  }
  score += subWeight * 0.6 + moodWeightSum * 0.4;

  // Release year within 2 years (+1)
  const yr = Number(track.releaseYear) || 0;
  if (yr > 0 && Math.abs(currentYear - yr) <= 2) {
    score += SCORE_RELEASE_WITHIN_2_YEARS;
  }

  // Direct track feedback score (+3 likes, +2 completes, -3 early skips)
  score += (profile.trackScores[track.id] || 0) * 1.8;

  // Trending boost for cold start / discovery momentum
  if (track.isTrending) {
    score += 1.5;
  }

  // Active mood alignment boost
  if (
    options.activeMood &&
    options.activeMood !== 'All' &&
    discoveryMoods.includes(options.activeMood)
  ) {
    score += 4.0;
  }

  // Anti-repeat cooldown across recent history
  const recentIdx = profile.recentPlayedIds.indexOf(track.id);
  if (recentIdx >= 0) {
    if (recentIdx < 6) score -= 18;
    else if (recentIdx < 16) score -= 10;
    else score -= 4.5;
  }

  return score;
}

/**
 * Ensures the same primary artist NEVER appears more than `maxConsecutive` times in a row.
 */
export function enforceMaxConsecutiveArtist<T extends Track>(
  tracks: T[],
  maxConsecutive = 2
): T[] {
  if (tracks.length <= maxConsecutive) return tracks;
  const remaining = [...tracks];
  const result: T[] = [];

  while (remaining.length > 0) {
    const tail = result.slice(-maxConsecutive);
    const tailArtists = tail.map((t) => getPrimaryArtistKey(t));
    const lockedArtist =
      tail.length === maxConsecutive &&
      tailArtists[0] &&
      tailArtists.every((a) => a === tailArtists[0])
        ? tailArtists[0]
        : '';

    let pickIdx = lockedArtist
      ? remaining.findIndex((t) => {
          const a = getPrimaryArtistKey(t);
          return !a || a !== lockedArtist;
        })
      : 0;
    if (pickIdx < 0) pickIdx = 0;

    const [chosen] = remaining.splice(pickIdx, 1);
    result.push(chosen);
  }

  return result;
}

/**
 * Prevents consecutive back-to-back songs by the same primary artist while
 * keeping higher-scored tracks near the front.
 */
export function spaceOutArtistsWithAntiRepeat(tracks: Track[]): Track[] {
  return enforceMaxConsecutiveArtist(tracks, 1);
}

/**
 * Mixes roughly `ratio` (~20%) of items from outside the user's usual taste
 * evenly into a ranked recommendation list so discovery stays fresh.
 */
export function injectOutOfTasteMix<T>(
  primary: T[],
  outsidePool: T[],
  getId: (item: T) => string,
  limit: number,
  ratio = 0.2
): T[] {
  if (limit <= 0) return [];
  const targetOutside = Math.max(0, Math.round(limit * ratio));
  if (targetOutside === 0 || outsidePool.length === 0) {
    return primary.slice(0, limit);
  }

  const used = new Set<string>();
  const primarySlice: T[] = [];
  for (const item of primary) {
    const id = getId(item);
    if (!id || used.has(id)) continue;
    used.add(id);
    primarySlice.push(item);
    if (primarySlice.length >= limit - targetOutside) break;
  }

  const outsideSlice: T[] = [];
  for (const item of outsidePool) {
    const id = getId(item);
    if (!id || used.has(id)) continue;
    used.add(id);
    outsideSlice.push(item);
    if (outsideSlice.length >= targetOutside) break;
  }

  // If outside pool was smaller than targetOutside, top up from remaining primary
  if (primarySlice.length + outsideSlice.length < limit) {
    for (const item of primary) {
      const id = getId(item);
      if (!id || used.has(id)) continue;
      used.add(id);
      primarySlice.push(item);
      if (primarySlice.length + outsideSlice.length >= limit) break;
    }
  }

  // Interleave ~1 outside item every 4 primary items
  const combined: T[] = [];
  let p = 0;
  let o = 0;
  while (combined.length < limit && (p < primarySlice.length || o < outsideSlice.length)) {
    for (let k = 0; k < 4 && p < primarySlice.length && combined.length < limit; k += 1) {
      combined.push(primarySlice[p++]);
    }
    if (o < outsideSlice.length && combined.length < limit) {
      combined.push(outsideSlice[o++]);
    }
  }
  return combined;
}

/**
 * Builds an autoplay Song Radio batch (default: 10 tracks at a time):
 * - Ranked by exact local similarity weights (+5 artist, +3 language, +4 album, +2 genre/mood, +1 year)
 * - Enriched with cached Deezer related artists when available
 * - Excludes tracks already in queue and tracks played in the last 24h (falls back if catalog small)
 * - Never repeats the same artist more than twice in a row
 */
export function buildSongRadioQueue(
  seedTrack: Track,
  catalog: Track[],
  profile: TasteProfile,
  options: {
    excludeIds?: Set<string>;
    relatedArtistsMap?: Record<string, string[]>;
    externalLastPlayedAt?: Record<string, number>;
    limit?: number;
  } = {}
): Track[] {
  const limit = options.limit ?? 10;
  const exclude = new Set<string>(options.excludeIds || []);
  exclude.add(seedTrack.id);

  const playable = catalog.filter((t) => Boolean(t?.id && (t.youtubeId || t.audioUrl)));
  const freshPool = playable.filter(
    (t) =>
      !exclude.has(t.id) &&
      !isPlayedWithinLast24Hours(t.id, profile, options.externalLastPlayedAt)
  );
  // Only fall back to 24h-excluded tracks if fresh pool isn't large enough
  const fallbackPool =
    freshPool.length < limit
      ? playable.filter(
          (t) => !exclude.has(t.id) && !freshPool.some((f) => f.id === t.id)
        )
      : [];

  const scoredFresh = freshPool
    .map((track) => ({
      track,
      score: scoreTrackSimilarity(
        track,
        seedTrack,
        profile,
        options.relatedArtistsMap
      ).score,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.track);

  const scoredFallback = fallbackPool
    .map((track) => ({
      track,
      score: scoreTrackSimilarity(
        track,
        seedTrack,
        profile,
        options.relatedArtistsMap
      ).score,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.track);

  const combined = [...scoredFresh, ...scoredFallback];
  const spaced = enforceMaxConsecutiveArtist(combined, 2);
  return spaced.slice(0, limit);
}
