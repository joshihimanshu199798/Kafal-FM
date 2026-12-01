import { LanguageId, Track } from '../data/tracks';
import {
  filterTracksBySelectedLanguagesStrict,
  getTrackLanguageId,
  isPahadiTrack,
  normalizeLanguageId,
  trackMatchesLanguageId,
  trackMatchesSelectedLanguages,
} from '../data/multiLanguageCatalog';
import { isPodcastTrack } from './podcastProgress';

const COMPILATION_OR_MASHUP_RE =
  /\b(mashup|juke\s*box|video\s+jukebox|audio\s+jukebox|non[\s-]?stop|back[\s-]?to[\s-]?back|full\s+album|playlist\s*\d*|top\s*\d+|trending\s+songs?(?:\s*20\d{2})?|latest\s+romantic\s+songs?|best\s+of\s+(?:20\d{2}|all\s+time|\d+)|mega\s*mix|medley|lofi\s*mix|all\s+songs\s+of|1\s*hour|30\s*min(?:utes)?\s+of|superhit\s+songs?\s+collection|evergreen\s+hits?\s+collection|audio\s+collection)\b|(?:video\s+jukebox|latest\s+romantic\s+songs|trending\s+songs)\s*(?:feat|pl|\.{2,}|…)/i;

const MAX_SINGLE_TRACK_DURATION_SECONDS = 480; // 8 minutes

const PAHADI_SUB_LANGUAGE_IDS = new Set([
  'garhwali',
  'kumaoni',
  'jaunsari',
  'himachali',
]);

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

export function isCompilationOrMashupTrack(track?: Track | null): boolean {
  if (!track) return false;
  const fields = [
    track.title,
    track.artist,
    track.albumTitle,
    track.credits?.leadSingers,
    track.credits?.label,
  ];
  return fields.some((field) => Boolean(field && COMPILATION_OR_MASHUP_RE.test(field)));
}

/**
 * Returns true if the track is a clean single track (not a jukebox, nonstop,
 * mashup, playlist, "Top 10/20/50" compilation, or >8 min video). Podcasts are always allowed.
 */
export function isCleanSingleTrack(track?: Track | null): track is Track {
  if (!track || !track.id || !track.title) return false;
  if (isPodcastTrack(track)) return true;
  if (isCompilationOrMashupTrack(track)) return false;
  // Strictly block any track exceeding 8 minutes (480s) unless it is a podcast
  if (
    typeof track.durationSeconds === 'number' &&
    track.durationSeconds > MAX_SINGLE_TRACK_DURATION_SECONDS
  ) {
    return false;
  }
  // Filter out micro YouTube Shorts (< 35s) when auto-discovered
  if (
    track.isInternetDiscovered &&
    typeof track.durationSeconds === 'number' &&
    track.durationSeconds > 0 &&
    track.durationSeconds < 35
  ) {
    return false;
  }
  return true;
}

