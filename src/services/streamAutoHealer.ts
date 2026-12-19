import { Track } from '../data/tracks';
import {
  ResolvedAudioStreamResult,
  invalidateCachedResolvedStream,
  resolveTrackAudioStream,
} from './audioResolver';
import { parseTrackEntities } from '../utils/trackMetadataParser';

export interface HealedAudioStreamResult extends ResolvedAudioStreamResult {
  healed: boolean;
  attemptCount: number;
  healedFromQuery?: string;
  triedQueries: string[];
}

export interface AutoHealOptions {
  preferredQuality?: '96kbps' | '192kbps' | '320kbps';
  skipCache?: boolean;
  forceQueryTitle?: string;
  maxAlternates?: number;
  excludeUrls?: string[];
}

// Session blacklist of stream URLs that failed to load/play for a given track ID
const failedUrlsByTrackId = new Map<string, Set<string>>();

export function markStreamUrlFailed(trackId: string, url?: string | null): void {
  if (!trackId || !url) return;
  const trimmed = url.trim();
  if (!trimmed) return;
  let set = failedUrlsByTrackId.get(trackId);
  if (!set) {
    set = new Set<string>();
    failedUrlsByTrackId.set(trackId, set);
  }
  set.add(trimmed);
}

export function getFailedStreamUrls(trackId: string): string[] {
  const set = failedUrlsByTrackId.get(trackId);
  return set ? Array.from(set) : [];
}

export function clearFailedStreamUrls(trackId: string): void {
  failedUrlsByTrackId.delete(trackId);
}

function cleanStudioTitleVariant(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/\((?:feat|ft|with|from|remaster|live|acoustic|unplugged|radio edit|version|remix)[^)]*\)/gi, ' ')
    .replace(/\[(?:feat|ft|live|acoustic|remastered|official|audio|video|lyrics)[^\]]*\]/gi, ' ')
    .replace(/\s*[-|•]\s*(?:from\s+["']?.*|remastered.*|live.*|acoustic.*|unplugged.*|radio edit.*|remix.*)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCoreTitleBeforePunctuation(rawTitle: string): string {
  const stripped = cleanStudioTitleVariant(rawTitle);
  const split = stripped.split(/\s*[-:|/]\s*/)[0]?.trim() || stripped;
  return split.length >= 2 ? split : stripped;
}

/**
 * Builds up to `maxAlternates` alternate studio search queries for dead-link auto-healing.
 */
export function buildAlternateStudioQueries(
  track: Track,
  forceQueryTitle?: string,
  maxAlternates = 2
): string[] {
  const parsed = parseTrackEntities(track);
  const rawTitle = forceQueryTitle || parsed.cleanTitle || track.title || '';
  const cleanTitle = cleanStudioTitleVariant(rawTitle);
  const coreTitle = extractCoreTitleBeforePunctuation(rawTitle);
  const primaryArtist = (parsed.primaryArtist || track.artist || '')
    .split(/[,&/]|\b(?:feat|ft|with)\b/i)[0]
    ?.trim() || '';

  const candidates = [
    [cleanTitle, primaryArtist].filter(Boolean).join(' ').trim(),
    [coreTitle, primaryArtist].filter(Boolean).join(' ').trim(),
    cleanTitle !== coreTitle ? cleanTitle : '',
    primaryArtist ? `${coreTitle} audio` : coreTitle,
  ];

  const baseKey = `${rawTitle} ${parsed.primaryArtist}`.toLowerCase().trim();
  const unique: string[] = [];
  const seen = new Set<string>([baseKey]);

  for (const cand of candidates) {
    const norm = cand.replace(/\s+/g, ' ').trim();
    const key = norm.toLowerCase();
    if (!norm || seen.has(key)) continue;
    seen.add(key);
    unique.push(norm);
    if (unique.length >= Math.max(1, maxAlternates)) break;
  }

  return unique;
}

function isUrlExcluded(
  url: string | undefined,
  excludedSet: Set<string>
): boolean {
  if (!url) return true;
  return excludedSet.has(url.trim());
}

/**
 * Resolves a playable stream and automatically attempts up to `maxAlternates` (default: 2)
 * alternate studio matches if the primary stream is missing or blacklisted.
 * Never mutates queue position, favorites, or play counts.
 */
export async function resolveWithAutoHeal(
  track: Track,
  options: AutoHealOptions = {}
): Promise<HealedAudioStreamResult | null> {
  if (!track) return null;

  const preferredQuality = options.preferredQuality || '320kbps';
  const maxAlternates = Math.max(1, Math.min(3, options.maxAlternates ?? 2));
  const excludedSet = new Set<string>([
    ...getFailedStreamUrls(track.id),
    ...(options.excludeUrls || []).map((u) => u.trim()).filter(Boolean),
  ]);
  const triedQueries: string[] = [];

  try {
    const primary = await resolveTrackAudioStream(track, {
      preferredQuality,
      skipCache: options.skipCache,
      forceQueryTitle: options.forceQueryTitle,
    });

    if (primary?.streamUrl && !isUrlExcluded(primary.streamUrl, excludedSet)) {
      return {
        ...primary,
        healed: false,
        attemptCount: 1,
        triedQueries,
      };
    }

    if (primary?.streamUrl) {
      excludedSet.add(primary.streamUrl.trim());
    }
  } catch {
    // Fall through to alternate studio matches
  }

  // Primary failed or returned an excluded broken URL -> invalidate stale cache and query alternates
  invalidateCachedResolvedStream(track);

  const alternateQueries = buildAlternateStudioQueries(
    track,
    options.forceQueryTitle,
    maxAlternates
  );

  let attempts = 1;
  for (const query of alternateQueries) {
    attempts += 1;
    triedQueries.push(query);
    try {
      const alt = await resolveTrackAudioStream(track, {
        preferredQuality,
        skipCache: true,
        forceQueryTitle: query,
      });
      if (alt?.streamUrl && !isUrlExcluded(alt.streamUrl, excludedSet)) {
        return {
          ...alt,
          healed: true,
          attemptCount: attempts,
          healedFromQuery: query,
          triedQueries,
        };
      }
      if (alt?.streamUrl) {
        excludedSet.add(alt.streamUrl.trim());
      }
    } catch {
      // Continue trying next alternate studio match
    }
  }

  return null;
}

/**
 * Silently heals a broken/stalled stream URL by blacklisting the failing URL,
 * clearing cached entry, and resolving up to 2 alternate studio matches.
 */
export async function healBrokenTrackStream(
  track: Track,
  failedUrl?: string | null,
  options: Omit<AutoHealOptions, 'skipCache'> = {}
): Promise<HealedAudioStreamResult | null> {
  if (!track) return null;
  if (failedUrl) {
    markStreamUrlFailed(track.id, failedUrl);
  }
  invalidateCachedResolvedStream(track);

  // Strip hardcoded dead audioUrl on cloned lookup so resolver fetches fresh studio matches
  const probeTrack: Track =
    track.audioUrl && failedUrl && track.audioUrl.trim() === failedUrl.trim()
      ? { ...track, audioUrl: undefined }
      : track;

  return resolveWithAutoHeal(probeTrack, {
    ...options,
    skipCache: true,
    excludeUrls: [
      ...(options.excludeUrls || []),
      ...(failedUrl ? [failedUrl] : []),
    ],
  });
}
