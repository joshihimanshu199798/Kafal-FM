import { ArtistProfile, LanguageId, Track } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  CustomLanguageEntry,
  MULTI_LANGUAGE_ARTIST_META,
  filterTracksBySelectedLanguagesStrict,
  getLanguageAccentHex,
  getLanguageEntry,
  getTrackLanguageId,
  isTrustedOfficialTrack,
  normalizeLanguageId,
  trackMatchesLanguageId,
} from '../data/multiLanguageCatalog';
import {
  deduplicateTrackList,
  isTrackUsed,
  markTrackUsed,
} from './exploreDeduplication';
import {
  computeTrackFreshnessScore,
  parseTrackReleaseTimestamp,
  sortTracksNewestFirst,
} from './freshnessEngine';
import {
  isInvalidArtistToken,
  matchVerifiedCatalogArtist,
  parseTrackEntities,
} from './trackMetadataParser';
import { filterCleanSingleTracks } from './queueUtils';
import { extractCleanYouTubeId, sanitizeImageUrl } from './artworkFallback';

export interface AutoMixCard {
  id: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  accentHex: string;
  kind: 'editorial' | 'artist-mix' | 'vibe-mix';
  languageId?: LanguageId;
  tracks: Track[];
  coverTrack: Track;
  artistNames: string[];
}

export interface MoreLikeArtistShelf {
  id: string;
  seedArtistName: string;
  seedArtistProfile: ArtistProfile | null;
  seedReason: 'followed' | 'liked' | 'played' | 'featured';
  accentHex: string;
  mixes: AutoMixCard[];
}

export interface AutoMixShelvesResult {
  editorialHitMixes: AutoMixCard[];
  moreLikeArtistShelves: MoreLikeArtistShelf[];
}

interface GenerateAutoMixShelvesInput {
  allTracks: Track[];
  allArtists: ArtistProfile[];
  selectedLanguages: LanguageId[];
  selectedArtists?: string[];
  customLanguages?: CustomLanguageEntry[];
  likedIds: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  followedArtists: string[];
  /** Tracks already consumed by higher Explore sections (Spotlight / Fresh Drops / Recommended) */
  excludeTrackKeys?: Set<string>;
}

const EDITORIAL_ACCENTS = [
  '#0284C7', // Nanda Devi Glacier Blue
  '#C2592B', // Warm Copper
  '#0F766E', // Himalayan Pine Teal
  '#B45309', // Saffron Ochre
  '#4F46E5', // Dusk Ridge Indigo
  '#2D6A4F', // Alpine Forest
];

function hashPick<T>(seed: string, list: T[]): T {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return list[(h >>> 0) % list.length];
}

function getCleanArtistName(track: Track): string {
  const parsed = parseTrackEntities(track);
  const candidate = (parsed.primaryArtist || '').trim();
  if (
    !candidate ||
    isInvalidArtistToken(candidate) ||
    candidate.toLowerCase() === parsed.cleanTitle.trim().toLowerCase()
  ) {
    return '';
  }
  return candidate;
}

function summarizeArtistsLine(tracks: Track[], maxNames = 5): string {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const parsed = parseTrackEntities(t);
    const titleKey = parsed.cleanTitle.trim().toLowerCase();
    const candidates = [parsed.primaryArtist, ...parsed.featuredArtists];
    for (const raw of candidates) {
      const clean = (raw || '').trim();
      const key = clean.toLowerCase();
      if (
        !clean ||
        isInvalidArtistToken(clean) ||
        key === titleKey ||
        seen.has(key)
      ) {
        continue;
      }
      seen.add(key);
      names.push(clean);
      if (names.length >= maxNames) break;
    }
    if (names.length >= maxNames) break;
  }
  if (names.length === 0) return 'Curated for your languages';
  return names.join(', ');
}

function extractDistinctArtistNames(tracks: Track[], maxNames = 4): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const clean = getCleanArtistName(t);
    const key = clean.toLowerCase();
    if (!clean || isInvalidArtistToken(clean) || seen.has(key)) continue;
    seen.add(key);
    names.push(clean);
    if (names.length >= maxNames) break;
  }
  return names;
}

