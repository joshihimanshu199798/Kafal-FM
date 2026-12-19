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
): 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'Hindi' | 'Punjabi' | 'English' | 'Other' {
  const rawId = (track.languageId || '').trim().toLowerCase();
  const rawLang = (track.language || '').trim().toLowerCase();
  const rawLabel = (track.languageLabel || '').trim().toLowerCase();
  const rawRegion = (track.region || '').trim().toLowerCase();
  const rawDialect = (track.dialect || '').trim().toLowerCase();
  const tokens = [rawId, rawLang, rawLabel, rawRegion, rawDialect].filter(Boolean);

  if (tokens.includes('hindi')) return 'Hindi';
  if (tokens.includes('punjabi')) return 'Punjabi';
  if (tokens.includes('english')) return 'English';
  if (tokens.includes('kumaoni')) return 'Kumaoni';
  if (tokens.includes('jaunsari')) return 'Jaunsari';
  if (
    tokens.includes('garhwali') ||
    tokens.includes('pahadi') ||
    tokens.includes('uttarakhandi') ||
    track.languageGroup === 'pahadi'
  ) {
    return 'Garhwali';
  }

  return 'Other';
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
 * Extracts a numeric release year from `releaseYear`, `publishedAt`, or `releaseDate`.
 * Returns `null` if no valid 4-digit year (1900–2100) can be determined.
 */
export function getVerifiedReleaseYear(track: Track): number | null {
  const parsedExplicit = parseTrackReleaseYear(track.releaseYear);
  if (parsedExplicit !== null) {
    return parsedExplicit;
  }
  if (typeof track.publishedAt === 'number' && Number.isFinite(track.publishedAt) && track.publishedAt > 0) {
    const yr = new Date(track.publishedAt).getUTCFullYear();
    if (yr >= 1900 && yr <= 2100) return yr;
  }
  if (track.releaseDate) {
    const ms = Date.parse(track.releaseDate);
    if (Number.isFinite(ms)) {
      const yr = new Date(ms).getUTCFullYear();
      if (yr >= 1900 && yr <= 2100) return yr;
    }
  }
  return null;
}

/**
 * Hard release-year gate for "Fresh 2026 Drops" and "Spotlight 2026".
 * Strictly requires `releaseYear === 2026` (or >= 2026) or a verified 2026 `publishedAt`/`releaseDate`.
 * Never allows 2021–2025 catalog favorites (e.g. Lover, O Maahi, Ishq) or range strings like "2021–2025".
 */
export function isVerified2026Track(
  track: Track,
  targetYear = Math.max(2026, getCurrentYear())
): boolean {
  const rawYear = (track.releaseYear || '').trim();
  if (rawYear) {
    // Reject range tags like "2025–2026" or "2021–2025" as non-2026 compilations
    if (/[–—-]/.test(rawYear) && !/^\d{4}-\d{2}-\d{2}/.test(rawYear)) {
      return false;
    }
    const parsedYear = parseTrackReleaseYear(rawYear);
    if (parsedYear !== null) {
      return parsedYear >= targetYear;
    }
  }

  const minTargetMs = Date.UTC(targetYear, 0, 1);
  if (typeof track.publishedAt === 'number' && Number.isFinite(track.publishedAt) && track.publishedAt > 0) {
    return track.publishedAt >= minTargetMs;
  }
  if (track.releaseDate) {
    const ms = Date.parse(track.releaseDate);
    if (Number.isFinite(ms)) {
      return ms >= minTargetMs;
    }
  }

  return false;
}

/**
 * Determines whether a track belongs to older/classic/evergreen archives
 * (which should stay isolated inside Cassettes / Retro Vault rather than
 * surfacing as featured current picks).
 */
export function isClassicOrRetroTrack(track: Track): boolean {
  const currentYear = getCurrentYear();
  const parsedYear = getVerifiedReleaseYear(track);
  const eraLower = (track.era || '').toLowerCase();
  const tagLower = (track.releaseDateTag || '').toLowerCase();

  if (isVerified2026Track(track)) return false;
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
  const parsedYear = getVerifiedReleaseYear(track);
  const isClassic = isClassicOrRetroTrack(track);
  const verified2026 = isVerified2026Track(track);

  let score = 0;

  // 1. Primary: Release recency (strictly preferring verified late-2026 singles)
  const nov2026CutoffMs = Date.UTC(2026, 9, 1);
  if (parsedYear !== null) {
    const yearDelta = Math.max(-40, Math.min(2, parsedYear - currentYear));
    score += 1000 + yearDelta * 120;
    if (verified2026 || parsedYear >= currentYear) {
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

  if (verified2026 && track.isLatestRelease) {
    score += 300;
  }

  const tag = (track.releaseDateTag || '').toLowerCase();
  if (
    verified2026 &&
    (tag.includes(String(currentYear)) ||
      tag.includes('new') ||
      tag.includes('fresh') ||
      tag.includes('drop') ||
      tag.includes('premiere'))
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
      return `Narendra Singh Negi Pritam Bhartwan Pandavaas Garhwali song ${year} official audio -jukebox -mashup -nonstop -sale -review`;
    case 'Kumaoni':
      return `Pawandeep Rajan Inder Arya Mohan Upreti Kumaoni song ${year} official audio -jukebox -mashup -nonstop -sale -review`;
    case 'Pahadi':
      return `Narendra Singh Negi Pritam Bhartwan Pawandeep Rajan Pandavaas Inder Arya Pahadi song ${year} official audio -jukebox -mashup -sale -review`;
    case 'Hindi':
      return `Arijit Singh Anuv Jain Aditya Rikhari Hindi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`;
    case 'Punjabi':
      return `Karan Aujla Diljit Dosanjh Shubh Talwiinder Punjabi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`;
    case 'English':
      return `The Weeknd Coldplay Ed Sheeran English pop indie single ${year} official audio -playlist -mix -sale -review`;
    case 'All':
    default:
      return `Arijit Singh Karan Aujla Narendra Singh Negi official song ${year} -jukebox -mashup -nonstop -sale -review`;
  }
}

export interface LanguageFreshQuerySpec {
  languageId: LanguageId;
  label: string;
  query: string;
}

/**
 * Builds strict YouTube single-release queries anchored on verified chart artists
 * for each language in `selectedLanguages` while blocking ads, reviews, jukeboxes, and mashups.
 */
export function getFreshFetchQueriesForSelectedLanguages(
  selectedLanguages: LanguageId[],
  customLanguages: CustomLanguageEntry[] = [],
  selectedArtistNames: string[] = []
): LanguageFreshQuerySpec[] {
  const year = Math.max(2026, getCurrentYear());
  const normalized = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  );

  const artistQueries: LanguageFreshQuerySpec[] = (selectedArtistNames || [])
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((artistName, idx) => {
      const langId = normalized[idx % Math.max(1, normalized.length)] || 'hindi';
      const entry = getLanguageEntry(langId, customLanguages);
      const labelGroup =
        langId === 'punjabi'
          ? 'Speed Records OR White Hill Music OR Desi Melodies OR Rehaan Records'
          : langId === 'hindi'
            ? 'T-Series OR Sony Music India OR Zee Music Company OR YRF OR Tips Official'
            : langId === 'haryanvi'
              ? 'White Hill Music OR Desi Melodies OR T-Series OR Speed Records'
              : 'T-Series OR Sony Music India OR Warner Music India OR Universal Music India';
      return {
        languageId: langId,
        label: entry?.shortLabel || artistName,
        query: `"${artistName}" (${labelGroup} OR "official audio") ${year} -jukebox -mashup -nonstop -shorts -status -subscribe -cover`,
      };
    });

  if (normalized.length === 0) {
    return artistQueries.length > 0
      ? artistQueries
      : [
          {
            languageId: 'hindi',
            label: 'Hindi',
            query: `Arijit Singh Anuv Jain Aditya Rikhari Hindi song ${year} official audio single -jukebox -mashup -nonstop -sale -review`,
          },
          {
            languageId: 'punjabi',
            label: 'Punjabi',
            query: `Karan Aujla Diljit Dosanjh Shubh Talwiinder Punjabi song ${year} official audio single -jukebox -mashup -nonstop -sale -review`,
          },
          {
            languageId: 'english',
            label: 'English',
            query: `The Weeknd Coldplay Ed Sheeran English pop indie single ${year} official audio -playlist -mix -sale -review`,
          },
        ];
  }

  const languageSpecs = normalized.map((langId) => {
    const entry = getLanguageEntry(langId, customLanguages);
    const label = entry?.shortLabel || langId;

    switch (langId) {
      case 'pahadi':
        return {
          languageId: langId,
          label: 'Pahadi',
          query: `Narendra Singh Negi Pritam Bhartwan Pawandeep Rajan Pandavaas Inder Arya Pahadi song ${year} official audio -jukebox -mashup -sale -review`,
        };
      case 'garhwali':
        return {
          languageId: langId,
          label: 'Garhwali',
          query: `Narendra Singh Negi Pritam Bhartwan Pandavaas Garhwali song ${year} official audio single -jukebox -mashup -sale -review`,
        };
      case 'kumaoni':
        return {
          languageId: langId,
          label: 'Kumaoni',
          query: `Pawandeep Rajan Inder Arya Mohan Upreti Kumaoni song ${year} official audio single -jukebox -mashup -sale -review`,
        };
      case 'jaunsari':
        return {
          languageId: langId,
          label: 'Jaunsari',
          query: `Nandlal Bharti Jaunsari Harul folk song ${year} official audio single -jukebox -mashup -sale -review`,
        };
      case 'haryanvi':
        return {
          languageId: langId,
          label: 'Haryanvi',
          query: `Banjaare Dhanda Nyoliwala Masoom Sharma Mitta Ror Vikram Sarkar Ajay Hooda Haryanvi song ${year} official audio -jukebox -mashup -nonstop -sale -review -unboxing`,
        };
      case 'punjabi':
        return {
          languageId: langId,
          label: 'Punjabi',
          query: `Karan Aujla Diljit Dosanjh Shubh Talwiinder Punjabi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`,
        };
      case 'hindi':
        return {
          languageId: langId,
          label: 'Hindi',
          query: `Arijit Singh Anuv Jain Aditya Rikhari Hindi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`,
        };
      case 'bhojpuri':
        return {
          languageId: langId,
          label: 'Bhojpuri',
          query: `Sharda Sinha Pawan Singh Manoj Tiwari Bhojpuri folk song ${year} official audio -jukebox -mashup -nonstop -sale -review`,
        };
      case 'rajasthani':
        return {
          languageId: langId,
          label: 'Rajasthani',
          query: `Mame Khan Chaudhary Rajasthani folk song ${year} official audio -jukebox -mashup -sale -review`,
        };
      case 'english':
        return {
          languageId: langId,
          label: 'English',
          query: `The Weeknd Coldplay Ed Sheeran English pop indie single ${year} official audio -playlist -mix -sale -review`,
        };
      case 'korean':
        return {
          languageId: langId,
          label: 'Korean',
          query: `IU Korean K-Pop single ${year} official MV audio -playlist -sale -review`,
        };
      case 'spanish':
        return {
          languageId: langId,
          label: 'Spanish',
          query: `Rosalia cancion espanol Latin pop single ${year} official audio -mix -sale -review`,
        };
      default:
        return {
          languageId: langId,
          label,
          query: `${label} official song single ${year} audio -jukebox -mashup -nonstop -sale -review -unboxing -shorts`,
        };
    }
  });

  return artistQueries.length > 0
    ? [...artistQueries, ...languageSpecs]
    : languageSpecs;
}
