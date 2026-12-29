import { Track } from '../data/tracks';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { parseTrackEntities } from '../utils/trackMetadataParser';

/**
 * Computes a single canonical identity key for a track across search results,
 * curated shelves, Spotify imports, playlists, and the active playback queue.
 *
 * Never relies on array indices from filtered or sorted lists.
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
  if (rawAudio.startsWith('audius://')) {
    const audiusId = rawAudio.replace(/^audius:\/\//i, '').trim();
    return `audius:${audiusId || rawId}`;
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
  if (!titlePart && !artistPart) return '';
  return `meta:${artistPart}:${titlePart}`;
}

/**
 * Finds the index of a track in a queue using canonical `trackKey`,
 * falling back to strict `track.id` equality only when the canonical keys match.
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

function normalizeMatchText(raw: string | undefined): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a track queue by rejecting items missing a valid title/identity
 * and re-keying or deduplicating colliding IDs so no two distinct tracks share
 * the same canonical key or raw `id`.
 */
export function normalizeQueueWithCanonicalKeys(
  queue: readonly Track[]
): Track[] {
  const seenKeys = new Set<string>();
  const seenRawIds = new Set<string>();
  const out: Track[] = [];

  for (let i = 0; i < queue.length; i += 1) {
    const track = queue[i];
    if (!track) continue;
    const cleanTitle = String(track.title || '').trim();
    if (!cleanTitle) continue;

    let candidate = track;
    let key = getCanonicalTrackKey(candidate);
    if (!key) continue;

    // Exact canonical duplicate (same ytId / audio URI / artist+title key) -> skip
    if (seenKeys.has(key)) {
      const existingIdx = out.findIndex((t) => getCanonicalTrackKey(t) === key);
      const existing = existingIdx >= 0 ? out[existingIdx] : null;
      const sameSongTitle =
        existing &&
        normalizeMatchText(existing.title) === normalizeMatchText(track.title);
      if (sameSongTitle) {
        continue;
      }
      // Colliding raw id across two genuinely different songs -> deterministically re-key
      const disambiguatedId = `${track.id || 'track'}__${normalizeMatchText(cleanTitle).replace(/\s+/g, '-') || i}_${i}`;
      candidate = { ...track, id: disambiguatedId, youtubeId: track.youtubeId };
      key = `rekey:${disambiguatedId}`;
      if (seenKeys.has(key)) continue;
    } else if (candidate.id && seenRawIds.has(candidate.id)) {
      const rekeyedId = `${candidate.id}__${key.replace(/[^a-z0-9_-]/gi, '_')}`;
      candidate = { ...candidate, id: rekeyedId };
    }

    seenKeys.add(key);
    if (candidate.id) seenRawIds.add(candidate.id);
    out.push(candidate);
  }

  return out;
}

/**
 * Verifies that a resolved stream's returned metadata strictly matches the
 * requested track before playback is allowed to start. Prevents silent wrong-song swaps.
 */
export function verifyResolvedMatchesTrack(
  requested: Track,
  resolved: {
    trackKey?: string;
    title?: string;
    artist?: string;
    source?: string;
  }
): boolean {
  const reqKey = getCanonicalTrackKey(requested);
  if (resolved.trackKey && reqKey && resolved.trackKey !== reqKey) {
    return false;
  }
  // Direct/offline/local/archive streams are already keyed to the exact track object
  if (
    resolved.source === 'offline' ||
    resolved.source === 'direct' ||
    resolved.source === 'archive' ||
    resolved.source === 'preview'
  ) {
    return true;
  }
  if (!resolved.title) return true;

  const parsedReq = parseTrackEntities(requested);
  const reqTitle = normalizeMatchText(parsedReq.cleanTitle || requested.title);
  const resTitle = normalizeMatchText(resolved.title);
  if (!reqTitle || !resTitle) return true;

  if (reqTitle === resTitle) return true;
  if (reqTitle.length >= 4 && resTitle.includes(reqTitle)) return true;
  if (resTitle.length >= 4 && reqTitle.includes(resTitle)) return true;

  // Token overlap safeguard: require at least 60% of requested title tokens
  const reqTokens = reqTitle.split(' ').filter((w) => w.length >= 2);
  if (reqTokens.length === 0) return false;
  const resTokenSet = new Set(resTitle.split(' ').filter((w) => w.length >= 2));
  let matched = 0;
  for (const token of reqTokens) {
    if (resTokenSet.has(token)) matched += 1;
  }
  return matched / reqTokens.length >= 0.6;
}
