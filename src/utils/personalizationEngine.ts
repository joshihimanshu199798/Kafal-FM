import { ArtistProfile, LanguageId, Track } from '../data/tracks';
import {
  filterTracksBySelectedLanguagesStrict,
  getTrackLanguageId,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { CatalogAlbum } from './albumGroupingEngine';
import {
  getCurrentYear,
  getDynamicDisplayYear,
  getVerifiedReleaseYear,
  isClassicOrRetroTrack,
  parseTrackReleaseTimestamp,
} from './freshnessEngine';
import { parseTrackEntities } from './trackMetadataParser';
import {
  deduplicateTrackList,
  isTrackUsed,
  markTrackUsed,
} from './exploreDeduplication';
import {
  TasteProfile,
  injectOutOfTasteMix,
  isPlayedWithinLast24Hours,
  scoreTrackSimilarity,
} from './tasteScoringEngine';

export const LISTENING_SIGNALS_STORAGE_KEY = 'kafal_listening_signals_v1';
export const DISCOVER_WEEKLY_STORAGE_KEY = 'kafal_discover_weekly_v2';
export const DISCOVER_WEEKLY_SALT_KEY = 'kafal_discover_weekly_salt_v1';
export const RELEASE_RADAR_SEEN_KEY = 'kafal_release_radar_seen_v1';
export const PERSONALIZATION_CACHE_KEY = 'kafal_personalization_bundle_cache_v4';

export type TimeOfDayBucket = 'morning' | 'afternoon' | 'evening' | 'night';

export interface ListeningSignalsStore {
  skips: Record<string, number>;
  completedPlays: Record<string, number>;
  dislikedIds: string[];
  likedTimestamps: Record<string, number>;
  lastPlayedAt: Record<string, number>;
  albumPlays: Record<string, number>;
  timeOfDayPlays: Record<TimeOfDayBucket, number>;
  updatedAt: number;
}

export interface PersonalizedSongItem {
  track: Track;
  reason: string;
  score: number;
}

export interface PersonalizedSongShelf {
  id:
    | 'made-for-you'
    | 'discover-weekly'
    | 'release-radar'
    | 'because-artist'
    | 'more-like-song'
    | 'daily-mix'
    | 'daily-mix-1'
    | 'daily-mix-2'
    | 'daily-mix-3'
    | 'from-artists-you-follow'
    | 'new-releases-language'
    | 'hidden-gems'
    | 'trending-language'
    | 'all-time-favorites'
    | 'songs-you-missed';
  title: string;
  subtitle: string;
  items: PersonalizedSongItem[];
  weekKey?: string;
  refreshLabel?: string;
  newReleaseCount?: number;
}

export interface PersonalizedAlbumItem {
  album: CatalogAlbum;
  reason: string;
  score: number;
}

export interface PersonalizedAlbumShelf {
  id:
    | 'albums-picked-for-you'
    | 'albums-love-artist'
    | 'albums-similar-favorites'
    | 'albums-new-for-you'
    | 'albums-classics'
    | 'albums-hidden-gems'
    | 'albums-trending'
    | 'albums-recently-discovered';
  title: string;
  subtitle: string;
  items: PersonalizedAlbumItem[];
}

export interface DiscoverWeeklyPlaylist {
  weekKey: string;
  generatedAt: number;
  refreshLabel: string;
  languageSignature: string;
  trackIds: string[];
  reasonsByTrackId: Record<string, string>;
}

export interface PersonalizationBundle {
  discoverWeekly: PersonalizedSongShelf;
  releaseRadar: PersonalizedSongShelf;
  songShelves: PersonalizedSongShelf[];
  albumShelves: PersonalizedAlbumShelf[];
  newReleaseAlbumCount: number;
  hasListeningHistory: boolean;
}

export function getCurrentTimeOfDayBucket(): TimeOfDayBucket {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 12) return 'morning';
  if (hr >= 12 && hr < 17) return 'afternoon';
  if (hr >= 17 && hr < 22) return 'evening';
  return 'night';
}

export function getIsoWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getNextWeeklyRefreshLabel(date = new Date()): string {
  const nextMonday = new Date(date);
  const day = nextMonday.getDay();
  const daysUntilMonday = day === 0 ? 1 : 8 - day;
  nextMonday.setDate(nextMonday.getDate() + daysUntilMonday);
  return nextMonday.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function emptySignals(): ListeningSignalsStore {
  return {
    skips: {},
    completedPlays: {},
    dislikedIds: [],
    likedTimestamps: {},
    lastPlayedAt: {},
    albumPlays: {},
    timeOfDayPlays: { morning: 0, afternoon: 0, evening: 0, night: 0 },
    updatedAt: Date.now(),
  };
}

let cachedSignals: ListeningSignalsStore | null = null;

export function readListeningSignals(): ListeningSignalsStore {
  if (cachedSignals) return cachedSignals;
  if (typeof window === 'undefined') return emptySignals();
  try {
    const raw = window.localStorage.getItem(LISTENING_SIGNALS_STORAGE_KEY);
    if (!raw) {
      cachedSignals = emptySignals();
      return cachedSignals;
    }
    const parsed = JSON.parse(raw) as Partial<ListeningSignalsStore>;
    cachedSignals = {
      skips: parsed.skips && typeof parsed.skips === 'object' ? parsed.skips : {},
      completedPlays:
        parsed.completedPlays && typeof parsed.completedPlays === 'object'
          ? parsed.completedPlays
          : {},
      dislikedIds: Array.isArray(parsed.dislikedIds) ? parsed.dislikedIds : [],
      likedTimestamps:
        parsed.likedTimestamps && typeof parsed.likedTimestamps === 'object'
          ? parsed.likedTimestamps
          : {},
      lastPlayedAt:
        parsed.lastPlayedAt && typeof parsed.lastPlayedAt === 'object'
          ? parsed.lastPlayedAt
          : {},
      albumPlays:
        parsed.albumPlays && typeof parsed.albumPlays === 'object'
          ? parsed.albumPlays
          : {},
      timeOfDayPlays: {
        morning: Number(parsed.timeOfDayPlays?.morning) || 0,
        afternoon: Number(parsed.timeOfDayPlays?.afternoon) || 0,
        evening: Number(parsed.timeOfDayPlays?.evening) || 0,
        night: Number(parsed.timeOfDayPlays?.night) || 0,
      },
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
    return cachedSignals;
  } catch {
    cachedSignals = emptySignals();
    return cachedSignals;
  }
}

let signalsWriteTimer: number | null = null;
function persistListeningSignals(next: ListeningSignalsStore): void {
  next.updatedAt = Date.now();
  cachedSignals = next;
  if (typeof window === 'undefined') return;
  if (signalsWriteTimer !== null) return;
  signalsWriteTimer = window.setTimeout(() => {
    signalsWriteTimer = null;
    try {
      window.localStorage.setItem(
        LISTENING_SIGNALS_STORAGE_KEY,
        JSON.stringify(cachedSignals || next)
      );
    } catch {
      // ignore storage quota errors
    }
  }, 350);
}

export function recordSignalPlayStart(track: Track | null | undefined): void {
  if (!track?.id) return;
  const s = readListeningSignals();
  s.lastPlayedAt[track.id] = Date.now();
  const bucket = getCurrentTimeOfDayBucket();
  s.timeOfDayPlays[bucket] = (s.timeOfDayPlays[bucket] || 0) + 1;
  if (track.albumId) {
    s.albumPlays[track.albumId] = (s.albumPlays[track.albumId] || 0) + 1;
  }
  persistListeningSignals(s);
}

export function recordSignalSkip(track: Track | null | undefined): void {
  if (!track?.id) return;
  const s = readListeningSignals();
  s.skips[track.id] = (s.skips[track.id] || 0) + 1;
  persistListeningSignals(s);
}

export function recordSignalCompleted(track: Track | null | undefined): void {
  if (!track?.id) return;
  const s = readListeningSignals();
  s.completedPlays[track.id] = (s.completedPlays[track.id] || 0) + 1;
  persistListeningSignals(s);
}

export function recordSignalLike(trackId: string, isLiked: boolean): void {
  if (!trackId) return;
  const s = readListeningSignals();
  if (isLiked) {
    s.likedTimestamps[trackId] = Date.now();
    s.dislikedIds = s.dislikedIds.filter((id) => id !== trackId);
  } else {
    delete s.likedTimestamps[trackId];
  }
  persistListeningSignals(s);
}

export function toggleSignalDislike(trackId: string): boolean {
  if (!trackId) return false;
  const s = readListeningSignals();
  const exists = s.dislikedIds.includes(trackId);
  s.dislikedIds = exists
    ? s.dislikedIds.filter((id) => id !== trackId)
    : [...s.dislikedIds, trackId];
  persistListeningSignals(s);
  return !exists;
}

function readDiscoverWeeklySalt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    return Number(window.localStorage.getItem(DISCOVER_WEEKLY_SALT_KEY)) || 0;
  } catch {
    return 0;
  }
}

let lastDiscoverWeeklyExcludedIds = new Set<string>();

