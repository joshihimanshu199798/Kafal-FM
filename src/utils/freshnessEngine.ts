import { ArtistProfile, LanguageMode, Track } from '../data/tracks';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import {
  getArtistLanguageLabel,
  getTrackLanguageLabel,
  isPahadiArtist,
} from '../data/multiLanguageCatalog';
import { parseTrackReleaseYear } from './yearDiscovery';

export const GLOBAL_LANGUAGES = [
  'All',
  'Pahadi',
  'Garhwali',
  'Kumaoni',
  'Hindi',
  'Punjabi',
  'English',
] as const;

export type GlobalLanguageFilter = (typeof GLOBAL_LANGUAGES)[number];

export const GLOBAL_LANGUAGE_STORAGE_KEY = 'kafal_fm_selected_language_v2';
export const DEFAULT_LANGUAGE_PREF_STORAGE_KEY =
  'kafal_fm_default_language_pref_v1';

export type DefaultLanguagePref = 'last-used' | GlobalLanguageFilter;

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function readDefaultLanguagePref(): DefaultLanguagePref {
  try {
    const raw = localStorage.getItem(DEFAULT_LANGUAGE_PREF_STORAGE_KEY);
    if (
      raw === 'last-used' ||
      (raw && (GLOBAL_LANGUAGES as readonly string[]).includes(raw))
    ) {
      return raw as DefaultLanguagePref;
    }
  } catch {
    // ignore storage errors
  }
  return 'last-used';
}

export function readInitialGlobalLanguage(): GlobalLanguageFilter {
  try {
    const pref = readDefaultLanguagePref();
    if (pref !== 'last-used') {
      return pref;
    }
    const raw = localStorage.getItem(GLOBAL_LANGUAGE_STORAGE_KEY);
    if (raw && (GLOBAL_LANGUAGES as readonly string[]).includes(raw)) {
      return raw as GlobalLanguageFilter;
    }
  } catch {
    // ignore storage errors
  }
  return 'All';
}

export function mapGlobalLanguageToMode(lang: GlobalLanguageFilter): LanguageMode {
  if (lang === 'Hindi' || lang === 'Punjabi' || lang === 'English') {
    return 'other';
  }
  return 'pahadi';
}

/**
 * Resolves a single canonical language/dialect bucket for a track so one track
 * can NEVER match two conflicting languages at the same time.
 */
export function resolveCanonicalTrackLanguage(
  track: Track
): 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'Hindi' | 'Punjabi' | 'English' {
  const rawLang = (track.language || '').trim().toLowerCase();
  const rawLabel = (track.languageLabel || '').trim().toLowerCase();
  const rawRegion = (track.region || '').trim().toLowerCase();

  if (rawLang === 'hindi' || rawLabel === 'hindi' || rawRegion === 'hindi') {
    return 'Hindi';
  }
  if (
    rawLang === 'punjabi' ||
    rawLabel === 'punjabi' ||
    rawRegion === 'punjabi'
  ) {
    return 'Punjabi';
  }
  if (
    rawLang === 'english' ||
    rawLabel === 'english' ||
    rawRegion === 'english'
  ) {
    return 'English';
  }

  if (rawLabel === 'kumaoni' || rawRegion === 'kumaoni') return 'Kumaoni';
  if (rawLabel === 'jaunsari' || rawRegion === 'jaunsari') return 'Jaunsari';
  return 'Garhwali';
}

export function matchesGlobalLanguageTrack(
  track: Track,
  language: GlobalLanguageFilter
): boolean {
  if (language === 'All') return true;

  const canonical = resolveCanonicalTrackLanguage(track);

  if (language === 'Pahadi') {
    return (
      canonical === 'Garhwali' ||
      canonical === 'Kumaoni' ||
      canonical === 'Jaunsari'
    );
  }

  return canonical === language;
}

