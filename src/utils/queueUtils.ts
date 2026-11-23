import { Track } from '../data/tracks';
import { isPodcastTrack } from './podcastProgress';

const COMPILATION_OR_MASHUP_RE =
  /\b(mashup|jukebox|top\s*\d+|non[\s-]?stop|best\s+of\s+(20\d{2}|all\s+time|\d+)|full\s+album|mega\s*mix|medley|audio\s+jukebox|video\s+jukebox|back\s*to\s*back|lofi\s*mix|all\s+songs\s+of|playlist\s*\d*|1\s*hour|30\s*min(utes)?\s+of|superhit\s+songs\s+collection|evergreen\s+hits\s+collection)\b/i;

export function normalizeQueueTrackKey(title: string, artist: string): string {
  const cleanTitle = (title || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanArtist = (artist || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${cleanTitle}::${cleanArtist}`;
}

export function isCompilationOrMashupTitle(title?: string): boolean {
  if (!title) return false;
  return COMPILATION_OR_MASHUP_RE.test(title);
}

/**
 * Returns true if the track is a clean single track (not a mashup, jukebox,
 * "Top 10" compilation, or raw overly-long YouTube mix). Podcasts are always allowed.
 */
export function isCleanSingleTrack(track?: Track | null): track is Track {
  if (!track || !track.id || !track.title) return false;
  if (isPodcastTrack(track)) return true;
  if (isCompilationOrMashupTitle(track.title)) return false;
  // Filter out 12+ minute raw YouTube mixes/jukeboxes unless it's a podcast
  if (
    track.isInternetDiscovered &&
    typeof track.durationSeconds === 'number' &&
    track.durationSeconds > 720
  ) {
    return false;
  }
  return true;
}

/**
 * Builds a clean, deduplicated, single-track-only queue preserving exact source list order.
 * Guarantees `activeTrack` (if provided) is present in the returned queue.
 */
export function sanitizeSingleTrackQueue(
  tracks: Track[],
  activeTrack?: Track | null
): Track[] {
  const result: Track[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();

  const tryPush = (t: Track, allowBypassFilter = false) => {
    if (!t || !t.id) return;
    if (!allowBypassFilter && !isCleanSingleTrack(t)) return;
    if (seenIds.has(t.id)) return;
    const key = normalizeQueueTrackKey(t.title, t.artist);
    if (key && seenKeys.has(key)) return;
    seenIds.add(t.id);
    if (key) seenKeys.add(key);
    result.push(t);
  };

  for (const t of tracks) {
    const isTarget = Boolean(activeTrack && t.id === activeTrack.id);
    tryPush(t, isTarget);
  }

  if (activeTrack && !seenIds.has(activeTrack.id)) {
    result.unshift(activeTrack);
  }

  return result;
}

/**
 * Returns the exact upcoming tracks after `currentTrack` in playback order
 * (wrapping around to tracks earlier in the list so continuous playback never stalls).
 * Index 0 of the returned array is GUARANTEED to be the next track played on skip or track end.
 */
export function getUpNextTracks(
  queue: Track[],
  currentTrackId: string
): Track[] {
  const cleanQueue = sanitizeSingleTrackQueue(queue);
  if (cleanQueue.length <= 1) return [];
  const idx = cleanQueue.findIndex((t) => t.id === currentTrackId);
  if (idx === -1) {
    return cleanQueue.filter((t) => t.id !== currentTrackId);
  }
  return [...cleanQueue.slice(idx + 1), ...cleanQueue.slice(0, idx)].filter(
    (t) => t.id !== currentTrackId
  );
}