/**
 * Picks up to `targetCount` unique tracks from `candidates`, strongly preferring
 * tracks not yet used in other shelves (`usedTrackKeys`). If the user's selected
 * language catalog is small, falls back strictly within `candidates` (NEVER outside
 * `selectedLanguages`) so mix playlists stay playable without cross-language bleed.
 */
function pickMixTracks(
  candidates: Track[],
  usedTrackKeys: Set<string>,
  targetCount: number,
  minCount = 3
): Track[] {
  const dedupedCandidates = deduplicateTrackList(candidates);
  const picked: Track[] = [];
  const localKeys = new Set<string>();

  // Pass 1: Strictly unused tracks across Explore
  for (const t of dedupedCandidates) {
    if (picked.length >= targetCount) break;
    if (isTrackUsed(t, usedTrackKeys) || isTrackUsed(t, localKeys)) continue;
    picked.push(t);
    markTrackUsed(t, localKeys);
  }

  // Pass 2: Only if this mix has fewer than `minCount` tracks AND more language-locked
  // candidates exist in the same strict pool, top up within the same language pool.
  if (picked.length < minCount) {
    for (const t of dedupedCandidates) {
      if (picked.length >= Math.min(targetCount, Math.max(minCount, 6))) break;
      if (isTrackUsed(t, localKeys)) continue;
      picked.push(t);
      markTrackUsed(t, localKeys);
    }
  }

  // Mark the leading tracks as used so adjacent mix cards never open with identical songs
  for (const t of picked.slice(0, 4)) {
    markTrackUsed(t, usedTrackKeys);
  }

  return picked;
}

/**
 * Extracts normalized visual cover identifiers (track ID, clean YouTube ID, and
 * normalized thumbnail URL) so mixes or Quick Picks never pick two tracks whose
 * thumbnail resolves to the exact same image.
 */
export function getTrackCoverKeys(track?: Track | null): string[] {
  if (!track) return [];
  const keys: string[] = [];
  if (track.id && track.id.trim()) {
    keys.push(`id:${track.id.trim().toLowerCase()}`);
  }
  const ytFromId = extractCleanYouTubeId(track.youtubeId);
  if (ytFromId) {
    keys.push(`yt:${ytFromId.toLowerCase()}`);
  }
  const ytFromThumb = extractCleanYouTubeId(track.thumbnailUrl);
  if (ytFromThumb) {
    keys.push(`yt:${ytFromThumb.toLowerCase()}`);
  } else {
    const cleanThumb = sanitizeImageUrl(track.thumbnailUrl);
    if (cleanThumb) {
      keys.push(`thumb:${cleanThumb.toLowerCase()}`);
    }
  }
  return keys;
}

export function hasTrackCoverCollision(
  track: Track | null | undefined,
  usedCoverIds: Set<string>
): boolean {
  const keys = getTrackCoverKeys(track);
  if (keys.length === 0) return false;
  return keys.some((k) => usedCoverIds.has(k));
}

export function markTrackCoverUsed(
  track: Track | null | undefined,
  usedCoverIds: Set<string>
): void {
  for (const k of getTrackCoverKeys(track)) {
    usedCoverIds.add(k);
  }
}

export function pickDistinctCoverTrack(
  candidates: Track[],
  usedCoverIds: Set<string>,
  fallbackPool: Track[] = []
): Track {
  for (const candidate of candidates) {
    if (!hasTrackCoverCollision(candidate, usedCoverIds)) {
      markTrackCoverUsed(candidate, usedCoverIds);
      return candidate;
    }
  }
  for (const extra of fallbackPool) {
    if (!hasTrackCoverCollision(extra, usedCoverIds)) {
      markTrackCoverUsed(extra, usedCoverIds);
      return extra;
    }
  }
  const chosen = candidates[0] || fallbackPool[0];
  if (chosen) {
    markTrackCoverUsed(chosen, usedCoverIds);
  }
  return chosen;
}