export function matchesGlobalLanguageArtist(
  artist: ArtistProfile,
  language: GlobalLanguageFilter
): boolean {
  if (language === 'All') return true;
  if (language === 'Pahadi') return isPahadiArtist(artist);

  const label = getArtistLanguageLabel(artist).toLowerCase();
  const rawLang = (artist.language || '').toLowerCase();
  const region = (artist.region || '').toLowerCase();
  const langLower = language.toLowerCase();

  if (language === 'Garhwali' || language === 'Kumaoni') {
    if (!isPahadiArtist(artist)) return false;
    return label === langLower || region === langLower;
  }

  // Strictly match Hindi / Punjabi / English
  if (isPahadiArtist(artist)) return false;
  return label === langLower || rawLang === langLower || region === langLower;
}

export type PlaylistWithLanguage = CuratedPlaylist & {
  languageLabel?: string;
};

export function matchesGlobalLanguagePlaylist(
  playlist: PlaylistWithLanguage,
  allTracks: Track[],
  language: GlobalLanguageFilter
): boolean {
  if (language === 'All') return true;

  const plLabel = (playlist.languageLabel || '').trim().toLowerCase();
  const plRegion = (playlist.region || '').trim().toLowerCase();

  // Never show mixed Multi-Language playlists inside a single-language tab
  if (plLabel === 'multi-language') {
    return false;
  }

  const tracks = playlist.trackIds
    .map((id) => allTracks.find((t) => t.id === id))
    .filter((t): t is Track => Boolean(t));

  if (language === 'Pahadi') {
    if (plLabel && ['hindi', 'punjabi', 'english'].includes(plLabel)) {
      return false;
    }
    if (tracks.length > 0) {
      return tracks.every((t) => matchesGlobalLanguageTrack(t, 'Pahadi'));
    }
    return ['garhwali', 'kumaoni', 'jaunsari'].includes(plRegion) || !plLabel;
  }

  if (language === 'Garhwali' || language === 'Kumaoni') {
    const target = language.toLowerCase();
    if (plLabel && ['hindi', 'punjabi', 'english'].includes(plLabel)) {
      return false;
    }
    if (plRegion === target) return true;
    return (
      tracks.length > 0 &&
      tracks.some((t) => matchesGlobalLanguageTrack(t, language)) &&
      tracks.every((t) => matchesGlobalLanguageTrack(t, 'Pahadi'))
    );
  }

  // Strictly Hindi, Punjabi, or English: ONLY playlists dedicated to that exact language
  const target = language.toLowerCase();
  if (plLabel) {
    return plLabel === target;
  }
  return (
    tracks.length > 0 &&
    tracks.every((t) => matchesGlobalLanguageTrack(t, language))
  );
}

/**
 * Determines whether a track belongs to older/classic/evergreen archives
 * (which should stay isolated inside Cassettes / Retro Vault rather than
 * surfacing as featured current picks).
 */
export function isClassicOrRetroTrack(track: Track): boolean {
  const currentYear = getCurrentYear();
  const parsedYear = parseTrackReleaseYear(track.releaseYear);
  const eraLower = (track.era || '').toLowerCase();
  const tagLower = (track.releaseDateTag || '').toLowerCase();

  if (track.isLatestRelease) return false;
  if (parsedYear !== null && parsedYear >= currentYear - 2) return false;

  if (parsedYear !== null && parsedYear <= currentYear - 4) {
    return true;
  }
  if (
    /classic|90s|80s|70s|golden|cassette|retro|evergreen|vintage/.test(
      eraLower
    ) ||
    /classic|retro|90s|80s|vintage/.test(tagLower)
  ) {
    return true;
  }
  return false;
}

/**
 * Computes a unified freshness + popularity score across every language.
 * Primary factor: Release recency (current year first, classics heavily penalized).
 * Secondary factor: Popularity & metadata completeness.
 */
