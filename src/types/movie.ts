/**
 * Kafal FM — Movies & Series Types
 * Strict metadata/provider separation:
 * - Playback/download sources require explicit verified authorization or user-owned local files.
 */

export type MovieSourceId =
  | 'authorized-direct'
  | 'user-local';

export type MovieMediaType = 'movie' | 'tv';

export type MovieLicenseType =
  | 'public-domain'
  | 'cc0'
  | 'creative-commons'
  | 'open-licensed'
  | 'official-free-stream'
  | 'licensed-provider'
  | 'user-owned'
  | 'unknown';

export type MovieCategoryId =
  | 'trending'
  | 'latest'
  | 'popular'
  | 'bollywood'
  | 'hollywood'
  | 'south-indian'
  | 'hindi-dubbed'
  | 'tamil'
  | 'telugu'
  | 'malayalam'
  | 'kannada'
  | 'punjabi'
  | 'korean'
  | 'international'
  | 'tv-series'
  | 'latest-web-series'
  | 'action'
  | 'thriller'
  | 'comedy'
  | 'romance'
  | 'horror'
  | 'sci-fi';

export interface MovieCategorySpec {
  id: MovieCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  mediaType?: MovieMediaType;
}

export const MOVIE_CATEGORIES: MovieCategorySpec[] = [
  { id: 'trending', label: 'Trending Movies', shortLabel: 'Trending', description: 'Top trending movies this week.' },
  { id: 'latest', label: 'Latest Releases', shortLabel: 'Latest', description: 'Recently released movies in theaters and digital.' },
  { id: 'popular', label: 'Popular Movies', shortLabel: 'Popular', description: 'Most popular movies right now.' },
  { id: 'bollywood', label: 'Bollywood', shortLabel: 'Bollywood', description: 'Hindi feature films from Indian cinema.' },
  { id: 'hollywood', label: 'Hollywood', shortLabel: 'Hollywood', description: 'English-language feature films.' },
  { id: 'south-indian', label: 'South Indian Cinema', shortLabel: 'South Indian', description: 'Tamil, Telugu, Malayalam, and Kannada cinema.' },
  { id: 'hindi-dubbed', label: 'Hindi Dubbed', shortLabel: 'Hindi Dubbed', description: 'Movies with Hindi audio/dub availability.' },
  { id: 'tamil', label: 'Tamil Movies', shortLabel: 'Tamil', description: 'Tamil-language feature films.' },
  { id: 'telugu', label: 'Telugu Movies', shortLabel: 'Telugu', description: 'Telugu-language feature films.' },
  { id: 'malayalam', label: 'Malayalam Movies', shortLabel: 'Malayalam', description: 'Malayalam-language feature films.' },
  { id: 'kannada', label: 'Kannada Movies', shortLabel: 'Kannada', description: 'Kannada-language feature films.' },
  { id: 'punjabi', label: 'Punjabi Movies', shortLabel: 'Punjabi', description: 'Punjabi-language cinema.' },
  { id: 'korean', label: 'Korean Movies', shortLabel: 'Korean', description: 'Korean feature films.' },
  { id: 'international', label: 'International Movies', shortLabel: 'International', description: 'Acclaimed cinema from around the world.' },
  { id: 'tv-series', label: 'TV Series', shortLabel: 'TV Series', description: 'Popular television series.', mediaType: 'tv' },
  { id: 'latest-web-series', label: 'Latest Web Series', shortLabel: 'Web Series', description: 'Recently aired web and streaming series.', mediaType: 'tv' },
  { id: 'action', label: 'Action', shortLabel: 'Action', description: 'Action and adventure movies.' },
  { id: 'thriller', label: 'Thriller', shortLabel: 'Thriller', description: 'Suspense and thriller films.' },
  { id: 'comedy', label: 'Comedy', shortLabel: 'Comedy', description: 'Comedy films.' },
  { id: 'romance', label: 'Romance', shortLabel: 'Romance', description: 'Romantic dramas and love stories.' },
  { id: 'horror', label: 'Horror', shortLabel: 'Horror', description: 'Horror and supernatural cinema.' },
  { id: 'sci-fi', label: 'Science Fiction', shortLabel: 'Sci-Fi', description: 'Science fiction movies.' },
];

export interface MovieSubtitleTrack {
  id: string;
  label: string;
  language: string;
  format: 'vtt' | 'srt';
  url: string;
  proxyUrl?: string;
}

export interface MovieFormatStream {
  id: string;
  label: string;
  quality: string; // "480p", "720p", "1080p", "Original"
  format: string; // "MP4", "WEBM"
  mimeType: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  url: string;
  proxyUrl: string;
  downloadable: boolean;
}

export interface MovieLicenseInfo {
  type: MovieLicenseType;
  label: string;
  licenseUrl?: string;
  verified: boolean;
  downloadAllowed: boolean;
  downloadRestrictionReason?: string;
  attributionRequired: boolean;
  attributionText: string;
  providerRightsText?: string;
}

/** Official external streaming/rental/free-with-ads provider availability */
export interface AuthorizedWatchProvider {
  providerId: number;
  providerName: string;
  logoUrl?: string;
  region: string;
  availabilityType: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';
  availabilityLabel: string;
  officialWatchUrl?: string;
  streamingSupport: 'official-app-or-web';
  offlineDownloadSupport: 'provider-app-only' | 'not-supported';
  authRequired: boolean;
  language?: string;
  subtitlesAvailable?: boolean;
  supportedQuality?: string;
}

