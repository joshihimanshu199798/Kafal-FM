import {
  ArtistProfile,
  DiscoveryMood,
  LanguageId,
  Track,
  TrackEnergy,
} from '../data/tracks';
import {
  filterTracksBySelectedLanguagesStrict,
  getLanguageEntry,
  getTrackLanguageId,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import {
  AutoMixCard,
  hasTrackCoverCollision,
  markTrackCoverUsed,
} from './autoMixGenerator';
import {
  deduplicateTrackList,
  isTrackUsed,
  markTrackUsed,
} from './exploreDeduplication';
import {
  ALL_DISCOVERY_MOODS,
  deriveDiscoveryMoods,
  deriveTrackEnergy,
  deriveTrackIsTrending,
  deriveTrackSubgenre,
  resolveSimilarArtistsForTrack,
  trackHasDiscoveryMood,
} from './musicDnaEnricher';
import {
  TasteProfile,
  scoreTrackWithTasteProfile,
  spaceOutArtistsWithAntiRepeat,
} from './tasteScoringEngine';
import { parseTrackEntities } from './trackMetadataParser';

export type TimeOfDaySlot = 'morning' | 'afternoon' | 'evening' | 'late-night';

export interface TimeOfDaySmartMix {
  slot: TimeOfDaySlot;
  greeting: string;
  energyLabel: string;
  mix: AutoMixCard;
}

export interface DailyClusterMixCard extends AutoMixCard {
  clusterNumber: number;
  familiarRatioLabel: string;
  anchorArtistName: string;
  peerArtistNames: string[];
}

export interface SearchGeneratedPlaylist extends AutoMixCard {
  badgeLabel: 'Radio' | 'More Like Artist' | 'Mood Mix';
}

const DAILY_CLUSTER_ACCENTS = [
  '#0F766E', // Glacier Teal
  '#C2410C', // Copper
  '#0284C7', // Glacier Sky
  '#B45309', // Warm Ochre
  '#4F46E5', // Dusk Ridge Indigo
];

function normalizeText(raw?: string | null): string {
  return (raw || '').trim().toLowerCase();
}

function getPrimaryArtistLower(track: Track): string {
  const parsed = parseTrackEntities(track);
  return normalizeText(parsed.primaryArtist || track.artist);
}

function getPrimaryArtistDisplay(track: Track): string {
  const parsed = parseTrackEntities(track);
  return (parsed.primaryArtist || track.artist || '').trim();
}

function buildDailyDateSeed(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function summarizeRoster(tracks: Track[], maxNames = 4): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    const clean = getPrimaryArtistDisplay(t);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    names.push(clean);
    if (names.length >= maxNames) break;
  }
  return names;
}

export function getTimeOfDayDescriptor(date = new Date()): {
  slot: TimeOfDaySlot;
  title: string;
  greeting: string;
  energyLabel: string;
  preferredEnergies: TrackEnergy[];
  preferredMoods: DiscoveryMood[];
  accentHex: string;
} {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) {
    return {
      slot: 'morning',
      title: 'Morning Energy Mix',
      greeting: 'Good Morning',
      energyLabel: 'Fresh & Uplifting',
      preferredEnergies: ['medium', 'high'],
      preferredMoods: ['Trending', 'Chill & Soul', 'Focus'],
      accentHex: '#0F766E',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      slot: 'afternoon',
      title: 'Afternoon Flow Mix',
      greeting: 'Afternoon Groove',
      energyLabel: 'Steady Focus & Rhythm',
      preferredEnergies: ['medium', 'high'],
      preferredMoods: ['Trending', 'Focus', 'Workout & Hype'],
      accentHex: '#0284C7',
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      slot: 'evening',
      title: 'Evening Drive Mix',
      greeting: 'Evening Drive',
      energyLabel: 'Cruising & Golden Hour',
      preferredEnergies: ['medium', 'high'],
      preferredMoods: ['Night Drive', 'Trending', 'Romantic'],
      accentHex: '#C2410C',
    };
  }
  return {
    slot: 'late-night',
    title: 'Late Night Unwind',
    greeting: 'Late Night',
    energyLabel: 'Low-Key & Atmospheric',
    preferredEnergies: ['low', 'medium'],
    preferredMoods: ['Chill & Soul', 'Night Drive', 'Romantic'],
    accentHex: '#4F46E5',
  };
}

