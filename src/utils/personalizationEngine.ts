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
import { TasteProfile } from './tasteScoringEngine';

export const LISTENING_SIGNALS_STORAGE_KEY = 'kafal_listening_signals_v1';
export const DISCOVER_WEEKLY_STORAGE_KEY = 'kafal_discover_weekly_v1';
export const DISCOVER_WEEKLY_SALT_KEY = 'kafal_discover_weekly_salt_v1';
export const RELEASE_RADAR_SEEN_KEY = 'kafal_release_radar_seen_v1';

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
}: ComputePersonalizationInput): PersonalizationBundle {
  const signals = externalSignals || readListeningSignals();
  const currentYear = getCurrentYear();
  const weekKey = weekKeyOverride || getIsoWeekKey();
  const refreshLabel = getNextWeeklyRefreshLabel();
  const languageSignature = [...selectedLanguages]
    .map((l) => l.trim().toLowerCase())
    .sort()
    .join(',');

  // Strictly language-locked catalog
  const scopedTracks = filterTracksBySelectedLanguagesStrict(
    allTracks,
    selectedLanguages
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
      reason = `From artist you follow · ${al}`;
    } else if (artScore >= 4 && al) {
      reason = `Because you listen to ${al}`;
    } else if (genScore >= 3 && t.folkForm) {
      reason = `Matches your ${t.folkForm} taste`;
    } else if (topMood) {
      reason = `Matches your ${topMood} mood`;
    } else if (releaseYr !== null && releaseYr >= currentYear) {
      reason = `New ${releaseYr} release in ${langLabel}`;
    } else if (isClassicOrRetroTrack(t)) {
      reason = `Classic ${langLabel} pick`;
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

  // ------------------------------------------------------------------
  // 1. DISCOVER WEEKLY (persisted weekly rotation)
  // ------------------------------------------------------------------
  const existingDw = readPersistedDiscoverWeekly();
  let dwItems: PersonalizedSongItem[] = [];
  if (
    existingDw &&
    existingDw.weekKey === weekKey &&
    existingDw.languageSignature === languageSignature
  ) {
    dwItems = existingDw.trackIds
      .map((id) => trackById.get(id))
      .filter((t): t is Track => Boolean(t) && !dislikedSet.has(t!.id))
      .map((track) => ({
        track,
        reason:
          existingDw.reasonsByTrackId[track.id] ||
          `Fresh pick for your week`,
        score: 100,
      }));
  }

  if (dwItems.length < 8) {
    const dwSalt = readDiscoverWeeklySalt();
    const dwCandidates = activePool
      .filter((t) => !likedSet.has(t.id) && (playCounts[t.id] || 0) < 3)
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
              ? `New to your ears · ${getTrackLanguageLabel(track) || 'Fresh pick'}`
              : base.reason,
        };
      })
      .sort((a, b) => b.score - a.score);

    const chosen = diversifyByArtist(dwCandidates, (i) => cleanArtistKey(i.track), 18, 1);
    dwItems = chosen.length > 0 ? chosen : activePool.slice(0, 12).map((track) => ({
      track,
      score: 1,
      reason: 'Weekly discovery pick',
    }));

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
    subtitle: `Fresh discoveries tailored to your taste · Refreshes ${refreshLabel}`,
    items: dwItems,
    weekKey,
    refreshLabel,
  };

  // ------------------------------------------------------------------
  // 2. RELEASE RADAR (strictly verified recent releases)
  // ------------------------------------------------------------------
  const releaseRadarCandidates = activePool
    .filter((t) => isGenuinelyRecentRelease(t, currentYear))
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
          ? `New from ${cleanArtistLabel(track)}${dateLabel ? ` · ${dateLabel}` : ''}`
          : dateLabel
            ? `Released ${dateLabel} · ${getTrackLanguageLabel(track) || 'New'}`
            : `Recent release · ${getTrackLanguageLabel(track) || 'New'}`,
      };
    })
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 2) return b.score - a.score;
      return b.ts - a.ts;
    });

  const rrItems = diversifyByArtist(
    releaseRadarCandidates,
    (i) => cleanArtistKey(i.track),
    16,
    2
  );

  const newReleaseAlbumCount = allScopedAlbums.filter(
    (alb) => !alb.isConceptAlbum && !alb.isCustomAlbum && alb.releaseYear >= currentYear
  ).length;

  const releaseRadar: PersonalizedSongShelf = {
    id: 'release-radar',
    title: 'Release Radar',
    subtitle:
      newReleaseAlbumCount > 0
        ? `Recent verified drops · ${newReleaseAlbumCount} new ${newReleaseAlbumCount === 1 ? 'album' : 'albums'} in your languages`
        : 'Verified recent releases from artists in your languages',
    items: rrItems,
    newReleaseCount: newReleaseAlbumCount,
  };

  // ------------------------------------------------------------------
  // 3. Remaining 8 Song Shelves
  // ------------------------------------------------------------------
  const madeForYouItems = diversifyByArtist(
    activePool
      .map((track) => ({ track, ...scoreTrack(track, `mfy-${weekKey}`) }))
      .sort((a, b) => b.score - a.score),
    (i) => cleanArtistKey(i.track),
    16,
    2
  );

  const becauseArtistItems: PersonalizedSongItem[] = topArtistKey
    ? activePool
        .filter((t) => {
          const ak = cleanArtistKey(t);
          if (ak === topArtistKey) return true;
          return (t.similarArtists || []).some(
            (s) => s.trim().toLowerCase() === topArtistKey
          );
        })
        .map((track) => ({
          track,
          score: scoreTrack(track, 'bca').score,
          reason:
            cleanArtistKey(track) === topArtistKey
              ? `Top artist in your library · ${topArtistName}`
              : `Similar sound to ${topArtistName}`,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 14)
    : [];

  const anchorSong =
    (currentTrack && trackById.get(currentTrack.id)) ||
    trackById.get(recentTrackIds[0]) ||
    trackById.get(likedIds[0]) ||
    activePool[0] ||
    null;

  const moreLikeSongItems: PersonalizedSongItem[] = anchorSong
    ? activePool
        .filter((t) => t.id !== anchorSong.id)
        .map((track) => {
          let sim = 0;
          if (track.folkForm && track.folkForm === anchorSong.folkForm) sim += 5;
          if (getTrackLanguageId(track) === getTrackLanguageId(anchorSong)) sim += 4;
          const sharedMoods = (track.moods || []).filter((m) =>
            (anchorSong.moods || []).includes(m)
          );
          sim += sharedMoods.length * 2.5;
          const sharedInst = (track.instruments || []).filter((i) =>
            (anchorSong.instruments || []).includes(i)
          );
          sim += sharedInst.length * 1.5;
          if (cleanArtistKey(track) === cleanArtistKey(anchorSong)) sim += 3.5;
          return {
            track,
            score: sim + deterministicHash(`mls:${anchorSong.id}:${track.id}`),
            reason:
              sharedMoods.length > 0
                ? `Shared ${sharedMoods[0]} vibe with ${anchorSong.title}`
                : track.folkForm && track.folkForm === anchorSong.folkForm
                  ? `Same ${track.folkForm} style as ${anchorSong.title}`
                  : `Similar to ${anchorSong.title}`,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 14)
    : [];

  const todBucket = getCurrentTimeOfDayBucket();
  const todLabel =
    todBucket === 'morning'
      ? 'Morning'
      : todBucket === 'afternoon'
        ? 'Afternoon'
        : todBucket === 'evening'
          ? 'Evening'
          : 'Late-Night';
  const daySeed = new Date().toISOString().slice(0, 10);

  const dailyMixItems = diversifyByArtist(
    activePool
      .map((track) => {
        const base = scoreTrack(track, `dm-${daySeed}`);
        const energyBoost =
          todBucket === 'morning'
            ? track.energy === 'medium' || track.energy === 'high'
              ? 2.2
              : 0
            : todBucket === 'night'
              ? track.energy === 'low'
                ? 2.8
                : 0
              : 1.0;
        return {
          track,
          score: base.score + energyBoost,
          reason: `${todLabel} rotation · ${getTrackLanguageLabel(track) || 'Mix'}`,
        };
      })
      .sort((a, b) => b.score - a.score),
    (i) => cleanArtistKey(i.track),
    16,
    2
  );

  const hiddenGemsItems = diversifyByArtist(
    activePool
      .filter((t) => !t.isTrending && (playCounts[t.id] || 0) <= 1)
      .map((track) => ({
        track,
        score:
          scoreTrack(track, `hg-${weekKey}`).score +
          deterministicHash(`gem:${track.id}`) * 4,
        reason: `Under-played gem in ${getTrackLanguageLabel(track) || 'catalog'}`,
      }))
      .sort((a, b) => b.score - a.score),
    (i) => cleanArtistKey(i.track),
    14,
    1
  );

  const primaryLangLabel =
    getTrackLanguageLabel(activePool[0] || ({} as Track)) ||
    selectedLanguages[0] ||
    'Your Language';

  const trendingLangItems = diversifyByArtist(
    activePool
      .filter((t) => t.isTrending || (getVerifiedReleaseYear(t) || 0) >= currentYear - 1)
      .map((track) => ({
        track,
        score:
          (track.isTrending ? 12 : 4) +
          parseTrackReleaseTimestamp(track) / 1e12,
        reason: `Trending in ${getTrackLanguageLabel(track) || primaryLangLabel}`,
      }))
      .sort((a, b) => b.score - a.score),
    (i) => cleanArtistKey(i.track),
    14,
    2
  );

  const favoritesItems: PersonalizedSongItem[] = scopedTracks
    .map((track) => {
      const plays = playCounts[track.id] || 0;
      const isLiked = likedSet.has(track.id);
      if (!isLiked && plays <= 0) return null;
      return {
        track,
        score: (isLiked ? 10 : 0) + plays * 2.5,
        reason:
          plays > 0
            ? `Played ${plays} ${plays === 1 ? 'time' : 'times'}${isLiked ? ' · Liked' : ''}`
            : 'Saved in your Vault',
      };
    })
    .filter((x): x is PersonalizedSongItem => Boolean(x))
    .sort((a, b) => b.score - a.score)
    .slice(0, 14);

  const missedItems = diversifyByArtist(
    activePool
      .filter(
        (t) =>
          (playCounts[t.id] || 0) === 0 &&
          !likedSet.has(t.id) &&
          !recentSet.has(t.id)
      )
      .map((track) => ({
        track,
        score: scoreTrack(track, `miss-${weekKey}`).score,
        reason: `Unplayed match · ${getTrackLanguageLabel(track) || 'Discover'}`,
      }))
      .sort((a, b) => b.score - a.score),
    (i) => cleanArtistKey(i.track),
    14,
    1
  );

  const songShelves: PersonalizedSongShelf[] = [
    {
      id: 'made-for-you' as const,
      title: 'Made For You',
      subtitle: hasListeningHistory
        ? 'Weighted by your likes, plays, completions & language'
        : 'Picked for your selected languages',
      items: madeForYouItems,
    },
    discoverWeekly,
    releaseRadar,
    ...(becauseArtistItems.length >= 2 && topArtistName
      ? [
          {
            id: 'because-artist' as const,
            title: `Because You Listen To ${topArtistName}`,
            subtitle: 'Songs by and adjacent to your top artist',
            items: becauseArtistItems,
          },
        ]
      : []),
    ...(moreLikeSongItems.length >= 3 && anchorSong
      ? [
          {
            id: 'more-like-song' as const,
            title: `More Like ${anchorSong.title}`,
            subtitle: `Matching mood, style & language`,
            items: moreLikeSongItems,
          },
        ]
      : []),
    {
      id: 'daily-mix' as const,
      title: `Your ${todLabel} Daily Mix`,
      subtitle: 'Balanced daily rotation tuned to right now',
      items: dailyMixItems,
    },
    {
      id: 'hidden-gems' as const,
      title: 'Hidden Gems',
      subtitle: 'Quiet standouts waiting to be discovered',
      items: hiddenGemsItems,
    },
    {
      id: 'trending-language' as const,
      title: `Trending In ${primaryLangLabel}`,
      subtitle: 'Current catalog momentum in your languages',
      items: trendingLangItems,
    },
    ...(favoritesItems.length > 0
      ? [
          {
            id: 'all-time-favorites' as const,
            title: 'Your All-Time Favorites',
            subtitle: 'Most played & liked tracks from your local history',
            items: favoritesItems,
          },
        ]
      : []),
    ...(missedItems.length >= 3
      ? [
          {
            id: 'songs-you-missed' as const,
            title: 'Songs You May Have Missed',
            subtitle: 'Unplayed matches tailored to your taste',
            items: missedItems,
          },
        ]
      : []),
  ].filter((s) => s.items.length > 0);

  // ------------------------------------------------------------------
  // 4. ALL 8 PERSONALIZED ALBUM SHELVES
  // ------------------------------------------------------------------
  const playableAlbums = allScopedAlbums.filter(
    (alb) => !alb.isCustomAlbum && alb.tracks.length > 0
  );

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
    if (alb.isCanonicalFullAlbum) score += 3.0;
    if (alb.tracks.length >= 6) score += 2.0;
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

  const albumsPickedForYou = [...playableAlbums]
    .map((alb) => scoreAlbum(alb, `apfy-${weekKey}`))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const albumsLoveArtist = topArtistKey
    ? playableAlbums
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
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
    : [];

  const favoriteMoods = new Set(
    Array.from(moodAffinity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([m]) => m)
  );

  const albumsSimilarFavorites = playableAlbums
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
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const newAlbumsForYou = playableAlbums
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
    })
    .slice(0, 12);

  const classicAlbums = playableAlbums
    .filter((alb) => alb.releaseYear > 0 && alb.releaseYear <= currentYear - 4)
    .map((alb) => ({
      ...scoreAlbum(alb, 'classic'),
      reason: `Classic ${alb.releaseYear} ${alb.language} release`,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const hiddenAlbumGems = playableAlbums
    .filter((alb) => !savedAlbumSet.has(alb.id) && (signals.albumPlays[alb.id] || 0) === 0)
    .map((alb) => ({
      album: alb,
      score:
        scoreAlbum(alb, `hag-${weekKey}`).score +
        deterministicHash(`hgem:${alb.id}`) * 5,
      reason: 'Unexplored album in your languages',
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const trendingAlbums = playableAlbums
    .map((alb) => {
      const trendingTracks = alb.tracks.filter((t) => t.isTrending).length;
      return {
        album: alb,
        score: trendingTracks * 4 + alb.releaseYear * 0.1 + scoreAlbum(alb, 'trend').score * 0.3,
        reason: `Popular in ${alb.language}`,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  const recentlyDiscoveredAlbums = playableAlbums
    .filter((alb) =>
      alb.tracks.some((t) => (signals.lastPlayedAt[t.id] || 0) > 0 || recentSet.has(t.id))
    )
    .map((alb) => {
      const latest = Math.max(
        ...alb.tracks.map((t) => signals.lastPlayedAt[t.id] || 0),
        0
      );
      return {
        album: alb,
        score: latest,
        reason: 'Recently explored by you',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const albumShelves: PersonalizedAlbumShelf[] = [
    {
      id: 'albums-picked-for-you' as const,
      title: 'Albums Picked For You',
      subtitle: 'Curated from your listening taste & languages',
      items: albumsPickedForYou,
    },
    ...(albumsLoveArtist.length > 0 && topArtistName
      ? [
          {
            id: 'albums-love-artist' as const,
            title: `Because You Love ${topArtistName}`,
            subtitle: 'Full albums & releases from your top artist',
            items: albumsLoveArtist,
          },
        ]
      : []),
    {
      id: 'albums-similar-favorites' as const,
      title: 'Albums Similar To Your Favorites',
      subtitle: 'Matching moods and sonic texture',
      items: albumsSimilarFavorites,
    },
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
    {
      id: 'albums-hidden-gems' as const,
      title: 'Hidden Album Gems',
      subtitle: 'Unplayed albums worth listening front to back',
      items: hiddenAlbumGems,
    },
    {
      id: 'albums-trending' as const,
      title: 'Trending Albums',
      subtitle: 'Top momentum releases in your languages',
      items: trendingAlbums,
    },
    ...(recentlyDiscoveredAlbums.length > 0
      ? [
          {
            id: 'albums-recently-discovered' as const,
            title: 'Recently Discovered Albums',
            subtitle: 'Jump back into albums you started playing',
            items: recentlyDiscoveredAlbums,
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
