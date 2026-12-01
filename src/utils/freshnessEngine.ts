import { ArtistProfile, LanguageId, LanguageMode, Track } from '../data/tracks';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import {
  CustomLanguageEntry,
  getArtistLanguageLabel,
  getLanguageEntry,
  getTrackLanguageLabel,
  isPahadiArtist,
  normalizeLanguageId,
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

  // 1. Primary: Release recency (strictly preferring verified late-2026 singles)
  const nov2026CutoffMs = Date.UTC(2026, 9, 1);
  if (parsedYear !== null) {
    const yearDelta = Math.max(-40, Math.min(2, parsedYear - currentYear));
    score += 1000 + yearDelta * 120;
    if (parsedYear >= currentYear) {
      score += 380;
      if (
        (typeof track.publishedAt === 'number' && track.publishedAt >= nov2026CutoffMs) ||
        (track.releaseDate && Date.parse(track.releaseDate) >= nov2026CutoffMs)
      ) {
        score += 240;
      }
    } else if (parsedYear === currentYear - 1) {
      score += 190;
    } else if (parsedYear === currentYear - 2) {
      score += 80;
    }
  } else {
    score += 620;
  }

  if (track.isLatestRelease && parsedYear !== null && parsedYear >= currentYear) {
    score += 300;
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

  // Interleave across every represented language bucket while preserving newest-first order
  const buckets = new Map<string, Track[]>();
  for (const t of scored) {
    const lbl = getTrackLanguageLabel(t) || 'Other';
    if (!buckets.has(lbl)) buckets.set(lbl, []);
    buckets.get(lbl)!.push(t);
  }
  const bucketOrder = Array.from(buckets.keys());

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
 * Resolves a numeric release timestamp (epoch ms) for strict newest-first sorting.
 * Priority: explicit `publishedAt` -> ISO `releaseDate` -> `releaseYear` (2026 prioritized).
 */
export function parseTrackReleaseTimestamp(track: Track): number {
  if (typeof track.publishedAt === 'number' && Number.isFinite(track.publishedAt) && track.publishedAt > 0) {
    return track.publishedAt;
  }
  if (track.releaseDate) {
    const parsedMs = Date.parse(track.releaseDate);
    if (Number.isFinite(parsedMs)) {
      return parsedMs;
    }
  }
  const currentYear = Math.max(2026, getCurrentYear());
  const parsedYear = parseTrackReleaseYear(track.releaseYear);
  if (parsedYear !== null) {
    // Anchor verified current-year singles cleanly near year end while keeping 2025/older honest
    const month = parsedYear >= currentYear && track.isLatestRelease ? 10 : 5;
    return Date.UTC(parsedYear, month, 15);
  }
  return Date.UTC(2022, 0, 1);
}

/**
 * Sorts a unified song catalog strictly by newest release date descending:
 * 1. Release year descending (2026 releases always at the very top over 2025/2024/older songs)
 * 2. Exact release date / published timestamp descending within the same year
 * 3. `isLatestRelease` flag & `addedAt` timestamp descending
 * 4. Freshness score as deterministic tie-breaker
 */
export function sortTracksNewestFirst(tracks: Track[]): Track[] {
  const currentYear = Math.max(2026, getCurrentYear());

  return tracks
    .map((track, idx) => {
      const parsedYear = parseTrackReleaseYear(track.releaseYear);
      const releaseTs = parseTrackReleaseTimestamp(track);
      const effectiveYear =
        parsedYear !== null
          ? parsedYear
          : track.isLatestRelease
            ? currentYear
            : new Date(releaseTs).getUTCFullYear();
      const addedAt = typeof track.addedAt === 'number' ? track.addedAt : 0;
      const freshnessScore = computeTrackFreshnessScore(track, idx);

      return {
        track,
        effectiveYear,
        releaseTs,
        isLatest: track.isLatestRelease ? 1 : 0,
        addedAt,
        freshnessScore,
        idx,
      };
    })
    .sort((a, b) => {
      if (a.effectiveYear !== b.effectiveYear) {
        return b.effectiveYear - a.effectiveYear;
      }
      if (a.releaseTs !== b.releaseTs) {
        return b.releaseTs - a.releaseTs;
      }
      if (a.isLatest !== b.isLatest) {
        return b.isLatest - a.isLatest;
      }
      if (a.addedAt !== b.addedAt) {
        return b.addedAt - a.addedAt;
      }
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
 * Formats an honest verified release year label (never overwriting 2025 or undated
 * catalog items with 2026). Returns '' if no release year could be verified.
 */
export function getDynamicDisplayYear(track: Track): string {
  const parsed = parseTrackReleaseYear(track.releaseYear);
  if (parsed !== null) {
    return String(parsed);
  }
  if (typeof track.publishedAt === 'number' && track.publishedAt > 0) {
    const yr = new Date(track.publishedAt).getUTCFullYear();
    if (yr >= 1900 && yr <= 2100) return String(yr);
  }
  if (track.releaseDate) {
    const ms = Date.parse(track.releaseDate);
    if (Number.isFinite(ms)) {
      const yr = new Date(ms).getUTCFullYear();
      if (yr >= 1900 && yr <= 2100) return String(yr);
    }
  }
  return '';
}

/**
 * Builds a live YouTube discovery search query biased toward late-2026 official single releases
 * while excluding jukebox/compilation spam.
 */
export function getFreshFetchQueryForLanguage(
  language: GlobalLanguageFilter
): string {
  const year = Math.max(2026, getCurrentYear());
  switch (language) {
    case 'Garhwali':
      return `New Garhwali song November December ${year} official audio song -jukebox -mashup -nonstop`;
    case 'Kumaoni':
      return `New Kumaoni song November December ${year} official audio song -jukebox -mashup -nonstop`;
    case 'Pahadi':
      return `New Pahadi Garhwali Kumaoni single song November December ${year} official audio -jukebox -mashup`;
    case 'Hindi':
      return `New Hindi song November December ${year} official audio single -jukebox -mashup -nonstop -playlist`;
    case 'Punjabi':
      return `New Punjabi song November December ${year} official audio single -jukebox -mashup -nonstop -playlist`;
    case 'English':
      return `New English pop indie single November December ${year} official audio -playlist -mix`;
    case 'All':
    default:
      return `New music single November December ${year} official audio song -jukebox -mashup -nonstop`;
  }
}

export interface LanguageFreshQuerySpec {
  languageId: LanguageId;
  label: string;
  query: string;
}

/**
 * Builds strict late-2026 YouTube single-release queries scoped exclusively to the user's
 * saved `kafal_user_languages` array (excluding jukeboxes, mashups, and nonstop mixes).
 */
export function getFreshFetchQueriesForSelectedLanguages(
  selectedLanguages: LanguageId[],
  customLanguages: CustomLanguageEntry[] = []
): LanguageFreshQuerySpec[] {
  const year = Math.max(2026, getCurrentYear());
  const normalized = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  );

  if (normalized.length === 0) {
    return [
      {
        languageId: 'hindi',
        label: 'Hindi',
        query: `New Hindi song November December ${year} official audio single -jukebox -mashup -nonstop`,
      },
      {
        languageId: 'punjabi',
        label: 'Punjabi',
        query: `New Punjabi song November December ${year} official audio single -jukebox -mashup -nonstop`,
      },
      {
        languageId: 'english',
        label: 'English',
        query: `New English pop indie single November December ${year} official audio -playlist -mix`,
      },
    ];
  }

  return normalized.map((langId) => {
    const entry = getLanguageEntry(langId, customLanguages);
    const label = entry?.shortLabel || langId;

    switch (langId) {
      case 'pahadi':
        return {
          languageId: langId,
          label: 'Pahadi',
          query: `New Pahadi Garhwali Kumaoni single song November December ${year} official audio -jukebox -mashup`,
        };
      case 'garhwali':
        return {
          languageId: langId,
          label: 'Garhwali',
          query: `New Garhwali song November December ${year} official audio single -jukebox -mashup`,
        };
      case 'kumaoni':
        return {
          languageId: langId,
          label: 'Kumaoni',
          query: `New Kumaoni song November December ${year} official audio single -jukebox -mashup`,
        };
      case 'jaunsari':
        return {
          languageId: langId,
          label: 'Jaunsari',
          query: `New Jaunsari folk song ${year} official audio single -jukebox -mashup`,
        };
      case 'hindi':
        return {
          languageId: langId,
          label: 'Hindi',
          query: `New Hindi song November December ${year} official audio single -jukebox -mashup -nonstop -playlist`,
        };
      case 'punjabi':
        return {
          languageId: langId,
          label: 'Punjabi',
          query: `New Punjabi song November December ${year} official audio single -jukebox -mashup -nonstop -playlist`,
        };
      case 'english':
        return {
          languageId: langId,
          label: 'English',
          query: `New English pop indie single November December ${year} official audio -playlist -mix`,
        };
      case 'korean':
        return {
          languageId: langId,
          label: 'Korean',
          query: `New Korean K-Pop single November December ${year} official MV audio -playlist`,
        };
      case 'spanish':
        return {
          languageId: langId,
          label: 'Spanish',
          query: `Nueva cancion espanol Latin pop single November December ${year} official audio -mix`,
        };
      default:
        return {
          languageId: langId,
          label,
          query: `New ${label} song November December ${year} official audio single -jukebox -mashup -nonstop`,
        };
    }
  });
}
