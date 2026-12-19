import { Track } from '../data/tracks';
import {
  CustomLanguageEntry,
  getLanguageEntry,
  getTrackLanguageId,
  isValidTrackForLanguages,
} from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';

export type VibeEnergyTag = 'low' | 'medium' | 'high';
export type VibeMixRatioMode = 'my-languages' | '70-30' | 'global';

const VIBE_MIX_RATIO_STORAGE_KEY = 'kafal_vibe_mix_ratio_v1';

export function readVibeMixRatio(): VibeMixRatioMode {
  if (typeof window === 'undefined') return '70-30';
  try {
    const raw = window.localStorage.getItem(VIBE_MIX_RATIO_STORAGE_KEY);
    if (raw === 'my-languages' || raw === '70-30' || raw === 'global') {
      return raw;
    }
  } catch {
    // Ignore storage read failure
  }
  return '70-30';
}

export function saveVibeMixRatio(mode: VibeMixRatioMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIBE_MIX_RATIO_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write failure
  }
}

export interface VibeBlendOptions {
  tracks: Track[];
  selectedLanguages: string[];
  customLanguages?: CustomLanguageEntry[];
  mixRatio?: VibeMixRatioMode;
  includeGlobalDiscovery?: boolean;
  favorites?: string[];
  recentTrackIds?: string[];
  playCounts?: Record<string, number>;
  anchorMood?: string;
  energyPreference?: VibeEnergyTag | 'balanced';
  targetCount?: number;
}

export interface VibeScoredTrack {
  track: Track;
  score: number;
  languageId: string;
  languageLabel: string;
  energyTag: VibeEnergyTag;
  estimatedBpm: number;
  moods: string[];
  isGlobalDiscovery: boolean;
  reason: string;
}

export interface VibeBlendResult {
  tracks: Track[];
  scoredTracks: VibeScoredTrack[];
  mixTitle: string;
  summary: string;
  mixRatio: VibeMixRatioMode;
  selectedLanguageCount: number;
  globalDiscoveryCount: number;
  dominantMoods: string[];
  languageBreakdown: Array<{
    languageId: string;
    label: string;
    count: number;
  }>;
}

const LOW_ENERGY_RE =
  /\b(chill|calm|ambient|lofi|acoustic|unplugged|devotional|bhajan|ghazal|melancholy|nostalgia|late night|sleep|lullaby|sad|romantic|soft|rain)\b/i;
const HIGH_ENERGY_RE =
  /\b(party|dance|bhangra|edm|hip[- ]?hop|rap|workout|gym|hype|upbeat|club|anthem|festival|high energy|rock|trap|energetic)\b/i;

export function inferTrackMoods(track: Track): string[] {
  const out = new Set<string>();
  for (const m of track.moods || []) {
    const clean = String(m || '').trim();
    if (clean) out.add(clean);
  }
  for (const m of track.discoveryMoods || []) {
    const clean = String(m || '').trim();
    if (clean) out.add(clean);
  }
  if (out.size === 0) {
    const text = `${track.title} ${track.folkForm || ''} ${track.culturalNote || ''}`;
    if (HIGH_ENERGY_RE.test(text)) out.add('Upbeat');
    else if (LOW_ENERGY_RE.test(text)) out.add('Chill');
    else out.add('Groove');
  }
  return Array.from(out);
}

export function inferTrackBpm(track: Track): number {
  const explicitBpm = track.musicology?.bpm;
  if (typeof explicitBpm === 'number' && Number.isFinite(explicitBpm) && explicitBpm > 35) {
    return Math.round(explicitBpm);
  }
  const text = `${track.title} ${track.folkForm || ''} ${(track.moods || []).join(' ')}`;
  if (HIGH_ENERGY_RE.test(text)) return 124;
  if (LOW_ENERGY_RE.test(text)) return 82;
  return 104;
}

export function inferTrackEnergy(track: Track): VibeEnergyTag {
  const bpm = inferTrackBpm(track);
  const text = `${track.title} ${track.folkForm || ''} ${(track.moods || []).join(' ')} ${(track.discoveryMoods || []).join(' ')}`;
  if (HIGH_ENERGY_RE.test(text) || bpm >= 118) return 'high';
  if (LOW_ENERGY_RE.test(text) || bpm <= 88) return 'low';
  return 'medium';
}