/**
 * Generates an automatic Time-of-Day Smart Mix strictly filtered to `selectedLanguages`
 * that adapts title, energy curve, and mood weighting for Morning, Afternoon, Evening Drive,
 * and Late Night listening.
 */
export function generateTimeOfDaySmartMix(params: {
  tracks: Track[];
  selectedLanguages: LanguageId[];
  selectedArtistNames: string[];
  tasteProfile: TasteProfile;
  excludeCoverKeys?: Set<string>;
  date?: Date;
}): TimeOfDaySmartMix | null {
  const strictPool = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(params.tracks, params.selectedLanguages)
  );
  if (strictPool.length === 0) return null;

  const descriptor = getTimeOfDayDescriptor(params.date);
  const selectedNamesLower = new Set(
    params.selectedArtistNames.map((n) => normalizeText(n)).filter(Boolean)
  );
  const daySeed = buildDailyDateSeed();

  const scored = strictPool.map((track) => {
    const baseScore = scoreTrackWithTasteProfile(track, params.tasteProfile, {
      selectedArtistNamesLower: selectedNamesLower,
    });
    const energy = deriveTrackEnergy(track);
    const moods =
      track.discoveryMoods && track.discoveryMoods.length > 0
        ? track.discoveryMoods
        : deriveDiscoveryMoods(track, energy, deriveTrackIsTrending(track));

    let timeBoost = 0;
    if (descriptor.preferredEnergies[0] === energy) timeBoost += 6.5;
    else if (descriptor.preferredEnergies.includes(energy)) timeBoost += 3.5;
    else timeBoost -= 1.8;

    for (let i = 0; i < descriptor.preferredMoods.length; i += 1) {
      if (moods.includes(descriptor.preferredMoods[i])) {
        timeBoost += i === 0 ? 5.5 : 3.2;
      }
    }

    const jitter =
      (deterministicHash(`${daySeed}:${descriptor.slot}:${track.id}`) % 100) / 35;

    return { track, score: baseScore + timeBoost + jitter };
  });

  scored.sort((a, b) => b.score - a.score);
  const ordered = spaceOutArtistsWithAntiRepeat(scored.map((s) => s.track)).slice(
    0,
    14
  );
  if (ordered.length === 0) return null;

  const coverTrack =
    ordered.find(
      (t) => !params.excludeCoverKeys || !hasTrackCoverCollision(t, params.excludeCoverKeys)
    ) || ordered[0];
  if (params.excludeCoverKeys) {
    markTrackCoverUsed(coverTrack, params.excludeCoverKeys);
  }

  const artistNames = summarizeRoster(ordered, 4);
  const langSuffix =
    params.selectedLanguages.length === 1
      ? getLanguageEntry(params.selectedLanguages[0])?.name || ''
      : '';

  return {
    slot: descriptor.slot,
    greeting: descriptor.greeting,
    energyLabel: descriptor.energyLabel,
    mix: {
      id: `smart-tod-${descriptor.slot}-${daySeed}`,
      title: langSuffix ? `${descriptor.title} · ${langSuffix}` : descriptor.title,
      subtitle:
        artistNames.length > 0
          ? `${descriptor.energyLabel} · ${artistNames.slice(0, 3).join(', ')}`
          : descriptor.energyLabel,
      eyebrow: `${descriptor.greeting} Smart Mix`,
      accentHex: descriptor.accentHex,
      kind: 'vibe-mix',
      tracks: ordered,
      coverTrack,
      artistNames,
    },
  };
}

/**
 * Builds an instant 1-tap Mood Station strictly inside `selectedLanguages`.
 */