interface RankedArtistSeed {
  key: string;
  displayName: string;
  score: number;
  reason: 'followed' | 'liked' | 'played' | 'featured';
  profile: ArtistProfile | null;
  tracks: Track[];
  primaryLanguageId: LanguageId;
}

/**
 * Builds Spotify-style auto-generated Editorial & Artist Mix shelves strictly
 * within `selectedLanguages` using zero-cost client-side taste signals
 * (Liked Vault, play counts, recent history, and followed artists).
 */
export function generateAutoMixShelves({
  allTracks,
  allArtists,
  selectedLanguages,
  selectedArtists = [],
  customLanguages = [],
  likedIds,
  recentTrackIds,
  playCounts,
  followedArtists,
  excludeTrackKeys,
}: GenerateAutoMixShelvesInput): AutoMixShelvesResult {
  // 1. STRICT MASTER PRE-FILTER: zero outside-language tracks, zero amateur spam, zero compilations
  const strictPool = deduplicateTrackList(
    sortTracksNewestFirst(
      filterCleanSingleTracks(
        filterTracksBySelectedLanguagesStrict(allTracks, selectedLanguages)
      ).filter((t) => isTrustedOfficialTrack(t, selectedArtists, allArtists))
    )
  );

  if (strictPool.length === 0) {
    return {
      editorialHitMixes: [],
      moreLikeArtistShelves: [],
    };
  }

  // Clone exclusion set so we track cross-shelf deduplication without mutating caller's set unexpectedly
  const usedKeys = new Set<string>(excludeTrackKeys ? Array.from(excludeTrackKeys) : []);
  // Distinct cover-art tracker (`usedCoverIds`) across Today's biggest hits, Trending Now, 101 & Artist mixes
  const usedCoverIds = new Set<string>();

  const trackById = new Map<string, Track>();
  for (const t of strictPool) {
    trackById.set(t.id, t);
  }

  const scopedLikedIds = likedIds.filter((id) => trackById.has(id));
  const scopedRecentIds = recentTrackIds.filter((id) => trackById.has(id));
  const scopedPlayEntries = Object.entries(playCounts).filter(
    ([id, c]) => c > 0 && trackById.has(id)
  );
  const followedIdSet = new Set(followedArtists);
  const followedNameSet = new Set(
    allArtists
      .filter((a) => followedIdSet.has(a.id))
      .map((a) => a.name.trim().toLowerCase())
      .filter(Boolean)
  );

  // 2. Build artist affinity scores strictly inside `strictPool`
  const artistBuckets = new Map<
    string,
    {
      displayName: string;
      score: number;
      reason: 'followed' | 'liked' | 'played' | 'featured';
      tracks: Track[];
      artistId?: string;
    }
  >();

  for (const track of strictPool) {
    const cleanName = getCleanArtistName(track);
    const key = cleanName.toLowerCase();
    if (!key || isInvalidArtistToken(cleanName)) continue;
    const existing = artistBuckets.get(key);
    if (existing) {
      existing.tracks.push(track);
    } else {
      artistBuckets.set(key, {
        displayName: cleanName,
        score: 0,
        reason: 'featured',
        tracks: [track],
        artistId: track.artistId,
      });
    }
  }

  const boostArtist = (
    key: string,
    delta: number,
    source: 'followed' | 'liked' | 'played'
  ) => {
    const bucket = artistBuckets.get(key);
    if (!bucket) return;
    bucket.score += delta;
    if (
      source === 'followed' ||
      (source === 'liked' && bucket.reason !== 'followed') ||
      (source === 'played' && bucket.reason === 'featured')
    ) {
      bucket.reason = source;
    }
  };

  for (const id of scopedLikedIds) {
    const t = trackById.get(id);
    if (!t) continue;
    boostArtist(getCleanArtistName(t).toLowerCase(), 6.0, 'liked');
  }

  scopedRecentIds.forEach((id, idx) => {
    const t = trackById.get(id);
    if (!t) return;
    const recencyWeight = Math.max(1.4, 3.6 - idx * 0.16);
    boostArtist(getCleanArtistName(t).toLowerCase(), recencyWeight, 'played');
  });

  for (const [id, count] of scopedPlayEntries) {
    const t = trackById.get(id);
    if (!t) continue;
    boostArtist(
      getCleanArtistName(t).toLowerCase(),
      4.0 * Math.min(4, Math.log2(1 + count)),
      'played'
    );
  }

  const selectedIdSet = new Set(selectedArtists);
  const selectedNameSet = new Set(
    allArtists
      .filter((a) => selectedIdSet.has(a.id))
      .map((a) => a.name.trim().toLowerCase())
      .filter(Boolean)
  );
  const peerIdSet = new Set<string>();
  for (const selId of selectedArtists) {
    const meta =
      MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
    for (const relId of meta?.relatedArtistIds || []) {
      if (!selectedIdSet.has(relId)) peerIdSet.add(relId);
    }
  }
  const peerNameSet = new Set(
    allArtists
      .filter((a) => peerIdSet.has(a.id))
      .map((a) => a.name.trim().toLowerCase())
      .filter(Boolean)
  );

  for (const [key, bucket] of artistBuckets.entries()) {
    const matchedProfile = matchVerifiedCatalogArtist(
      bucket.displayName,
      bucket.artistId,
      allArtists
    );
    const isPickedArtist =
      selectedNameSet.has(key) ||
      (matchedProfile ? selectedIdSet.has(matchedProfile.id) : false) ||
      bucket.tracks.some((t) => t.artistId && selectedIdSet.has(t.artistId));
    const isPeerArtist =
      peerNameSet.has(key) ||
      (matchedProfile ? peerIdSet.has(matchedProfile.id) : false) ||
      bucket.tracks.some((t) => t.artistId && peerIdSet.has(t.artistId));
    const isFollowed =
      followedNameSet.has(key) ||
      (matchedProfile ? followedIdSet.has(matchedProfile.id) : false) ||
      bucket.tracks.some((t) => t.artistId && followedIdSet.has(t.artistId));
    if (isPickedArtist) {
      boostArtist(key, 12.5, 'followed');
    } else if (isFollowed) {
      boostArtist(key, 8.5, 'followed');
    } else if (isPeerArtist) {
      boostArtist(key, 5.5, 'played');
    }
    // Mild baseline catalog depth + freshness score (capped tightly so deep mainstream catalogs do not drown regional artists)
    const newestYear = Math.max(
      ...bucket.tracks.map((t) =>
        new Date(parseTrackReleaseTimestamp(t)).getUTCFullYear()
      )
    );
    bucket.score += Math.min(1.6, bucket.tracks.length * 0.22) + (newestYear >= 2026 ? 1.0 : 0);
  }

  const rankedArtists: RankedArtistSeed[] = Array.from(artistBuckets.entries())
    .map(([key, bucket]) => {
      const profile = matchVerifiedCatalogArtist(
        bucket.displayName,
        bucket.artistId,
        allArtists
      );
      return {
        key,
        displayName: profile?.name || bucket.displayName,
        score: bucket.score,
        reason: bucket.reason,
        profile,
        tracks: sortTracksNewestFirst(bucket.tracks),
        primaryLanguageId: getTrackLanguageId(bucket.tracks[0]),
      };
    })
    .sort((a, b) => b.score - a.score);

  // Score tracks for editorial hit ordering (affinity + 2026 freshness)
  const likedSet = new Set(scopedLikedIds);
  const scoreTrackForHits = (t: Track, idx: number): number => {
    const artistKey = getCleanArtistName(t).toLowerCase();
    const artistAffinity = artistBuckets.get(artistKey)?.score || 0;
    const plays = playCounts[t.id] || 0;
    const likedBonus = likedSet.has(t.id) ? 5 : 0;
    const freshness = computeTrackFreshnessScore(t, idx) * 0.04;
    return artistAffinity * 0.9 + Math.log2(1 + plays) * 4 + likedBonus + freshness;
  };

  // ============================================================================
  // A. AUTO-TITLED EDITORIAL & REGIONAL HIT MIXES
  //    - "Today's biggest hits"
  //    - "[Language] 101" (e.g., Hindi 101, Punjabi 101, Garhwali 101)
  //    - "Trending Now [Language]"
  // ============================================================================
  const editorialHitMixes: AutoMixCard[] = [];

  // 1. "Today's biggest hits" across active selected languages (artist-capped & language-interleaved)
  const hitsSorted = [...strictPool].sort(
    (a, b) => scoreTrackForHits(b, 0) - scoreTrackForHits(a, 0)
  );
  const hitsByLang = new Map<string, Track[]>();
  for (const t of hitsSorted) {
    const lId = getTrackLanguageId(t) || 'music';
    const arr = hitsByLang.get(lId) || [];
    arr.push(t);
    hitsByLang.set(lId, arr);
  }
  const hitLangKeys = Array.from(hitsByLang.keys());
  const diversifiedHits: Track[] = [];
  const hitArtistCounts = new Map<string, number>();
  let hitsRound = true;
  while (hitsRound && diversifiedHits.length < 36) {
    hitsRound = false;
    for (const lId of hitLangKeys) {
      const bucket = hitsByLang.get(lId);
      while (bucket && bucket.length > 0) {
        const cand = bucket.shift()!;
        const aKey = getCleanArtistName(cand).toLowerCase();
        const cnt = hitArtistCounts.get(aKey) || 0;
        if (cnt >= 2) continue;
        hitArtistCounts.set(aKey, cnt + 1);
        diversifiedHits.push(cand);
        hitsRound = true;
        break;
      }
    }
  }
  const biggestHitsTracks = pickMixTracks(
    diversifiedHits.length >= 6 ? diversifiedHits : hitsSorted,
    usedKeys,
    12,
    4
  );
  if (biggestHitsTracks.length > 0) {
    const coverTrack = pickDistinctCoverTrack(
      biggestHitsTracks,
      usedCoverIds,
      strictPool
    );
    editorialHitMixes.push({
      id: `auto-mix-todays-biggest-hits-${selectedLanguages.join('-') || 'all'}`,
      title: "Today's biggest hits",
      subtitle: summarizeArtistsLine(biggestHitsTracks, 3),
      eyebrow: 'Hit Mix',
      accentHex: '#C2592B',
      kind: 'editorial',
      tracks: biggestHitsTracks,
      coverTrack,
      artistNames: extractDistinctArtistNames(biggestHitsTracks),
    });
  }

  // 2. Per-language "[Language] 101" & "Trending Now [Language]" (strictly matching tracks only)
  const activeLangIds =
    selectedLanguages.length > 0
      ? selectedLanguages.map((id) => normalizeLanguageId(id)).filter(Boolean)
      : Array.from(new Set(strictPool.map((t) => getTrackLanguageId(t)))).slice(0, 3);

  const seenLangs = new Set<string>();
  for (const langId of activeLangIds) {
    if (!langId || langId === 'all' || langId === 'unmapped' || seenLangs.has(langId)) {
      continue;
    }
    seenLangs.add(langId);

    const langTracks = strictPool.filter((t) => trackMatchesLanguageId(t, langId));
    if (langTracks.length === 0) continue;

    const entry = getLanguageEntry(langId, customLanguages);
    const langDisplayName = entry?.shortLabel || entry?.name || langId;
    const langAccent = getLanguageAccentHex(langId, customLanguages);

    // "Trending Now [Language]" — newest 2026 drops & fastest rising in this language
    const newestInLang = sortTracksNewestFirst(langTracks);
    const trendingTracks = pickMixTracks(newestInLang, usedKeys, 10, 3);
    if (trendingTracks.length > 0) {
      const trendingCover = pickDistinctCoverTrack(
        trendingTracks,
        usedCoverIds,
        langTracks
      );
      editorialHitMixes.push({
        id: `auto-mix-trending-${langId}`,
        title: `Trending Now ${langDisplayName}`,
        subtitle: summarizeArtistsLine(trendingTracks, 3),
        eyebrow: 'Trending',
        accentHex: langAccent,
        kind: 'editorial',
        languageId: langId,
        tracks: trendingTracks,
        coverTrack: trendingCover,
        artistNames: extractDistinctArtistNames(trendingTracks),
      });
    }

    // "[Language] 101" — essential artists & signature anthems in this language
    // Prefer distinct artists so 101 feels like a true introductory compilation
    const essentialsOrdered: Track[] = [];
    const seenEssArtists = new Set<string>();
    const byAffinity = [...langTracks].sort(
      (a, b) => scoreTrackForHits(b, 0) - scoreTrackForHits(a, 0)
    );
    for (const t of byAffinity) {
      const aKey = getCleanArtistName(t).toLowerCase();
      if (!seenEssArtists.has(aKey)) {
        seenEssArtists.add(aKey);
        essentialsOrdered.push(t);
      }
    }
    for (const t of byAffinity) {
      if (!essentialsOrdered.some((e) => e.id === t.id)) {
        essentialsOrdered.push(t);
      }
    }

    const lang101Tracks = pickMixTracks(essentialsOrdered, usedKeys, 12, 3);
    if (lang101Tracks.length > 0) {
      const lang101Cover = pickDistinctCoverTrack(
        lang101Tracks,
        usedCoverIds,
        langTracks
      );
      editorialHitMixes.push({
        id: `auto-mix-101-${langId}`,
        title: `${langDisplayName} 101`,
        subtitle: summarizeArtistsLine(lang101Tracks, 3),
        eyebrow: 'Essentials',
        accentHex: hashPick(`${langId}-101`, EDITORIAL_ACCENTS),
        kind: 'editorial',
        languageId: langId,
        tracks: lang101Tracks,
        coverTrack: lang101Cover,
        artistNames: extractDistinctArtistNames(lang101Tracks),
      });
    }
  }

  // ============================================================================
  // B. DYNAMIC "More like [Artist] Mix" SHELVES (Up to 2 Personalized Shelves)
  // ============================================================================
  const moreLikeArtistShelves: MoreLikeArtistShelf[] = [];
  const usedSeedArtistKeys = new Set<string>();
  const usedMixCardArtistKeys = new Set<string>();

  const pickedSeeds =
    selectedIdSet.size > 0
      ? rankedArtists.filter(
          (r) =>
            selectedNameSet.has(r.key) ||
            (r.profile ? selectedIdSet.has(r.profile.id) : false) ||
            r.tracks.some((t) => t.artistId && selectedIdSet.has(t.artistId))
        )
      : [];
  const rawSeedPool = pickedSeeds.length > 0 ? pickedSeeds : rankedArtists;
  // Diversify top seeds by language so multi-language listeners don't get 2 shelves anchored in the exact same language scene
  const seedPool: RankedArtistSeed[] = [];
  if (rawSeedPool.length > 1) {
    const first = rawSeedPool[0];
    seedPool.push(first);
    const diffLangSeed = rawSeedPool.find(
      (s, i) => i > 0 && s.primaryLanguageId !== first.primaryLanguageId
    );
    if (diffLangSeed) {
      seedPool.push(diffLangSeed);
    }
    for (const s of rawSeedPool) {
      if (!seedPool.includes(s)) seedPool.push(s);
    }
  } else {
    seedPool.push(...rawSeedPool);
  }

  const maxShelves = seedPool.length >= 2 ? 2 : seedPool.length >= 1 ? 1 : 0;

  for (const seed of seedPool) {
    if (moreLikeArtistShelves.length >= maxShelves) break;
    if (usedSeedArtistKeys.has(seed.key)) continue;
    usedSeedArtistKeys.add(seed.key);

    const seedLangId = seed.primaryLanguageId;
    const seedLangEntry = getLanguageEntry(seedLangId, customLanguages);
    const seedLangName = seedLangEntry?.shortLabel || seedLangEntry?.name || '';
    const seedAccent = getLanguageAccentHex(seedLangId, customLanguages);

    // Same-language peers first, then remaining strictly language-locked pool
    const sameLangPool = strictPool.filter((t) =>
      trackMatchesLanguageId(t, seedLangId)
    );
    const peerBasePool = sameLangPool.length >= 4 ? sameLangPool : strictPool;

    // Collect peer artists related by explicit chart peer metadata, language, folkForm, or mood
    const seedMeta = seed.profile
      ? MULTI_LANGUAGE_ARTIST_META[seed.profile.id] ||
        ARTIST_EXTENDED_META[seed.profile.id]
      : undefined;
    const seedDirectPeers = new Set(seedMeta?.relatedArtistIds || []);
    const seedForms = new Set(
      seed.tracks.map((t) => (t.folkForm || '').trim().toLowerCase()).filter(Boolean)
    );
    const seedMoods = new Set(
      seed.tracks.flatMap((t) => t.moods.map((m) => m.toLowerCase()))
    );

    const peerArtists = rankedArtists
      .filter((candidate) => {
        if (candidate.key === seed.key) return false;
        if (usedMixCardArtistKeys.has(candidate.key)) return false;
        const isAllowedBySelection =
          selectedIdSet.size === 0 ||
          selectedNameSet.has(candidate.key) ||
          peerNameSet.has(candidate.key) ||
          (candidate.profile
            ? selectedIdSet.has(candidate.profile.id) ||
              peerIdSet.has(candidate.profile.id)
            : false);
        if (!isAllowedBySelection && pickedSeeds.length > 0) return false;
        return candidate.primaryLanguageId === seedLangId || selectedLanguages.length > 1;
      })
      .map((candidate) => {
        const isDirectPeer = Boolean(
          candidate.profile && seedDirectPeers.has(candidate.profile.id)
        );
        const isSelected = Boolean(
          selectedNameSet.has(candidate.key) ||
            (candidate.profile && selectedIdSet.has(candidate.profile.id))
        );
        let similarity =
          (isDirectPeer ? 8 : 0) +
          (isSelected ? 6 : 0) +
          (candidate.primaryLanguageId === seedLangId ? 5 : 1);
        for (const t of candidate.tracks) {
          if (seedForms.has((t.folkForm || '').trim().toLowerCase())) similarity += 2.5;
          for (const m of t.moods) {
            if (seedMoods.has(m.toLowerCase())) similarity += 1.2;
          }
        }
        return {
          candidate,
          rankScore: similarity + candidate.score * 0.45,
        };
      })
      .sort((a, b) => b.rankScore - a.rankScore)
      .map((entry) => entry.candidate);

    const shelfMixes: AutoMixCard[] = [];

    // Card 1: "[Seed Artist] Mix" — seed's tracks woven with top peer tracks
    const seedRelatedTracks = [
      ...seed.tracks,
      ...peerArtists.slice(0, 3).flatMap((p) => p.tracks.slice(0, 2)),
      ...peerBasePool,
    ];
    const primaryMixTracks = pickMixTracks(seedRelatedTracks, usedKeys, 10, 3);
    if (primaryMixTracks.length > 0) {
      usedMixCardArtistKeys.add(seed.key);
      const primaryCover = pickDistinctCoverTrack(
        [...seed.tracks, ...primaryMixTracks],
        usedCoverIds,
        peerBasePool
      );
      shelfMixes.push({
        id: `auto-mix-artist-${seed.key}`,
        title: `${seed.displayName} Mix`,
        subtitle: summarizeArtistsLine(primaryMixTracks, 3),
        eyebrow: seed.reason === 'followed' ? 'Following' : 'Artist Mix',
        accentHex: seedAccent,
        kind: 'artist-mix',
        languageId: seedLangId,
        tracks: primaryMixTracks,
        coverTrack: primaryCover,
        artistNames: extractDistinctArtistNames(primaryMixTracks),
      });
    }

    // Cards 2–4: Related peer "[Peer Artist] Mix" cards
    for (const peer of peerArtists.slice(0, 3)) {
      const peerMixSource = [
        ...peer.tracks,
        ...seed.tracks.slice(0, 2),
        ...peerBasePool.filter(
          (t) => getCleanArtistName(t).toLowerCase() !== peer.key
        ),
      ];
      const peerTracks = pickMixTracks(peerMixSource, usedKeys, 10, 3);
      if (peerTracks.length === 0) continue;
      usedMixCardArtistKeys.add(peer.key);
      const peerCover = pickDistinctCoverTrack(
        [...peer.tracks, ...peerTracks],
        usedCoverIds,
        peerBasePool
      );
      shelfMixes.push({
        id: `auto-mix-peer-${seed.key}-${peer.key}`,
        title: `${peer.displayName} Mix`,
        subtitle: summarizeArtistsLine(peerTracks, 3),
        eyebrow: peer.reason === 'followed' ? 'Following' : 'Artist Mix',
        accentHex: hashPick(peer.key, EDITORIAL_ACCENTS),
        kind: 'artist-mix',
        languageId: peer.primaryLanguageId,
        tracks: peerTracks,
        coverTrack: peerCover,
        artistNames: extractDistinctArtistNames(peerTracks),
      });
    }

    // Card 5: Vibe / Style Mix tailored to seed's language (e.g., "Acoustic & Folk Garhwali Mix" or "Upbeat Punjabi Mix")
    const vibeCandidates = [
      {
        id: 'romantic-acoustic',
        label: seedLangName ? `Acoustic & Soulful ${seedLangName}` : 'Acoustic & Soulful Mix',
        match: (t: Track) =>
          /romantic|ballad|acoustic|soulful|sufi|khuded|unplugged|bansuri|indie|soft|melod/i.test(
            `${t.folkForm} ${t.moods.join(' ')} ${t.instruments.join(' ')} ${t.culturalNote}`
          ),
      },
      {
        id: 'upbeat-dance',
        label: seedLangName ? `Upbeat & Dance ${seedLangName}` : 'Upbeat & Dance Mix',
        match: (t: Track) =>
          /dance|wedding|beats|bhangra|pop|hip|club|party|festive|nati|chholiya|groove|dj/i.test(
            `${t.folkForm} ${t.moods.join(' ')} ${t.culturalNote}`
          ) || (t.musicology?.bpm || 0) >= 115,
      },
    ];

    for (const vibe of vibeCandidates) {
      if (shelfMixes.length >= 5) break;
      const matchedVibe = peerBasePool.filter(vibe.match);
      if (matchedVibe.length < 2) continue;
      const vibeTracks = pickMixTracks(matchedVibe, usedKeys, 10, 2);
      if (vibeTracks.length < 2) continue;
      const vibeCover = pickDistinctCoverTrack(
        vibeTracks,
        usedCoverIds,
        peerBasePool
      );
      shelfMixes.push({
        id: `auto-mix-vibe-${seed.key}-${vibe.id}`,
        title: vibe.label,
        subtitle: summarizeArtistsLine(vibeTracks, 3),
        eyebrow: 'Vibe Mix',
        accentHex: hashPick(`${seed.key}-${vibe.id}`, EDITORIAL_ACCENTS),
        kind: 'vibe-mix',
        languageId: seedLangId,
        tracks: vibeTracks,
        coverTrack: vibeCover,
        artistNames: extractDistinctArtistNames(vibeTracks),
      });
    }

    if (shelfMixes.length > 0) {
      moreLikeArtistShelves.push({
        id: `shelf-more-like-${seed.key}`,
        seedArtistName: seed.displayName,
        seedArtistProfile: seed.profile,
        seedReason: seed.reason,
        accentHex: seedAccent,
        mixes: shelfMixes,
      });
    }
  }

  return {
    editorialHitMixes,
    moreLikeArtistShelves,
  };
}
