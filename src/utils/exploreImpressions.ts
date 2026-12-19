import { Track } from '../data/tracks';
import { computeTrackFreshnessScore, parseTrackReleaseTimestamp } from './freshnessEngine';
import { parseTrackReleaseYear } from './yearDiscovery';

export const RECENT_EXPLORE_IMPRESSIONS_KEY = 'kafal_explore_impressions_v2';
const MAX_IMPRESSION_ENTRIES = 200;
const IMPRESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const SURFACE_DEBOUNCE_MS = 90 * 1000; // avoid double-counting rapid renders within 90s

export interface ExploreImpressionRecord {
  id: string;
  ytId?: string;
  surfacedAt: number;
  playedAt?: number;
  skippedAt?: number;
  surfaceCount: number;
}

type ImpressionMap = Record<string, ExploreImpressionRecord>;

export function readRecentExploreImpressions(): ImpressionMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(RECENT_EXPLORE_IMPRESSIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const now = Date.now();
    const cleaned: ImpressionMap = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const rec = val as Partial<ExploreImpressionRecord>;
      const latestActivity = Math.max(
        Number(rec.surfacedAt) || 0,
        Number(rec.playedAt) || 0,
        Number(rec.skippedAt) || 0
      );
      if (!latestActivity || now - latestActivity > IMPRESSION_TTL_MS) {
        continue;
      }
      cleaned[key] = {
        id: typeof rec.id === 'string' ? rec.id : key,
        ytId: typeof rec.ytId === 'string' && rec.ytId ? rec.ytId : undefined,
        surfacedAt: Number(rec.surfacedAt) || latestActivity,
        playedAt:
          typeof rec.playedAt === 'number' && rec.playedAt > 0
            ? rec.playedAt
            : undefined,
        skippedAt:
          typeof rec.skippedAt === 'number' && rec.skippedAt > 0
            ? rec.skippedAt
            : undefined,
        surfaceCount: Math.max(1, Number(rec.surfaceCount) || 1),
      };
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeRecentExploreImpressions(map: ImpressionMap): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map).sort((a, b) => {
      const tsA = Math.max(
        a[1].surfacedAt || 0,
        a[1].playedAt || 0,
        a[1].skippedAt || 0
      );
      const tsB = Math.max(
        b[1].surfacedAt || 0,
        b[1].playedAt || 0,
        b[1].skippedAt || 0
      );
      return tsB - tsA;
    });
    const bounded = Object.fromEntries(entries.slice(0, MAX_IMPRESSION_ENTRIES));
    localStorage.setItem(RECENT_EXPLORE_IMPRESSIONS_KEY, JSON.stringify(bounded));
  } catch {
    // ignore storage quota errors
  }
}

function getImpressionStorageKey(track: Pick<Track, 'id' | 'youtubeId'>): string {
  const cleanYt = (track.youtubeId || '').trim();
  if (cleanYt) return `yt:${cleanYt}`;
  return `id:${track.id}`;
}

function findImpressionForTrack(
  map: ImpressionMap,
  track: Pick<Track, 'id' | 'youtubeId'>
): ExploreImpressionRecord | undefined {
  const ytKey = track.youtubeId ? `yt:${track.youtubeId.trim()}` : '';
  return (
    (ytKey ? map[ytKey] : undefined) ||
    map[`id:${track.id}`] ||
    map[track.id]
  );
}

export function recordExploreSurfacedTracks(
  tracks: Array<Pick<Track, 'id' | 'youtubeId'>>
): void {
  if (!tracks || tracks.length === 0) return;
  const map = readRecentExploreImpressions();
  const now = Date.now();
  let mutated = false;

  for (const track of tracks) {
    if (!track || !track.id) continue;
    const key = getImpressionStorageKey(track);
    const existing = findImpressionForTrack(map, track);
    if (existing && now - existing.surfacedAt < SURFACE_DEBOUNCE_MS) {
      continue;
    }
    map[key] = {
      id: track.id,
      ytId: track.youtubeId ? track.youtubeId.trim() : existing?.ytId,
      surfacedAt: now,
      playedAt: existing?.playedAt,
      skippedAt: existing?.skippedAt,
      surfaceCount: Math.min(25, (existing?.surfaceCount || 0) + 1),
    };
    mutated = true;
  }

  if (mutated) {
    writeRecentExploreImpressions(map);
  }
}

export const RECENT_PLAYED_IDS_KEY = 'recentPlayedIds';
const MAX_RECENT_PLAYED_IDS = 40;

export function readRecentPlayedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_PLAYED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
          .map((id) => id.trim())
      )
    ).slice(0, MAX_RECENT_PLAYED_IDS);
  } catch {
    return [];
  }
}