export function computeTrackFreshnessScore(
  track: Track,
  indexHint = 0
): number {
  const currentYear = getCurrentYear();
  const parsedYear = parseTrackReleaseYear(track.releaseYear);
  const isClassic = isClassicOrRetroTrack(track);

  let score = 0;

  // 1. Primary: Release recency
  if (parsedYear !== null) {
    const yearDelta = Math.max(-40, Math.min(2, parsedYear - currentYear));
    score += 1000 + yearDelta * 120;
    if (parsedYear >= currentYear) {
      score += 360;
    } else if (parsedYear === currentYear - 1) {
      score += 210;
    } else if (parsedYear === currentYear - 2) {
      score += 90;
    }
  } else {
    score += 650;
  }

  if (track.isLatestRelease) {
    score += 320;
  }

  const tag = (track.releaseDateTag || '').toLowerCase();
  if (
    tag.includes(String(currentYear)) ||
    tag.includes('new') ||
    tag.includes('fresh') ||
    tag.includes('drop') ||
    tag.includes('premiere')
  ) {
    score += 150;
  }

  if (isClassic) {
    score -= 750;
  }

  // 2. Secondary: Popularity & stream quality signals
  if (track.youtubeId && track.youtubeId.length === 11) {
    score += 45;
  }
  if (track.moods.includes('wedding') || track.moods.includes('roadtrip')) {
    score += 22;
  }
  if (track.credits?.label) {
    score += 14;
  }
  if (track.musicology?.bpm) {
    score += 10;
  }
  if (track.id.startsWith('live-') || track.id.startsWith('indie-')) {
    score += 180;
  }

  // Subtle deterministic tie-breaker
  score -= indexHint * 0.05;
  return score;
}

/**
 * Sorts tracks by freshness first and popularity second.
 * When `blendLanguages` is true ("All" view), round-robin interleaves the
 * freshest songs from each language so users get an immediately balanced global feed.
 */
