import { ArtistProfile, LanguageId, Track } from '../data/tracks';
import {
  MULTI_LANGUAGE_ARTIST_META,
  getTrackLanguageId,
  isTrustedOfficialTrack,
  isValidTrackForLanguages,
  trackMatchesSelectedArtists,
} from '../data/multiLanguageCatalog';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  hasCleanTrackIdentity,
  isLikelyLabelOrChannel,
  parseTrackEntities,
  sanitizeTrackMetadata,
} from './trackMetadataParser';
import {
  TrackAudioSourceKind,
  getTrackAudioSourceKind,
  isCopyrightFreeTrack,
} from '../services/audioSourceEngine';
import { extractCleanYouTubeId, sanitizeImageUrl } from './artworkFallback';
import { getVerifiedReleaseYear } from './freshnessEngine';

export interface NormalizedTrackSchema {
  id: string;
  title: string;
  artist: string;
  album: string;
  language: string;
  genre: string;
  source: TrackAudioSourceKind;
  audioUrl: string;
  videoId: string;
  coverUrl: string;
  durationSec: number;
  isCopyrightFree: boolean;
}

export interface SkipHistoryEntry {
  trackId: string;
  artistKey: string;
  skippedAt: number;
}

export const SKIP_HISTORY_STORAGE_KEY = 'kafal_skip_history_v1';
const MAX_SKIP_HISTORY_ITEMS = 80;
const SKIP_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

const EXTRA_SPAM_SUFFIX_RE =
  /\s*(?:[\(\[\{]\s*(?:official\s*(?:video|audio|music\s*video|lyric(?:al)?\s*video)?|lyrical|full\s*song|4k|8k|hd|subscribe(?:\s+now)?)\s*[\)\]\}]|\b(?:official\s+video|lyrical\s+video|full\s+song|subscribe\s+now|subscribe)\b)\s*/gi;

function normalizeKey(value?: string | null): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .trim();
}

export function normalizeArtistIdentityKey(artist?: string | null): string {
  if (!artist) return '';
  const primary = artist
    .split(/[,&]|(?:\s+(?:ft\.?|feat\.?|featuring|x|with)\s+)/i)[0]
    .trim();
  return normalizeKey(primary);
}

/**
 * Strips noisy YouTube upload suffixes and channel artifacts, returning a clean canonical schema.
 */
export function normalizeTrackSchema(track: Track): NormalizedTrackSchema {
  const sanitized = sanitizeTrackMetadata(track);
  const parsed = parseTrackEntities(sanitized);

  let cleanTitle = (parsed.cleanTitle || sanitized.title || '')
    .replace(EXTRA_SPAM_SUFFIX_RE, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—:|•]+|[\s\-–—:|•]+$/g, '')
    .trim();

  // Strip embedded channel name if appended in title (e.g. "Song Name | T-Series")
  if (parsed.labelOrChannel && cleanTitle.length > parsed.labelOrChannel.length + 3) {
    const escapedLabel = parsed.labelOrChannel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const trailingLabelRe = new RegExp(`(?:\\s*[|\\-–—]\\s*)${escapedLabel}$`, 'i');
    cleanTitle = cleanTitle.replace(trailingLabelRe, '').trim();
  }

  const cleanArtist =
    parsed.primaryArtist && !isLikelyLabelOrChannel(parsed.primaryArtist)
      ? parsed.primaryArtist.trim()
      : sanitized.artist.trim();

  const videoId = extractCleanYouTubeId(sanitized.youtubeId);
  const directThumb = sanitizeImageUrl(sanitized.thumbnailUrl);
  const coverUrl =
    directThumb ||
    (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');

  const source = getTrackAudioSourceKind(sanitized);
  const language = String(
    getTrackLanguageId(sanitized) || sanitized.languageId || sanitized.language || 'unknown'
  )
    .trim()
    .toLowerCase();

  return {
    id: sanitized.id,
    title: cleanTitle || sanitized.title,
    artist: cleanArtist,
    album: (sanitized.albumTitle || '').trim(),
    language,
    genre: (sanitized.folkForm || sanitized.dialect || 'Music').trim(),
    source,
    audioUrl: (sanitized.audioUrl || '').trim(),
    videoId,
    coverUrl,
    durationSec:
      typeof sanitized.durationSeconds === 'number' && sanitized.durationSeconds > 0
        ? Math.round(sanitized.durationSeconds)
        : 210,
    isCopyrightFree: isCopyrightFreeTrack(sanitized),
  };
}