interface ListenerVibeProfile {
  moodWeights: Map<string, number>;
  artistWeights: Map<string, number>;
  preferredBpm: number;
  preferredEnergy: VibeEnergyTag;
  hasHistory: boolean;
}

function buildListenerVibeProfile(
  tracks: Track[],
  favorites: string[],
  recentTrackIds: string[],
  playCounts: Record<string, number>
): ListenerVibeProfile {
  const byId = new Map<string, Track>();
  for (const t of tracks) byId.set(t.id, t);

  const favSet = new Set(favorites);
  const recentRank = new Map<string, number>();
  recentTrackIds.forEach((id, idx) => recentRank.set(id, idx));

  const moodWeights = new Map<string, number>();
  const artistWeights = new Map<string, number>();
  const energyScores: Record<VibeEnergyTag, number> = { low: 0, medium: 0, high: 0 };

  let bpmWeightedSum = 0;
  let bpmWeightTotal = 0;
  let totalSignals = 0;

  for (const t of tracks) {
    const plays = Math.max(0, Number(playCounts[t.id] || 0));
    const isFav = favSet.has(t.id);
    const recIdx = recentRank.get(t.id);
    const recencyBoost =
      recIdx !== undefined ? Math.max(0.4, 2.2 - recIdx * 0.12) : 0;

    const signalWeight =
      (isFav ? 3.2 : 0) + Math.min(4.5, plays * 0.75) + recencyBoost;

    if (signalWeight <= 0) continue;
    totalSignals += 1;

    for (const mood of inferTrackMoods(t)) {
      const key = mood.toLowerCase();
      moodWeights.set(key, (moodWeights.get(key) || 0) + signalWeight);
    }

    const parsed = parseTrackEntities(t);
    const artistKey = (parsed.primaryArtist || t.artist || '').toLowerCase().trim();
    if (artistKey) {
      artistWeights.set(artistKey, (artistWeights.get(artistKey) || 0) + signalWeight);
    }

    const bpm = inferTrackBpm(t);
    bpmWeightedSum += bpm * signalWeight;
    bpmWeightTotal += signalWeight;

    const energy = inferTrackEnergy(t);
    energyScores[energy] += signalWeight;
  }

  let preferredEnergy: VibeEnergyTag = 'medium';
  if (energyScores.high > energyScores.medium && energyScores.high >= energyScores.low) {
    preferredEnergy = 'high';
  } else if (energyScores.low > energyScores.medium && energyScores.low > energyScores.high) {
    preferredEnergy = 'low';
  }

  return {
    moodWeights,
    artistWeights,
    preferredBpm: bpmWeightTotal > 0 ? Math.round(bpmWeightedSum / bpmWeightTotal) : 104,
    preferredEnergy,
    hasHistory: totalSignals > 0,
  };
}