export function filterCleanSingleTracks(tracks: Track[]): Track[] {
  return tracks.filter((t) => isCleanSingleTrack(t));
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
 * Determines whether a candidate track belongs to the same active language context
 * as the seed track (or the user's selected language preferences if the seed track
 * has an unmapped language). Prevents English or unrelated tracks from leaking into
 * a specific-language queue (such as Hindi).
 */
export function matchesTrackLanguageContext(
  candidate: Track,
  seedTrack: Track,
  selectedLanguages: LanguageId[] = []
): boolean {
  if (!candidate || !candidate.id) return false;
  if (candidate.id === seedTrack.id) return true;

  const seedLangId = normalizeLanguageId(getTrackLanguageId(seedTrack));
  const normalizedSelected = selectedLanguages
    .map((id) => normalizeLanguageId(id))
    .filter((id) => Boolean(id) && id !== 'all');

  if (seedLangId && seedLangId !== 'unmapped' && seedLangId !== 'all') {
    if (isPahadiTrack(seedTrack)) {
      const selectedPahadiAll = normalizedSelected.includes('pahadi');
      const selectedPahadiDialects = normalizedSelected.filter((id) =>
        PAHADI_SUB_LANGUAGE_IDS.has(id)
      );
      if (!selectedPahadiAll && selectedPahadiDialects.length > 0) {
        return (
          trackMatchesSelectedLanguages(candidate, selectedPahadiDialects) ||
          trackMatchesLanguageId(candidate, seedLangId)
        );
      }
      return isPahadiTrack(candidate);
    }

    // Strict same-language match for non-Pahadi languages (e.g. Hindi -> Hindi only)
    return trackMatchesLanguageId(candidate, seedLangId);
  }

  // Fallback for unmapped/unknown tracks: honor user's selected languages only
  if (normalizedSelected.length > 0) {
    return trackMatchesSelectedLanguages(candidate, normalizedSelected);
  }

  return false;
}

export interface BuildLanguageScopedQueueOptions {
  track: Track;
  sourceQueue?: Track[];
  catalogPool: Track[];
  selectedLanguages?: LanguageId[];
  minTargetLength?: number;
  scopeMode?: 'track-language' | 'selected-languages';
}

/**
 * Constructs a strictly language-scoped `activeQueue` around `track`.
 * - In `'selected-languages'` mode (used by Explore shelf "Play Mix" / "Play All"),
 *   queues ONLY the strictly `selectedLanguages`-filtered tracks from `sourceQueue`
 *   with zero outside-language padding.
 * - In `'track-language'` mode, locks strictly to the track's language (and also
 *   enforces `selectedLanguages` whenever the track belongs to `selectedLanguages`).
 * - Never falls back to an unfiltered all-language catalog.
 */
export function buildLanguageScopedQueue({
  track,
  sourceQueue = [],
  catalogPool,
  selectedLanguages = [],
  minTargetLength = 6,
  scopeMode = 'track-language',
}: BuildLanguageScopedQueueOptions): Track[] {
  if (scopeMode === 'selected-languages') {
    const strictShelfTracks = filterCleanSingleTracks(
      filterTracksBySelectedLanguagesStrict(sourceQueue, selectedLanguages)
    );
    const seedInShelf = strictShelfTracks.some((t) => t.id === track.id);
    const ordered = seedInShelf
      ? sanitizeSingleTrackQueue(strictShelfTracks, track)
      : sanitizeSingleTrackQueue([track, ...strictShelfTracks], track);
    return ordered.length > 0 ? ordered : [track];
  }

  const seedMatchesSelected =
    selectedLanguages.length > 0 &&
    trackMatchesSelectedLanguages(track, selectedLanguages);

  const matchesContext = (candidate: Track) => {
    if (!isCleanSingleTrack(candidate)) return false;
    if (
      seedMatchesSelected &&
      candidate.id !== track.id &&
      !trackMatchesSelectedLanguages(candidate, selectedLanguages)
    ) {
      return false;
    }
    return matchesTrackLanguageContext(candidate, track, selectedLanguages);
  };

  const scopedSource = sourceQueue.filter(matchesContext);
  const trackAlreadyInScopedSource = scopedSource.some((t) => t.id === track.id);

  let queue = trackAlreadyInScopedSource
    ? sanitizeSingleTrackQueue(scopedSource, track)
    : sanitizeSingleTrackQueue([track, ...scopedSource], track);

  if (queue.length < minTargetLength && catalogPool.length > 0) {
    const matchingCatalog = catalogPool.filter(matchesContext);
    if (matchingCatalog.length > 0) {
      queue = sanitizeSingleTrackQueue([...queue, ...matchingCatalog], track);
    }
  }

  return queue.length > 0 ? queue : [track];
}

/**
 * Returns the exact upcoming tracks after `currentIndex` in `activeQueue`
 * (`activeQueue.slice(currentIndex + 1)`), keeping `Up Next` and `Next`
 * driven by the exact same state.
 */
export function getUpcomingTracksFromIndex(
  activeQueue: Track[],
  currentIndex: number
): Track[] {
  if (activeQueue.length === 0) return [];
  if (currentIndex < 0 || currentIndex >= activeQueue.length) {
    return activeQueue;
  }
  return activeQueue.slice(currentIndex + 1);
}

/**
 * Returns a deterministic pre-shuffled copy of `tracks` using Fisher-Yates shuffle,
 * keeping `activeTrack` pinned at index 0 when provided so `Up Next`
 * (`activeQueue.slice(currentIndex + 1)`), `Next`, and `Previous` all stay
 * strictly aligned to the exact same queue order.
 */
export function createDeterministicShuffledQueue(
  tracks: Track[],
  activeTrack?: Track | null
): Track[] {
  const clean = sanitizeSingleTrackQueue(tracks, activeTrack);
  if (clean.length <= 1) return clean;

  const rest = activeTrack
    ? clean.filter((t) => t.id !== activeTrack.id)
    : [...clean];

  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = rest[i];
    rest[i] = rest[j];
    rest[j] = tmp;
  }

  return activeTrack ? [activeTrack, ...rest] : rest;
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
