import { ArtistProfile, LanguageId, Track } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  MULTI_LANGUAGE_ARTIST_META,
  filterTracksBySelectedLanguagesStrict,
  getTrackLanguageId,
  getTrackLanguageLabel,
  isTrustedOfficialTrack,
} from '../data/multiLanguageCatalog';
import {
  computeTrackFreshnessScore,
  getDynamicDisplayYear,
  parseTrackReleaseTimestamp,
} from './freshnessEngine';
import { isTrackUsed, markTrackUsed } from './exploreDeduplication';
import { isInvalidArtistToken, parseTrackEntities } from './trackMetadataParser';
import { filterCleanSingleTracks } from './queueUtils';

export interface RecommendedTrackItem {
  track: Track;
  reason: string;
  score: number;
}

interface ComputeRecommendationsInput {
  allTracks: Track[];
  allArtists?: ArtistProfile[];
  selectedLanguages?: LanguageId[];
  selectedArtists?: string[];
  likedIds: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  followedArtists?: string[];
  excludeTrackKeys?: Set<string>;
  limit?: number;
}

/**
 * Computes personalized track recommendations scored strictly within `selectedLanguages`:
 * 1. Strictly pre-filters `allTracks` by `selectedLanguages` (trimmed, lowercase; excludes missing/unknown).
 * 2. Filters out amateur/spam uploads via `isTrustedOfficialTrack`.
 * 3. Boosts `selectedArtists` and their verified chart peers within `selectedLanguages`.
 */