export function scoreTrackForVibeBlend(
  track: Track,
  profile: ListenerVibeProfile,
  options: {
    isGlobalDiscovery: boolean;
    mixRatio?: VibeMixRatioMode;
    favoritesSet: Set<string>;
    recentSet: Set<string>;
    playCounts: Record<string, number>;
    anchorMood?: string;
    energyPreference?: VibeEnergyTag | 'balanced';
    customLanguages?: CustomLanguageEntry[];
  }
): VibeScoredTrack {
  const moods = inferTrackMoods(track);
  const estimatedBpm = inferTrackBpm(track);
  const energyTag = inferTrackEnergy(track);
  const languageId = getTrackLanguageId(track);
  const languageLabel =
    getLanguageEntry(languageId, options.customLanguages)?.shortLabel ||
    track.languageLabel ||
    track.language ||
    'Global';

  let score = 35;
  const reasons: string[] = [];

  // 1. Mood match against listener history + explicit anchor mood
  let moodMatchScore = 0;
  let topMatchedMood = '';
  for (const m of moods) {
    const low = m.toLowerCase();
    const w = profile.moodWeights.get(low) || 0;
    if (w > 0) {
      moodMatchScore += Math.min(24, w * 4);
      if (!topMatchedMood) topMatchedMood = m;
    }
    if (
      options.anchorMood &&
      low.includes(options.anchorMood.trim().toLowerCase())
    ) {
      moodMatchScore += 22;
      topMatchedMood = m;
    }
  }
  score += Math.min(34, moodMatchScore);
  if (topMatchedMood) reasons.push(topMatchedMood);

  // 2. Tempo / BPM affinity
  const targetBpm = profile.preferredBpm;
  const bpmDiff = Math.abs(estimatedBpm - targetBpm);
  const tempoScore = Math.max(0, 20 - bpmDiff * 0.42);
  score += tempoScore;

  // 3. Energy tag match
  const targetEnergy =
    options.energyPreference && options.energyPreference !== 'balanced'
      ? options.energyPreference
      : profile.preferredEnergy;
  if (energyTag === targetEnergy) {
    score += 14;
    reasons.push(
      energyTag === 'high'
        ? 'High Energy'
        : energyTag === 'low'
          ? 'Chill Flow'
          : 'Smooth Groove'
    );
  } else if (energyTag === 'medium') {
    score += 7;
  }

  // 4. Listening history affinity + fresh discovery balance
  const plays = Math.max(0, Number(options.playCounts[track.id] || 0));
  const isFav = options.favoritesSet.has(track.id);
  const isRecent = options.recentSet.has(track.id);
  const parsed = parseTrackEntities(track);
  const artistKey = (parsed.primaryArtist || track.artist || '').toLowerCase().trim();
  const artistAffinity = artistKey ? profile.artistWeights.get(artistKey) || 0 : 0;

  if (isFav) {
    score += 12;
    reasons.push('Vault Favorite');
  } else if (artistAffinity > 0 && plays === 0) {
    score += 13;
    reasons.push('Fresh from Loved Artist');
  } else if (plays > 0 && !isRecent) {
    score += Math.min(10, plays * 2.5);
  } else if (plays === 0 && !isRecent) {
    // Encourage cross-language fresh discovery
    score += 9;
  }

  // Gentle cooldown for tracks just played in the immediate recent history
  if (isRecent) {
    score -= 6;
  }

  // Slight preference for user's explicitly selected languages in 70/30 mode;
  // zero penalty in full Global Vibe Match mode
  if (options.isGlobalDiscovery) {
    if (options.mixRatio !== 'global') {
      score -= 6;
    }
    reasons.push('Global Vibe');
  }

  if (reasons.length === 0) {
    reasons.push(`${estimatedBpm} BPM · ${languageLabel}`);
  }

  return {
    track,
    score: Math.round(score * 10) / 10,
    languageId,
    languageLabel,
    energyTag,
    estimatedBpm,
    moods,
    isGlobalDiscovery: options.isGlobalDiscovery,
    reason: reasons.slice(0, 2).join(' · '),
  };
}

/**
 * Generates a balanced cross-language vibe blend across all selected languages
 * (with optional global discovery tracks), interleaving languages and avoiding
 * adjacent artist repeats.
 */