export function refreshDiscoverWeekly(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const existing = readPersistedDiscoverWeekly();
    lastDiscoverWeeklyExcludedIds = new Set(existing?.trackIds || []);
    const nextSalt = readDiscoverWeeklySalt() + 1;
    window.localStorage.setItem(DISCOVER_WEEKLY_SALT_KEY, String(nextSalt));
    window.localStorage.removeItem(DISCOVER_WEEKLY_STORAGE_KEY);
    return nextSalt;
  } catch {
    return 0;
  }
}

export function resetRecommendationsCache(): void {
  lastDiscoverWeeklyExcludedIds = new Set();
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DISCOVER_WEEKLY_STORAGE_KEY);
    window.localStorage.removeItem(DISCOVER_WEEKLY_SALT_KEY);
    window.localStorage.removeItem(RELEASE_RADAR_SEEN_KEY);
  } catch {
    // ignore
  }
}

export function resetPersonalizationHistory(): void {
  cachedSignals = emptySignals();
  if (signalsWriteTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(signalsWriteTimer);
    signalsWriteTimer = null;
  }
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LISTENING_SIGNALS_STORAGE_KEY);
    window.localStorage.removeItem(DISCOVER_WEEKLY_STORAGE_KEY);
    window.localStorage.removeItem(RELEASE_RADAR_SEEN_KEY);
    window.localStorage.removeItem('kafal_taste_profile_v1');
    window.localStorage.removeItem('recentPlayedIds');
  } catch {
    // ignore
  }
}