export function getCanonicalTrackDedupKeys(track: Track): string[] {
  const schema = normalizeTrackSchema(track);
  const keys: string[] = [];
  if (schema.id) keys.push(`id:${schema.id.toLowerCase()}`);
  if (schema.videoId) keys.push(`yt:${schema.videoId.toLowerCase()}`);
  if (schema.audioUrl) keys.push(`audio:${schema.audioUrl.toLowerCase()}`);
  const titleKey = normalizeKey(schema.title);
  const artistKey = normalizeArtistIdentityKey(schema.artist);
  if (titleKey && artistKey) {
    keys.push(`ta:${titleKey}::${artistKey}`);
  } else if (titleKey) {
    keys.push(`t:${titleKey}`);
  }
  return keys;
}

export function deduplicateCanonicalTracks(
  tracks: Track[],
  excludeKeys?: Set<string>
): Track[] {
  const seen = new Set<string>(excludeKeys ? Array.from(excludeKeys) : []);
  const out: Track[] = [];
  for (const track of tracks || []) {
    if (!track) continue;
    const keys = getCanonicalTrackDedupKeys(track);
    if (keys.some((k) => seen.has(k))) continue;
    for (const k of keys) seen.add(k);
    out.push(track);
  }
  return out;
}

export function readSkipHistory(): SkipHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SKIP_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = Date.now() - SKIP_EXPIRY_MS;
    return parsed.filter(
      (entry): entry is SkipHistoryEntry =>
        Boolean(entry) &&
        typeof entry.trackId === 'string' &&
        typeof entry.skippedAt === 'number' &&
        entry.skippedAt >= cutoff
    );
  } catch {
    return [];
  }
}