/** Direct in-app playable stream source (only populated for verified authorized streams) */
export interface MovieProviderSource {
  providerId: string;
  sourceId: MovieSourceId;
  providerName: string;
  sourceIdentifier: string;
  originalSourceUrl: string;
  streamingAvailable: boolean;
  downloadAvailable: boolean;
  language: string;
  subtitlesAvailable: boolean;
  subtitleTracks: MovieSubtitleTrack[];
  bestQuality: string;
  streams: MovieFormatStream[];
  license: MovieLicenseInfo;
  availabilityStatus: 'available' | 'metadata-only' | 'restricted';
  authRequired?: boolean;
  fileSizeBytes?: number;
}

export interface MovieCastMember {
  id: number;
  name: string;
  character?: string;
  profileUrl?: string;
}

export interface MovieCatalogItem {
  id: string;
  mediaType: MovieMediaType;
  title: string;
  normalizedTitle: string;
  year?: number;
  releaseDate?: string;
  rating?: number; // 0-10 ONLY when verified by an active source
  voteCount?: number;
  ratingSource?: string;
  director?: string;
  cast?: string[];
  castDetails?: MovieCastMember[];
  genres: string[];
  genreIds?: number[];
  categories: MovieCategoryId[];
  language: string;
  languageCode?: string;
  country?: string;
  runtimeSeconds?: number;
  runtimeLabel?: string;
  description: string;
  posterUrl?: string;
  backdropUrl?: string;
  isSeries?: boolean;
  episodeCount?: number;
  seasonCount?: number;
  trailerUrl?: string;
  trailerYouTubeKey?: string;
  qualityBadge?: string; // Only set when verified by a playable source
  primaryLicense: MovieLicenseInfo;
  providers: MovieProviderSource[];
  watchProviders?: AuthorizedWatchProvider[];
  recommendations?: MovieCatalogItem[];
  similarMovies?: MovieCatalogItem[];
  moreFromActor?: MovieCatalogItem[];
  leadActorName?: string;
  popularityScore: number;
  fetchedAt: number;
  detailsHydrated?: boolean;
}

export type MovieSortOption = 'popular' | 'newest' | 'rating' | 'title';

export interface MovieSearchFilters {
  query?: string;
  category?: MovieCategoryId;
  genre?: string;
  genreId?: number;
  language?: string;
  year?: string;
  country?: string;
  director?: string;
  actor?: string;
  kind?: 'movie' | 'tv' | 'all';
  sort?: MovieSortOption;
  page?: number;
}

export interface MovieDownloadTask {
  id: string;
  movieId: string;
  providerId: string;
  streamId: string;
  sourceId: MovieSourceId;
  providerName: string;
  title: string;
  posterUrl?: string;
  year?: number;
  language: string;
  quality: string;
  format: string;
  mimeType: string;
  sourceUrl: string;
  proxyUrl: string;
  originalSourceUrl: string;
  license: MovieLicenseInfo;
  subtitleTracks: MovieSubtitleTrack[];
  status: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed' | 'canceled';
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  progressPercent: number;
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  blobStored?: boolean;
  durationSec?: number;
}

export interface MovieWatchlistEntry {
  movieId: string;
  addedAt: number;
  movie: MovieCatalogItem;
}

export interface MovieQueueEntry {
  movieId: string;
  addedAt: number;
  movie: MovieCatalogItem;
}

export interface MovieWatchHistoryEntry {
  movieId: string;
  title: string;
  posterUrl?: string;
  year?: number;
  language: string;
  completed: boolean;
  watchedAt: number;
  movieSnapshot: MovieCatalogItem;
}

export interface MovieWatchProgressEntry {
  movieId: string;
  providerId?: string;
  streamId?: string;
  title: string;
  posterUrl?: string;
  year?: number;
  language: string;
  positionSec: number;
  durationSec: number;
  percent: number;
  updatedAt: number;
  isOfflinePlayback?: boolean;
  downloadTaskId?: string;
  movieSnapshot?: MovieCatalogItem;
}

export interface MovieUserPreferences {
  personalizationEnabled: boolean;
  preferredLanguages: string[]; // ISO codes e.g. ['hi', 'en', 'pa', 'ta']
  favoriteGenres: string[];
  recentSearches: string[];
}

export interface MovieDiscoverShelf {
  id: string;
  title: string;
  subtitle: string;
  categoryId?: MovieCategoryId;
  mediaType?: MovieMediaType;
  items: MovieCatalogItem[];
}

export interface MovieSourceStatus {
  sourceId: MovieSourceId;
  name: string;
  status: 'ok' | 'degraded' | 'unavailable';
  count: number;
  note?: string;
}

export interface MovieDiscoverResponse {
  configured: boolean;
  region: string;
  attribution: string;
  featured: MovieCatalogItem[];
  shelves: MovieDiscoverShelf[];
  sourcesQueried: MovieSourceStatus[];
  fetchedAt: number;
  cached?: boolean;
  message?: string;
}

export interface MovieSearchResponse {
  configured: boolean;
  items: MovieCatalogItem[];
  totalEstimate: number;
  page: number;
  totalPages: number;
  sourcesQueried: MovieSourceStatus[];
  cached?: boolean;
  message?: string;
}
