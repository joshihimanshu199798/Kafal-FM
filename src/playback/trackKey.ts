import { Track } from '../data/tracks';
import { extractCleanYouTubeId } from '../utils/artworkFallback';

/**
 * Computes a single canonical identity key for a track across search results,
 * curated shelves, Spotify imports, playlists, and the active playback queue.
 *
 * Never relies on array indices from filtered lists.
 */
export function getCanonicalTrackKey(track: Track | null | undefined): string {
  if (!track) return '';

  const ytId = extractCleanYouTubeId(track.youtubeId || '');
  if (ytId) {
    return `yt:${ytId}`;
  }

  const rawId = String(track.id || '').trim();
  const rawAudio = String(track.audioUrl || '').trim();

  if (rawAudio.startsWith('blob:')) {
    return `local:${rawId || rawAudio}`;
  }
  if (rawAudio.startsWith('archive://')) {
    const archiveId = rawAudio.replace(/^archive:\/\//i, '').trim();
    return `archive:${archiveId || rawId}`;
  }
  if (rawId.startsWith('audius-')) {
    return `audius:${rawId.slice('audius-'.length)}`;
  }
  if (rawId.startsWith('archive-')) {
    return `archive:${rawId.slice('archive-'.length)}`;
  }
  if (rawId.startsWith('sp-')) {
    return `sp:${rawId.slice('sp-'.length)}`;
  }
  if (rawId) {
    return `id:${rawId}`;
  }

  const titlePart = String(track.title || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  const artistPart = String(track.artist || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');
  return `meta:${artistPart}:${titlePart}`;
}

/**
 * Finds the index of a track in a queue using canonical `trackKey`,
 * falling back to strict `track.id` equality if needed.
 */
export function findTrackIndexByKey(
  queue: readonly Track[],
  trackKey: string,
  fallbackId?: string
): number {
  if (!queue.length) return -1;
  if (trackKey) {
    const byKey = queue.findIndex((t) => getCanonicalTrackKey(t) === trackKey);
    if (byKey >= 0) return byKey;
  }
  if (fallbackId) {
    return queue.findIndex((t) => t.id === fallbackId);
  }
  return -1;
}

/**
 * Deduplicates a queue by canonical `trackKey` while preserving order.
 */
export function dedupeQueueByTrackKey(queue: readonly Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const track of queue) {
    if (!track) continue;
    const key = getCanonicalTrackKey(track);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(track);
  }
  return out;
}
