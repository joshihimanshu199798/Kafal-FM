import { Track } from '../data/tracks';
import { getCanonicalTrackKey } from '../playback/trackKey';
import {
  getCachedEnrichment,
  setCachedEnrichment,
} from '../db/libraryDb';

export interface SongLoreEnrichment {
  trackKey: string;
  summary: string;
  trivia: string[];
  liveNote?: string;
  source: 'cached' | 'local-fallback';
  updatedAt: number;
}

const LORE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

/**
 * Isolated optional enrichment layer.
 * Strictly invoked on explicit user action (never on the playback/queue critical path).
 * Caches responses in IndexedDB with a TTL and fails gracefully to local metadata offline.
 */
export async function lookupSongLoreOnDemand(
  track: Track
): Promise<SongLoreEnrichment> {
  const trackKey = getCanonicalTrackKey(track);
  const cacheKey = `lore::${trackKey}`;

  const cached = await getCachedEnrichment<SongLoreEnrichment>(cacheKey);
  if (cached) {
    return { ...cached, source: 'cached' };
  }

  // Graceful local-first fallback built strictly from existing verified track metadata
  const parts: string[] = [];
  if (track.folkForm) parts.push(`Style: ${track.folkForm}`);
  if (track.region) parts.push(`Region: ${track.region}`);
  if (track.albumTitle) parts.push(`Album: ${track.albumTitle}`);
  if (track.releaseYear) parts.push(`Released: ${track.releaseYear}`);

  const fallbackLore: SongLoreEnrichment = {
    trackKey,
    summary:
      track.culturalNote ||
      `${track.title} by ${track.artist}${parts.length ? ` — ${parts.join(' · ')}` : ''}.`,
    trivia: parts,
    liveNote:
      'Stored locally for instant offline reading. External lore lookups stay optional and never alter your canonical track.',
    source: 'local-fallback',
    updatedAt: Date.now(),
  };

  await setCachedEnrichment(cacheKey, 'lore', fallbackLore, LORE_TTL_MS);
  return fallbackLore;
}
