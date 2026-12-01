import { Track } from '../data/tracks';
import { extractCleanYouTubeId } from './artworkFallback';

/**
 * Strips common YouTube/streaming release suffixes from a song title so two
 * records of the same track (e.g. "Teri Yaad (Official Video) | 2026" vs "Teri Yaad")
 * normalize to the same canonical title key.
 */
function stripTitleNoise(rawTitle: string): string {
  if (!rawTitle) return '';
  return rawTitle
    .split('|')[0]
    .replace(
      /\([^)]*(official|video|audio|lyric|lyrical|full|song|hd|4k|music|teaser|promo|remix|unplugged|live|version|new|20\d{2})[^)]*\)/gi,
      ' '
    )
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(
      /\b(official\s*(music\s*)?(video|audio)|full\s*(hd\s*)?song|lyrical\s*video|music\s*video|hd\s*video|4k\s*video|feat\.?|ft\.?)\b/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForDedup(value: string): string {
  return (value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Produces all canonical deduplication keys for a track:
 * - Track ID (`id:...`)
 * - Clean YouTube video ID (`yt:...`)
 * - Normalized `title + artist` (`ta:...`), plus artist-stripped title variant
 */
export function getTrackDedupKeys(track: Track): string[] {
  const keys: string[] = [];

  if (track.id && track.id.trim()) {
    keys.push(`id:${track.id.trim().toLowerCase()}`);
  }

  const cleanYt = extractCleanYouTubeId(track.youtubeId);
  if (cleanYt) {
    keys.push(`yt:${cleanYt.toLowerCase()}`);
  }

  const normTitle = normalizeForDedup(stripTitleNoise(track.title));
  const normArtist = normalizeForDedup(
    (track.artist || '').replace(/\b(official|music|records|vevo)\b/gi, ' ')
  );

  if (normTitle) {
    keys.push(`ta:${normTitle}::${normArtist}`);
    // Handle YouTube titles that embed the artist name (e.g. "Teri Yaad - Aditya Rikhari")
    if (normArtist && normTitle.includes(normArtist)) {
      const strippedTitle = normTitle
        .replace(normArtist, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (strippedTitle.length >= 3) {
        keys.push(`ta:${strippedTitle}::${normArtist}`);
      }
    }
  }

  return keys;
}

export function isTrackUsed(track: Track, usedTrackIds: Set<string>): boolean {
  const keys = getTrackDedupKeys(track);
  for (const key of keys) {
    if (usedTrackIds.has(key)) return true;
  }
  return false;
}

export function markTrackUsed(track: Track, usedTrackIds: Set<string>): void {
  const keys = getTrackDedupKeys(track);
  for (const key of keys) {
    usedTrackIds.add(key);
  }
}

/**
 * Deduplicates a single track array in order by id, youtubeId, and normalized title+artist.
 */
export function deduplicateTrackList(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const result: Track[] = [];
  for (const track of tracks) {
    if (isTrackUsed(track, seen)) continue;
    markTrackUsed(track, seen);
    result.push(track);
  }
  return result;
}