export function recordRecentPlayedId(trackId?: string | null): string[] {
  if (!trackId || typeof window === 'undefined') return readRecentPlayedIds();
  const cleanId = trackId.trim();
  if (!cleanId) return readRecentPlayedIds();
  const prev = readRecentPlayedIds().filter((id) => id !== cleanId);
  const next = [cleanId, ...prev].slice(0, MAX_RECENT_PLAYED_IDS);
  try {
    localStorage.setItem(RECENT_PLAYED_IDS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearRecentPlayedIds(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_PLAYED_IDS_KEY);
  } catch {
    // ignore
  }
}

export function recordExploreTrackPlayed(
  track: Pick<Track, 'id' | 'youtubeId'> | null | undefined
): void {
  if (!track || !track.id) return;
  recordRecentPlayedId(track.id);
  const map = readRecentExploreImpressions();
  const now = Date.now();
  const key = getImpressionStorageKey(track);
  const existing = findImpressionForTrack(map, track);
  map[key] = {
    id: track.id,
    ytId: track.youtubeId ? track.youtubeId.trim() : existing?.ytId,
    surfacedAt: existing?.surfacedAt || now,
    playedAt: now,
    skippedAt: undefined,
    surfaceCount: existing?.surfaceCount || 1,
  };
  writeRecentExploreImpressions(map);
}

export function recordExploreTrackSkipped(
  track: Pick<Track, 'id' | 'youtubeId'> | null | undefined
): void {
  if (!track || !track.id) return;
  const map = readRecentExploreImpressions();
  const now = Date.now();
  const key = getImpressionStorageKey(track);
  const existing = findImpressionForTrack(map, track);
  map[key] = {
    id: track.id,
    ytId: track.youtubeId ? track.youtubeId.trim() : existing?.ytId,
    surfacedAt: existing?.surfacedAt || now,
    playedAt: existing?.playedAt,
    skippedAt: now,
    surfaceCount: existing?.surfaceCount || 1,
  };
  writeRecentExploreImpressions(map);
}

function stableTrackHash(id: string, salt: number): number {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1000;
}

/**
 * Computes how strongly a track should rotate downward so unseen / fresh
 * tracks in `selectedLanguages` naturally rise on every open or refresh.
 */
export function computeExploreImpressionPenalty(
  track: Track,
  impressions: ImpressionMap,
  now = Date.now()
): number {
  const rec = findImpressionForTrack(impressions, track);
  if (!rec) return 0;

  let penalty = 0;

  if (rec.skippedAt) {
    const hoursSinceSkip = Math.max(0, (now - rec.skippedAt) / 3600000);
    if (hoursSinceSkip < 72) {
      penalty += Math.round(420 * Math.exp(-hoursSinceSkip / 28));
    }
  }

  if (rec.playedAt) {
    const hoursSincePlay = Math.max(0, (now - rec.playedAt) / 3600000);
    if (hoursSincePlay < 72) {
      penalty += Math.round(280 * Math.exp(-hoursSincePlay / 24));
    }
  }

  if (rec.surfacedAt) {
    const hoursSinceSurface = Math.max(0, (now - rec.surfacedAt) / 3600000);
    if (hoursSinceSurface < 96) {
      const recencyDecay = Math.exp(-hoursSinceSurface / 14);
      const countWeight = Math.min(180, rec.surfaceCount * 36);
      penalty += Math.round(210 * recencyDecay + countWeight);
    }
  }

  return penalty;
}

/**
 * Ranks tracks for Explore (Spotlight & Fresh 2026 Drops) by prioritizing:
 * 1. Verified late-2026 single releases (Nov/Dec 2026 & genuine 2026 drops)
 * 2. Unseen tracks (zero penalty) ahead of recently surfaced, played, or skipped tracks
 * 3. Deterministic session jitter among fresh peers so refreshes rotate cleanly
 */
export function rankTracksWithFreshRotation(
  tracks: Track[],
  impressions: ImpressionMap,
  rotationEpoch = 0
): Track[] {
  if (tracks.length <= 1) return tracks;

  const now = Date.now();
  const nov2026CutoffMs = Date.UTC(2026, 9, 1); // Oct 1, 2026 -> late-2026 singles

  return tracks
    .map((track, idx) => {
      const releaseTs = parseTrackReleaseTimestamp(track);
      const parsedYear = parseTrackReleaseYear(track.releaseYear);
      const effectiveYear =
        parsedYear !== null
          ? parsedYear
          : track.publishedAt || track.releaseDate
            ? new Date(releaseTs).getUTCFullYear()
            : 0;

      const isLate2026 = releaseTs >= nov2026CutoffMs || effectiveYear >= 2026;
      const yearBaseScore =
        releaseTs >= nov2026CutoffMs
          ? 1600
          : effectiveYear >= 2026
            ? 1420
            : effectiveYear === 2025
              ? 980
              : effectiveYear === 2024
                ? 760
                : effectiveYear > 0
                  ? Math.max(200, 700 - (2024 - effectiveYear) * 45)
                  : 680;

      const timestampBonus =
        effectiveYear >= 2026
          ? Math.max(0, Math.min(160, Math.round((releaseTs - Date.UTC(2026, 0, 1)) / (2 * 86400000))))
          : 0;

      const freshness = computeTrackFreshnessScore(track, idx) * 0.18;
      const penalty = computeExploreImpressionPenalty(track, impressions, now);
      const isUnseen = !findImpressionForTrack(impressions, track);
      const unseenBonus = isUnseen ? (isLate2026 ? 240 : 120) : 0;
      const sessionJitter =
        rotationEpoch > 0
          ? (stableTrackHash(track.id, rotationEpoch) / 1000) * 48
          : 0;

      return {
        track,
        score:
          yearBaseScore +
          timestampBonus +
          freshness +
          unseenBonus +
          sessionJitter -
          penalty,
        releaseTs,
        idx,
      };
    })
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.5) {
        return b.score - a.score;
      }
      if (b.releaseTs !== a.releaseTs) {
        return b.releaseTs - a.releaseTs;
      }
      return a.idx - b.idx;
    })
    .map((entry) => entry.track);
}

