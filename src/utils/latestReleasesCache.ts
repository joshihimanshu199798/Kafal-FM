import { LanguageId, Track } from '../data/tracks';
import { normalizeLanguageId } from '../data/multiLanguageCatalog';

export const LATEST_RELEASES_CACHE_KEY = 'kafal_latest_releases_cache_v2';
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

export function getLanguagesCacheKey(selectedLanguages: LanguageId[]): string {
  const normalized = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  ).sort();
  return normalized.length > 0 ? normalized.join(',') : 'universal';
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
    // Keep at most 6 language-mix buckets to stay lightweight in localStorage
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
  selectedLanguages: LanguageId[]
): LatestReleasesCacheEntry | null {
  const key = getLanguagesCacheKey(selectedLanguages);
  const map = readCacheMap();
  const entry = map[key];
  if (!entry || !Array.isArray(entry.tracks)) return null;
  return entry;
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
  tracks: Track[]
): LatestReleasesCacheEntry {
  const now = Date.now();
  const normalizedLangs = Array.from(
    new Set(
      (selectedLanguages || [])
        .map((id) => normalizeLanguageId(id))
        .filter(Boolean)
    )
  );
  const key = getLanguagesCacheKey(normalizedLangs);
  const entry: LatestReleasesCacheEntry = {
    languagesKey: key,
    languages: normalizedLangs,
    fetchedAt: now,
    expiresAt: now + LATEST_RELEASES_TTL_MS,
    tracks: tracks.slice(0, 36),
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
  } catch {
    // ignore
  }
}
