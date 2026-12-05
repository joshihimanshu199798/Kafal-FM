import { EraType, LanguageId, RegionType, Track } from '../data/tracks';
import {
  getTrackLanguageLabel,
  isPahadiTrack,
  isValidTrackForLanguages,
} from '../data/multiLanguageCatalog';
import { parseTrackReleaseTimestamp } from './freshnessEngine';
import { matchesTrackLanguageContext } from './queueUtils';

export interface PahadiMixItem {
  track: Track;
  similarityScore: number;
  reason: string;
}

export interface PahadiMixResult {
  id: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  isPahadiMix: boolean;
  region: RegionType | 'All';
  era: EraType | 'All';
  seedTrack: Track;
  items: PahadiMixItem[];
  generatedAt: number;
}

interface GeneratePahadiMixOptions {
  allTracks: Track[];
  selectedLanguages?: LanguageId[];
  selectedRegion: RegionType | 'All';
  selectedEra: EraType | 'All';
  seedTrack: Track;
  maxItems?: number;
  shuffleNonce?: number;
}

function tokenizeFolkForm(folkForm: string): string[] {
  return (folkForm || '')
    .toLowerCase()
    .split(/[\s,/·\-()]+/)
    .filter((w) => w.length >= 3);
}

function tokenizeRaag(raag?: string): string[] {
  if (!raag) return [];
  return raag
    .toLowerCase()
    .replace(/raag|influenced|influence/gi, '')
    .split(/[\s,/·\-()]+/)
    .filter((w) => w.length >= 3);
}

/**
 * Deterministic-yet-reshuffleable pseudo-random jitter in [0, 1)
 */