function getNormalizedPrimaryArtist(track: Track): string {
  return (track.artist || track.artistId || '')
    .split(/[,&]|(?:\s+(?:ft\.?|feat\.?|featuring|x|with)\s+)/i)[0]
    .trim()
    .toLowerCase();
}

/**
 * Re-interleaves a track list so the exact same primary artist never appears
 * back-to-back whenever an alternative artist exists in the remaining pool.
 */
export function spaceOutConsecutiveArtists(tracks: Track[]): Track[] {
  if (tracks.length <= 2) return tracks;
  const remaining = tracks.slice();
  const ordered: Track[] = [];
  let lastArtist = '';

  while (remaining.length > 0) {
    let pickIdx = remaining.findIndex((t) => {
      const a = getNormalizedPrimaryArtist(t);
      return !a || a !== lastArtist;
    });
    if (pickIdx === -1) pickIdx = 0;
    const [picked] = remaining.splice(pickIdx, 1);
    ordered.push(picked);
    lastArtist = getNormalizedPrimaryArtist(picked);
  }
  return ordered;
}

export interface SessionRotationOptions {
  recentPlayedIds: string[];
  impressions: ImpressionMap;
  selectedArtistIds: string[];
  rotationSeed: number;
}

/**
 * Applies session-level shuffle/rotation and anti-repeat scoring on top of
 * language-scoped, relevance-ranked tracks:
 * - Strongly prioritizes tracks NOT yet played in `recentPlayedIds`
 * - Boosts user's `selectedArtistIds`
 * - Rotates surfaced impressions across sessions & Refresh taps via `rotationSeed`
 * - Guarantees zero back-to-back tracks by the exact same artist
 */
export function applySessionRotationAndAntiRepeat(
  rankedTracks: Track[],
  options: SessionRotationOptions
): Track[] {
  if (rankedTracks.length <= 1) return rankedTracks;

  const now = Date.now();
  const recentIndexMap = new Map<string, number>();
  options.recentPlayedIds.forEach((id, idx) => {
    if (!recentIndexMap.has(id)) recentIndexMap.set(id, idx);
  });
  const selectedArtistSet = new Set(
    (options.selectedArtistIds || []).map((id) => id.trim().toLowerCase())
  );

  const rescored = rankedTracks
    .map((track, idx) => {
      // Base score preserves high-level relevance while leaving room for rotation
      const baseRankScore = Math.max(0, 120 - idx * 1.4);

      // Freshness boost for 2025-2026 curated/latest releases
      const year = parseTrackReleaseYear(track.releaseYear) || 0;
      const yearBonus = year >= 2026 ? 95 : year === 2025 ? 72 : 18;

      // Priority boost for user's selectedArtists
      const artistIdLower = (track.artistId || '').trim().toLowerCase();
      const selectedArtistBonus =
        artistIdLower && selectedArtistSet.has(artistIdLower) ? 115 : 0;

      // Anti-repeat: tracks not in recentPlayedIds rise to the top;
      // recently played tracks sink cleanly based on how recently they played
      const recentIdx = recentIndexMap.get(track.id);
      let recentPlayedAdjustment = 135; // Unplayed bonus
      if (recentIdx !== undefined) {
        recentPlayedAdjustment = -Math.max(45, 220 - recentIdx * 8);
      }

      // Impression decay so Refresh / new session rotates previously shown top cards
      const impressionPenalty =
        computeExploreImpressionPenalty(track, options.impressions, now) * 0.45;

      // Deterministic per-session / per-refresh pseudo-random rotation
      const sessionJitter =
        (stableTrackHash(track.id, options.rotationSeed) / 1000) * 145;

      return {
        track,
        score:
          baseRankScore +
          yearBonus +
          selectedArtistBonus +
          recentPlayedAdjustment +
          sessionJitter -
          impressionPenalty,
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.track);

  return spaceOutConsecutiveArtists(rescored);
}
