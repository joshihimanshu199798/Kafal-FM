/**
 * Kafal FM — Modular Streaming Provider Adapter Registry
 *
 * Strictly separates metadata descriptors from authorized playable stream sources.
 * Never scrapes websites, never bypasses DRM, and never treats arbitrary URLs as trusted.
 */

import type {
  AuthorizedWatchProvider,
  MovieCatalogItem,
  MovieProviderSource,
} from '../types/movie';

export interface ProviderAdapterInfo {
  id: string;
  name: string;
  kind: 'metadata' | 'official-external' | 'authorized-direct' | 'user-local';
  supportsInAppPlayback: boolean;
  supportsDirectOfflineDownload: boolean;
  authRequired: boolean;
  description: string;
}

export const REGISTERED_PROVIDER_ADAPTERS: ProviderAdapterInfo[] = [
  {
    id: 'official-watch-providers',
    name: 'Official Streaming Providers',
    kind: 'official-external',
    supportsInAppPlayback: false,
    supportsDirectOfflineDownload: false,
    authRequired: true,
    description: 'Opens licensed provider apps/pages (subscription, free-with-ads, rent, or buy). Offline downloads happen inside the official provider app.',
  },
  {
    id: 'user-local',
    name: 'User-Owned Local Media',
    kind: 'user-local',
    supportsInAppPlayback: true,
    supportsDirectOfflineDownload: true,
    authRequired: false,
    description: 'Local video files owned by the user inside My Videos.',
  },
];

export function hasAuthorizedInAppStream(movie: MovieCatalogItem): boolean {
  return movie.providers.some(
    (p) => p.streamingAvailable && p.streams.length > 0 && p.availabilityStatus === 'available'
  );
}

export function getAuthorizedPlayableSources(movie: MovieCatalogItem): MovieProviderSource[] {
  return movie.providers.filter(
    (p) => p.streamingAvailable && p.streams.length > 0 && p.availabilityStatus === 'available'
  );
}

export function groupWatchProviders(
  providers?: AuthorizedWatchProvider[]
): Record<'flatrate' | 'free' | 'ads' | 'rent' | 'buy', AuthorizedWatchProvider[]> {
  const groups: Record<'flatrate' | 'free' | 'ads' | 'rent' | 'buy', AuthorizedWatchProvider[]> = {
    flatrate: [],
    free: [],
    ads: [],
    rent: [],
    buy: [],
  };
  for (const p of providers || []) {
    groups[p.availabilityType]?.push(p);
  }
  return groups;
}

export function isSafeHttpsUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