export function buildInstantMoodStation(params: {
  tracks: Track[];
  mood: DiscoveryMood;
  selectedLanguages: LanguageId[];
  selectedArtistNames: string[];
  tasteProfile: TasteProfile;
}): AutoMixCard | null {
  const strictPool = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(params.tracks, params.selectedLanguages)
  );
  if (strictPool.length === 0) return null;

  const selectedNamesLower = new Set(
    params.selectedArtistNames.map((n) => normalizeText(n)).filter(Boolean)
  );
  const matched = strictPool.filter((t) => trackHasDiscoveryMood(t, params.mood));
  const workingPool = matched.length >= 4 ? matched : strictPool;

  const ranked = workingPool
    .map((track) => ({
      track,
      score: scoreTrackWithTasteProfile(track, params.tasteProfile, {
        selectedArtistNamesLower: selectedNamesLower,
        activeMood: params.mood,
      }),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.track);

  const ordered = spaceOutArtistsWithAntiRepeat(ranked).slice(0, 16);
  if (ordered.length === 0) return null;

  const artistNames = summarizeRoster(ordered, 4);
  return {
    id: `mood-station-${params.mood.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title: `${params.mood} Station`,
    subtitle: artistNames.join(', ') || `${params.mood} picks in your languages`,
    eyebrow: 'Instant Mood Radio',
    accentHex:
      params.mood === 'Night Drive'
        ? '#4F46E5'
        : params.mood === 'Workout & Hype'
          ? '#C2410C'
          : '#0F766E',
    kind: 'vibe-mix',
    tracks: ordered,
    coverTrack: ordered[0],
    artistNames,
  };
}

/**
 * Generates Spotify/Pandora-style Daily Artist-Cluster Mixes strictly scoped to
 * `selectedLanguages`. Each card blends ~70% familiar favorites (selected/liked/high-affinity
 * artists) with ~30% fresh adjacent discoveries from their same-language `similarArtists`,
 * guaranteeing unique cover artwork across every card.
 */
export function generateDailyArtistClusterMixes(params: {
  tracks: Track[];
  allArtists: ArtistProfile[];
  selectedLanguages: LanguageId[];
  selectedArtists: string[];
  tasteProfile: TasteProfile;
  excludeCoverKeys?: Set<string>;
  maxMixes?: number;
}): DailyClusterMixCard[] {
  const strictPool = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(params.tracks, params.selectedLanguages)
  );
  if (strictPool.length < 3) return [];

  const maxMixes = params.maxMixes ?? 4;
  const daySeed = buildDailyDateSeed();
  const usedCovers = new Set<string>(params.excludeCoverKeys || []);
  const selectedIdSet = new Set(params.selectedArtists);

  // Build map of artistNameLower -> tracks in strictPool
  const tracksByArtist = new Map<string, { displayName: string; tracks: Track[] }>();
  for (const track of strictPool) {
    const key = getPrimaryArtistLower(track);
    const displayName = getPrimaryArtistDisplay(track);
    if (!key || !displayName) continue;
    const existing = tracksByArtist.get(key);
    if (existing) {
      existing.tracks.push(track);
    } else {
      tracksByArtist.set(key, { displayName, tracks: [track] });
    }
  }

  const selectedNamesLower = new Set<string>();
  for (const artist of params.allArtists) {
    if (selectedIdSet.has(artist.id) && artist.name.trim()) {
      selectedNamesLower.add(normalizeText(artist.name));
    }
  }

  // Rank anchor artists: selected artists first, then highest taste-scored artists, gently interleaved by language
  const rawAnchorCandidates = Array.from(tracksByArtist.entries())
    .map(([key, bucket]) => {
      const isSelected = selectedNamesLower.has(key);
      const taste = params.tasteProfile.artistScores[key] || 0;
      const dailyJitter = (deterministicHash(`${daySeed}:${key}`) % 100) / 50;
      const langId = normalizeText(getTrackLanguageId(bucket.tracks[0]));
      return {
        key,
        langId,
        displayName: bucket.displayName,
        tracks: bucket.tracks,
        priority: (isSelected ? 18 : 0) + taste * 2.4 + Math.min(2, bucket.tracks.length * 0.5) + dailyJitter,
      };
    })
    .sort((a, b) => b.priority - a.priority);

  const anchorCandidates: typeof rawAnchorCandidates = [];
  const usedAnchorCandidateKeys = new Set<string>();
  const langQueues = new Map<string, typeof rawAnchorCandidates>();
  for (const cand of rawAnchorCandidates) {
    const list = langQueues.get(cand.langId) || [];
    list.push(cand);
    langQueues.set(cand.langId, list);
  }
  const orderedLangs = Array.from(langQueues.keys());
  let keepInterleaving = true;
  while (keepInterleaving && anchorCandidates.length < rawAnchorCandidates.length) {
    keepInterleaving = false;
    for (const langId of orderedLangs) {
      const queue = langQueues.get(langId);
      while (queue && queue.length > 0) {
        const nextCand = queue.shift()!;
        if (!usedAnchorCandidateKeys.has(nextCand.key)) {
          usedAnchorCandidateKeys.add(nextCand.key);
          anchorCandidates.push(nextCand);
          keepInterleaving = true;
          break;
        }
      }
    }
  }

  const mixes: DailyClusterMixCard[] = [];
  const usedAnchorKeys = new Set<string>();
  const usedClusterTrackKeys = new Set<string>();

  for (const anchor of anchorCandidates) {
    if (mixes.length >= maxMixes) break;
    if (usedAnchorKeys.has(anchor.key)) continue;

    // Collect same-language peer artists from the anchor's tracks
    const peerNamesOrdered: string[] = [];
    const peerKeySet = new Set<string>();
    for (const t of anchor.tracks) {
      for (const peer of resolveSimilarArtistsForTrack(t)) {
        const pKey = normalizeText(peer);
        if (!pKey || pKey === anchor.key || peerKeySet.has(pKey)) continue;
        peerKeySet.add(pKey);
        peerNamesOrdered.push(peer);
      }
    }

    // Strict same-language pool for this mix
    const anchorLang = normalizeText(getTrackLanguageId(anchor.tracks[0]));
    if (!anchorLang) continue;
    const sameLangPool = strictPool.filter((t) => {
      if (isTrackUsed(t, usedClusterTrackKeys)) return false;
      const tLang = normalizeText(getTrackLanguageId(t));
      return Boolean(tLang) && tLang === anchorLang;
    });

    if (sameLangPool.length < 6) continue;

    const familiarCandidates = sameLangPool
      .filter((t) => {
        const aKey = getPrimaryArtistLower(t);
        return (
          aKey === anchor.key ||
          selectedNamesLower.has(aKey) ||
          (params.tasteProfile.artistScores[aKey] || 0) >= 2
        );
      })
      .sort(
        (a, b) =>
          scoreTrackWithTasteProfile(b, params.tasteProfile, {
            selectedArtistNamesLower: selectedNamesLower,
          }) -
          scoreTrackWithTasteProfile(a, params.tasteProfile, {
            selectedArtistNamesLower: selectedNamesLower,
          })
      );

    // Adjacent fresh discoveries (~30%): tracks from same-language `similarArtists` not in anchor
    const discoveryCandidates = sameLangPool
      .filter((t) => {
        const aKey = getPrimaryArtistLower(t);
        if (aKey === anchor.key) return false;
        if (peerKeySet.has(aKey)) return true;
        return resolveSimilarArtistsForTrack(t).some(
          (p) => normalizeText(p) === anchor.key
        );
      })
      .sort(
        (a, b) =>
          scoreTrackWithTasteProfile(b, params.tasteProfile, {
            selectedArtistNamesLower: selectedNamesLower,
          }) -
          scoreTrackWithTasteProfile(a, params.tasteProfile, {
            selectedArtistNamesLower: selectedNamesLower,
          })
      );

    // Target 10-track cluster with zero cross-mix duplicates
    const picked: Track[] = [];
    const localSeen = new Set<string>();
    const addTrack = (t: Track) => {
      if (isTrackUsed(t, localSeen) || isTrackUsed(t, usedClusterTrackKeys)) {
        return false;
      }
      markTrackUsed(t, localSeen);
      picked.push(t);
      return true;
    };

    for (const t of anchor.tracks) {
      if (picked.length >= 3) break;
      addTrack(t);
    }
    for (const t of familiarCandidates) {
      if (picked.length >= 7) break;
      addTrack(t);
    }

    let discoveryAdded = 0;
    for (const t of discoveryCandidates) {
      if (discoveryAdded >= 3 || picked.length >= 10) break;
      if (addTrack(t)) discoveryAdded += 1;
    }

    if (picked.length < 6) {
      for (const t of sameLangPool) {
        if (picked.length >= 8) break;
        addTrack(t);
      }
    }

    const sequenced = spaceOutArtistsWithAntiRepeat(picked);
    if (sequenced.length < 6) continue;

    // Guarantee unique tracks and cover art across every Daily Mix card
    for (const t of sequenced) {
      markTrackUsed(t, usedClusterTrackKeys);
    }
    const coverTrack =
      sequenced.find((t) => !hasTrackCoverCollision(t, usedCovers)) || sequenced[0];
    markTrackCoverUsed(coverTrack, usedCovers);
    usedAnchorKeys.add(anchor.key);

    const clusterNumber = mixes.length + 1;
    const roster = summarizeRoster(sequenced, 3);
    const domLangLabel =
      getLanguageEntry(anchorLang as LanguageId)?.name ||
      getTrackLanguageLabel(sequenced[0]) ||
      'Music';
    const activePeers = peerNamesOrdered
      .filter((p) =>
        sequenced.some((t) => getPrimaryArtistLower(t) === normalizeText(p))
      )
      .slice(0, 3);

    mixes.push({
      id: `daily-cluster-${clusterNumber}-${anchor.key.replace(/[^a-z0-9]+/g, '-')}-${daySeed}`,
      clusterNumber,
      title: `Daily Mix ${clusterNumber}`,
      subtitle: `${domLangLabel} mix · ${anchor.displayName}`,
      eyebrow: 'Daily Artist Cluster',
      accentHex: DAILY_CLUSTER_ACCENTS[(clusterNumber - 1) % DAILY_CLUSTER_ACCENTS.length],
      kind: 'artist-mix',
      tracks: sequenced,
      coverTrack,
      artistNames: roster,
      familiarRatioLabel: '70% Favorites · 30% Fresh',
      anchorArtistName: anchor.displayName,
      peerArtistNames: activePeers.length > 0 ? activePeers : peerNamesOrdered.slice(0, 3),
    });
  }

  return mixes;
}

/**
 * Smart Shuffle Queue Weaver:
 * Keeps the active track pinned, preserves the user's queued tracks, and weaves
 * 1 fresh recommended track from same-language `similarArtists` / matching `moods`
 * after every 3 queued tracks (strictly locked to `selectedLanguages`).
 */
export function buildSmartShuffleQueue(params: {
  baseQueue: Track[];
  currentIndex: number;
  catalogPool: Track[];
  selectedLanguages: LanguageId[];
  selectedArtistNames?: string[];
  tasteProfile: TasteProfile;
}): { queue: Track[]; currentIndex: number; wovenTrackIds: string[] } {
  const { baseQueue, currentIndex, catalogPool, selectedLanguages, tasteProfile } =
    params;
  if (baseQueue.length === 0) {
    return { queue: [], currentIndex: -1, wovenTrackIds: [] };
  }

  const safeIdx =
    currentIndex >= 0 && currentIndex < baseQueue.length ? currentIndex : 0;
  const activeTrack = baseQueue[safeIdx];
  const playedPrefix = baseQueue.slice(0, safeIdx + 1);
  const upcomingBase = baseQueue.slice(safeIdx + 1);

  const strictCandidates = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(catalogPool, selectedLanguages)
  );
  const existingIds = new Set(baseQueue.map((t) => t.id));
  const existingYtIds = new Set(
    baseQueue
      .map((t) => (t.youtubeId || '').trim().toLowerCase())
      .filter(Boolean)
  );

  // Build similarity targets from the active queue's artists, similarArtists, and moods
  const targetPeers = new Set<string>();
  const targetMoods = new Set<DiscoveryMood>();
  const queueSample = [activeTrack, ...upcomingBase.slice(0, 8)];
  for (const t of queueSample) {
    for (const peer of resolveSimilarArtistsForTrack(t)) {
      targetPeers.add(normalizeText(peer));
    }
    const moods =
      t.discoveryMoods && t.discoveryMoods.length > 0
        ? t.discoveryMoods
        : deriveDiscoveryMoods(t, deriveTrackEnergy(t), deriveTrackIsTrending(t));
    for (const m of moods) targetMoods.add(m);
  }

  const selectedNamesLower = new Set(
    (params.selectedArtistNames || []).map((n) => normalizeText(n)).filter(Boolean)
  );

  const freshRecommendations = strictCandidates
    .filter((candidate) => {
      if (existingIds.has(candidate.id)) return false;
      const yt = (candidate.youtubeId || '').trim().toLowerCase();
      if (yt && existingYtIds.has(yt)) return false;
      return true;
    })
    .map((candidate) => {
      let score = scoreTrackWithTasteProfile(candidate, tasteProfile, {
        selectedArtistNamesLower: selectedNamesLower,
      });
      const artistLower = getPrimaryArtistLower(candidate);
      if (targetPeers.has(artistLower)) score += 9.5;
      const moods =
        candidate.discoveryMoods && candidate.discoveryMoods.length > 0
          ? candidate.discoveryMoods
          : deriveDiscoveryMoods(
              candidate,
              deriveTrackEnergy(candidate),
              deriveTrackIsTrending(candidate)
            );
      for (const m of moods) {
        if (targetMoods.has(m)) score += 2.6;
      }
      return { track: candidate, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.track);

  const wovenTrackIds: string[] = [];
  const wovenUpcoming: Track[] = [];
  const usedFreshIds = new Set<string>();
  let recCursor = 0;

  const pullNextFresh = (): Track | null => {
    while (recCursor < freshRecommendations.length) {
      const candidate = freshRecommendations[recCursor];
      recCursor += 1;
      if (!usedFreshIds.has(candidate.id)) {
        usedFreshIds.add(candidate.id);
        return candidate;
      }
    }
    return null;
  };

  if (upcomingBase.length === 0) {
    // Even if only 1 track was queued, append up to 4 smart discovery tracks
    for (let i = 0; i < 4; i += 1) {
      const rec = pullNextFresh();
      if (!rec) break;
      wovenUpcoming.push(rec);
      wovenTrackIds.push(rec.id);
    }
  } else {
    // Insert 1 fresh recommendation after every 3 queued tracks (index 2, 5, 8, ...)
    for (let i = 0; i < upcomingBase.length; i += 1) {
      wovenUpcoming.push(upcomingBase[i]);
      if ((i + 1) % 3 === 0 && wovenTrackIds.length < 8) {
        const rec = pullNextFresh();
        if (rec) {
          wovenUpcoming.push(rec);
          wovenTrackIds.push(rec.id);
        }
      }
    }
    // If queue had 1–2 upcoming tracks, weave 1 smart pick right after them
    if (upcomingBase.length < 3) {
      const rec = pullNextFresh();
      if (rec) {
        wovenUpcoming.push(rec);
        wovenTrackIds.push(rec.id);
      }
    }
  }

  return {
    queue: [...playedPrefix, ...wovenUpcoming],
    currentIndex: safeIdx,
    wovenTrackIds,
  };
}

const MOOD_KEYWORD_PATTERNS: Array<{ mood: DiscoveryMood; regex: RegExp }> = [
  { mood: 'Night Drive', regex: /\b(night|drive|car|highway|midnight|late|cruise|neon)\b/i },
  { mood: 'Workout & Hype', regex: /\b(workout|gym|hype|pump|run|party|dance|bhangra|bass|trap|rap|energy)\b/i },
  { mood: 'Chill & Soul', regex: /\b(chill|soul|lofi|lo-fi|relax|calm|acoustic|unplugged|indie|soft|sufi|folk)\b/i },
  { mood: 'Romantic', regex: /\b(romantic|love|ishq|pyaar|dil|heart|slow|wedding|couple|date)\b/i },
  { mood: 'Focus', regex: /\b(focus|study|work|instrumental|ambient|piano|meditate|peace)\b/i },
  { mood: 'Trending', regex: /\b(trending|viral|top|hits|chart|latest|2025|2026|new)\b/i },
];

function detectMoodFromQuery(
  query: string,
  matchedTracks: Track[]
): DiscoveryMood | null {
  for (const entry of MOOD_KEYWORD_PATTERNS) {
    if (entry.regex.test(query)) return entry.mood;
  }
  if (matchedTracks.length === 0) return null;

  const counts = new Map<DiscoveryMood, number>();
  for (const track of matchedTracks.slice(0, 8)) {
    const moods =
      track.discoveryMoods && track.discoveryMoods.length > 0
        ? track.discoveryMoods
        : deriveDiscoveryMoods(
            track,
            deriveTrackEnergy(track),
            deriveTrackIsTrending(track)
          );
    for (const m of moods) {
      if (m === 'Trending') continue;
      counts.set(m, (counts.get(m) || 0) + 1);
    }
  }
  let topMood: DiscoveryMood | null = null;
  let topCount = 0;
  for (const [m, c] of counts.entries()) {
    if (c > topCount) {
      topMood = m;
      topCount = c;
    }
  }
  return topMood || (ALL_DISCOVERY_MOODS[0] ?? 'Trending');
}

/**
 * Search-to-Playlist Intelligence:
 * Generates up to 3 instant one-tap playlists strictly inside `selectedLanguages`:
 *   1. "[Query] Radio"
 *   2. "More Like [Artist]"
 *   3. "[Mood] Mix"
 */
export function generateSearchPlaylists(params: {
  query: string;
  matchedTracks: Track[];
  scopedPool: Track[];
  allArtists: ArtistProfile[];
  selectedLanguages: LanguageId[];
  tasteProfile: TasteProfile;
}): SearchGeneratedPlaylist[] {
  const cleanQuery = params.query.trim();
  if (cleanQuery.length < 2) return [];

  const strictPool = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(
      params.scopedPool,
      params.selectedLanguages
    )
  );
  if (strictPool.length === 0) return [];

  const strictMatched = deduplicateTrackList(
    filterTracksBySelectedLanguagesStrict(
      params.matchedTracks,
      params.selectedLanguages
    )
  );

  const queryLower = cleanQuery.toLowerCase();
  const playlists: SearchGeneratedPlaylist[] = [];
  const usedCovers = new Set<string>();
  const usedPlaylistTrackKeys = new Set<string>();

  const pickCover = (tracks: Track[]): Track => {
    const distinct = tracks.find((t) => !hasTrackCoverCollision(t, usedCovers));
    const chosen = distinct || tracks[0];
    if (chosen) markTrackCoverUsed(chosen, usedCovers);
    return chosen;
  };

  // Detect matched artist (either by name match in allArtists or top matching track's artist)
  const matchedArtistProfile = params.allArtists.find(
    (a) =>
      a.name.toLowerCase().includes(queryLower) ||
      queryLower.includes(a.name.toLowerCase())
  );
  const topArtistName =
    matchedArtistProfile?.name ||
    (strictMatched[0] ? getPrimaryArtistDisplay(strictMatched[0]) : '');
  const topArtistLower = normalizeText(topArtistName);

  // Collect peer artists & subgenres from matched tracks
  const seedPeers = new Set<string>();
  const seedSubgenres = new Set<string>();
  for (const t of strictMatched.slice(0, 6)) {
    for (const p of resolveSimilarArtistsForTrack(t)) {
      seedPeers.add(normalizeText(p));
    }
    seedSubgenres.add(normalizeText(deriveTrackSubgenre(t)));
  }

  // 1. "[Query] Radio" — direct matches + strictly matching same-language similarArtists & subgenre matches
  const radioPool: Track[] = [];
  for (const t of strictMatched) {
    if (radioPool.length >= 12) break;
    if (!isTrackUsed(t, usedPlaylistTrackKeys)) {
      radioPool.push(t);
      markTrackUsed(t, usedPlaylistTrackKeys);
    }
  }
  const radioSupplement = strictPool
    .filter((t) => {
      if (isTrackUsed(t, usedPlaylistTrackKeys)) return false;
      return (
        seedPeers.has(getPrimaryArtistLower(t)) ||
        seedSubgenres.has(normalizeText(deriveTrackSubgenre(t)))
      );
    })
    .map((t) => {
      let score = scoreTrackWithTasteProfile(t, params.tasteProfile);
      if (seedPeers.has(getPrimaryArtistLower(t))) score += 10;
      if (seedSubgenres.has(normalizeText(deriveTrackSubgenre(t)))) score += 5;
      return { track: t, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.track);

  for (const t of radioSupplement) {
    if (radioPool.length >= 12) break;
    if (!isTrackUsed(t, usedPlaylistTrackKeys)) {
      radioPool.push(t);
      markTrackUsed(t, usedPlaylistTrackKeys);
    }
  }
  const radioTracks = spaceOutArtistsWithAntiRepeat(radioPool).slice(0, 12);
  if (radioTracks.length >= 3) {
    const formattedQuery =
      cleanQuery.charAt(0).toUpperCase() + cleanQuery.slice(1);
    const roster = summarizeRoster(radioTracks, 3);
    playlists.push({
      id: `search-radio-${queryLower.replace(/[^a-z0-9]+/g, '-')}`,
      title: `${formattedQuery} Radio`,
      subtitle: roster.join(', ') || 'Instant radio station',
      eyebrow: 'Instant Search Radio',
      badgeLabel: 'Radio',
      accentHex: '#0F766E',
      kind: 'vibe-mix',
      tracks: radioTracks,
      coverTrack: pickCover(radioTracks),
      artistNames: roster,
    });
  }

  // 2. "More Like [Artist]" — ONLY unused songs not already placed in Radio
  if (topArtistName && topArtistLower) {
    const artistTracks = strictPool.filter(
      (t) =>
        getPrimaryArtistLower(t) === topArtistLower &&
        !isTrackUsed(t, usedPlaylistTrackKeys)
    );
    const artistPeerSet = new Set<string>(seedPeers);
    for (const t of strictPool) {
      if (getPrimaryArtistLower(t) === topArtistLower) {
        for (const p of resolveSimilarArtistsForTrack(t)) {
          artistPeerSet.add(normalizeText(p));
        }
      }
    }
    const peerTracks = strictPool
      .filter((t) => {
        if (isTrackUsed(t, usedPlaylistTrackKeys)) return false;
        const aKey = getPrimaryArtistLower(t);
        return aKey !== topArtistLower && artistPeerSet.has(aKey);
      })
      .sort(
        (a, b) =>
          scoreTrackWithTasteProfile(b, params.tasteProfile) -
          scoreTrackWithTasteProfile(a, params.tasteProfile)
      );

    const moreLikeCombined = spaceOutArtistsWithAntiRepeat(
      deduplicateTrackList([...artistTracks.slice(0, 6), ...peerTracks.slice(0, 6)])
    ).slice(0, 12);

    if (moreLikeCombined.length >= 3) {
      for (const t of moreLikeCombined) {
        markTrackUsed(t, usedPlaylistTrackKeys);
      }
      const roster = summarizeRoster(moreLikeCombined, 3);
      playlists.push({
        id: `search-more-like-${topArtistLower.replace(/[^a-z0-9]+/g, '-')}`,
        title: `More Like ${topArtistName}`,
        subtitle: roster.join(', '),
        eyebrow: 'Similar Artists Mix',
        badgeLabel: 'More Like Artist',
        accentHex: '#C2410C',
        kind: 'artist-mix',
        tracks: moreLikeCombined,
        coverTrack: pickCover(moreLikeCombined),
        artistNames: roster,
      });
    }
  }

  // 3. "[Mood] Mix" — ONLY unused songs matching the detected mood
  const detectedMood = detectMoodFromQuery(cleanQuery, strictMatched);
  if (detectedMood) {
    const moodMatches = strictPool
      .filter(
        (t) =>
          !isTrackUsed(t, usedPlaylistTrackKeys) &&
          trackHasDiscoveryMood(t, detectedMood)
      )
      .sort(
        (a, b) =>
          scoreTrackWithTasteProfile(b, params.tasteProfile, {
            activeMood: detectedMood,
          }) -
          scoreTrackWithTasteProfile(a, params.tasteProfile, {
            activeMood: detectedMood,
          })
      );
    const moodTracks = spaceOutArtistsWithAntiRepeat(moodMatches).slice(0, 12);
    if (moodTracks.length >= 3) {
      for (const t of moodTracks) {
        markTrackUsed(t, usedPlaylistTrackKeys);
      }
      const roster = summarizeRoster(moodTracks, 3);
      playlists.push({
        id: `search-mood-${detectedMood.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: `${detectedMood} Mix`,
        subtitle: roster.join(', '),
        eyebrow: 'Generated Mood Mix',
        badgeLabel: 'Mood Mix',
        accentHex: '#0284C7',
        kind: 'vibe-mix',
        tracks: moodTracks,
        coverTrack: pickCover(moodTracks),
        artistNames: roster,
      });
    }
  }

  return playlists;
}
