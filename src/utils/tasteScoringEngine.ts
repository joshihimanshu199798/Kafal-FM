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
export const TASTE_SIGNAL_LIKE = 3;
export const TASTE_SIGNAL_COMPLETE_70 = 2;
export const TASTE_SIGNAL_EARLY_SKIP_10S = -3;

const MAX_TASTE_ENTRIES = 160;
const MAX_RECENT_HISTORY = 40;

export interface TasteProfile {
  trackScores: Record<string, number>;
  artistScores: Record<string, number>;
  moodScores: Record<string, number>;
  subgenreScores: Record<string, number>;
  recentPlayedIds: string[];
  updatedAt: number;
}

function emptyTasteProfile(): TasteProfile {
  return {
    trackScores: {},
    artistScores: {},
    moodScores: {},
    subgenreScores: {},
    recentPlayedIds: readRecentPlayedIds().slice(0, MAX_RECENT_HISTORY),
    updatedAt: Date.now(),
  };
}

function normalizeKey(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

function getPrimaryArtistKey(track: Track): string {
  const parsed = parseTrackEntities(track);
  return normalizeKey(parsed.primaryArtist || track.artist);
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

function clampScore(value: number): number {
  return Math.max(-24, Math.min(36, Math.round(value * 10) / 10));
}

export function readTasteProfile(): TasteProfile {
  if (typeof window === 'undefined') return emptyTasteProfile();
  try {
    const raw = window.localStorage.getItem(TASTE_PROFILE_STORAGE_KEY);
    const recent = readRecentPlayedIds().slice(0, MAX_RECENT_HISTORY);
    if (!raw) {
      return { ...emptyTasteProfile(), recentPlayedIds: recent };
    }
    const parsed = JSON.parse(raw) as Partial<TasteProfile>;
    return {
      trackScores:
        parsed.trackScores && typeof parsed.trackScores === 'object'
          ? parsed.trackScores
          : {},
      artistScores:
        parsed.artistScores && typeof parsed.artistScores === 'object'
          ? parsed.artistScores
          : {},
      moodScores:
        parsed.moodScores && typeof parsed.moodScores === 'object'
          ? parsed.moodScores
          : {},
      subgenreScores:
        parsed.subgenreScores && typeof parsed.subgenreScores === 'object'
          ? parsed.subgenreScores
          : {},
      recentPlayedIds:
        recent.length > 0
          ? recent
          : Array.isArray(parsed.recentPlayedIds)
            ? parsed.recentPlayedIds.slice(0, MAX_RECENT_HISTORY)
            : [],
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return emptyTasteProfile();
  }
}

function writeTasteProfile(profile: TasteProfile): TasteProfile {
  const sanitized: TasteProfile = {
    trackScores: pruneScoreMap(profile.trackScores),
    artistScores: pruneScoreMap(profile.artistScores, 90),
    moodScores: pruneScoreMap(profile.moodScores, 24),
    subgenreScores: pruneScoreMap(profile.subgenreScores, 60),
    recentPlayedIds: profile.recentPlayedIds.slice(0, MAX_RECENT_HISTORY),
    updatedAt: Date.now(),
  };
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
  return sanitized;
}

function applySignalToProfile(
  track: Track,
  delta: number
): TasteProfile {
  const profile = readTasteProfile();
  const trackKey = track.id;
  const artistKey = getPrimaryArtistKey(track);
  const subgenreKey = normalizeKey(deriveTrackSubgenre(track));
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
      (profile.artistScores[artistKey] || 0) + delta * 0.75
    );
  }
  if (subgenreKey) {
    profile.subgenreScores[subgenreKey] = clampScore(
      (profile.subgenreScores[subgenreKey] || 0) + delta * 0.45
    );
  }
  for (const mood of discoveryMoods) {
    const moodKey = normalizeKey(mood);
    if (!moodKey) continue;
    profile.moodScores[moodKey] = clampScore(
      (profile.moodScores[moodKey] || 0) + delta * 0.4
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

/** +2 when a song plays past 70% of its duration */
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

/** Syncs recentPlayedIds (last 40 tracks) into localStorage and taste profile */
export function recordTastePlayedTrack(
  track: Track | null | undefined
): TasteProfile {
  const profile = readTasteProfile();
  if (!track?.id) return profile;
  const updatedRecent = recordRecentPlayedId(track.id).slice(
    0,
    MAX_RECENT_HISTORY
  );
  profile.recentPlayedIds = updatedRecent;
  return writeTasteProfile(profile);
}

/**
 * Computes a unified taste-affinity score for any track using:
 * - Explicit & implicit feedback signals (+3 like, +2 >70% play, -3 <10s skip)
 * - Selected onboarding/preferred artists & their same-language similarArtists
 * - Anti-repeat cooldown penalty for tracks inside `recentPlayedIds` (last 40)
 * - Optional active DiscoveryMood boost
 */
export function scoreTrackWithTasteProfile(
  track: Track,
  profile: TasteProfile,
  options: {
    selectedArtistNamesLower?: Set<string>;
    activeMood?: 'All' | DiscoveryMood;
  } = {}
): number {
  const artistKey = getPrimaryArtistKey(track);
  const subgenreKey = normalizeKey(deriveTrackSubgenre(track));
  const discoveryMoods =
    track.discoveryMoods && track.discoveryMoods.length > 0
      ? track.discoveryMoods
      : deriveDiscoveryMoods(
          track,
          deriveTrackEnergy(track),
          deriveTrackIsTrending(track)
        );

  let score = 0;

  // Direct track feedback score (+3 likes, +2 completes, -3 early skips)
  score += (profile.trackScores[track.id] || 0) * 3.2;

  // Artist affinity + peer boost
  score += (profile.artistScores[artistKey] || 0) * 2.1;
  if (options.selectedArtistNamesLower?.has(artistKey)) {
    score += 7.5;
  } else if (
    track.similarArtists &&
    options.selectedArtistNamesLower &&
    track.similarArtists.some((peer) =>
      options.selectedArtistNamesLower!.has(normalizeKey(peer))
    )
  ) {
    score += 3.8;
  }

  // Subgenre & mood taste signals
  score += (profile.subgenreScores[subgenreKey] || 0) * 1.1;
  for (const mood of discoveryMoods) {
    score += (profile.moodScores[normalizeKey(mood)] || 0) * 0.85;
  }

  // Trending / recency polish
  if (track.isTrending) {
    score += 2.2;
  }
  const yr = Number(track.releaseYear) || 0;
  if (yr >= 2026) score += 2.4;
  else if (yr === 2025) score += 1.4;

  // Active mood alignment boost
  if (
    options.activeMood &&
    options.activeMood !== 'All' &&
    discoveryMoods.includes(options.activeMood)
  ) {
    score += 6.0;
  }

  // Anti-repeat cooldown across the last 40 played tracks
  const recentIdx = profile.recentPlayedIds.indexOf(track.id);
  if (recentIdx >= 0) {
    if (recentIdx < 6) score -= 18;
    else if (recentIdx < 16) score -= 10;
    else score -= 4.5;
  }

  return score;
}

/**
 * Prevents consecutive back-to-back songs by the same primary artist while
 * keeping higher-scored tracks near the front.
 */
export function spaceOutArtistsWithAntiRepeat(tracks: Track[]): Track[] {
  if (tracks.length <= 2) return tracks;
  const remaining = [...tracks];
  const result: Track[] = [];
  let lastArtist = '';

  while (remaining.length > 0) {
    let pickIdx = remaining.findIndex((t) => {
      const a = getPrimaryArtistKey(t);
      return !a || a !== lastArtist;
    });
    if (pickIdx < 0) pickIdx = 0;
    const [chosen] = remaining.splice(pickIdx, 1);
    result.push(chosen);
    lastArtist = getPrimaryArtistKey(chosen);
  }

  return result;
}