function seededJitter(id: string, nonce: number): number {
  let hash = 2166136261 ^ nonce;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

function formatCompactGenre(folkForm: string | undefined, fallbackLang: string): string {
  const raw = (folkForm || '').trim();
  if (!raw || /^(n\/a|unknown|none)$/i.test(raw)) return fallbackLang;
  const cleaned = raw
    .replace(/\b(anthem|ballad|essentials?|hits?|track|song|music)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[\/·\-]+$/, '')
    .trim();
  return cleaned.length >= 3 ? cleaned : raw;
}

/**
 * Builds a dynamic Track Radio / Pahadi Mix queue tailored to the seed track's
 * language group, genre/folk form, region, era, moods, instruments, and BPM.
 */
export function generatePahadiMix({
  allTracks,
  selectedLanguages = [],
  selectedRegion,
  selectedEra,
  seedTrack,
  maxItems = 18,
  shuffleNonce = 0,
}: GeneratePahadiMixOptions): PahadiMixResult {
  // Strictly restrict mix pool to tracks matching the seed track's active language context.
  // Never fall back to an unfiltered all-language catalog.
  const effectiveSeed = seedTrack;
  const languageScopedPool = allTracks.filter(
    (t) =>
      isValidTrackForLanguages(t, selectedLanguages) &&
      matchesTrackLanguageContext(t, effectiveSeed, selectedLanguages)
  );

  const seedIsPahadi = isPahadiTrack(effectiveSeed);
  const seedLangLabel = getTrackLanguageLabel(effectiveSeed);
  const candidatePool =
    languageScopedPool.length > 0 ? languageScopedPool : [effectiveSeed];

  // 1. Pick the best anchor track matching active Region & Era filters (for Pahadi)
  const matchesRegion = (t: Track) =>
    !seedIsPahadi || selectedRegion === 'All' || t.region === selectedRegion;
  const matchesEra = (t: Track) =>
    !seedIsPahadi || selectedEra === 'All' || t.era === selectedEra;

  const exactPool = candidatePool.filter((t) => matchesRegion(t) && matchesEra(t));
  const regionPool = candidatePool.filter(matchesRegion);
  const eraPool = candidatePool.filter(matchesEra);

  let anchorTrack = effectiveSeed;
  if (seedIsPahadi && !(matchesRegion(effectiveSeed) && matchesEra(effectiveSeed))) {
    if (exactPool.length > 0) {
      anchorTrack =
        exactPool[shuffleNonce % exactPool.length] || exactPool[0];
    } else if (regionPool.length > 0) {
      anchorTrack =
        regionPool[shuffleNonce % regionPool.length] || regionPool[0];
    } else if (eraPool.length > 0) {
      anchorTrack = eraPool[shuffleNonce % eraPool.length] || eraPool[0];
    }
  }

  const anchorLangLabel = getTrackLanguageLabel(anchorTrack);
  const anchorInstruments = new Set(
    (anchorTrack.instruments || []).map((i) => i.toLowerCase())
  );
  const anchorMoods = new Set(anchorTrack.moods || []);
  const anchorFolkTokens = new Set(tokenizeFolkForm(anchorTrack.folkForm));
  const anchorRaagTokens = new Set(
    tokenizeRaag(anchorTrack.musicology?.raagInfluence)
  );
  const anchorBpm = anchorTrack.musicology?.bpm || 108;

  // 2. Score every track in the matching language-group pool
  const scored: PahadiMixItem[] = candidatePool.map((candidate) => {
    let score = 0;
    const reasons: string[] = [];
    const candLangLabel = getTrackLanguageLabel(candidate);

    if (seedIsPahadi) {
      const regionOk = matchesRegion(candidate);
      const eraOk = matchesEra(candidate);

      if (selectedRegion !== 'All') {
        if (candidate.region === selectedRegion) {
          score += 48;
          reasons.push(candidate.region);
        }
      } else if (candidate.region === anchorTrack.region) {
        score += 22;
        reasons.push(`${candidate.region} roots`);
      }

      if (selectedEra !== 'All') {
        if (candidate.era === selectedEra) {
          score += 40;
          reasons.push(candidate.era);
        }
      } else if (candidate.era === anchorTrack.era) {
        score += 16;
        reasons.push(candidate.era);
      }

      if (regionOk && eraOk) {
        score += 25;
      }
    } else {
      // Non-Pahadi: strongly prioritize same language (e.g. English with English, Hindi with Hindi)
      if (candLangLabel.toLowerCase() === anchorLangLabel.toLowerCase()) {
        score += 55;
        reasons.push(candLangLabel);
      } else {
        reasons.push(candLangLabel);
      }

      if (candidate.era === anchorTrack.era) {
        score += 12;
      }
    }

    // Shared Genre / Folk Form
    const candFolkTokens = tokenizeFolkForm(candidate.folkForm);
    const folkOverlap = candFolkTokens.some((ft) => anchorFolkTokens.has(ft));
    if (folkOverlap && candidate.folkForm) {
      score += 24;
      reasons.push(candidate.folkForm);
    } else if (!seedIsPahadi && candidate.folkForm) {
      reasons.push(candidate.folkForm);
    }

    // Shared Moods
    const sharedMoods = (candidate.moods || []).filter((m) =>
      anchorMoods.has(m)
    );
    if (sharedMoods.length > 0) {
      score += sharedMoods.length * 14;
      const moodLabel =
        sharedMoods[0] === 'cassette-90s'
          ? '90s Cassette'
          : sharedMoods[0].charAt(0).toUpperCase() + sharedMoods[0].slice(1);
      reasons.push(`${moodLabel} vibe`);
    }

    // Shared Instruments
    const sharedInst = (candidate.instruments || []).filter((inst) =>
      anchorInstruments.has(inst.toLowerCase())
    );
    if (sharedInst.length > 0) {
      score += Math.min(20, sharedInst.length * 7);
      if (seedIsPahadi) reasons.push(sharedInst[0]);
    }

    // BPM / Rhythmic Pace Similarity
    const candBpm = candidate.musicology?.bpm || 108;
    const bpmDiff = Math.abs(candBpm - anchorBpm);
    if (bpmDiff <= 12) {
      score += 16;
      reasons.push(`${candBpm} BPM`);
    } else if (bpmDiff <= 24) {
      score += 8;
    }

    // Raag / Scale Affinity
    const candRaag = tokenizeRaag(candidate.musicology?.raagInfluence);
    if (candRaag.some((rt) => anchorRaagTokens.has(rt))) {
      score += 10;
    }

    // Gentle variety bonus for related artists
    if (candidate.artistId !== anchorTrack.artistId) {
      score += 6;
    }

    // Anchor track priority
    if (candidate.id === anchorTrack.id) {
      score += 35;
    }

    // Fresh 2026 recency lift so radio mixes favor newest releases over older tracks
    const releaseYear = new Date(parseTrackReleaseTimestamp(candidate)).getUTCFullYear();
    if (releaseYear >= 2026) {
      score += 18;
    } else if (releaseYear === 2025) {
      score += 10;
    }

    // Subtle reshuffle jitter when user hits "Refresh Mix"
    if (shuffleNonce > 0) {
      score += seededJitter(candidate.id, shuffleNonce) * 18;
    }

    const compactReason =
      reasons.length > 0
        ? Array.from(new Set(reasons)).slice(0, 3).join(' · ')
        : `${candLangLabel} · ${candidate.folkForm || 'Curated Pick'}`;

    return {
      track: candidate,
      similarityScore: score,
      reason: compactReason,
    };
  });

  scored.sort((a, b) => {
    if (Math.abs(b.similarityScore - a.similarityScore) > 0.5) {
      return b.similarityScore - a.similarityScore;
    }
    return parseTrackReleaseTimestamp(b.track) - parseTrackReleaseTimestamp(a.track);
  });

  // 3. Interleave artists gently so consecutive tracks feel like a curated radio mix
  const selected: PahadiMixItem[] = [];
  const remaining = [...scored];

  while (selected.length < maxItems && remaining.length > 0) {
    const prevArtistId =
      selected.length > 0 ? selected[selected.length - 1].track.artistId : null;
    const lookaheadLimit = Math.min(4, remaining.length);
    let pickIdx = 0;
    if (prevArtistId) {
      const variedIdx = remaining
        .slice(0, lookaheadLimit)
        .findIndex((item) => item.track.artistId !== prevArtistId);
      if (variedIdx !== -1) {
        pickIdx = variedIdx;
      }
    }
    selected.push(remaining.splice(pickIdx, 1)[0]);
  }

  if (seedIsPahadi) {
    const regionLabel =
      selectedRegion === 'All' ? 'All Devbhoomi' : selectedRegion;
    const eraLabel = selectedEra === 'All' ? 'All Eras' : selectedEra;

    return {
      id: `mix-pahadi-${selectedRegion}-${selectedEra}-${anchorTrack.id}-${shuffleNonce}`,
      title: `Pahadi Mix · ${regionLabel}`,
      subtitle: `${eraLabel} · Seeded from ${anchorTrack.title} (${anchorTrack.artist})`,
      badgeLabel: 'Pahadi Mix Preview',
      isPahadiMix: true,
      region: selectedRegion,
      era: selectedEra,
      seedTrack: anchorTrack,
      items: selected,
      generatedAt: Date.now(),
    };
  }

  const genreShort = formatCompactGenre(anchorTrack.folkForm, seedLangLabel);
  const titlePrefix = genreShort.toLowerCase().includes(seedLangLabel.toLowerCase())
    ? genreShort
    : `${genreShort}`;

  return {
    id: `mix-radio-${seedLangLabel}-${anchorTrack.id}-${shuffleNonce}`,
    title: `${titlePrefix} Mix`,
    subtitle: `Seeded from ${anchorTrack.title} (${anchorTrack.artist})`,
    badgeLabel: 'Track Radio Mix',
    isPahadiMix: false,
    region: selectedRegion,
    era: selectedEra,
    seedTrack: anchorTrack,
    items: selected,
    generatedAt: Date.now(),
  };
}