export function recordSkippedTrack(track: Track): SkipHistoryEntry[] {
  if (typeof window === 'undefined' || !track?.id) return [];
  const schema = normalizeTrackSchema(track);
  const artistKey = normalizeArtistIdentityKey(schema.artist);
  const existing = readSkipHistory().filter((e) => e.trackId !== track.id);
  const next: SkipHistoryEntry[] = [
    {
      trackId: track.id,
      artistKey,
      skippedAt: Date.now(),
    },
    ...existing,
  ].slice(0, MAX_SKIP_HISTORY_ITEMS);

  try {
    localStorage.setItem(SKIP_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export interface TasteScoringContext {
  selectedLanguages: LanguageId[];
  selectedArtists: string[];
  allArtists: ArtistProfile[];
  likedTrackIds: string[];
  allKnownTracks: Track[];
  playCounts: Record<string, number>;
  skipHistory: SkipHistoryEntry[];
  allowCopyrightFreeBypassLanguage?: boolean;
}

export interface ScoredTrackResult {
  track: Track;
  schema: NormalizedTrackSchema;
  score: number;
  releaseYear: number;
  popularity: number;
}

/**
 * Deterministic Taste-Scored Ranking Engine:
 * - Mandatory strict `selectedLanguages` allowlist (zero unselected languages)
 * - `selectedArtists`: +50 boost (+18 for related peer artists)
 * - `likedSongs`: +30 genre/artist affinity (+12 direct liked affinity)
 * - `skipHistory`: -40 penalty for skipped track (-10 for repeatedly skipped artist)
 * - Clean deterministic ordering by score -> release year -> popularity (zero random jitter)
 */
export function rankTracksDeterministically(
  candidates: Track[],
  ctx: TasteScoringContext
): ScoredTrackResult[] {
  const likedIdSet = new Set(ctx.likedTrackIds || []);
  const likedArtistKeys = new Set<string>();
  const likedGenreKeys = new Set<string>();

  for (const t of ctx.allKnownTracks || []) {
    if (!likedIdSet.has(t.id)) continue;
    const norm = normalizeTrackSchema(t);
    const aKey = normalizeArtistIdentityKey(norm.artist);
    const gKey = normalizeKey(norm.genre);
    if (aKey) likedArtistKeys.add(aKey);
    if (gKey) likedGenreKeys.add(gKey);
  }

  const peerArtistIdSet = new Set<string>();
  for (const selId of ctx.selectedArtists || []) {
    const meta =
      MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
    for (const relId of meta?.relatedArtistIds || []) {
      peerArtistIdSet.add(relId);
    }
  }
  const peerArtistIds = Array.from(peerArtistIdSet);

  const skippedTrackIdSet = new Set<string>();
  const skippedArtistCounts = new Map<string, number>();
  for (const entry of ctx.skipHistory || []) {
    skippedTrackIdSet.add(entry.trackId);
    if (entry.artistKey) {
      skippedArtistCounts.set(
        entry.artistKey,
        (skippedArtistCounts.get(entry.artistKey) || 0) + 1
      );
    }
  }

  const deduped = deduplicateCanonicalTracks(candidates);
  const scored: ScoredTrackResult[] = [];

  for (const rawTrack of deduped) {
    const track = sanitizeTrackMetadata(rawTrack);
    const isCf = isCopyrightFreeTrack(track);

    // Mandatory strict language allowlist unless explicitly browsing copyright-free catalog
    if (
      ctx.selectedLanguages.length > 0 &&
      !(ctx.allowCopyrightFreeBypassLanguage && isCf) &&
      !isValidTrackForLanguages(track, ctx.selectedLanguages)
    ) {
      continue;
    }

    if (!isCf) {
      if (!hasCleanTrackIdentity(track)) continue;
      if (!isTrustedOfficialTrack(track, ctx.selectedArtists, ctx.allArtists)) {
        continue;
      }
    }

    const schema = normalizeTrackSchema(track);
    const artistKey = normalizeArtistIdentityKey(schema.artist);
    const genreKey = normalizeKey(schema.genre);

    let score = 0;

    // +50 boost for selectedArtists (and +18 for verified peers)
    if (
      ctx.selectedArtists.length > 0 &&
      trackMatchesSelectedArtists(track, ctx.selectedArtists, ctx.allArtists)
    ) {
      score += 50;
    } else if (
      peerArtistIds.length > 0 &&
      trackMatchesSelectedArtists(track, peerArtistIds, ctx.allArtists)
    ) {
      score += 18;
    }

    // +30 affinity boost from likedSongs (matching liked artist or genre)
    const matchesLikedArtist = Boolean(artistKey && likedArtistKeys.has(artistKey));
    const matchesLikedGenre = Boolean(genreKey && likedGenreKeys.has(genreKey));
    if (matchesLikedArtist || matchesLikedGenre) {
      score += 30;
    }
    if (likedIdSet.has(track.id)) {
      score += 12;
    }

    // -40 skip penalty for skipped tracks (-10 if artist skipped >= 2 times)
    if (skippedTrackIdSet.has(track.id)) {
      score -= 40;
    } else if (artistKey && (skippedArtistCounts.get(artistKey) || 0) >= 2) {
      score -= 10;
    }

    // Deterministic release recency & popularity signals
    const releaseYear = getVerifiedReleaseYear(track) || 0;
    const playCount = ctx.playCounts?.[track.id] || 0;
    const popularity = playCount * 4 + (track.isLatestRelease ? 10 : 0) + (releaseYear >= 2026 ? 12 : releaseYear >= 2024 ? 6 : 0);

    scored.push({
      track,
      schema,
      score,
      releaseYear,
      popularity,
    });
  }

  // Deterministic sort: Taste Score -> Release Year -> Popularity -> Canonical Title
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.releaseYear !== a.releaseYear) return b.releaseYear - a.releaseYear;
    if (b.popularity !== a.popularity) return b.popularity - a.popularity;
    return a.schema.title.localeCompare(b.schema.title);
  });

  return scored;
}
