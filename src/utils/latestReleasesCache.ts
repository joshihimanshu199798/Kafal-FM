import { LanguageId, Track } from '../data/tracks';
import {
  isTrustedOfficialTrack,
  isValidTrackForLanguages,
  normalizeLanguageId,
} from '../data/multiLanguageCatalog';
import {
  hasCleanTrackIdentity,
  sanitizeTrackMetadata,
} from './trackMetadataParser';

export const LATEST_RELEASES_CACHE_KEY = 'kafal_catalog_v8_latest_releases';
export const LATEST_RELEASES_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface LatestReleasesCacheEntry {
  languagesKey: string;
  languages: LanguageId[];
  fetchedAt: number;
  expiresAt: number;
  tracks: Track[];
}

interface LatestReleasesCacheMap {
  [languagesKey: string]: LatestReleasesCacheEntry;
}

export function getLanguagesCacheKey(
  selectedLanguages: LanguageId[],
  selectedArtists: string[] = []
): string {
  const normalizedLangs = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  ).sort();
  const normalizedArtists = Array.from(
    new Set(
      (selectedArtists || [])
        .map((id) => id.trim().toLowerCase())
        .filter(Boolean)
    )
  )
    .sort()
    .slice(0, 10);
  const langPart = normalizedLangs.length > 0 ? normalizedLangs.join(',') : 'universal';
  return normalizedArtists.length > 0
    ? `${langPart}::${normalizedArtists.join(',')}`
    : langPart;
}

function readCacheMap(): LatestReleasesCacheMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LATEST_RELEASES_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as LatestReleasesCacheMap;
    }
  } catch {
    // ignore malformed storage
  }
  return {};
}

function writeCacheMap(map: LatestReleasesCacheMap): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map).sort(
      (a, b) => (b[1]?.fetchedAt || 0) - (a[1]?.fetchedAt || 0)
    );
    const trimmed = Object.fromEntries(entries.slice(0, 6));
    localStorage.setItem(LATEST_RELEASES_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore quota errors
  }
}

export function readLatestReleasesCache(
  selectedLanguages: LanguageId[],
  selectedArtists: string[] = []
): LatestReleasesCacheEntry | null {
  const key = getLanguagesCacheKey(selectedLanguages, selectedArtists);
  const map = readCacheMap();
  const entry = map[key];
  if (!entry || !Array.isArray(entry.tracks)) return null;
  const validTracks = entry.tracks
    .map((t) => sanitizeTrackMetadata(t))
    .filter(
      (t) =>
        hasCleanTrackIdentity(t) &&
        isValidTrackForLanguages(t, selectedLanguages) &&
        isTrustedOfficialTrack(t, selectedArtists)
    );
  if (validTracks.length === 0) return null;
  return {
    ...entry,
    tracks: validTracks,
  };
}

export function isLatestReleasesCacheFresh(
  entry: LatestReleasesCacheEntry | null,
  now = Date.now()
): boolean {
  if (!entry || typeof entry.fetchedAt !== 'number') return false;
  return now - entry.fetchedAt < LATEST_RELEASES_TTL_MS && entry.tracks.length > 0;
}

export function writeLatestReleasesCache(
  selectedLanguages: LanguageId[],
  tracks: Track[],
  selectedArtists: string[] = []
): LatestReleasesCacheEntry {
  const now = Date.now();
  const normalizedLangs = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  );
  const validTracks = (tracks || [])
    .map((t) => sanitizeTrackMetadata(t))
    .filter(
      (t) =>
        hasCleanTrackIdentity(t) &&
        isValidTrackForLanguages(t, normalizedLangs) &&
        isTrustedOfficialTrack(t, selectedArtists)
    );
  const key = getLanguagesCacheKey(normalizedLangs, selectedArtists);
  const entry: LatestReleasesCacheEntry = {
    languagesKey: key,
    languages: normalizedLangs,
    fetchedAt: now,
    expiresAt: now + LATEST_RELEASES_TTL_MS,
    tracks: validTracks.slice(0, 36),
  };
  const map = readCacheMap();
  map[key] = entry;
  writeCacheMap(map);
  return entry;
}

export function clearLatestReleasesCache(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(LATEST_RELEASES_CACHE_KEY);
    localStorage.removeItem('kafal_latest_releases_cache_v6');
    localStorage.removeItem('kafal_latest_releases_cache_v5');
    localStorage.removeItem('kafal_latest_releases_cache_v4');
    localStorage.removeItem('kafal_latest_releases_cache_v3');
    localStorage.removeItem('kafal_latest_releases_cache_v2');
    localStorage.removeItem('kafal_latest_releases_cache_v1');
  } catch {
    // ignore
  }
}