export function computeRecommendedTracks({
  allTracks,
  allArtists = [],
  selectedLanguages = [],
  selectedArtists = [],
  likedIds,
  recentTrackIds,
  playCounts,
  followedArtists = [],
  excludeTrackKeys,
  limit = 12,
}: ComputeRecommendationsInput): RecommendedTrackItem[] {
  // 1. Strict pre-filter before any ranking or seed inspection (language-locked + clean singles + trusted official tracks)
  const scopedTracks = filterCleanSingleTracks(
    filterTracksBySelectedLanguagesStrict(allTracks, selectedLanguages)
  ).filter((t) => isTrustedOfficialTrack(t, selectedArtists, allArtists));

  if (scopedTracks.length === 0) return [];

  const trackById = new Map<string, Track>();
  for (const t of scopedTracks) {
    trackById.set(t.id, t);
  }

  // Filter liked, recent, and playCount seed IDs strictly to tracks inside `selectedLanguages`
  const scopedLikedIds = likedIds.filter((id) => trackById.has(id));
  const scopedRecentIds = recentTrackIds.filter((id) => trackById.has(id));
  const scopedPlayCountEntries = Object.entries(playCounts).filter(
    ([id, count]) => count > 0 && trackById.has(id)
  );

  const likedSet = new Set(scopedLikedIds);
  const recentSet = new Set(scopedRecentIds);
  const followedArtistIds = new Set(followedArtists);
  const followedArtistNames = new Set<string>();
  for (const artist of allArtists) {
    if (followedArtistIds.has(artist.id) && artist.name.trim()) {
      followedArtistNames.add(artist.name.trim().toLowerCase());
    }
  }

  const getCleanPrimaryArtistKey = (track: Track): string => {
    const parsed = parseTrackEntities(track);
    const candidate = (parsed.primaryArtist || '').trim();
    if (
      !candidate ||
      isInvalidArtistToken(candidate) ||
      candidate.toLowerCase() === parsed.cleanTitle.trim().toLowerCase()
    ) {
      return '';
    }
    return candidate.toLowerCase();
  };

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

  // 1. Language-filtered Liked Vault history signals
  for (const id of scopedLikedIds) {
    const t = trackById.get(id);
    if (!t) continue;
    const artistKey = getCleanPrimaryArtistKey(t);
    addWeight(artistWeights, artistKey, 5.5);
    if (!artistSources.has(artistKey)) {
      artistSources.set(artistKey, 'liked');
    }
    addWeight(genreWeights, t.folkForm, 4.0);
    for (const mood of t.moods) addWeight(moodWeights, mood, 2.5);
    for (const inst of t.instruments) addWeight(instrumentWeights, inst, 1.5);
  }

  // 2. Language-filtered previously played tracks (recency-weighted)
  scopedRecentIds.forEach((id, idx) => {
    const t = trackById.get(id);
    if (!t) return;
    const recencyBoost = Math.max(1.0, 2.6 - idx * 0.12);
    const artistKey = getCleanPrimaryArtistKey(t);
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

  // 3. Language-filtered explicit play count signals
  for (const [id, count] of scopedPlayCountEntries) {
    const t = trackById.get(id);
    if (!t) continue;
    const playMultiplier = Math.min(4.0, Math.log2(1 + count));
    const artistKey = getCleanPrimaryArtistKey(t);
    addWeight(artistWeights, artistKey, 2.5 * playMultiplier);
    if (!artistSources.has(artistKey)) {
      artistSources.set(artistKey, 'played');
    }
    addWeight(genreWeights, t.folkForm, 1.8 * playMultiplier);
  }

  // 4. Strong boost for followed & picked artists (and their verified chart peers) inside the language-scoped catalog
  const selectedArtistIds = new Set(selectedArtists);
  const selectedArtistNames = new Set<string>();
  const peerArtistIds = new Set<string>();
  const peerArtistNames = new Set<string>();

  for (const selId of selectedArtists) {
    const meta =
      MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
    for (const relId of meta?.relatedArtistIds || []) {
      if (!selectedArtistIds.has(relId)) {
        peerArtistIds.add(relId);
      }
    }
  }

  for (const artist of allArtists) {
    const cleanName = artist.name.trim().toLowerCase();
    if (!cleanName) continue;
    if (selectedArtistIds.has(artist.id)) {
      selectedArtistNames.add(cleanName);
    } else if (peerArtistIds.has(artist.id)) {
      peerArtistNames.add(cleanName);
    }
  }

  let matchedFollowedTrackCount = 0;
  for (const t of scopedTracks) {
    const artistKey = getCleanPrimaryArtistKey(t);
    const isSelected =
      (Boolean(t.artistId) && selectedArtistIds.has(t.artistId!)) ||
      selectedArtistNames.has(artistKey);
    const isPeer =
      (Boolean(t.artistId) && peerArtistIds.has(t.artistId!)) ||
      peerArtistNames.has(artistKey);
    const isFollowed =
      (Boolean(t.artistId) && followedArtistIds.has(t.artistId!)) ||
      followedArtistNames.has(artistKey);
    if (isSelected) {
      matchedFollowedTrackCount += 1;
      addWeight(artistWeights, artistKey, 9.5);
      artistSources.set(artistKey, 'followed');
    } else if (isFollowed) {
      matchedFollowedTrackCount += 1;
      addWeight(artistWeights, artistKey, 6.5);
      artistSources.set(artistKey, 'followed');
    } else if (isPeer) {
      matchedFollowedTrackCount += 1;
      addWeight(artistWeights, artistKey, 5.0);
    }
  }

  const hasUserHistory =
    scopedLikedIds.length > 0 ||
    scopedRecentIds.length > 0 ||
    scopedPlayCountEntries.length > 0 ||
    matchedFollowedTrackCount > 0;

  // Strictly exclude tracks already used in earlier Explore sections.
  // Never pad with tracks outside `selectedLanguages`; if no unused language-matched
  // tracks remain, return empty so the shelf hides cleanly without duplicates or leaks.
  const candidateTracks =
    excludeTrackKeys && excludeTrackKeys.size > 0
      ? scopedTracks.filter((track) => !isTrackUsed(track, excludeTrackKeys))
      : scopedTracks;

  if (candidateTracks.length === 0) return [];

  const scored: RecommendedTrackItem[] = candidateTracks.map((track, idx) => {
    const parsedMeta = parseTrackEntities(track);
    const artistKey = getCleanPrimaryArtistKey(track);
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

    // Strong 2026 / newest-release recency prioritization so fresh drops surface first
    const verifiedYearStr = getDynamicDisplayYear(track);
    const releaseYear = Number(verifiedYearStr) || 0;
    const isVerified2026Release = releaseYear >= 2026;
    const recencyBonus =
      isVerified2026Release
        ? 9.0
        : releaseYear === 2025
          ? 5.0
          : releaseYear === 2024
            ? 2.2
            : 0;
    const freshnessTie = computeTrackFreshnessScore(track, idx) * 0.008;

    const totalScore =
      artistScore +
      genreScore +
      moodScore * 0.7 +
      instScore * 0.5 +
      discoveryBonus +
      justPlayedPenalty +
      recencyBonus +
      freshnessTie;

    const trackLangLabel = getTrackLanguageLabel(track);
    const cleanArtistLabel = parsedMeta.primaryArtist.trim();
    const hasValidArtistLabel =
      Boolean(artistKey) &&
      Boolean(cleanArtistLabel) &&
      !isInvalidArtistToken(cleanArtistLabel) &&
      cleanArtistLabel.toLowerCase() !== parsedMeta.cleanTitle.trim().toLowerCase();

    let reason = trackLangLabel ? `Popular in ${trackLangLabel}` : 'Timeless Hit';
    if (hasUserHistory) {
      if (artistScore >= genreScore && artistScore > 0 && hasValidArtistLabel) {
        const src = artistSources.get(artistKey);
        reason =
          src === 'followed'
            ? `Artist you follow · ${cleanArtistLabel}`
            : src === 'liked'
              ? `Because you like ${cleanArtistLabel}`
              : `Because you listen to ${cleanArtistLabel}`;
      } else if (genreScore > 0 && track.folkForm) {
        reason = `Matches your ${track.folkForm} taste`;
      } else if (bestMoodVal > 0 && bestMoodName) {
        reason = `Fits your ${bestMoodName} vibe`;
      } else if (isVerified2026Release) {
        reason = 'Fresh 2026 release to discover';
      } else if (releaseYear > 0 && releaseYear <= 2023) {
        reason = 'Timeless Hit';
      } else if (trackLangLabel) {
        reason = `Popular in ${trackLangLabel}`;
      } else {
        reason = 'Recommended for you';
      }
    } else if (isVerified2026Release) {
      reason = 'Fresh 2026 release';
    } else if (releaseYear > 0 && releaseYear <= 2023) {
      reason = 'Timeless Hit';
    } else if (trackLangLabel) {
      reason = `Popular in ${trackLangLabel}`;
    }

    return {
      track,
      reason,
      score: totalScore,
    };
  });

  // Sort strictly by release date descending when no history, or affinity + 2026 recency with newest tie-breaker
  scored.sort((a, b) => {
    const tsA = parseTrackReleaseTimestamp(a.track);
    const tsB = parseTrackReleaseTimestamp(b.track);
    if (!hasUserHistory && tsA !== tsB) {
      return tsB - tsA;
    }
    if (Math.abs(b.score - a.score) > 0.25) {
      return b.score - a.score;
    }
    return tsB - tsA;
  });

  const selected: RecommendedTrackItem[] = [];
  const selectedKeys = new Set<string>();
  const artistCap = new Map<string, number>();

  // Group scored items by language so recommendations reflect regional/Uttarakhandi & Hindi/Punjabi/English picks cleanly
  const itemsByLang = new Map<string, RecommendedTrackItem[]>();
  for (const item of scored) {
    const lang = getTrackLanguageId(item.track) || 'music';
    const arr = itemsByLang.get(lang) || [];
    arr.push(item);
    itemsByLang.set(lang, arr);
  }
  const langKeys = Array.from(itemsByLang.keys());

  let addedInRound = true;
  while (addedInRound && selected.length < limit) {
    addedInRound = false;
    for (const lang of langKeys) {
      if (selected.length >= limit) break;
      const bucket = itemsByLang.get(lang);
      while (bucket && bucket.length > 0) {
        const item = bucket.shift()!;
        if (isTrackUsed(item.track, selectedKeys)) continue;
        const key = getCleanPrimaryArtistKey(item.track);
        const count = artistCap.get(key) || 0;
        if (count >= 1 && scored.length > limit * 1.5) continue;
        selected.push(item);
        markTrackUsed(item.track, selectedKeys);
        artistCap.set(key, count + 1);
        addedInRound = true;
        break;
      }
    }
  }

  // Second pass: allow up to 2 per artist if needed to fill `limit`
  if (selected.length < limit) {
    for (const item of scored) {
      if (selected.length >= limit) break;
      if (isTrackUsed(item.track, selectedKeys)) continue;
      const key = getCleanPrimaryArtistKey(item.track);
      const count = artistCap.get(key) || 0;
      if (count >= 2 && scored.length > limit * 2) continue;
      selected.push(item);
      markTrackUsed(item.track, selectedKeys);
      artistCap.set(key, count + 1);
    }
  }

  // Fill any remaining slots if diversity cap skipped too many
  if (selected.length < limit) {
    for (const item of scored) {
      if (selected.length >= limit) break;
      if (!isTrackUsed(item.track, selectedKeys)) {
        selected.push(item);
        markTrackUsed(item.track, selectedKeys);
      }
    }
  }

  return selected;
}