export function rankTracksByFreshness(
  tracks: Track[],
  options: { excludeClassics?: boolean; blendLanguages?: boolean } = {}
): Track[] {
  const { excludeClassics = false, blendLanguages = false } = options;

  let pool = tracks;
  if (excludeClassics) {
    const nonClassics = tracks.filter((t) => !isClassicOrRetroTrack(t));
    pool = nonClassics.length >= 3 ? nonClassics : tracks;
  }

  const scored = pool
    .map((track, idx) => ({
      track,
      score: computeTrackFreshnessScore(track, idx),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.track);

  if (!blendLanguages || scored.length <= 2) {
    return scored;
  }

  // Interleave across primary language buckets while preserving freshness order inside each bucket
  const buckets = new Map<string, Track[]>();
  const bucketOrder = ['Garhwali', 'Hindi', 'Kumaoni', 'Punjabi', 'English', 'Jaunsari', 'Other'];
  for (const key of bucketOrder) {
    buckets.set(key, []);
  }

  for (const t of scored) {
    const lbl = getTrackLanguageLabel(t);
    const key = buckets.has(lbl) ? lbl : 'Other';
    buckets.get(key)!.push(t);
  }

  const blended: Track[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const key of bucketOrder) {
      const list = buckets.get(key);
      if (list && list.length > 0) {
        blended.push(list.shift()!);
        added = true;
      }
    }
  }

  return blended;
}

/**
 * Sorts a unified song catalog strictly newest-first:
 * 1. Newly added / live-fetched tracks (ordered by `addedAt` descending)
 * 2. Latest release year descending (current year drops first, down to older classics)
 * 3. Popularity & freshness score as deterministic tie-breaker
 */
export function sortTracksNewestFirst(tracks: Track[]): Track[] {
  const currentYear = getCurrentYear();

  return tracks
    .map((track, idx) => {
      const addedAt = typeof track.addedAt === 'number' ? track.addedAt : 0;
      const parsedYear = parseTrackReleaseYear(track.releaseYear);
      const effectiveYear = track.isLatestRelease
        ? Math.max(parsedYear ?? currentYear, currentYear)
        : (parsedYear ?? 2015);
      const freshnessScore = computeTrackFreshnessScore(track, idx);

      return {
        track,
        addedAt,
        effectiveYear,
        isLatest: track.isLatestRelease ? 1 : 0,
        freshnessScore,
        idx,
      };
    })
    .sort((a, b) => {
      if (a.addedAt !== b.addedAt) return b.addedAt - a.addedAt;
      if (a.effectiveYear !== b.effectiveYear) {
        return b.effectiveYear - a.effectiveYear;
      }
      if (a.isLatest !== b.isLatest) return b.isLatest - a.isLatest;
      if (a.freshnessScore !== b.freshnessScore) {
        return b.freshnessScore - a.freshnessScore;
      }
      return a.idx - b.idx;
    })
    .map((entry) => entry.track);
}

/**
 * Ranks curated playlists by track freshness (newest releases first) and isolates
 * classic/retro cassette playlists below current picks.
 */
export function rankPlaylistsByFreshness(
  playlists: PlaylistWithLanguage[],
  allTracks: Track[],
  language: GlobalLanguageFilter
): PlaylistWithLanguage[] {
  const currentYear = getCurrentYear();
  const trackById = new Map<string, Track>();
  for (const t of allTracks) trackById.set(t.id, t);

  const filtered = playlists.filter((pl) =>
    matchesGlobalLanguagePlaylist(pl, allTracks, language)
  );

  const scored = filtered.map((pl, idx) => {
    const tracks = pl.trackIds
      .map((id) => trackById.get(id))
      .filter((t): t is Track => Boolean(t));

    const titleLower = `${pl.title} ${pl.subtitle || ''}`.toLowerCase();
    const isRetroPlaylist =
      /90s|80s|classic|retro|cassette|evergreen|golden|archive/.test(titleLower);

    let maxYear = 2000;
    let freshCount = 0;
    let totalScore = 0;

    for (const t of tracks) {
      const y = parseTrackReleaseYear(t.releaseYear) || 2020;
      if (y > maxYear) maxYear = y;
      if (t.isLatestRelease || y >= currentYear - 1) freshCount += 1;
      totalScore += computeTrackFreshnessScore(t);
    }

    const avgScore = tracks.length > 0 ? totalScore / tracks.length : 500;
    const score =
      avgScore +
      freshCount * 160 +
      (maxYear >= currentYear ? 260 : 0) -
      (isRetroPlaylist ? 680 : 0) -
      idx * 0.1;

    return { pl, score, isRetroPlaylist };
  });

  // Hide strictly retro playlists when there are enough fresh/current playlists,
  // because retro classics live in Cassettes (Retro Vault).
  const currentOnly = scored.filter((item) => !item.isRetroPlaylist);
  const finalPool = currentOnly.length >= 2 ? currentOnly : scored;

  const sorted = finalPool
    .sort((a, b) => b.score - a.score)
    .map((item) => item.pl);

  if (language !== 'All' || sorted.length <= 2) {
    return sorted;
  }

  // Interleave Pahadi & Other Language playlists evenly when "All" is selected
  const pahadiPls: PlaylistWithLanguage[] = [];
  const otherPls: PlaylistWithLanguage[] = [];
  for (const pl of sorted) {
    if (pl.languageLabel && ['Hindi', 'Punjabi', 'English'].includes(pl.languageLabel)) {
      otherPls.push(pl);
    } else {
      pahadiPls.push(pl);
    }
  }

  const interleaved: PlaylistWithLanguage[] = [];
  const maxLen = Math.max(pahadiPls.length, otherPls.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (pahadiPls[i]) interleaved.push(pahadiPls[i]);
    if (otherPls[i]) interleaved.push(otherPls[i]);
  }
  return interleaved;
}

/**
 * Formats a clean release year label, replacing stale hardcoded 2025 labels
 * on fresh/featured picks with the dynamically computed current year.
 */
export function getDynamicDisplayYear(track: Track): string {
  const currentYear = getCurrentYear();
  const parsed = parseTrackReleaseYear(track.releaseYear);
  if (track.isLatestRelease || !parsed || parsed >= currentYear - 1) {
    return String(currentYear);
  }
  return String(parsed);
}

/**
 * Builds a live YouTube discovery search query for fresh current-year releases
 * in the active global language.
 */
export function getFreshFetchQueryForLanguage(
  language: GlobalLanguageFilter
): string {
  const year = getCurrentYear();
  switch (language) {
    case 'Garhwali':
      return `New Garhwali song ${year} official music video latest`;
    case 'Kumaoni':
      return `New Kumaoni song ${year} official music video latest`;
    case 'Pahadi':
      return `New Pahadi Garhwali Kumaoni song ${year} official latest`;
    case 'Hindi':
      return `New Hindi song ${year} official latest trending Bollywood indie`;
    case 'Punjabi':
      return `New Punjabi song ${year} official latest trending`;
    case 'English':
      return `New English pop indie song ${year} official music video`;
    case 'All':
    default:
      return `New Indian Pahadi Hindi Punjabi song ${year} official latest`;
  }
}
