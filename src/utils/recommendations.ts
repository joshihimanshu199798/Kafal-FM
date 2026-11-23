import { Track } from '../data/tracks';
import { computeTrackFreshnessScore } from './freshnessEngine';

export interface RecommendedTrackItem {
  track: Track;
  reason: string;
  score: number;
}

interface ComputeRecommendationsInput {
  allTracks: Track[];
  likedIds: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  followedArtists?: string[];
  limit?: number;
}

/**
 * Computes personalized track recommendations scored from:
 * 1. Liked Vault tracks (artists, folk forms/genres, moods, instruments)
 * 2. Previously played tracks & play counts (artist & genre affinity)
 * 3. Followed artist IDs
 * Prioritizes fresh discoveries from matching artists/genres rather than duplicating
 * already-liked songs at the front, while gracefully filling the shelf.
 */
export function computeRecommendedTracks({
  allTracks,
  likedIds,
  recentTrackIds,
  playCounts,
  followedArtists = [],
  limit = 12,
}: ComputeRecommendationsInput): RecommendedTrackItem[] {
  if (allTracks.length === 0) return [];

  const trackById = new Map<string, Track>();
  for (const t of allTracks) {
    trackById.set(t.id, t);
  }

  const likedSet = new Set(likedIds);
  const recentSet = new Set(recentTrackIds);
  const followedArtistIds = new Set(followedArtists);

  const artistWeights = new Map<string, number>();
  const artistSources = new Map<string, 'liked' | 'played' | 'followed'>();
  const genreWeights = new Map<string, number>();
  const moodWeights = new Map<string, number>();
  const instrumentWeights = new Map<string, number>();

  const addWeight = (
    map: Map<string, number>,
    key: string | undefined,
    amount: number
  ) => {
    const clean = key?.trim().toLowerCase();
    if (!clean) return;
    map.set(clean, (map.get(clean) || 0) + amount);
  };

  // 1. Liked Vault history signals
  for (const id of likedIds) {
    const t = trackById.get(id);
    if (!t) continue;
    const artistKey = t.artist.trim().toLowerCase();
    addWeight(artistWeights, artistKey, 5.5);
    if (!artistSources.has(artistKey)) {
      artistSources.set(artistKey, 'liked');
    }
    addWeight(genreWeights, t.folkForm, 4.0);
    for (const mood of t.moods) addWeight(moodWeights, mood, 2.5);
    for (const inst of t.instruments) addWeight(instrumentWeights, inst, 1.5);
  }

  // 2. Previously played tracks (recency-weighted)
  recentTrackIds.forEach((id, idx) => {
    const t = trackById.get(id);
    if (!t) return;
    const recencyBoost = Math.max(1.0, 2.6 - idx * 0.12);
    const artistKey = t.artist.trim().toLowerCase();
    addWeight(artistWeights, artistKey, 3.8 * recencyBoost);
    if (!artistSources.has(artistKey)) {
      artistSources.set(artistKey, 'played');
    }
    addWeight(genreWeights, t.folkForm, 2.5 * recencyBoost);
    for (const mood of t.moods) addWeight(moodWeights, mood, 1.5 * recencyBoost);
    for (const inst of t.instruments) {
      addWeight(instrumentWeights, inst, 1.0 * recencyBoost);
    }
  });

  // 3. Explicit play count signals (for older tracks played multiple times)
  for (const [id, count] of Object.entries(playCounts)) {
    if (!count || count <= 0) continue;
    const t = trackById.get(id);
    if (!t) continue;
    const playMultiplier = Math.min(4.0, Math.log2(1 + count));
    const artistKey = t.artist.trim().toLowerCase();
    addWeight(artistWeights, artistKey, 2.5 * playMultiplier);
    if (!artistSources.has(artistKey)) {
      artistSources.set(artistKey, 'played');
    }
    addWeight(genreWeights, t.folkForm, 1.8 * playMultiplier);
  }

  // 4. Followed artists boost
  for (const t of allTracks) {
    if (t.artistId && followedArtistIds.has(t.artistId)) {
      const artistKey = t.artist.trim().toLowerCase();
      addWeight(artistWeights, artistKey, 3.0);
      if (!artistSources.has(artistKey)) {
        artistSources.set(artistKey, 'followed');
      }
    }
  }

  const hasUserHistory =
    likedIds.length > 0 ||
    recentTrackIds.length > 0 ||
    Object.keys(playCounts).length > 0;

  const scored: RecommendedTrackItem[] = allTracks.map((track, idx) => {
    const artistKey = track.artist.trim().toLowerCase();
    const genreKey = (track.folkForm || '').trim().toLowerCase();

    const artistScore = artistWeights.get(artistKey) || 0;
    const genreScore = genreWeights.get(genreKey) || 0;

    let bestMoodName = '';
    let bestMoodVal = 0;
    let moodScore = 0;
    for (const mood of track.moods) {
      const val = moodWeights.get(mood.toLowerCase()) || 0;
      moodScore += val;
      if (val > bestMoodVal) {
        bestMoodVal = val;
        bestMoodName = mood;
      }
    }

    let instScore = 0;
    for (const inst of track.instruments) {
      instScore += instrumentWeights.get(inst.toLowerCase()) || 0;
    }

    // Encourage fresh discoveries over echoing exact liked or just-played songs
    const isLiked = likedSet.has(track.id);
    const isJustPlayed = recentTrackIds[0] === track.id;
    const discoveryBonus = !isLiked && !recentSet.has(track.id) ? 3.5 : !isLiked ? 1.5 : -2.2;
    const justPlayedPenalty = isJustPlayed ? -6.0 : 0;

    // Gentle quality/freshness tiebreaker scaled down so taste affinity dominates
    const freshnessTie = computeTrackFreshnessScore(track, idx) * 0.004;

    const totalScore =
      artistScore +
      genreScore +
      moodScore * 0.7 +
      instScore * 0.5 +
      discoveryBonus +
      justPlayedPenalty +
      freshnessTie;

    let reason = 'Curated pick for your Vault';
    if (hasUserHistory) {
      if (artistScore >= genreScore && artistScore > 0) {
        const src = artistSources.get(artistKey);
        reason =
          src === 'liked'
            ? `Because you like ${track.artist}`
            : src === 'played'
            ? `From played artist ${track.artist}`
            : `Artist you follow · ${track.artist}`;
      } else if (genreScore > 0 && track.folkForm) {
        reason = `Matches your ${track.folkForm} taste`;
      } else if (bestMoodVal > 0 && bestMoodName) {
        reason = `Fits your ${bestMoodName} vibe`;
      } else if (track.isLatestRelease) {
        reason = 'Fresh release to discover';
      }
    } else if (track.isLatestRelease) {
      reason = 'Trending new release';
    }

    return {
      track,
      reason,
      score: totalScore,
    };
  });

  // Sort highest affinity first, while enforcing gentle artist diversity so one artist
  // doesn't monopolize all 12 slots when there are other strong matches
  scored.sort((a, b) => b.score - a.score);

  const selected: RecommendedTrackItem[] = [];
  const artistCap = new Map<string, number>();

  for (const item of scored) {
    if (selected.length >= limit) break;
    const key = item.track.artist.trim().toLowerCase();
    const count = artistCap.get(key) || 0;
    if (count >= 2 && scored.length > limit * 2) continue;
    selected.push(item);
    artistCap.set(key, count + 1);
  }

  // Fill any remaining slots if diversity cap skipped too many
  if (selected.length < limit) {
    const selectedIds = new Set(selected.map((s) => s.track.id));
    for (const item of scored) {
      if (selected.length >= limit) break;
      if (!selectedIds.has(item.track.id)) {
        selected.push(item);
        selectedIds.add(item.track.id);
      }
    }
  }

  return selected;
}