export function generateCrossLanguageVibeBlend(
  options: VibeBlendOptions
): VibeBlendResult {
  const {
    tracks,
    selectedLanguages,
    customLanguages = [],
    mixRatio: explicitMixRatio,
    includeGlobalDiscovery = false,
    favorites = [],
    recentTrackIds = [],
    playCounts = {},
    anchorMood,
    energyPreference = 'balanced',
    targetCount = 24,
  } = options;

  const mixRatio: VibeMixRatioMode =
    explicitMixRatio || (includeGlobalDiscovery ? '70-30' : 'my-languages');
  const allowGlobal = mixRatio !== 'my-languages';

  const profile = buildListenerVibeProfile(
    tracks,
    favorites,
    recentTrackIds,
    playCounts
  );
  const favoritesSet = new Set(favorites);
  const recentSet = new Set(recentTrackIds.slice(0, 6));

  const seenTrackIds = new Set<string>();
  const scoredAll: VibeScoredTrack[] = [];

  for (const track of tracks) {
    if (!track?.id || seenTrackIds.has(track.id)) continue;
    seenTrackIds.add(track.id);

    const matchesSelected =
      selectedLanguages.length === 0 ||
      isValidTrackForLanguages(track, selectedLanguages);

    if (!matchesSelected && !allowGlobal) continue;

    scoredAll.push(
      scoreTrackForVibeBlend(track, profile, {
        isGlobalDiscovery: !matchesSelected,
        mixRatio,
        favoritesSet,
        recentSet,
        playCounts,
        anchorMood,
        energyPreference,
        customLanguages,
      })
    );
  }

  const pickBestNonRepeating = (
    pool: VibeScoredTrack[],
    usedIds: Set<string>,
    lastArtist: string
  ): VibeScoredTrack | null => {
    let idx = pool.findIndex((cand) => {
      if (usedIds.has(cand.track.id)) return false;
      const candArtist = parseTrackEntities(cand.track).primaryArtist.toLowerCase();
      return !lastArtist || candArtist !== lastArtist;
    });
    if (idx === -1) {
      idx = pool.findIndex((cand) => !usedIds.has(cand.track.id));
    }
    if (idx === -1) return null;
    const [picked] = pool.splice(idx, 1);
    return picked;
  };

  const blended: VibeScoredTrack[] = [];
  const usedIds = new Set<string>();

  if (mixRatio === 'global') {
    // Pure cross-language global vibe match: interleave top language buckets ranked by pure vibe score
    const buckets = new Map<string, VibeScoredTrack[]>();
    for (const item of scoredAll) {
      const bucket = buckets.get(item.languageId) || [];
      bucket.push(item);
      buckets.set(item.languageId, bucket);
    }
    for (const bucket of buckets.values()) {
      bucket.sort((a, b) => b.score - a.score);
    }
    const bucketOrder = Array.from(buckets.keys()).sort((a, b) => {
      const topA = buckets.get(a)?.[0]?.score || 0;
      const topB = buckets.get(b)?.[0]?.score || 0;
      return topB - topA;
    });

    while (blended.length < targetCount && bucketOrder.length > 0) {
      let addedInRound = false;
      for (const langId of bucketOrder) {
        if (blended.length >= targetCount) break;
        const bucket = buckets.get(langId);
        if (!bucket || bucket.length === 0) continue;
        const lastArtist =
          blended.length > 0
            ? parseTrackEntities(blended[blended.length - 1].track).primaryArtist.toLowerCase()
            : '';
        const picked = pickBestNonRepeating(bucket, usedIds, lastArtist);
        if (picked) {
          usedIds.add(picked.track.id);
          blended.push(picked);
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
    }
  } else {
    // Separate selected-language buckets vs global discovery buckets for accurate 100/0 or 70/30 interleaving
    const selectedBuckets = new Map<string, VibeScoredTrack[]>();
    const globalBuckets = new Map<string, VibeScoredTrack[]>();

    for (const item of scoredAll) {
      const targetMap = item.isGlobalDiscovery ? globalBuckets : selectedBuckets;
      const bucket = targetMap.get(item.languageId) || [];
      bucket.push(item);
      targetMap.set(item.languageId, bucket);
    }

    for (const b of selectedBuckets.values()) b.sort((a, b) => b.score - a.score);
    for (const b of globalBuckets.values()) b.sort((a, b) => b.score - a.score);

    const selectedOrder = Array.from(selectedBuckets.keys()).sort((a, b) => {
      const topA = selectedBuckets.get(a)?.[0]?.score || 0;
      const topB = selectedBuckets.get(b)?.[0]?.score || 0;
      return topB - topA;
    });
    const globalOrder = Array.from(globalBuckets.keys()).sort((a, b) => {
      const topA = globalBuckets.get(a)?.[0]?.score || 0;
      const topB = globalBuckets.get(b)?.[0]?.score || 0;
      return topB - topA;
    });

    const maxGlobalCount =
      mixRatio === '70-30' ? Math.max(2, Math.round(targetCount * 0.3)) : 0;
    let globalPickedCount = 0;
    let selectedCursor = 0;
    let globalCursor = 0;
    let selectedStreak = 0;

    const pickFromOrder = (
      order: string[],
      map: Map<string, VibeScoredTrack[]>,
      startCursor: number
    ): { item: VibeScoredTrack | null; nextCursor: number } => {
      if (order.length === 0) return { item: null, nextCursor: 0 };
      const lastArtist =
        blended.length > 0
          ? parseTrackEntities(blended[blended.length - 1].track).primaryArtist.toLowerCase()
          : '';
      for (let step = 0; step < order.length; step++) {
        const idx = (startCursor + step) % order.length;
        const bucket = map.get(order[idx]);
        if (!bucket || bucket.length === 0) continue;
        const picked = pickBestNonRepeating(bucket, usedIds, lastArtist);
        if (picked) {
          return { item: picked, nextCursor: (idx + 1) % order.length };
        }
      }
      return { item: null, nextCursor: startCursor };
    };

    while (blended.length < targetCount) {
      const shouldInsertGlobal =
        mixRatio === '70-30' &&
        globalPickedCount < maxGlobalCount &&
        globalOrder.length > 0 &&
        selectedStreak >= 2;

      if (shouldInsertGlobal) {
        const res = pickFromOrder(globalOrder, globalBuckets, globalCursor);
        globalCursor = res.nextCursor;
        if (res.item) {
          usedIds.add(res.item.track.id);
          blended.push(res.item);
          globalPickedCount += 1;
          selectedStreak = 0;
          continue;
        }
      }

      const selRes = pickFromOrder(selectedOrder, selectedBuckets, selectedCursor);
      selectedCursor = selRes.nextCursor;
      if (selRes.item) {
        usedIds.add(selRes.item.track.id);
        blended.push(selRes.item);
        selectedStreak += 1;
        continue;
      }

      // If selected buckets are exhausted in 70-30 mode, backfill remaining slots from global
      if (mixRatio === '70-30' && globalPickedCount < maxGlobalCount) {
        const globRes = pickFromOrder(globalOrder, globalBuckets, globalCursor);
        globalCursor = globRes.nextCursor;
        if (globRes.item) {
          usedIds.add(globRes.item.track.id);
          blended.push(globRes.item);
          globalPickedCount += 1;
          selectedStreak = 0;
          continue;
        }
      }

      break;
    }
  }

  // Summarize dominant moods & language breakdown
  const moodCounts = new Map<string, number>();
  const langCounts = new Map<string, { label: string; count: number }>();
  let selectedLanguageCount = 0;
  let globalDiscoveryCount = 0;

  for (const item of blended) {
    if (item.isGlobalDiscovery) globalDiscoveryCount += 1;
    else selectedLanguageCount += 1;

    for (const m of item.moods.slice(0, 2)) {
      moodCounts.set(m, (moodCounts.get(m) || 0) + 1);
    }
    const prev = langCounts.get(item.languageId);
    langCounts.set(item.languageId, {
      label: item.languageLabel,
      count: (prev?.count || 0) + 1,
    });
  }

  const dominantMoods = Array.from(moodCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([m]) => m);

  const languageBreakdown = Array.from(langCounts.entries()).map(
    ([languageId, info]) => ({
      languageId,
      label: info.label,
      count: info.count,
    })
  );

  const langLabels = languageBreakdown.map((l) => l.label);
  const mixTitle =
    anchorMood && anchorMood.trim()
      ? `${anchorMood.trim()} Vibe Blend`
      : mixRatio === 'global'
        ? 'Global Vibe Match'
        : mixRatio === '70-30' && globalDiscoveryCount > 0
          ? '70/30 Cross-Language Vibe Blend'
          : langLabels.length > 1
            ? `${langLabels.slice(0, 3).join(' × ')} Vibe Blend`
            : 'My Languages Vibe Mix';

  const summary =
    languageBreakdown.length > 1
      ? `${languageBreakdown.slice(0, 4).map((l) => `${l.count} ${l.label}`).join(' · ')} matched by ${
          dominantMoods[0] || 'mood'
        }`
      : `Tailored around ${dominantMoods.slice(0, 2).join(' & ') || 'your listening vibe'} · ~${profile.preferredBpm} BPM`;

  return {
    tracks: blended.map((item) => item.track),
    scoredTracks: blended,
    mixTitle,
    summary,
    mixRatio,
    selectedLanguageCount,
    globalDiscoveryCount,
    dominantMoods,
    languageBreakdown,
  };
}