function deterministicHash(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function cleanArtistKey(track: Track): string {
  const parsed = parseTrackEntities(track);
  return (parsed.primaryArtist || track.artist || '').trim().toLowerCase();
}

function cleanArtistLabel(track: Track): string {
  const parsed = parseTrackEntities(track);
  return (parsed.primaryArtist || track.artist || 'Artist').trim();
}

function formatVerifiedReleaseBadge(track: Track): string {
  if (track.releaseDate) {
    const ms = Date.parse(track.releaseDate);
    if (Number.isFinite(ms)) {
      return new Date(ms).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  const yr = getDynamicDisplayYear(track);
  if (yr) return yr;
  return '';
}

function isGenuinelyRecentRelease(track: Track, currentYear: number): boolean {
  if (isClassicOrRetroTrack(track)) return false;
  const yr = getVerifiedReleaseYear(track);
  if (yr !== null && yr >= currentYear) return true;
  if (track.isLatestRelease && (yr === null || yr >= currentYear - 1)) return true;
  if (track.releaseDate) {
    const ms = Date.parse(track.releaseDate);
    if (Number.isFinite(ms)) {
      const ageDays = (Date.now() - ms) / 86400000;
      if (ageDays <= 365) return true;
    }
  }
  if (yr !== null && yr >= currentYear - 1) return true;
  return false;
}

function diversifyByArtist<T>(
  items: T[],
  getArtist: (item: T) => string,
  limit: number,
  maxPerArtist = 1
): T[] {
  const result: T[] = [];
  const counts = new Map<string, number>();
  const deferred: T[] = [];

  for (const item of items) {
    if (result.length >= limit) break;
    const key = getArtist(item).trim().toLowerCase();
    const used = counts.get(key) || 0;
    if (key && used >= maxPerArtist) {
      deferred.push(item);
      continue;
    }
    counts.set(key, used + 1);
    result.push(item);
  }

  for (const item of deferred) {
    if (result.length >= limit) break;
    result.push(item);
  }

  return result;
}

function readPersistedDiscoverWeekly(): DiscoverWeeklyPlaylist | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DISCOVER_WEEKLY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiscoverWeeklyPlaylist;
    if (
      parsed &&
      typeof parsed.weekKey === 'string' &&
      Array.isArray(parsed.trackIds) &&
      parsed.trackIds.length > 0
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writePersistedDiscoverWeekly(pl: DiscoverWeeklyPlaylist): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DISCOVER_WEEKLY_STORAGE_KEY, JSON.stringify(pl));
  } catch {
    // ignore
  }
}

export interface ComputePersonalizationInput {
  allTracks: Track[];
  allArtists: ArtistProfile[];
  allScopedAlbums: CatalogAlbum[];
  selectedLanguages: LanguageId[];
  selectedArtists: string[];
  likedIds: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  savedAlbumIds: string[];
  tasteProfile: TasteProfile;
  currentTrack: Track | null;
  signals?: ListeningSignalsStore;
  weekKeyOverride?: string;
  relatedArtistsMap?: Record<string, string[]>;
  extraSimilarTracks?: Track[];
}

export function buildPersonalizationBundle({
  allTracks,
  allArtists,
  allScopedAlbums,
  selectedLanguages,
  selectedArtists,
  likedIds,
  recentTrackIds,
  playCounts,
  savedAlbumIds,
  tasteProfile,
  currentTrack,
  signals: externalSignals,
  weekKeyOverride,
  relatedArtistsMap,
  extraSimilarTracks = [],
}: ComputePersonalizationInput): PersonalizationBundle {
  const signals = externalSignals || readListeningSignals();
  const currentYear = getCurrentYear();
  const weekKey = weekKeyOverride || getIsoWeekKey();
  const refreshLabel = getNextWeeklyRefreshLabel();
  const languageSignature = [...selectedLanguages]
    .map((l) => l.trim().toLowerCase())
    .sort()
    .join(',');

  // Strictly language-locked + normalized title/artist deduplicated catalog
  const scopedTracks = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(allTracks, selectedLanguages)
  );
  const dislikedSet = new Set(signals.dislikedIds);
  const likedSet = new Set(likedIds);
  const recentSet = new Set(recentTrackIds.slice(0, 12));
  const savedAlbumSet = new Set(savedAlbumIds);
  const trackById = new Map<string, Track>();
  for (const t of scopedTracks) trackById.set(t.id, t);

  const selectedArtistIdSet = new Set(selectedArtists);
  const followedArtistNames = new Set<string>();
  for (const a of allArtists) {
    if (selectedArtistIdSet.has(a.id) && a.name.trim()) {
      followedArtistNames.add(a.name.trim().toLowerCase());
    }
  }

  // Build real user affinity maps strictly from actual history
  const artistAffinity = new Map<string, number>();
  const artistLabelMap = new Map<string, string>();
  const genreAffinity = new Map<string, number>();
  const moodAffinity = new Map<string, number>();
  const instAffinity = new Map<string, number>();
  const languageAffinity = new Map<string, number>();

  const bump = (map: Map<string, number>, key: string | undefined, delta: number) => {
    const clean = (key || '').trim().toLowerCase();
    if (!clean) return;
    map.set(clean, (map.get(clean) || 0) + delta);
  };

  for (const id of likedIds) {
    const t = trackById.get(id);
    if (!t) continue;
    const ak = cleanArtistKey(t);
    bump(artistAffinity, ak, 6.0);
    if (ak) artistLabelMap.set(ak, cleanArtistLabel(t));
    bump(genreAffinity, t.folkForm, 4.0);
    bump(languageAffinity, getTrackLanguageId(t), 2.5);
    for (const m of t.moods || []) bump(moodAffinity, m, 2.8);
    for (const inst of t.instruments || []) bump(instAffinity, inst, 1.8);
  }

  for (const [id, count] of Object.entries(playCounts)) {
    if (!count || count <= 0) continue;
    const t = trackById.get(id);
    if (!t) continue;
    const mult = Math.min(4.0, Math.log2(1 + count));
    const ak = cleanArtistKey(t);
    bump(artistAffinity, ak, 3.2 * mult);
    if (ak && !artistLabelMap.has(ak)) artistLabelMap.set(ak, cleanArtistLabel(t));
    bump(genreAffinity, t.folkForm, 2.2 * mult);
    bump(languageAffinity, getTrackLanguageId(t), 1.4 * mult);
    for (const m of t.moods || []) bump(moodAffinity, m, 1.2 * mult);
  }

  for (const [id, compCount] of Object.entries(signals.completedPlays)) {
    if (!compCount) continue;
    const t = trackById.get(id);
    if (!t) continue;
    bump(artistAffinity, cleanArtistKey(t), Math.min(5, compCount * 1.6));
  }

  for (const [id, skipCount] of Object.entries(signals.skips)) {
    if (!skipCount) continue;
    const t = trackById.get(id);
    if (!t) continue;
    bump(artistAffinity, cleanArtistKey(t), -Math.min(4, skipCount * 0.9));
  }

  for (const artistName of followedArtistNames) {
    bump(artistAffinity, artistName, 7.5);
  }

  const hasListeningHistory =
    likedIds.some((id) => trackById.has(id)) ||
    recentTrackIds.some((id) => trackById.has(id)) ||
    Object.keys(playCounts).some((id) => (playCounts[id] || 0) > 0 && trackById.has(id)) ||
    followedArtistNames.size > 0;

  // Deterministic transparent scoring for any track
  const scoreTrack = (t: Track, seedTag: string): { score: number; reason: string } => {
    const ak = cleanArtistKey(t);
    const al = cleanArtistLabel(t);
    const langId = getTrackLanguageId(t);
    const langLabel = getTrackLanguageLabel(t) || 'your language';
    const isLiked = likedSet.has(t.id);
    const isFollowed =
      followedArtistNames.has(ak) || (Boolean(t.artistId) && selectedArtistIdSet.has(t.artistId!));
    const plays = playCounts[t.id] || 0;
    const skips = signals.skips[t.id] || 0;
    const completes = signals.completedPlays[t.id] || 0;
    const releaseYr = getVerifiedReleaseYear(t);

    let score = 0;
    const artScore = artistAffinity.get(ak) || 0;
    const genScore = genreAffinity.get((t.folkForm || '').toLowerCase()) || 0;
    const tasteScore = (tasteProfile.trackScores[t.id] || 0) * 1.5;
    let moodScore = 0;
    let topMood = '';
    for (const m of t.moods || []) {
      const val = moodAffinity.get(m.toLowerCase()) || 0;
      moodScore += val;
      if (!topMood && val > 0) topMood = m;
    }
    let instScore = 0;
    for (const inst of t.instruments || []) {
      instScore += instAffinity.get(inst.toLowerCase()) || 0;
    }

    score += artScore * 1.4;
    score += genScore * 0.9;
    score += moodScore * 0.7;
    score += instScore * 0.45;
    score += (languageAffinity.get(langId) || 0) * 0.5;
    score += tasteScore;
    score += completes * 1.8;
    score -= skips * 2.4;
    if (isFollowed) score += 6.5;
    if (isLiked) score += 2.0;
    if (recentSet.has(t.id)) score -= 3.5;
    if (plays >= 8) score -= 2.2; // prevent overplayed tracks hogging discovery shelves
    if (releaseYr !== null && releaseYr >= currentYear) score += 4.2;
    else if (releaseYr === currentYear - 1) score += 2.0;
    if (t.isTrending) score += 2.5;
    // Small deterministic tie-breaker per shelf & week
    score += deterministicHash(`${seedTag}:${t.id}`) * 1.2;

    let reason = `Popular in ${langLabel}`;
    if (isFollowed) {
      reason = `Because you follow ${al}`;
    } else if (artScore >= 4 && al) {
      reason = `Because you listen to ${al}`;
    } else if (genScore >= 3 && t.folkForm) {
      reason = `${t.folkForm} pick`;
    } else if (topMood) {
      reason = `${topMood} vibe`;
    } else if (releaseYr !== null && releaseYr >= currentYear) {
      reason = `New ${releaseYr} release`;
    } else if (isClassicOrRetroTrack(t)) {
      reason = `${langLabel} classic`;
    }

    return { score, reason };
  };

  // Top anchor artist for "Because You Listen To..."
  const rankedArtists = Array.from(artistAffinity.entries())
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);
  const topArtistKey = rankedArtists[0]?.[0] || '';
  const topArtistName =
    artistLabelMap.get(topArtistKey) ||
    allArtists.find((a) => a.name.toLowerCase() === topArtistKey)?.name ||
    '';

  const activePool = scopedTracks.filter((t) => !dislikedSet.has(t.id));

  // Enforce 24-hour anti-repeat across discovery recommendations (with small-catalog fallback)
  const fresh24hPool = activePool.filter(
    (t) => !isPlayedWithinLast24Hours(t.id, tasteProfile, signals.lastPlayedAt)
  );
  const recoPool = deduplicateTrackList(
    fresh24hPool.length >= 6 ? fresh24hPool : activePool
  );

  // Shared cross-shelf deduplication Set (stores track ID, youtubeId, and normalized title+artist keys)
  const usedExploreTrackKeys = new Set<string>();
  const takeUniqueItems = (
    candidates: PersonalizedSongItem[],
    limit: number,
    maxPerArtist = 2
  ): PersonalizedSongItem[] => {
    const unusedOnly = candidates.filter(
      (item) => !isTrackUsed(item.track, usedExploreTrackKeys)
    );
    const dedupedList: PersonalizedSongItem[] = [];
    const localSeen = new Set<string>();
    for (const item of unusedOnly) {
      if (isTrackUsed(item.track, localSeen)) continue;
      markTrackUsed(item.track, localSeen);
      dedupedList.push(item);
    }
    const picked = diversifyByArtist(
      dedupedList,
      (i) => cleanArtistKey(i.track),
      limit,
      maxPerArtist
    );
    for (const item of picked) {
      markTrackUsed(item.track, usedExploreTrackKeys);
    }
    return picked;
  };

  // Scale row capacity modestly on compact language catalogs so downstream rows still stay populated
  const compactCatalog = recoPool.length < 75;
  const standardRowLimit = compactCatalog ? 8 : 12;
  const mixRowLimit = compactCatalog ? 8 : 10;

  // Outside-usual-taste pool (~20% diversity injection for Made for You so carousels never feel repetitive)
  const outsidePoolItems: PersonalizedSongItem[] = recoPool
    .filter((t) => {
      const ak = cleanArtistKey(t);
      const artAffinity = artistAffinity.get(ak) || 0;
      const isFollowed = followedArtistNames.has(ak);
      const genAffinity = genreAffinity.get((t.folkForm || '').toLowerCase()) || 0;
      return !isFollowed && artAffinity <= 0 && genAffinity <= 0 && !likedSet.has(t.id);
    })
    .map((track) => ({
      track,
      score: deterministicHash(`outside-${weekKey}:${track.id}`),
      reason: `Fresh ${getTrackLanguageLabel(track) || 'music'} pick`,
    }))
    .sort((a, b) => b.score - a.score);

  const daySeed = new Date().toISOString().slice(0, 10);

  // Language & genre ranking for Daily Mixes + New Releases
  const langScoresMerged = new Map<string, number>();
  for (const [k, v] of languageAffinity.entries()) {
    langScoresMerged.set(k, (langScoresMerged.get(k) || 0) + v);
  }
  for (const [k, v] of Object.entries(tasteProfile.languageScores || {})) {
    langScoresMerged.set(k.toLowerCase(), (langScoresMerged.get(k.toLowerCase()) || 0) + v);
  }
  for (const lid of selectedLanguages) {
    const k = String(lid).trim().toLowerCase();
    if (!langScoresMerged.has(k)) langScoresMerged.set(k, 0.5);
  }
  for (const t of recoPool) {
    const lKey = getTrackLanguageId(t);
    if (lKey && !langScoresMerged.has(lKey)) {
      langScoresMerged.set(lKey, 0.25);
    }
  }

  const rankedMixLangs = Array.from(langScoresMerged.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);

  const getTrackGenreKey = (t: Track): string => {
    const raw = (t.folkForm || t.subgenre || '').trim().toLowerCase();
    if (!raw || raw === 'recommended' || raw === 'song' || raw === 'music') {
      return '';
    }
    return raw;
  };

  const toTitleCase = (val: string): string =>
    val
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

  // ------------------------------------------------------------------
  // 0. DAILY MIX 1, 2, 3 (Strict single language/genre bucket, >=6 tracks,
  //    zero duplicates, mix labels derived from actual track contents)
  // ------------------------------------------------------------------
  interface DailyMixBucket {
    langKey: string;
    genreKey?: string;
    priority: number;
  }

  const bucketCandidates: DailyMixBucket[] = [];
  const seenBucketKeys = new Set<string>();

  // Pair top user genres strictly within a single language when >= 6 tracks exist
  for (const lKey of rankedMixLangs) {
    const langTracks = recoPool.filter((t) => getTrackLanguageId(t) === lKey);
    if (langTracks.length < 6) continue;

    // Count subgenres/folkForms inside this single language only
    const genreCountsInLang = new Map<string, number>();
    for (const t of langTracks) {
      const gk = getTrackGenreKey(t);
      if (gk) {
        genreCountsInLang.set(gk, (genreCountsInLang.get(gk) || 0) + 1);
      }
    }
    const topLangGenres = Array.from(genreCountsInLang.entries())
      .filter(([, count]) => count >= 6)
      .sort((a, b) => {
        const affA = genreAffinity.get(a[0]) || 0;
        const affB = genreAffinity.get(b[0]) || 0;
        if (Math.abs(affB - affA) > 0.5) return affB - affA;
        return b[1] - a[1];
      });

    const langPri = (langScoresMerged.get(lKey) || 0) + langTracks.length * 0.05;

    // Always register the pure language bucket
    const langOnlyKey = `${lKey}::*`;
    if (!seenBucketKeys.has(langOnlyKey)) {
      seenBucketKeys.add(langOnlyKey);
      bucketCandidates.push({
        langKey: lKey,
        priority: langPri + 2,
      });
    }

    // If single language is rich enough, also offer specialized language+genre buckets (e.g., Haryanvi Trap)
    if (topLangGenres.length > 0 && langTracks.length >= 12) {
      for (const [gk] of topLangGenres.slice(0, 2)) {
        const bKey = `${lKey}::${gk}`;
        if (!seenBucketKeys.has(bKey)) {
          seenBucketKeys.add(bKey);
          bucketCandidates.push({
            langKey: lKey,
            genreKey: gk,
            priority: langPri + (genreAffinity.get(gk) || 0) + 1.5,
          });
        }
      }
    }
  }

  bucketCandidates.sort((a, b) => b.priority - a.priority);

  // Interleave buckets across different languages first so Daily Mix 1, 2, 3 highlight distinct languages/genres
  const orderedBuckets: DailyMixBucket[] = [];
  const usedBucketSig = new Set<string>();
  const bucketsByLang = new Map<string, DailyMixBucket[]>();
  for (const b of bucketCandidates) {
    const arr = bucketsByLang.get(b.langKey) || [];
    arr.push(b);
    bucketsByLang.set(b.langKey, arr);
  }
  const bucketLangOrder = Array.from(bucketsByLang.keys());
  let addedInRound = true;
  while (addedInRound && orderedBuckets.length < 8) {
    addedInRound = false;
    for (const lk of bucketLangOrder) {
      const q = bucketsByLang.get(lk);
      while (q && q.length > 0) {
        const nextB = q.shift()!;
        const sig = `${nextB.langKey}::${nextB.genreKey || '*'}`;
        if (!usedBucketSig.has(sig)) {
          usedBucketSig.add(sig);
          orderedBuckets.push(nextB);
          addedInRound = true;
          break;
        }
      }
    }
  }

  const dailyMixShelves: PersonalizedSongShelf[] = [];
  const pendingSmallBuckets: Array<{ langKey: string; tracks: Track[] }> = [];

  const finalizeMixFromTracks = (
    mixTracks: Track[],
    forcedGenreKey?: string
  ): PersonalizedSongShelf | null => {
    const uniqueUnused = deduplicateTrackList(mixTracks).filter(
      (t) => !isTrackUsed(t, usedExploreTrackKeys)
    );
    if (uniqueUnused.length < 6) return null;

    // Derive actual dominant language and genre directly from the tracks inside this mix
    const domLangCounts = new Map<string, { count: number; label: string }>();
    const domGenreCounts = new Map<string, number>();
    for (const t of uniqueUnused) {
      const lid = getTrackLanguageId(t) || 'music';
      const lLabel = getTrackLanguageLabel(t) || toTitleCase(lid);
      const prev = domLangCounts.get(lid);
      domLangCounts.set(lid, {
        count: (prev?.count || 0) + 1,
        label: prev?.label || lLabel,
      });
      const gk = getTrackGenreKey(t);
      if (gk) {
        domGenreCounts.set(gk, (domGenreCounts.get(gk) || 0) + 1);
      }
    }

    const topLang = Array.from(domLangCounts.entries()).sort(
      (a, b) => b[1].count - a[1].count
    )[0];
    const domLangId = topLang?.[0] || '';
    const domLangLabel = topLang?.[1].label || 'Music';

    // Guarantee single-language purity inside each Daily Mix
    const pureLangTracks = uniqueUnused.filter(
      (t) => !domLangId || getTrackLanguageId(t) === domLangId
    );
    if (pureLangTracks.length < 6) return null;

    const topGenreEntry = Array.from(domGenreCounts.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];
    const dominantGenre =
      forcedGenreKey &&
      pureLangTracks.every((t) => getTrackGenreKey(t) === forcedGenreKey)
        ? toTitleCase(forcedGenreKey)
        : topGenreEntry && topGenreEntry[1] / pureLangTracks.length >= 0.7
          ? toTitleCase(topGenreEntry[0])
          : '';

    const mixNum = dailyMixShelves.length + 1;
    const mixId = (`daily-mix-${mixNum}`) as
      | 'daily-mix-1'
      | 'daily-mix-2'
      | 'daily-mix-3';
    const shortBucketLabel =
      dominantGenre &&
      !dominantGenre.toLowerCase().includes(domLangLabel.toLowerCase())
        ? `${domLangLabel} ${dominantGenre}`
        : `${domLangLabel} mix`;
    const shortCardReason = dominantGenre
      ? `${shortBucketLabel} mix`
      : `${domLangLabel} mix`;

    const scoredCandidates = pureLangTracks
      .map((track) => ({
        track,
        score: scoreTrack(track, `dm${mixNum}-${daySeed}`).score,
        reason: shortCardReason,
      }))
      .sort((a, b) => b.score - a.score);

    const chosen = takeUniqueItems(scoredCandidates, mixRowLimit, 2);
    if (chosen.length < 6) {
      // Unlikely given pureLangTracks >= 6, guard cleanly
      return null;
    }

    return {
      id: mixId,
      title: `Daily Mix ${mixNum}`,
      subtitle: shortBucketLabel,
      items: chosen,
    };
  };

  for (const bucket of orderedBuckets) {
    if (dailyMixShelves.length >= 3) break;

    const strictMatches = recoPool.filter((track) => {
      if (isTrackUsed(track, usedExploreTrackKeys)) return false;
      if (getTrackLanguageId(track) !== bucket.langKey) return false;
      if (!bucket.genreKey) return true;
      return getTrackGenreKey(track) === bucket.genreKey;
    });

    if (strictMatches.length >= 6) {
      const shelf = finalizeMixFromTracks(strictMatches, bucket.genreKey);
      if (shelf) {
        dailyMixShelves.push(shelf);
      }
    } else if (strictMatches.length > 0) {
      pendingSmallBuckets.push({
        langKey: bucket.langKey,
        tracks: strictMatches,
      });
    }
  }

  // Merge small same-language buckets (<6 tracks) cleanly so no mix is padded with unrelated languages
  if (dailyMixShelves.length < 3 && pendingSmallBuckets.length > 0) {
    const mergedByLang = new Map<string, Track[]>();
    for (const sb of pendingSmallBuckets) {
      const arr = mergedByLang.get(sb.langKey) || [];
      arr.push(...sb.tracks);
      mergedByLang.set(sb.langKey, arr);
    }
    for (const [lk, tracks] of mergedByLang.entries()) {
      if (dailyMixShelves.length >= 3) break;
      const expandedLangTracks = [
        ...tracks,
        ...recoPool.filter(
          (t) =>
            getTrackLanguageId(t) === lk &&
            !isTrackUsed(t, usedExploreTrackKeys)
        ),
      ];
      const shelf = finalizeMixFromTracks(expandedLangTracks);
      if (shelf) {
        dailyMixShelves.push(shelf);
      }
    }
  }

  // ------------------------------------------------------------------
  // 1. MADE FOR YOU (personalized taste + ~20% outside-taste variety)
  // ------------------------------------------------------------------
  const madeForYouPrimaryCandidates = recoPool
    .filter((track) => !isTrackUsed(track, usedExploreTrackKeys))
    .map((track) => {
      const base = scoreTrack(track, `mfy-${weekKey}`);
      return {
        track,
        score: base.score,
        reason: base.reason,
      };
    })
    .sort((a, b) => b.score - a.score);

  const unusedOutsidePool = outsidePoolItems.filter(
    (item) => !isTrackUsed(item.track, usedExploreTrackKeys)
  );
  const madeForYouMixed = injectOutOfTasteMix(
    madeForYouPrimaryCandidates.slice(0, standardRowLimit * 2),
    unusedOutsidePool,
    (i) => i.track.id,
    standardRowLimit,
    0.2
  );
  const madeForYouItems = takeUniqueItems(
    madeForYouMixed.length >= 6
      ? madeForYouMixed
      : madeForYouPrimaryCandidates,
    standardRowLimit,
    2
  );

  // ------------------------------------------------------------------
  // 2. DISCOVER WEEKLY (persisted weekly rotation, zero cross-row dupes)
  // ------------------------------------------------------------------
  const existingDw = readPersistedDiscoverWeekly();
  let dwItems: PersonalizedSongItem[] = [];
  if (
    existingDw &&
    existingDw.weekKey === weekKey &&
    existingDw.languageSignature === languageSignature
  ) {
    const hydratedDw = existingDw.trackIds
      .map((id) => trackById.get(id))
      .filter(
        (t): t is Track =>
          Boolean(t) &&
          !dislikedSet.has(t!.id) &&
          !isTrackUsed(t!, usedExploreTrackKeys)
      )
      .map((track) => ({
        track,
        reason:
          existingDw.reasonsByTrackId[track.id] ||
          `Fresh ${getTrackLanguageLabel(track) || 'weekly'} pick`,
        score: 100,
      }));
    if (hydratedDw.length >= 6) {
      dwItems = takeUniqueItems(hydratedDw, standardRowLimit, 1);
    }
  }

  if (dwItems.length === 0) {
    const dwSalt = readDiscoverWeeklySalt();
    const dwCandidates = recoPool
      .filter(
        (t) =>
          !likedSet.has(t.id) &&
          (playCounts[t.id] || 0) < 3 &&
          !isTrackUsed(t, usedExploreTrackKeys)
      )
      .map((track) => {
        const base = scoreTrack(track, `dw-${weekKey}-s${dwSalt}`);
        const noveltyBoost = (playCounts[track.id] || 0) === 0 ? 5.5 : 1.5;
        const freshBatchBoost =
          dwSalt > 0 && lastDiscoverWeeklyExcludedIds.has(track.id) ? -6.5 : 0;
        const rotationJitter =
          dwSalt > 0
            ? deterministicHash(`dw-rot-${dwSalt}-${weekKey}:${track.id}`) * 5.0
            : 0;
        return {
          track,
          score: base.score + noveltyBoost + freshBatchBoost + rotationJitter,
          reason:
            (playCounts[track.id] || 0) === 0
              ? `Fresh ${getTrackLanguageLabel(track) || 'discovery'}`
              : base.reason,
        };
      })
      .sort((a, b) => b.score - a.score);

    dwItems = takeUniqueItems(dwCandidates, standardRowLimit, 1);
    if (dwItems.length === 0) {
      const unusedFallback = recoPool
        .filter((track) => !isTrackUsed(track, usedExploreTrackKeys))
        .map((track) => ({
          track,
          score: 1,
          reason: 'Weekly discovery pick',
        }));
      dwItems = takeUniqueItems(unusedFallback, standardRowLimit, 1);
    }

    const reasonsByTrackId: Record<string, string> = {};
    for (const item of dwItems) {
      reasonsByTrackId[item.track.id] = item.reason;
    }
    writePersistedDiscoverWeekly({
      weekKey,
      generatedAt: Date.now(),
      refreshLabel,
      languageSignature,
      trackIds: dwItems.map((i) => i.track.id),
      reasonsByTrackId,
    });
  }

  const discoverWeekly: PersonalizedSongShelf = {
    id: 'discover-weekly',
    title: 'Discover Weekly',
    subtitle: `Fresh discoveries · Refreshes ${refreshLabel}`,
    items: dwItems,
    weekKey,
    refreshLabel,
  };

  // ------------------------------------------------------------------
  // 3. RELEASE RADAR (strictly verified recent releases, zero dupes)
  // ------------------------------------------------------------------
  const releaseRadarCandidates = activePool
    .filter(
      (t) =>
        isGenuinelyRecentRelease(t, currentYear) &&
        !isTrackUsed(t, usedExploreTrackKeys)
    )
    .map((track) => {
      const ak = cleanArtistKey(track);
      const isFollowed =
        followedArtistNames.has(ak) ||
        (Boolean(track.artistId) && selectedArtistIdSet.has(track.artistId!));
      const base = scoreTrack(track, `rr-${weekKey}`);
      const ts = parseTrackReleaseTimestamp(track);
      const dateLabel = formatVerifiedReleaseBadge(track);
      return {
        track,
        ts,
        score: base.score + (isFollowed ? 14 : 0) + (track.isLatestRelease ? 6 : 0),
        reason: isFollowed
          ? `New from ${cleanArtistLabel(track)}`
          : dateLabel
            ? `Released ${dateLabel}`
            : `Recent ${getTrackLanguageLabel(track) || ''} release`.trim(),
      };
    })
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 2) return b.score - a.score;
      return b.ts - a.ts;
    });

  const rrItems = takeUniqueItems(releaseRadarCandidates, standardRowLimit, 2);

  const newReleaseAlbumCount = allScopedAlbums.filter(
    (alb) => !alb.isConceptAlbum && !alb.isCustomAlbum && alb.releaseYear >= currentYear
  ).length;

  const releaseRadar: PersonalizedSongShelf = {
    id: 'release-radar',
    title: 'Release Radar',
    subtitle:
      newReleaseAlbumCount > 0
        ? `Recent drops · ${newReleaseAlbumCount} new ${newReleaseAlbumCount === 1 ? 'album' : 'albums'}`
        : 'Recent releases in your languages',
    items: rrItems,
    newReleaseCount: newReleaseAlbumCount,
  };

  // ------------------------------------------------------------------
  // 4. NEW RELEASES IN {LANGUAGE} (strict single-language purity — ZERO cross-language fallback)
  // ------------------------------------------------------------------
  const catalog2025_2026 = activePool.filter((t) => {
    const yr = getVerifiedReleaseYear(t);
    if (yr !== null) return yr >= 2025 && yr <= 2026;
    return /2025|2026/.test(String(t.releaseYear || ''));
  });

  const resolveLangLabelForId = (langId: string): string => {
    if (!langId) return 'Your Languages';
    const sample = activePool.find((t) => getTrackLanguageId(t) === langId);
    const label = sample ? getTrackLanguageLabel(sample) : '';
    if (label && label.toLowerCase() !== 'unmapped') return label;
    return langId.charAt(0).toUpperCase() + langId.slice(1);
  };

  // Pick the highest-ranked language that genuinely has >= 3 unused 2025–2026 tracks
  const candidateLangOrder = Array.from(
    new Set(
      [
        ...rankedMixLangs,
        ...selectedLanguages.map((l) => String(l).trim().toLowerCase()),
        ...catalog2025_2026.map((t) => getTrackLanguageId(t)),
      ].filter((id) => id && id !== 'unmapped')
    )
  );

  let newReleasesLangId = '';
  let newReleaseLangPool: Track[] = [];
  for (const langId of candidateLangOrder) {
    const unusedPure = catalog2025_2026.filter(
      (t) =>
        getTrackLanguageId(t) === langId && !isTrackUsed(t, usedExploreTrackKeys)
    );
    if (unusedPure.length >= 3) {
      newReleasesLangId = langId;
      newReleaseLangPool = unusedPure;
      break;
    }
  }
  // If no language has >= 3 unused tracks, allow 1–2 pure unused tracks for the top language ONLY
  if (!newReleasesLangId) {
    for (const langId of candidateLangOrder) {
      const unusedPure = catalog2025_2026.filter(
        (t) =>
          getTrackLanguageId(t) === langId && !isTrackUsed(t, usedExploreTrackKeys)
      );
      if (unusedPure.length > 0) {
        newReleasesLangId = langId;
        newReleaseLangPool = unusedPure;
        break;
      }
    }
  }

  const primaryLangId =
    newReleasesLangId ||
    rankedMixLangs.find((id) => id && id !== 'unmapped') ||
    (selectedLanguages[0] ? String(selectedLanguages[0]).trim().toLowerCase() : '');
  const primaryLangLabel = resolveLangLabelForId(primaryLangId);
  const newReleasesLangLabel = newReleasesLangId
    ? resolveLangLabelForId(newReleasesLangId)
    : primaryLangLabel;

  const newReleasesLanguageItems =
    newReleasesLangId && newReleaseLangPool.length > 0
      ? takeUniqueItems(
          newReleaseLangPool
            // Hard invariant: every track strictly belongs to newReleasesLangId
            .filter((t) => getTrackLanguageId(t) === newReleasesLangId)
            .map((track) => {
              const yr =
                getVerifiedReleaseYear(track) ||
                (String(track.releaseYear).includes('2026') ? 2026 : 2025);
              const ts = parseTrackReleaseTimestamp(track);
              return {
                track,
                score:
                  (yr >= 2026 ? 12 : 7) +
                  ts / 1e12 +
                  scoreTrack(track, `nrl-${weekKey}`).score * 0.25,
                reason: `${yr} ${newReleasesLangLabel} release`,
              };
            })
            .sort((a, b) => b.score - a.score),
          standardRowLimit,
          2
        )
      : [];

  // ------------------------------------------------------------------
  // 5. FROM ARTISTS YOU FOLLOW (dedicated row — never mixed into wrong buckets)
  // ------------------------------------------------------------------
  const fromFollowedArtistsItems =
    followedArtistNames.size > 0 || selectedArtistIdSet.size > 0
      ? takeUniqueItems(
          activePool
            .filter((track) => {
              if (isTrackUsed(track, usedExploreTrackKeys)) return false;
              const ak = cleanArtistKey(track);
              return (
                followedArtistNames.has(ak) ||
                (Boolean(track.artistId) && selectedArtistIdSet.has(track.artistId!))
              );
            })
            .map((track) => ({
              track,
              score: scoreTrack(track, `fol-${weekKey}`).score,
              reason: `Because you follow ${cleanArtistLabel(track)}`,
            }))
            .sort((a, b) => b.score - a.score),
          standardRowLimit,
          3
        )
      : [];

  // ------------------------------------------------------------------
  // 6. BECAUSE YOU LISTENED TO {ARTIST}
  // ------------------------------------------------------------------
  const fallbackFollowedName = allArtists.find(
    (a) => selectedArtistIdSet.has(a.id) && a.name.trim()
  )?.name;
  const anchorArtistKey =
    topArtistKey || (fallbackFollowedName ? fallbackFollowedName.trim().toLowerCase() : '');
  const anchorArtistName = topArtistName || fallbackFollowedName || '';
  const cachedPeers = new Set(
    ((anchorArtistKey && relatedArtistsMap?.[anchorArtistKey]) || []).map((n) =>
      n.trim().toLowerCase()
    )
  );

  const becauseArtistItems: PersonalizedSongItem[] = anchorArtistKey
    ? takeUniqueItems(
        recoPool
          .filter((t) => {
            if (isTrackUsed(t, usedExploreTrackKeys)) return false;
            const ak = cleanArtistKey(t);
            if (ak === anchorArtistKey) return true;
            if (cachedPeers.has(ak)) return true;
            return (t.similarArtists || []).some(
              (s) => s.trim().toLowerCase() === anchorArtistKey
            );
          })
          .map((track) => ({
            track,
            score:
              scoreTrack(track, 'bca').score +
              (cachedPeers.has(cleanArtistKey(track)) ? 4 : 0),
            reason:
              cleanArtistKey(track) === anchorArtistKey
                ? `${anchorArtistName} pick`
                : `Similar to ${anchorArtistName}`,
          }))
          .sort((a, b) => b.score - a.score),
        standardRowLimit,
        3
      )
    : [];

  // ------------------------------------------------------------------
  // 7. MORE LIKE {SONG}
  // ------------------------------------------------------------------
  const anchorSong =
    (currentTrack && trackById.get(currentTrack.id)) ||
    trackById.get(recentTrackIds[0]) ||
    trackById.get(likedIds[0]) ||
    recoPool[0] ||
    activePool[0] ||
    null;

  const scopedExtraSimilarTracks = filterTracksBySelectedLanguagesStrict(
    extraSimilarTracks,
    selectedLanguages
  );

  const moreLikeSongItems: PersonalizedSongItem[] = anchorSong
    ? takeUniqueItems(
        computeSimilarTracksForSong(anchorSong, recoPool, tasteProfile, {
          relatedArtistsMap,
          extraSimilarTracks: scopedExtraSimilarTracks,
          limit: standardRowLimit * 2,
          excludePlayed24h: false,
        }),
        standardRowLimit,
        2
      )
    : [];

  // ------------------------------------------------------------------
  // 8. REMAINING PERSONALIZED ROWS (zero cross-row duplicates)
  // ------------------------------------------------------------------
  const hiddenGemsItems = takeUniqueItems(
    recoPool
      .filter(
        (t) =>
          !t.isTrending &&
          (playCounts[t.id] || 0) <= 1 &&
          !isTrackUsed(t, usedExploreTrackKeys)
      )
      .map((track) => ({
        track,
        score:
          scoreTrack(track, `hg-${weekKey}`).score +
          deterministicHash(`gem:${track.id}`) * 4,
        reason: `${getTrackLanguageLabel(track) || 'Catalog'} gem`,
      }))
      .sort((a, b) => b.score - a.score),
    standardRowLimit,
    1
  );

  // Strict single-language Trending row (never label Hindi/Punjabi tracks as "Trending In Haryanvi")
  const allUnusedTrending = activePool.filter(
    (t) =>
      !isTrackUsed(t, usedExploreTrackKeys) &&
      (t.isTrending || (getVerifiedReleaseYear(t) || 0) >= currentYear - 1)
  );
  let trendingLangId = '';
  let trendingLangPool: Track[] = [];
  for (const langId of candidateLangOrder) {
    const pureTrending = allUnusedTrending.filter(
      (t) => getTrackLanguageId(t) === langId
    );
    if (pureTrending.length >= 3) {
      trendingLangId = langId;
      trendingLangPool = pureTrending;
      break;
    }
  }
  const trendingIsSingleLang = Boolean(trendingLangId);
  const trendingLangLabel = trendingIsSingleLang
    ? resolveLangLabelForId(trendingLangId)
    : '';
  const finalTrendingCandidates = trendingIsSingleLang
    ? trendingLangPool
    : allUnusedTrending;

  const trendingLangItems = takeUniqueItems(
    finalTrendingCandidates
      .map((track) => {
        const trackLang = getTrackLanguageLabel(track) || 'Catalog';
        return {
          track,
          score:
            (track.isTrending ? 12 : 4) + parseTrackReleaseTimestamp(track) / 1e12,
          reason: `Trending in ${trendingIsSingleLang ? trendingLangLabel : trackLang}`,
        };
      })
      .sort((a, b) => b.score - a.score),
    standardRowLimit,
    2
  );

  const favoritesItems: PersonalizedSongItem[] = takeUniqueItems(
    scopedTracks
      .map((track) => {
        if (isTrackUsed(track, usedExploreTrackKeys)) return null;
        const plays = playCounts[track.id] || 0;
        const isLiked = likedSet.has(track.id);
        if (!isLiked && plays <= 0) return null;
        return {
          track,
          score: (isLiked ? 10 : 0) + plays * 2.5,
          reason:
            plays > 0
              ? `Played ${plays}x${isLiked ? ' · Liked' : ''}`
              : 'Saved in Vault',
        };
      })
      .filter((x): x is PersonalizedSongItem => Boolean(x))
      .sort((a, b) => b.score - a.score),
    standardRowLimit,
    3
  );

  const missedItems = takeUniqueItems(
    recoPool
      .filter(
        (t) =>
          !isTrackUsed(t, usedExploreTrackKeys) &&
          (playCounts[t.id] || 0) === 0 &&
          !likedSet.has(t.id) &&
          !recentSet.has(t.id)
      )
      .map((track) => ({
        track,
        score: scoreTrack(track, `miss-${weekKey}`).score,
        reason: `${getTrackLanguageLabel(track) || 'Discovery'} pick`,
      }))
      .sort((a, b) => b.score - a.score),
    standardRowLimit,
    1
  );

  const songShelves: PersonalizedSongShelf[] = [
    {
      id: 'made-for-you' as const,
      title: 'Made for You',
      subtitle: hasListeningHistory
        ? 'Weighted by your listening history & fresh picks'
        : 'Picked for your selected languages & artists',
      items: madeForYouItems,
    },
    discoverWeekly,
    releaseRadar,
    ...(newReleasesLanguageItems.length > 0
      ? [
          {
            id: 'new-releases-language' as const,
            title: `New releases in ${newReleasesLangLabel}`,
            subtitle: `2025–2026 ${newReleasesLangLabel} drops`,
            items: newReleasesLanguageItems,
          },
        ]
      : []),
    ...dailyMixShelves,
    ...(fromFollowedArtistsItems.length > 0
      ? [
          {
            id: 'from-artists-you-follow' as const,
            title: 'From artists you follow',
            subtitle: 'Tracks by artists in your favorites',
            items: fromFollowedArtistsItems,
          },
        ]
      : []),
    ...(becauseArtistItems.length >= 2 && anchorArtistName
      ? [
          {
            id: 'because-artist' as const,
            title: `Because you listened to ${anchorArtistName}`,
            subtitle: 'Similar artists & top matches',
            items: becauseArtistItems,
          },
        ]
      : []),
    ...(moreLikeSongItems.length >= 3 && anchorSong
      ? [
          {
            id: 'more-like-song' as const,
            title: `More like ${anchorSong.title}`,
            subtitle: 'Matching artist, album & mood',
            items: moreLikeSongItems,
          },
        ]
      : []),
    {
      id: 'hidden-gems' as const,
      title: 'Hidden Gems',
      subtitle: 'Quiet standouts in your catalog',
      items: hiddenGemsItems,
    },
    {
      id: 'trending-language' as const,
      title: trendingIsSingleLang
        ? `Trending In ${trendingLangLabel}`
        : 'Trending Now',
      subtitle: trendingIsSingleLang
        ? `Popular ${trendingLangLabel} tracks right now`
        : 'Popular across your languages',
      items: trendingLangItems,
    },
    ...(favoritesItems.length > 0
      ? [
          {
            id: 'all-time-favorites' as const,
            title: 'Your All-Time Favorites',
            subtitle: 'Most played & liked tracks',
            items: favoritesItems,
          },
        ]
      : []),
    ...(missedItems.length >= 3
      ? [
          {
            id: 'songs-you-missed' as const,
            title: 'Songs You May Have Missed',
            subtitle: 'Unplayed matches for your taste',
            items: missedItems,
          },
        ]
      : []),
  ].filter((s) => s.items.length > 0);

  // ------------------------------------------------------------------
  // 4. ALL 8 PERSONALIZED ALBUM SHELVES (Strict Cross-Shelf Deduplication)
  //    Never repeat the same album, "- Single" duplicate, or cover across shelves.
  // ------------------------------------------------------------------
  const normalizeBaseAlbumTitle = (raw: string): string =>
    (raw || '')
      .toLowerCase()
      .replace(/\s*[-–—]\s*(single|ep|mini[\s-]?album|deluxe|extended|edition|remastered|soundtrack|ost)\b.*$/i, '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\b(single|ep|original motion picture soundtrack|soundtrack|ost|deluxe|essentials|version|edition)\b/gi, ' ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const getAlbumBaseKey = (alb: CatalogAlbum): string =>
    `${normalizeBaseAlbumTitle(alb.title)}::${alb.artist.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;

  const getAlbumCoverKey = (alb: CatalogAlbum): string => {
    if (alb.coverUrl && alb.coverUrl.trim()) {
      return `url:${alb.coverUrl.trim().toLowerCase()}`;
    }
    if (alb.coverYoutubeId && alb.coverYoutubeId.trim()) {
      return `yt:${alb.coverYoutubeId.trim().toLowerCase()}`;
    }
    return '';
  };

  // First deduplicate playableAlbums itself (prefer canonical/multi-track albums over 1-track stubs)
  const rawPlayableAlbums = allScopedAlbums
    .filter((alb) => !alb.isCustomAlbum && alb.tracks.length > 0)
    .sort((a, b) => {
      const weightA = (a.isCanonicalFullAlbum ? 1000 : 0) + a.tracks.length * 10;
      const weightB = (b.isCanonicalFullAlbum ? 1000 : 0) + b.tracks.length * 10;
      return weightB - weightA;
    });

  const playableAlbums: CatalogAlbum[] = [];
  const seenBaseAlbumKeys = new Set<string>();
  const seenAlbumIds = new Set<string>();
  for (const alb of rawPlayableAlbums) {
    const baseKey = getAlbumBaseKey(alb);
    if (seenAlbumIds.has(alb.id) || (baseKey && seenBaseAlbumKeys.has(baseKey))) {
      continue;
    }
    seenAlbumIds.add(alb.id);
    if (baseKey) seenBaseAlbumKeys.add(baseKey);
    playableAlbums.push(alb);
  }

  const scoreAlbum = (alb: CatalogAlbum, seedTag: string): PersonalizedAlbumItem => {
    const albArtistKey = alb.artist.trim().toLowerCase();
    const isSaved = savedAlbumSet.has(alb.id);
    const albPlays = signals.albumPlays[alb.id] || 0;
    const artAffinity = artistAffinity.get(albArtistKey) || 0;
    const avgTrackScore =
      alb.tracks.reduce((sum, t) => sum + scoreTrack(t, seedTag).score, 0) /
      Math.max(1, alb.tracks.length);

    let score = avgTrackScore + artAffinity * 1.1 + albPlays * 1.5;
    if (isSaved) score += 3.5;
    if (alb.isCanonicalFullAlbum) score += 5.0;
    if (alb.tracks.length >= 6) score += 3.0;
    else if (alb.tracks.length === 1) score -= 2.5;
    score += deterministicHash(`${seedTag}:alb:${alb.id}`) * 1.0;

    let reason = `${alb.language} · ${alb.tracks.length} ${alb.tracks.length === 1 ? 'track' : 'tracks'}`;
    if (followedArtistNames.has(albArtistKey)) {
      reason = `From ${alb.artist}, who you follow`;
    } else if (artAffinity >= 4) {
      reason = `Matches your affinity for ${alb.artist}`;
    } else if (isSaved) {
      reason = 'Saved in your Vault';
    } else if (alb.releaseYear >= currentYear) {
      reason = `New ${alb.releaseYear} release`;
    } else if (alb.releaseYear <= currentYear - 4) {
      reason = `Classic from ${alb.releaseYear}`;
    }

    return { album: alb, score, reason };
  };

  // Shared cross-shelf trackers so NO album or identical cover appears on multiple shelves
  const usedShelfAlbumIds = new Set<string>();
  const usedShelfBaseKeys = new Set<string>();
  const usedShelfCoverKeys = new Set<string>();

  const takeUniqueAlbums = (
    candidates: PersonalizedAlbumItem[],
    limit: number,
    minToKeep = 1
  ): PersonalizedAlbumItem[] => {
    const picked: PersonalizedAlbumItem[] = [];
    for (const item of candidates) {
      if (picked.length >= limit) break;
      const alb = item.album;
      const baseKey = getAlbumBaseKey(alb);
      const coverKey = getAlbumCoverKey(alb);
      if (usedShelfAlbumIds.has(alb.id)) continue;
      if (baseKey && usedShelfBaseKeys.has(baseKey)) continue;
      if (coverKey && usedShelfCoverKeys.has(coverKey)) continue;
      picked.push(item);
      usedShelfAlbumIds.add(alb.id);
      if (baseKey) usedShelfBaseKeys.add(baseKey);
      if (coverKey) usedShelfCoverKeys.add(coverKey);
    }
    if (picked.length < minToKeep) {
      return [];
    }
    return picked;
  };

  const recentlyDiscoveredAlbums = takeUniqueAlbums(
    playableAlbums
      .filter(
        (alb) =>
          (signals.albumPlays[alb.id] || 0) > 0 ||
          alb.tracks.some((t) => (signals.lastPlayedAt[t.id] || 0) > 0 || recentSet.has(t.id))
      )
      .map((alb) => {
        const latest = Math.max(
          ...alb.tracks.map((t) => signals.lastPlayedAt[t.id] || 0),
          0
        );
        return {
          album: alb,
          score: latest + (signals.albumPlays[alb.id] || 0) * 1000,
          reason: 'Recently played album',
        };
      })
      .sort((a, b) => b.score - a.score),
    8,
    1
  );

  const albumsPickedForYou = takeUniqueAlbums(
    [...playableAlbums]
      .map((alb) => scoreAlbum(alb, `apfy-${weekKey}`))
      .sort((a, b) => b.score - a.score),
    10,
    1
  );

  const albumsLoveArtist = topArtistKey
    ? takeUniqueAlbums(
        playableAlbums
          .filter((alb) => {
            const ak = alb.artist.trim().toLowerCase();
            return (
              ak === topArtistKey ||
              ak.includes(topArtistKey) ||
              topArtistKey.includes(ak)
            );
          })
          .map((alb) => ({
            ...scoreAlbum(alb, 'ala'),
            reason: `Because you love ${topArtistName}`,
          }))
          .sort((a, b) => b.score - a.score),
        8,
        2
      )
    : [];

  const favoriteMoods = new Set(
    Array.from(moodAffinity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([m]) => m)
  );

  const albumsSimilarFavorites = takeUniqueAlbums(
    playableAlbums
      .filter((alb) => !savedAlbumSet.has(alb.id))
      .map((alb) => {
        const moodHits = alb.tracks.filter((t) =>
          (t.moods || []).some((m) => favoriteMoods.has(m.toLowerCase()))
        ).length;
        return {
          album: alb,
          score: moodHits * 2 + scoreAlbum(alb, 'asf').score * 0.6,
          reason:
            moodHits > 0
              ? 'Similar mood to your favorites'
              : `Recommended in ${alb.language}`,
        };
      })
      .sort((a, b) => b.score - a.score),
    10,
    2
  );

  const newAlbumsForYou = takeUniqueAlbums(
    playableAlbums
      .filter((alb) => !alb.isConceptAlbum && alb.releaseYear >= currentYear - 1)
      .map((alb) => ({
        ...scoreAlbum(alb, 'nafy'),
        reason:
          alb.releaseYear >= currentYear
            ? `New ${alb.releaseYear} release`
            : `Recent ${alb.releaseYear} release`,
      }))
      .sort((a, b) => {
        if (b.album.releaseYear !== a.album.releaseYear) {
          return b.album.releaseYear - a.album.releaseYear;
        }
        return b.score - a.score;
      }),
    10,
    2
  );

  const classicAlbums = takeUniqueAlbums(
    playableAlbums
      .filter((alb) => alb.releaseYear > 0 && alb.releaseYear <= currentYear - 4)
      .map((alb) => ({
        ...scoreAlbum(alb, 'classic'),
        reason: `Classic ${alb.releaseYear} ${alb.language} release`,
      }))
      .sort((a, b) => b.score - a.score),
    10,
    2
  );

  const hiddenAlbumGems = takeUniqueAlbums(
    playableAlbums
      .filter((alb) => !savedAlbumSet.has(alb.id) && (signals.albumPlays[alb.id] || 0) === 0)
      .map((alb) => ({
        album: alb,
        score:
          scoreAlbum(alb, `hag-${weekKey}`).score +
          deterministicHash(`hgem:${alb.id}`) * 5,
        reason: 'Unexplored album in your languages',
      }))
      .sort((a, b) => b.score - a.score),
    10,
    2
  );

  const trendingAlbums = takeUniqueAlbums(
    playableAlbums
      .map((alb) => {
        const trendingTracks = alb.tracks.filter((t) => t.isTrending).length;
        return {
          album: alb,
          score: trendingTracks * 4 + alb.releaseYear * 0.1 + scoreAlbum(alb, 'trend').score * 0.3,
          reason: `Popular in ${alb.language}`,
        };
      })
      .sort((a, b) => b.score - a.score),
    10,
    2
  );

  const albumShelves: PersonalizedAlbumShelf[] = [
    ...(recentlyDiscoveredAlbums.length > 0
      ? [
          {
            id: 'albums-recently-discovered' as const,
            title: 'Jump back in',
            subtitle: 'Recently played albums — pick up right where you left off',
            items: recentlyDiscoveredAlbums,
          },
        ]
      : []),
    ...(albumsPickedForYou.length > 0
      ? [
          {
            id: 'albums-picked-for-you' as const,
            title: 'Albums Picked For You',
            subtitle: 'Curated from your listening taste & languages',
            items: albumsPickedForYou,
          },
        ]
      : []),
    ...(albumsLoveArtist.length > 0 && topArtistName
      ? [
          {
            id: 'albums-love-artist' as const,
            title: `More from ${topArtistName}`,
            subtitle: 'Full albums & releases from your top artist',
            items: albumsLoveArtist,
          },
        ]
      : []),
    ...(albumsSimilarFavorites.length > 0
      ? [
          {
            id: 'albums-similar-favorites' as const,
            title: 'Fans also like',
            subtitle: 'Matching moods and sonic texture',
            items: albumsSimilarFavorites,
          },
        ]
      : []),
    ...(newAlbumsForYou.length > 0
      ? [
          {
            id: 'albums-new-for-you' as const,
            title: 'New Albums For You',
            subtitle: 'Latest verified releases in your languages',
            items: newAlbumsForYou,
          },
        ]
      : []),
    ...(classicAlbums.length > 0
      ? [
          {
            id: 'albums-classics' as const,
            title: 'Classic Albums You Might Love',
            subtitle: 'Timeless catalog favorites from earlier years',
            items: classicAlbums,
          },
        ]
      : []),
    ...(hiddenAlbumGems.length > 0
      ? [
          {
            id: 'albums-hidden-gems' as const,
            title: 'Hidden Album Gems',
            subtitle: 'Unplayed albums worth listening front to back',
            items: hiddenAlbumGems,
          },
        ]
      : []),
    ...(trendingAlbums.length > 0
      ? [
          {
            id: 'albums-trending' as const,
            title: 'Trending Albums',
            subtitle: 'Top momentum releases in your languages',
            items: trendingAlbums,
          },
        ]
      : []),
  ].filter((s) => s.items.length > 0);

  return {
    discoverWeekly,
    releaseRadar,
    songShelves,
    albumShelves,
    newReleaseAlbumCount,
    hasListeningHistory,
  };
}

/**
 * Computes "More like {song}" matches for any seed track using local scoring weights
 * plus optional free-enrichment (Deezer) playable tracks.
 */
export function computeSimilarTracksForSong(
  seedTrack: Track,
  catalog: Track[],
  tasteProfile: TasteProfile,
  options: {
    relatedArtistsMap?: Record<string, string[]>;
    extraSimilarTracks?: Track[];
    limit?: number;
    excludePlayed24h?: boolean;
  } = {}
): PersonalizedSongItem[] {
  const limit = options.limit ?? 12;
  const signals = readListeningSignals();
  const seenIds = new Set<string>([seedTrack.id]);
  const pool: Track[] = [];

  for (const t of options.extraSimilarTracks || []) {
    if (!t?.id || seenIds.has(t.id)) continue;
    seenIds.add(t.id);
    pool.push(t);
  }
  for (const t of catalog) {
    if (!t?.id || seenIds.has(t.id)) continue;
    seenIds.add(t.id);
    pool.push(t);
  }

  const filtered = options.excludePlayed24h
    ? pool.filter((t) => !isPlayedWithinLast24Hours(t.id, tasteProfile, signals.lastPlayedAt))
    : pool;
  const finalPool = filtered.length >= 4 ? filtered : pool;

  const scored: PersonalizedSongItem[] = finalPool
    .map((track) => {
      const sim = scoreTrackSimilarity(
        track,
        seedTrack,
        tasteProfile,
        options.relatedArtistsMap
      );
      return {
        track,
        score: sim.score + (track.isInternetDiscovered ? 2 : 0),
        reason: sim.reason,
      };
    })
    .sort((a, b) => b.score - a.score);

  return diversifyByArtist(scored, (i) => cleanArtistKey(i.track), limit, 2);
}

interface SerializedPersonalizationCache {
  ts: number;
  languageSignature: string;
  newReleaseAlbumCount: number;
  hasListeningHistory: boolean;
  discoverWeekly: {
    title: string;
    subtitle: string;
    weekKey?: string;
    refreshLabel?: string;
    items: Array<{ id: string; reason: string; score: number }>;
  };
  releaseRadar: {
    title: string;
    subtitle: string;
    newReleaseCount?: number;
    items: Array<{ id: string; reason: string; score: number }>;
  };
  songShelves: Array<{
    id: PersonalizedSongShelf['id'];
    title: string;
    subtitle: string;
    weekKey?: string;
    refreshLabel?: string;
    newReleaseCount?: number;
    items: Array<{ id: string; reason: string; score: number }>;
  }>;
  albumShelves: Array<{
    id: PersonalizedAlbumShelf['id'];
    title: string;
    subtitle: string;
    items: Array<{ id: string; reason: string; score: number }>;
  }>;
}

export function writeCachedPersonalizationBundle(
  bundle: PersonalizationBundle,
  selectedLanguages: LanguageId[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const languageSignature = [...selectedLanguages]
      .map((l) => l.trim().toLowerCase())
      .sort()
      .join(',');
    const payload: SerializedPersonalizationCache = {
      ts: Date.now(),
      languageSignature,
      newReleaseAlbumCount: bundle.newReleaseAlbumCount,
      hasListeningHistory: bundle.hasListeningHistory,
      discoverWeekly: {
        title: bundle.discoverWeekly.title,
        subtitle: bundle.discoverWeekly.subtitle,
        weekKey: bundle.discoverWeekly.weekKey,
        refreshLabel: bundle.discoverWeekly.refreshLabel,
        items: bundle.discoverWeekly.items.map((i) => ({
          id: i.track.id,
          reason: i.reason,
          score: i.score,
        })),
      },
      releaseRadar: {
        title: bundle.releaseRadar.title,
        subtitle: bundle.releaseRadar.subtitle,
        newReleaseCount: bundle.releaseRadar.newReleaseCount,
        items: bundle.releaseRadar.items.map((i) => ({
          id: i.track.id,
          reason: i.reason,
          score: i.score,
        })),
      },
      songShelves: bundle.songShelves.map((s) => ({
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        weekKey: s.weekKey,
        refreshLabel: s.refreshLabel,
        newReleaseCount: s.newReleaseCount,
        items: s.items.map((i) => ({
          id: i.track.id,
          reason: i.reason,
          score: i.score,
        })),
      })),
      albumShelves: bundle.albumShelves.map((s) => ({
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        items: s.items.map((i) => ({
          id: i.album.id,
          reason: i.reason,
          score: i.score,
        })),
      })),
    };
    window.localStorage.setItem(PERSONALIZATION_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function readCachedPersonalizationBundle(
  allTracks: Track[],
  allScopedAlbums: CatalogAlbum[],
  selectedLanguages: LanguageId[]
): PersonalizationBundle | null {
  if (typeof window === 'undefined' || allTracks.length === 0) return null;
  try {
    const raw = window.localStorage.getItem(PERSONALIZATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SerializedPersonalizationCache;
    const languageSignature = [...selectedLanguages]
      .map((l) => l.trim().toLowerCase())
      .sort()
      .join(',');
    if (!parsed || parsed.languageSignature !== languageSignature) return null;

    const trackMap = new Map<string, Track>();
    for (const t of allTracks) trackMap.set(t.id, t);
    const albumMap = new Map<string, CatalogAlbum>();
    for (const a of allScopedAlbums) albumMap.set(a.id, a);

    const hydrateSongItems = (
      items: Array<{ id: string; reason: string; score: number }>
    ): PersonalizedSongItem[] =>
      items
        .map((it) => {
          const track = trackMap.get(it.id);
          return track ? { track, reason: it.reason, score: it.score } : null;
        })
        .filter((x): x is PersonalizedSongItem => Boolean(x));

    const discoverWeekly: PersonalizedSongShelf = {
      id: 'discover-weekly',
      title: parsed.discoverWeekly?.title || 'Discover Weekly',
      subtitle: parsed.discoverWeekly?.subtitle || '',
      weekKey: parsed.discoverWeekly?.weekKey,
      refreshLabel: parsed.discoverWeekly?.refreshLabel,
      items: hydrateSongItems(parsed.discoverWeekly?.items || []),
    };
    const releaseRadar: PersonalizedSongShelf = {
      id: 'release-radar',
      title: parsed.releaseRadar?.title || 'Release Radar',
      subtitle: parsed.releaseRadar?.subtitle || '',
      newReleaseCount: parsed.releaseRadar?.newReleaseCount,
      items: hydrateSongItems(parsed.releaseRadar?.items || []),
    };

    const songShelves: PersonalizedSongShelf[] = (parsed.songShelves || [])
      .map((s) => {
        let items = hydrateSongItems(s.items || []);
        // Guard against stale cross-language cache entries on single-language shelves
        const titleLower = (s.title || '').trim().toLowerCase();
        if (
          (s.id === 'new-releases-language' && titleLower.startsWith('new releases in ')) ||
          (s.id === 'trending-language' && titleLower.startsWith('trending in '))
        ) {
          const targetLabel = (
            s.title.replace(/^(new releases in|trending in)\s+/i, '') || ''
          )
            .trim()
            .toLowerCase();
          if (targetLabel) {
            items = items.filter((item) => {
              const id = getTrackLanguageId(item.track).toLowerCase();
              const lbl = getTrackLanguageLabel(item.track).toLowerCase();
              return id === targetLabel || lbl === targetLabel;
            });
          }
        }
        return {
          id: s.id,
          title: s.title,
          subtitle: s.subtitle,
          weekKey: s.weekKey,
          refreshLabel: s.refreshLabel,
          newReleaseCount: s.newReleaseCount,
          items,
        };
      })
      .filter((s) => s.items.length > 0);

    const albumShelves: PersonalizedAlbumShelf[] = (parsed.albumShelves || [])
      .map((s) => ({
        id: s.id,
        title: s.title,
        subtitle: s.subtitle,
        items: (s.items || [])
          .map((it) => {
            const album = albumMap.get(it.id);
            return album ? { album, reason: it.reason, score: it.score } : null;
          })
          .filter((x): x is PersonalizedAlbumItem => Boolean(x)),
      }))
      .filter((s) => s.items.length > 0);

    if (songShelves.length === 0 && albumShelves.length === 0) return null;

    return {
      discoverWeekly,
      releaseRadar,
      songShelves,
      albumShelves,
      newReleaseAlbumCount: parsed.newReleaseAlbumCount || 0,
      hasListeningHistory: Boolean(parsed.hasListeningHistory),
    };
  } catch {
    return null;
  }
}

/**
 * Intelligent duplicate-free shuffle & queue builder: spaces out repeated
 * artists and skips disliked tracks.
 */
export function buildSmartDiscoveryQueue(
  tracks: Track[],
  dislikedIds: string[] = []
): Track[] {
  const disliked = new Set(dislikedIds);
  const seen = new Set<string>();
  const unique: Track[] = [];
  for (const t of tracks) {
    if (!t?.id || seen.has(t.id) || disliked.has(t.id)) continue;
    seen.add(t.id);
    unique.push(t);
  }
  return diversifyByArtist(unique, (t) => cleanArtistKey(t), unique.length, 1);
}
