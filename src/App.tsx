import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Compass,
  Disc3,
  ExternalLink,
  Headphones,
  Heart,
  Home,
  Mail,
  MapPin,
  Moon,
  Mountain,
  Music,
  Palette,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ALBUMS,
  ARTISTS,
  Album,
  ArtistProfile,
  GroundedSource,
  RADIO_STATIONS,
  RadioStation,
  RegionType,
  TRACKS,
  Track,
} from './data/tracks';
import {
  ARTIST_EXTENDED_META,
  CURATED_PLAYLISTS,
  CuratedPlaylist,
} from './data/cultureAndMediaData';
import {
  CustomLanguageEntry,
  LanguageId,
  MULTI_LANGUAGE_ARTISTS,
  MULTI_LANGUAGE_ARTIST_META,
  MULTI_LANGUAGE_TRACKS,
  OTHER_LANGUAGE_PLAYLISTS,
  artistMatchesSelectedLanguages,
  filterTracksBySelectedLanguagesStrict,
  formatActiveLanguagesSummary,
  getArtistLanguageLabel,
  getLanguageAccentHex,
  getLanguageEntry,
  getTrackLanguageId,
  getTrackLanguageLabel,
  hasPahadiLanguageSelected,
  inferLanguageMetaFromText,
  isPahadiTrack,
  isTrustedOfficialTrack,
  isValidTrackForLanguages,
  normalizeLanguageId,
  normalizeTrackLanguageMetadata,
  resolveCatalogForSelectedLanguages,
  saveCustomLanguages,
  saveSelectedLanguages,
  trackMatchesLanguageId,
  trackMatchesSelectedArtists,
  trackMatchesSelectedLanguages,
  useSelectedArtists,
  useSelectedLanguages,
} from './data/multiLanguageCatalog';
import {
  CURATED_2025_2026_ARTISTS,
  isLegacyBannedFallbackTrack,
  mergeCurated2025Catalog,
} from './data/curated2025_2026Catalog';
import {
  enrichTrackWithMusicDna,
  trackHasDiscoveryMood,
} from './utils/musicDnaEnricher';
import {
  TasteProfile,
  buildSongRadioQueue,
  hydrateTasteProfileFromIndexedDB,
  readTasteProfile,
  recordTasteComplete70Signal,
  recordTasteEarlySkipSignal,
  recordTasteLikeSignal,
  recordTastePlayedTrack,
  scoreTrackWithTasteProfile,
} from './utils/tasteScoringEngine';
import {
  buildPersonalizationBundle,
  computeSimilarTracksForSong,
  readCachedPersonalizationBundle,
  recordSignalCompleted,
  recordSignalLike,
  recordSignalPlayStart,
  recordSignalSkip,
  refreshDiscoverWeekly,
  resetPersonalizationHistory,
  resetRecommendationsCache,
  writeCachedPersonalizationBundle,
} from './utils/personalizationEngine';
import {
  enrichArtistInBackground,
  enrichTrackSimilarityInBackground,
  getCachedRelatedArtistsMap,
  getCachedTrackEnrichment,
  hydrateFreeRecoCache,
  subscribeFreeRecoEnrichment,
} from './utils/freeRecoEnrichment';
import { PersonalizedDiscoveryHub } from './components/PersonalizedDiscoveryHub';
import { DailyMixShelf } from './components/DailyMixShelf';
import {
  DailyMixBundle,
  GeneratedDailyMix,
  getOrGenerateDailyMixes,
  hydrateDailyMixStateFromIdb,
  recordMixCompleted,
  recordMixLike,
  recordMixPlayStart,
  recordMixSkip15s,
} from './services/dailyMixEngine';
import {
  clearSquareArtworkCache,
  preloadSquareArtworkForTracks,
} from './utils/squareArtworkResolver';
import {
  attachInstantArtwork,
  getInstantArtwork,
  hydrateInstantArtworkCache,
  prefetchTrackArtwork,
  preloadArtwork,
  warmArtworkCacheForTracks,
} from './utils/instantArtworkResolver';
import {
  hydrateTrackArtworkCache,
  resolveTrackArtwork,
} from './utils/trackArtworkPipeline';
import { hydrateTrackPaletteCache } from './utils/artworkAmbientGlow';
import {
  buildInstantMoodStation,
  buildSmartShuffleQueue,
  generateDailyArtistClusterMixes,
  generateSearchPlaylists,
  generateTimeOfDaySmartMix,
} from './utils/zeroSearchDiscoveryEngine';
import {
  ActiveExploreMood,
  DailyArtistClusterShelf,
  MoodActivityPillsBar,
  TimeOfDaySmartMixBanner,
} from './components/ZeroSearchDiscoverySection';
import { SearchGeneratedPlaylistsStrip } from './components/SearchGeneratedPlaylistsStrip';
import { SearchGenreBrowseGrid } from './components/SearchGenreBrowseGrid';
import { AiCuratedGlassSection } from './components/AiCuratedGlassSection';
import { AmbientLightStage } from './components/AmbientLightStage';
import {
  AiCurationResult,
  AiGeneratedAlbum,
  readCachedAiCuration,
  readRecentSearches,
  recordRecentSearch,
  requestAiCuration,
} from './services/aiCuratorService';
import {
  CatalogAlbum,
  CustomUserAlbumRecord,
  buildGroupedAlbumsFromTracks,
  findAlbumForTrack,
  readCustomUserAlbums,
  writeCustomUserAlbums,
  readSavedAlbumIds,
  writeSavedAlbumIds,
} from './utils/albumGroupingEngine';
import { TopAlbumsShelf, AlbumsHubBrowser } from './components/TopAlbumsShelf';
import { AlbumDetailModal } from './components/AlbumDetailModal';
import { CreateCustomAlbumModal } from './components/CreateCustomAlbumModal';
import { PlaylistAiDiscoveryHub } from './components/PlaylistAiDiscoveryHub';
import { UnifiedBottomCapsuleDock } from './components/UnifiedBottomCapsuleDock';
import { HeroThreeStatePlayer } from './components/heroPlayer/HeroThreeStatePlayer';
import {
  CreateLocalAlbumSheet,
  LocalAlbumDetailOverlay,
  SmartAutoAlbumsStrip,
} from './components/heroPlayer/LocalFirstAlbumsHub';
import {
  LibraryAlbum,
  buildAlbumMosaicUrls,
  deleteLibraryAlbum,
  getAllLibraryAlbums,
  putLibraryAlbum,
  recordLocalTrackPlay,
  upsertLibraryTracks,
} from './db/libraryDb';
import { applyAccentCssVariables, getAccentColor } from './utils/accentTheme';
import { useTasteProfile } from './hooks/useTasteProfile';
import { SafeCoverImage } from './components/SafeCoverImage';
import { MusicVideoPlayerModal } from './components/video/MusicVideoPlayerModal';
import {
  AudioFailureTier,
  getPlaybackIssue,
  hydratePlaybackIssuesStore,
  recordPlaybackIssue,
  subscribePlaybackIssues,
} from './utils/playbackIssuesStore';
import {
  AudioSourceFilterMode,
  BottomNavStyle,
  CornerRadiusScale,
  StreamQualityMode,
  ThemePreference,
  audioBitrateToStreamQuality,
  clearCachedMetadataStorage,
  readAudioSourceFilter,
  readBottomNavStyle,
  readCornerRadiusScale,
  readCrossfadeEnabled,
  readRegionAccentTint,
  readStreamQuality,
  readThemePreference,
  resetAllPreferencesStorage,
  saveAudioSourceFilter,
  saveBottomNavStyle,
  saveCornerRadiusScale,
  saveCrossfadeEnabled,
  saveRegionAccentTint,
  saveStreamQuality,
  saveThemePreference,
  streamQualityToAudioBitrate,
} from './utils/settingsStorage';
import {
  getPresetBands,
  normalizeEqPreset,
  readStoredEqBands,
  readStoredEqPreset,
  saveStoredEqBands,
  saveStoredEqPreset,
} from './utils/audioEqualizer';
import { clearLyricsCache } from './services/lyricsService';
import {
  mapLegacyEqPresetToDsp,
  sharedAudioDspEngine,
  subscribeAudioDspSettings,
} from './services/audioDspEngine';
import {
  VibeMixRatioMode,
  generateCrossLanguageVibeBlend,
  readVibeMixRatio,
  saveVibeMixRatio,
} from './services/vibeBlendEngine';
import { EqualizerModal } from './components/EqualizerModal';
import {
  cleanGenuineText,
  hasCleanTrackIdentity,
  isLikelyLabelOrChannel,
  parseTrackEntities,
  sanitizeTrackMetadata,
} from './utils/trackMetadataParser';
import {
  getPlaybackProgressSnapshot,
  resetPlaybackProgress,
  setPlaybackBuffering,
  updatePlaybackProgress,
} from './utils/playbackProgressStore';
import {
  markTrackTap,
  warmupVisibleTracksLightly,
} from './services/playbackWarmup';
import {
  getTrackAudioSourceKind,
  isCopyrightFreeTrack,
  readCachedCopyrightFreeCatalog,
  refreshCopyrightFreeCatalog,
} from './services/audioSourceEngine';
import {
  SkipHistoryEntry,
  rankTracksDeterministically,
  readSkipHistory,
  recordSkippedTrack,
} from './utils/catalogCurationEngine';
import { CopyrightFreeShelf } from './components/CopyrightFreeShelf';
import {
  CuratedRadioChannel,
  LanguageMoodRadioShelf,
} from './components/LanguageMoodRadioShelf';
import {
  readDynamicThumbnailAccent,
  saveDynamicThumbnailAccent,
} from './utils/artworkAmbientGlow';
import { SettingsScreen } from './components/SettingsScreen';
import { audioEngine } from './playback/audioEngine';
import { useAudioEngine } from './playback/useAudioEngine';
import {
  findTrackIndexByKey,
  getCanonicalTrackKey,
  normalizeQueueWithCanonicalKeys,
} from './playback/trackKey';
import {
  SavedCustomPlaylist,
  VaultSubTab,
} from './components/VaultScreen';
import { MediaPlayerScreen } from './components/MediaPlayerScreen';
import {
  ParsedBackupResult,
  ProfileHubSection,
} from './components/ProfileHubSection';
import {
  ImportPlaylistCompletePayload,
  ImportPlaylistModal,
} from './components/ImportPlaylistModal';
import { ImportedPlaylistDetailSheet } from './components/ImportedPlaylistDetailSheet';
import {
  ImportedPlaylistRecord,
  deleteImportedPlaylist,
  fetchAndImportSpotifyPlaylist,
  hydrateImportedPlaylistsFromIdb,
  importedPlaylistToKafalTracks,
  loadImportedPlaylists,
  upsertImportedPlaylist,
} from './services/spotifyImport';
import {
  loadCustomPlaylistsFromIdb,
  loadCustomTracksFromIdb,
  saveCustomPlaylistsToIdb,
  saveCustomTracksToIdb,
  upsertCustomPlaylistInIdb,
  upsertCustomTracksBatchInIdb,
} from './utils/libraryDb';
import { WelcomeOnboardingScreen } from './components/WelcomeOnboardingScreen';
import { ArtistSelectionScreen } from './components/ArtistSelectionScreen';
import { LiveArtistSearchResults } from './components/LiveArtistSearchResults';
import {
  clearRecentArtistSearches,
  readRecentArtistSearches,
  readRecentDiscoveredArtists,
  saveRecentArtistSearch,
  scoreArtistQueryMatch,
} from './utils/liveArtistSearch';
import { LanguageMultiSelectPicker } from './components/LanguageMultiSelectPicker';
import { SpotlightCarousel } from './components/SpotlightCarousel';
import { EditorialVeloraShowcase } from './components/EditorialVeloraShowcase';
import { CuratedPlaylistsList } from './components/CuratedPlaylistsList';
import { EditorialTrackRow } from './components/EditorialTrackRow';
import { LatestReleasesShelf } from './components/LatestReleasesShelf';
import { PopularThrowbacksShelf } from './components/PopularThrowbacksShelf';
import { RecentlyPlayedShelf } from './components/RecentlyPlayedShelf';
import { RecentlyAddedShelf } from './components/RecentlyAddedShelf';
import { YearMusicExplorer } from './components/YearMusicExplorer';
import { ArtistProfileSheet } from './components/ArtistProfileSheet';
import {
  AdminAndProfileTab,
  KafalTheme,
  ProfileHeaderCard,
} from './components/AdminAndProfileTab';
import {
  Dossier360Sheet,
  DossierTabId,
  RepeatMode,
} from './components/Dossier360Sheet';
import { FloatingMiniPlayer } from './components/FloatingMiniPlayer';
import { PlayerSourceContext } from './components/FullScreenCoverPlayer';
import {
  EqualizerPreset,
  SleepTimerMode,
} from './components/PlayerOptionsSheet';
import { PlaybackMode } from './components/YouTubePlayerEngine';
import { VersionPickerSheet } from './components/VersionPickerSheet';
import {
  ResolvedAudioStreamResult,
  ResolvedStreamSource,
  lockManualAudioCandidate,
} from './services/audioResolver';
import {
  UnifiedVersionCandidate,
  clearFailedStreamUrls,
} from './services/streamAutoHealer';
import {
  YouTubeFallbackResult,
  cacheResolvedVideoId,
  lockManualYouTubeCandidate,
} from './services/youtubeFallback';
import { SpotlightSearch } from './components/SpotlightSearch';
import { AddSongModal } from './components/AddSongModal';
import { AiMoodPlaylistGenerator } from './components/AiMoodPlaylistGenerator';
import { AlbumView } from './components/AlbumView';
import { SonicAtlasMap } from './components/SonicAtlasMap';
import { LandingPage } from './components/LandingPage';
import { FetchSongsByArtistGenre } from './components/FetchSongsByArtistGenre';
import { ArtistPortraitAvatar } from './components/ArtistPortraitAvatar';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  fetchAutoSyncDiscoveryFeed,
  runSmartLocalSearch,
  searchLiveYouTubeMatches,
} from './utils/smartSearch';
import { RecommendedForYouShelf } from './components/RecommendedForYouShelf';
import { computeRecommendedTracks } from './utils/recommendations';
import {
  deduplicateTrackList,
  isTrackUsed,
  markTrackUsed,
} from './utils/exploreDeduplication';
import {
  computeTrackFreshnessScore,
  getCurrentYear,
  getFreshFetchQueriesForSelectedLanguages,
  getVerifiedReleaseYear,
  isClassicOrRetroTrack,
  isVerified2026Track,
  rankPlaylistsByFreshness,
  sortTracksNewestFirst,
} from './utils/freshnessEngine';
import { extractCleanYouTubeId, sanitizeImageUrl } from './utils/artworkFallback';
import {
  clearLatestReleasesCache,
  isLatestReleasesCacheFresh,
  readLatestReleasesCache,
  writeLatestReleasesCache,
} from './utils/latestReleasesCache';
import { discoverInternetSong360 } from './utils/dossierClient';
import {
  OfflineCachedTrackEntry,
  cacheTrackInLocalStorage,
  clearAllCachedThumbnailBlobs,
  clearAllOfflineCache,
  getAllOfflineCachedTracks,
  getOfflineCacheAutoToggle,
  getTotalCachedThumbnailBytes,
  hydrateThumbnailBlobsFromIdb,
  removeCachedTrackFromLocalStorage,
  setOfflineCacheAutoToggle,
  subscribeThumbnailBlobUpdates,
} from './utils/offlineCache';
import { PahadiMixResult, generatePahadiMix } from './utils/pahadiMix';
import { canSaveTrackOffline } from './utils/trackLicensing';
import { DecadeBucketId } from './utils/yearDiscovery';
import {
  buildLanguageScopedQueue,
  createDeterministicShuffledQueue,
  filterCleanSingleTracks,
  isCleanSingleTrack,
  sanitizeSingleTrackQueue,
} from './utils/queueUtils';
import {
  ExploreImpressionRecord,
  applySessionRotationAndAntiRepeat,
  readRecentExploreImpressions,
  readRecentPlayedIds,
  recordExploreSurfacedTracks,
  recordExploreTrackPlayed,
  recordExploreTrackSkipped,
  spaceOutConsecutiveArtists,
} from './utils/exploreImpressions';
import {
  AutoMixCard,
  generateAutoMixShelves,
  hasTrackCoverCollision,
  markTrackCoverUsed,
} from './utils/autoMixGenerator';
import { EditorialMixShelves } from './components/EditorialMixShelves';
import { QuickPickItem, QuickPicksGrid } from './components/QuickPicksGrid';
import { App as CapacitorApp } from '@capacitor/app';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useWakeLock } from './hooks/useWakeLock';
import { useAndroidBackNavigation } from './hooks/useAndroidBackNavigation';
import { isCapacitorNative } from './utils/capacitorRuntime';
import {
  SpotifyAuthSession,
  clearSpotifySession,
  handleSpotifyCallbackUrl,
  readStoredSpotifySession,
  startSpotifyPkceAuth,
} from './services/spotifyAuth';
import {
  SpotifySyncState,
  convertSpotifyPlaylistToKafalTracks,
  deriveSpotifyPreferenceUpdates,
  hydrateSpotifySyncStateFromIdb,
  importPublicSpotifyPlaylistByUrl,
  readSpotifySyncState,
  syncConnectedSpotifyAccount,
} from './services/spotifySyncService';
import { SpotifySyncPanelFeedback } from './components/SpotifySyncPanel';

type MainTab = 'explore' | 'artists' | 'media-player' | 'profile';
type VisualStyle =
  | 'alpine-teal'
  | 'slate-saffron'
  | 'glacier-copper'
  | 'botanical-sage';

interface ThemePresetOption {
  id: VisualStyle;
  name: string;
  subtitle: string;
  defaultMode: KafalTheme;
  swatches: [string, string, string];
  metaColorLight: string;
  metaColorDark: string;
}

const THEME_PRESETS: ThemePresetOption[] = [
  {
    id: 'alpine-teal',
    name: 'Obsidian Pulse',
    subtitle: 'Pitch obsidian · Coral-Crimson',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#09090B', '#141417', '#10B981'],
    metaColorLight: '#09090B',
    metaColorDark: '#09090B',
  },
  {
    id: 'slate-saffron',
    name: 'Obsidian Pulse',
    subtitle: 'Pitch obsidian · Coral-Crimson',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#09090B', '#141417', '#10B981'],
    metaColorLight: '#09090B',
    metaColorDark: '#09090B',
  },
  {
    id: 'glacier-copper',
    name: 'Obsidian Pulse',
    subtitle: 'Pitch obsidian · Coral-Crimson',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#09090B', '#141417', '#10B981'],
    metaColorLight: '#09090B',
    metaColorDark: '#09090B',
  },
  {
    id: 'botanical-sage',
    name: 'Obsidian Pulse',
    subtitle: 'Pitch obsidian · Coral-Crimson',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#09090B', '#141417', '#10B981'],
    metaColorLight: '#09090B',
    metaColorDark: '#09090B',
  },
];
type ExploreSubPanel =
  | 'none'
  | 'showcase'
  | 'albums'
  | 'ai-mood'
  | 'atlas'
  | 'radio';

const EXPLORE_FEED_FILTERS = [
  'All Songs',
  'Lok Geet',
  'Romantic Ballad',
  'Folk & Acoustic',
  'Dance & Beats',
] as const;

function matchesExploreFeedFilter(track: Track, filter: string): boolean {
  if (!filter || filter === 'All Songs' || filter === 'All') return true;
  const hay = [
    track.title,
    track.artist,
    track.folkForm,
    track.era,
    track.albumTitle,
    track.languageLabel,
    track.language,
    track.region,
    track.dialect,
    track.culturalNote,
    track.instruments.join(' '),
    track.moods.join(' '),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  switch (filter) {
    case 'Lok Geet':
      return (
        /lok geet|folk|jhora|chanchari|nyoli|jagar|khuded|maangal|thadiya|harul|kautik|pahadi|bhangra|geet/.test(
          hay
        ) ||
        track.moods.includes('jagar') ||
        track.moods.includes('khuded')
      );
    case 'Romantic Ballad':
      return (
        /romantic|ballad|love|khuded|soulful|sufi|ghazal|melod|soft|duet|pyar|dil|ishq|maya|prema|heeriye|kesariya|tum|tu mil|raanjhan/.test(
          hay
        ) || track.moods.includes('khuded')
      );
    case 'Folk & Acoustic':
      return /acoustic|folk|unplugged|bansuri|flute|guitar|indie|sarangi|hurka|chill|ambient|lok|ballad/.test(
        hay
      );
    case 'Dance & Beats':
      return (
        /dance|wedding|barat|beats|pop|hip-hop|hip hop|rap|bhangra|chholiya|nati|festive|dj|club|synth|upbeat|party|banger|groove/.test(
          hay
        ) ||
        track.moods.includes('wedding') ||
        (track.musicology?.bpm || 0) >= 116
      );
    default: {
      const fLower = filter.toLowerCase();
      return hay.includes(fLower);
    }
  }
}

const THEME_STORAGE_KEY = 'kafal_fm_theme_v2';
const STYLE_STORAGE_KEY = 'kafal_fm_visual_style_v1';
const FAVORITES_STORAGE_KEY = 'kafal_fm_favorites_v2';
const FOLLOWED_ARTISTS_KEY = 'kafal_fm_followed_artists_v2';
const RECENT_TRACKS_KEY = 'kafal_fm_recent_tracks_v2';
const CUSTOM_TRACKS_KEY = 'kafal_fm_custom_tracks_v2';
const CUSTOM_ARTISTS_KEY = 'kafal_fm_custom_artists_v2';
const CUSTOM_ALBUMS_KEY = 'kafal_fm_custom_albums_v2';
const CUSTOM_PLAYLISTS_KEY = 'kafal_fm_custom_playlists_v2';
const PLAY_COUNTS_KEY = 'kafal_fm_play_counts_v1';
const CUSTOM_SONG_NAMES_KEY = 'kafal_fm_custom_song_names_v1';
const CUSTOM_TITLES_KEY = 'customTitles';

type ExploreSortOption = 'newest' | 'most-played' | 'alphabetical';

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeUniqueTracks(base: Track[], extra: Track[]): Track[] {
  const map = new Map<string, Track>();
  for (const t of base) map.set(t.id, t);
  for (const t of extra) {
    if (!map.has(t.id)) map.set(t.id, t);
  }
  return Array.from(map.values());
}

function mergeUniqueArtists(
  base: ArtistProfile[],
  extra: ArtistProfile[]
): ArtistProfile[] {
  const map = new Map<string, ArtistProfile>();
  for (const a of base) map.set(a.id, a);
  for (const a of extra) {
    if (!map.has(a.id)) map.set(a.id, a);
  }
  return Array.from(map.values());
}

function buildTrackFromLiveMatch(
  item: LiveYouTubeMatch,
  artistOverride?: ArtistProfile,
  genreLabel?: string,
  addedAtTimestamp?: number,
  forcedLanguageId?: LanguageId
): Track {
  // Parse primary artist, featured artists, producer/composer, and label/channel cleanly
  const prelimShell = {
    id: `yt-${item.videoId}`,
    title: item.title,
    artist: artistOverride?.name || item.channel || '',
    credits: {
      leadSingers: artistOverride?.name || '',
      coSingers: '',
      lyricist: '',
      composer: '',
      arranger: '',
      studio: item.channel || '',
      label: item.channel || '',
      director: '',
      cast: '',
    },
  } as Track;

  const parsed = parseTrackEntities(prelimShell);
  const safeChannelFallback =
    item.channel && !isLikelyLabelOrChannel(item.channel) ? item.channel : '';
  const resolvedPrimaryArtist =
    artistOverride?.name ||
    (parsed.primaryArtist &&
    parsed.primaryArtist !== 'Featured Artist' &&
    !isLikelyLabelOrChannel(parsed.primaryArtist)
      ? parsed.primaryArtist
      : '') ||
    safeChannelFallback ||
    'Featured Artist';

  const explicitLangId = forcedLanguageId || item.languageId;
  const explicitLangEntry = explicitLangId
    ? getLanguageEntry(normalizeLanguageId(explicitLangId))
    : undefined;

  const inferred = inferLanguageMetaFromText(
    [
      item.title,
      item.channel,
      resolvedPrimaryArtist,
      parsed.featuredArtists.join(' '),
      parsed.producersOrComposers.join(' '),
      parsed.labelOrChannel,
      artistOverride?.languageLabel,
      explicitLangEntry?.shortLabel,
      genreLabel,
    ]
      .filter(Boolean)
      .join(' ')
  );

  const artistLangGroup = artistOverride?.languageGroup;
  const artistIsExplicitPahadi =
    artistOverride &&
    (artistLangGroup === 'pahadi' ||
      artistOverride.region === 'Garhwali' ||
      artistOverride.region === 'Kumaoni' ||
      artistOverride.region === 'Jaunsari');

  // If the track's own title/artist/credits explicitly reveal a specific language
  // (e.g., an English or Punjabi track returned by a Hindi search), trust the detected
  // language rather than blindly stamping `forcedLanguageId` so strict language filters catch it.
  const hasExplicitInferredLang =
    Boolean(inferred.languageId) && inferred.languageId !== 'unmapped';

  const languageId =
    artistOverride?.languageId ||
    (artistIsExplicitPahadi
      ? normalizeLanguageId(artistOverride.region)
      : hasExplicitInferredLang
        ? inferred.languageId
        : explicitLangEntry?.id || inferred.languageId);
  const languageGroup = artistOverride
    ? artistOverride.languageGroup || (artistIsExplicitPahadi ? 'pahadi' : 'other')
    : hasExplicitInferredLang
      ? inferred.languageGroup
      : explicitLangEntry?.languageGroup || inferred.languageGroup;
  const languageLabel =
    artistOverride?.languageLabel ||
    (artistIsExplicitPahadi
      ? artistOverride.region
      : hasExplicitInferredLang
        ? inferred.languageLabel
        : explicitLangEntry?.shortLabel || inferred.languageLabel);
  const language: Track['language'] = artistOverride
    ? artistOverride.language || (artistIsExplicitPahadi ? 'Uttarakhandi' : languageLabel)
    : hasExplicitInferredLang
      ? inferred.language
      : explicitLangEntry
        ? explicitLangEntry.languageGroup === 'pahadi'
          ? 'Uttarakhandi'
          : explicitLangEntry.shortLabel
        : inferred.language;
  const region: Track['region'] =
    artistOverride?.region ||
    (hasExplicitInferredLang
      ? inferred.region
      : (explicitLangEntry?.shortLabel as Track['region']) || inferred.region) ||
    'Global';

  const isPahadi = languageGroup === 'pahadi';
  const isUnmapped = languageId === 'unmapped';

  const explicitYearMatch = item.title.match(/\b(19[6-9]\d|20[0-2]\d)\b/);
  const publishedYearMatch =
    typeof item.publishedAt === 'number' && item.publishedAt > 0
      ? [String(new Date(item.publishedAt).getUTCFullYear()), String(new Date(item.publishedAt).getUTCFullYear())]
      : String(item.publishedAt || item.releaseDate || '').match(
          /\b(19[6-9]\d|20[0-2]\d)\b/
        );
  const extractedReleaseYear =
    item.releaseYear ||
    (explicitYearMatch ? explicitYearMatch[1] : '') ||
    (publishedYearMatch ? publishedYearMatch[1] : '');
  const numericReleaseYear = extractedReleaseYear
    ? Number(extractedReleaseYear)
    : 0;

  const rawTrack: Track = {
    id: `yt-${item.videoId}`,
    title: parsed.cleanTitle || item.title,
    devanagariTitle: parsed.cleanTitle || item.title,
    artist: resolvedPrimaryArtist,
    artistId: artistOverride?.id || 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: parsed.labelOrChannel || '',
    releaseYear: extractedReleaseYear,
    releaseDate: item.releaseDate,
    publishedAt: item.publishedAt,
    releaseDateTag: extractedReleaseYear ? `${extractedReleaseYear} Drop` : '',
    isLatestRelease:
      numericReleaseYear >= Math.max(2026, getCurrentYear()),
    addedAt: addedAtTimestamp ?? Date.now(),
    valley: isPahadi
      ? `${region}, Uttarakhand`
      : isUnmapped
        ? ''
        : `${languageLabel} Music`,
    era: 'Modern Indie',
    region,
    language,
    languageId,
    languageGroup,
    languageLabel,
    folkForm:
      genreLabel ||
      (isPahadi ? 'Lok Geet' : isUnmapped ? '' : ''),
    instruments: isPahadi ? ['Bansuri', 'Dhol-Damau'] : [],
    youtubeId: item.videoId,
    thumbnailUrl: item.thumbnail,
    license: 'YouTube-Stream',
    allowOffline: false,
    durationSeconds:
      typeof item.durationSeconds === 'number' && item.durationSeconds >= 45
        ? Math.round(item.durationSeconds)
        : 240,
    moods: ['roadtrip'],
    culturalNote: '',
    lyrics: {
      devanagari: [],
      romanized: [],
      meaning: [],
    },
    credits: {
      leadSingers: resolvedPrimaryArtist,
      coSingers: parsed.featuredArtists.join(', '),
      lyricist: '',
      composer: parsed.producersOrComposers.join(', '),
      arranger: '',
      studio: item.channel || '',
      label: parsed.labelOrChannel || item.channel || '',
      director: '',
      cast: '',
    },
    behindTheScenes: {
      originAndInspiration: '',
      makingAndAnecdotes: '',
    },
    glossary: [],
    musicology: {
      folkFormDescription: genreLabel || (isUnmapped ? '' : languageLabel),
      bpm: 112,
      taal: '4/4',
      raagInfluence: '',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: true,
  };

  const built = attachInstantArtwork(normalizeTrackLanguageMetadata(rawTrack));
  if (built.youtubeId) {
    cacheResolvedVideoId(built);
  }
  return built;
}

function buildTrackFromGlobalFreeMatch(item: GlobalFreeTrackMatch): Track {
  const prelimShell = {
    id: `free-${item.id}`,
    title: item.title,
    artist: item.artist,
    credits: {
      leadSingers: item.artist,
      coSingers: '',
      lyricist: '',
      composer: '',
      arranger: '',
      studio: item.sourceName,
      label: item.license,
      director: '',
      cast: '',
    },
  } as Track;
  const parsed = parseTrackEntities(prelimShell);
  const inferred = inferLanguageMetaFromText(
    `${item.title} ${item.artist} ${parsed.primaryArtist}`
  );
  const isUnmapped = inferred.languageId === 'unmapped';

  return attachInstantArtwork(
    normalizeTrackLanguageMetadata({
      id: `free-${item.id}`,
      title: parsed.cleanTitle || item.title,
      devanagariTitle: parsed.cleanTitle || item.title,
      artist: parsed.primaryArtist || item.artist,
      artistId: 'new-wave-2026',
      albumId: 'album-indie-fusion',
      albumTitle: `${item.sourceName} Open Archive`,
      releaseYear: String(new Date().getFullYear()),
      releaseDateTag: 'Open License',
      valley: isUnmapped ? '' : inferred.languageLabel,
      era: 'Modern Indie',
      region: (inferred.region as RegionType) || 'Global',
      language: inferred.language,
      languageId: inferred.languageId,
      languageGroup: inferred.languageGroup,
      languageLabel: inferred.languageLabel,
      folkForm: 'Independent',
      instruments: ['Acoustic', 'Vocals'],
      youtubeId: '',
      audioUrl: item.audioUrl,
      audioSource:
        item.sourceName === 'Audius'
          ? 'audius'
          : item.sourceName === 'Internet Archive' ||
              item.audioUrl.includes('archive.org')
            ? 'archive'
            : 'cc0-starter',
      thumbnailUrl: item.thumbnail,
      license: item.license?.toUpperCase().startsWith('CC0') ? 'CC0' : 'CC-BY',
      licenseUrl: item.licenseUrl,
      sourceName: item.sourceName,
      sourceUrl: item.sourceUrl,
      allowOffline: true,
      durationSeconds: item.durationSeconds || 210,
      moods: ['roadtrip'],
      culturalNote: '',
      lyrics: {
        devanagari: [],
        romanized: [],
        meaning: [],
      },
      credits: {
        leadSingers: parsed.primaryArtist || item.artist,
        coSingers: parsed.featuredArtists.join(', '),
        lyricist: '',
        composer: parsed.producersOrComposers.join(', '),
        arranger: '',
        studio: item.sourceName,
        label: item.license,
        director: '',
        cast: '',
      },
      behindTheScenes: {
        originAndInspiration: '',
        makingAndAnecdotes: '',
      },
      glossary: [],
      musicology: {
        folkFormDescription: '',
        bpm: 110,
        taal: '4/4',
        raagInfluence: 'Indie',
        instrumentRoles: [],
      },
      mediaAppearances: [],
      isInternetDiscovered: true,
    })
  );
}

export function App() {
  const [backupFeedback, setBackupFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // --------------------------------------------------------------------------
  // 1. THEME, STYLE & LANGUAGE MODE STATE
  // --------------------------------------------------------------------------
  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    readThemePreference()
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Hydrate persistent 30-day IndexedDB artwork cache, IndexedDB taste profile,
  // and 7-day Deezer/iTunes enrichment cache into memory once on startup
  const [freeRecoRevision, setFreeRecoRevision] = useState(0);
  const songsPlayedSinceRefreshRef = useRef(0);
  const deferredActivateTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (deferredActivateTimerRef.current !== null) {
        globalThis.clearTimeout(deferredActivateTimerRef.current);
        deferredActivateTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    void hydrateInstantArtworkCache();
    void hydrateTrackArtworkCache();
    void hydrateTrackPaletteCache();
    void hydrateTasteProfileFromIndexedDB().then((hydrated) => {
      setTasteProfile(hydrated);
    });
    void hydrateFreeRecoCache();
    return subscribeFreeRecoEnrichment(() => {
      setFreeRecoRevision((v) => v + 1);
    });
  }, []);

  const warmedExploreArtworkRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    setSystemPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  const theme: KafalTheme = useMemo(() => {
    if (themePreference === 'light') return 'nanda-devi-light';
    if (themePreference === 'dark') return 'nanda-devi-dark';
    return systemPrefersDark ? 'nanda-devi-dark' : 'nanda-devi-light';
  }, [themePreference, systemPrefersDark]);

  const handleChangeThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreference(pref);
    saveThemePreference(pref);
  }, []);

  const handleToggleLightDark = useCallback(() => {
    const nextPref: ThemePreference = theme === 'nanda-devi-dark' ? 'light' : 'dark';
    setThemePreference(nextPref);
    saveThemePreference(nextPref);
  }, [theme]);

  const [visualStyle, setVisualStyle] = useState<VisualStyle>(() => {
    try {
      const saved = localStorage.getItem(STYLE_STORAGE_KEY);
      if (
        saved === 'alpine-teal' ||
        saved === 'slate-saffron' ||
        saved === 'glacier-copper' ||
        saved === 'botanical-sage'
      ) {
        return saved;
      }
      if (saved === 'warm-cream') return 'botanical-sage';
    } catch {
      // ignore
    }
    return 'glacier-copper';
  });

  const [regionAccentTintEnabled, setRegionAccentTintEnabled] =
    useState<boolean>(() => readRegionAccentTint());
  const [dynamicThumbnailAccentEnabled, setDynamicThumbnailAccentEnabled] =
    useState<boolean>(() => readDynamicThumbnailAccent());
  const [bottomNavStyle, setBottomNavStyle] = useState<BottomNavStyle>(() =>
    readBottomNavStyle()
  );
  const [cornerRadius, setCornerRadius] = useState<CornerRadiusScale>(() =>
    readCornerRadiusScale()
  );

  // Synchronous localStorage boot check (kafal_onboarding_completed + kafal_user_languages)
  const {
    selectedLanguages,
    customLanguages,
    showWelcomeScreen,
    onboardingCompleted,
    completeOnboarding,
    reopenWelcomeScreen,
    addCustomLanguage,
    removeCustomLanguage,
    setSelectedLanguages,
  } = useSelectedLanguages();

  const {
    selectedArtists,
    setSelectedArtists,
    clearArtists,
  } = useSelectedArtists();
  const [isArtistPickerOpen, setIsArtistPickerOpen] = useState(false);
  const [isQuickLanguageEditorOpen, setIsQuickLanguageEditorOpen] =
    useState(false);
  const [draftQuickLanguages, setDraftQuickLanguages] =
    useState<LanguageId[]>(selectedLanguages);

  const openQuickLanguageEditor = useCallback(() => {
    setDraftQuickLanguages(selectedLanguages);
    setIsQuickLanguageEditorOpen(true);
  }, [selectedLanguages]);

  const isPahadiSelected = useMemo(
    () => hasPahadiLanguageSelected(selectedLanguages),
    [selectedLanguages]
  );
  const [artistScopeMode, setArtistScopeMode] = useState<
    'my-languages' | 'all'
  >('my-languages');

  // Hydrate cached 2026 releases synchronously from 12-hour localStorage TTL cache
  const [latestSyncedTracks, setLatestSyncedTracks] = useState<Track[]>(() => {
    const cached = readLatestReleasesCache(selectedLanguages, selectedArtists);
    return cached?.tracks || [];
  });
  const [latestReleasesSyncedAt, setLatestReleasesSyncedAt] = useState<
    number | null
  >(() => {
    const cached = readLatestReleasesCache(selectedLanguages, selectedArtists);
    return cached?.fetchedAt || null;
  });
  const [isRefreshingLatestReleases, setIsRefreshingLatestReleases] =
    useState(false);
  const [exploreRotationEpoch, setExploreRotationEpoch] = useState(0);
  const [sessionRotationSeed] = useState<number>(
    () => ((Date.now() & 0xffff) ^ Math.floor(Math.random() * 0xffff)) + 17
  );
  const [recentPlayedIds, setRecentPlayedIds] = useState<string[]>(() =>
    readRecentPlayedIds()
  );
  const [exploreImpressionsSnapshot, setExploreImpressionsSnapshot] = useState<
    Record<string, ExploreImpressionRecord>
  >(() => readRecentExploreImpressions());
  const lastRecordedExploreKeyRef = useRef<string>('');

  const [isPalettePickerOpen, setIsPalettePickerOpen] = useState(false);
  const palettePickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isPalettePickerOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        palettePickerRef.current &&
        !palettePickerRef.current.contains(e.target as Node)
      ) {
        setIsPalettePickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isPalettePickerOpen]);

  const latestReleasesRequestIdRef = useRef(0);
  const exploreCatalogSectionRef = useRef<HTMLElement | null>(null);

  // Sync active Alpine Snow / Midnight Ridge theme to <html> & browser meta
  useEffect(() => {
    const root = document.documentElement;
    const isDarkMode = theme === 'nanda-devi-dark';
    root.setAttribute('data-theme', isDarkMode ? 'midnight-ridge' : 'alpine-snow');
    root.classList.toggle('dark', isDarkMode);
    applyAccentCssVariables(getAccentColor());
    root.removeAttribute('data-style');
    root.removeAttribute('data-region-tint');
    root.removeAttribute('data-radius');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', isDarkMode ? '#090D16' : '#F8FAFC');
    }
    try {
      localStorage.setItem('kafal_theme_mode', isDarkMode ? 'dark' : 'light');
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // --------------------------------------------------------------------------
  // 2. CATALOG, USER LIBRARY & PERSISTED COLLECTIONS
  // --------------------------------------------------------------------------
  const [customTracks, setCustomTracks] = useState<Track[]>(() =>
    safeReadJson<Track[]>(CUSTOM_TRACKS_KEY, [])
  );
  const [customArtists, setCustomArtists] = useState<ArtistProfile[]>(() =>
    safeReadJson<ArtistProfile[]>(CUSTOM_ARTISTS_KEY, [])
  );
  const [customAlbums, setCustomAlbums] = useState<Album[]>(() =>
    safeReadJson<Album[]>(CUSTOM_ALBUMS_KEY, [])
  );
  const [customPlaylists, setCustomPlaylists] = useState<SavedCustomPlaylist[]>(
    () => safeReadJson<SavedCustomPlaylist[]>(CUSTOM_PLAYLISTS_KEY, [])
  );

  const [favorites, setFavorites] = useState<string[]>(() =>
    safeReadJson<string[]>(FAVORITES_STORAGE_KEY, [])
  );
  const [followedArtists, setFollowedArtists] = useState<string[]>(() =>
    safeReadJson<string[]>(FOLLOWED_ARTISTS_KEY, [])
  );
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>(() =>
    safeReadJson<string[]>(RECENT_TRACKS_KEY, [])
  );
  const [personalizationRevision, setPersonalizationRevision] = useState(0);
  const [hiddenExploreTrackIds, setHiddenExploreTrackIds] = useState<string[]>(() =>
    safeReadJson<string[]>('kafal_hidden_explore_tracks_v1', []).slice(0, 500)
  );
  const hiddenExploreTrackSet = useMemo(
    () => new Set(hiddenExploreTrackIds),
    [hiddenExploreTrackIds]
  );
  const [playCounts, setPlayCounts] = useState<Record<string, number>>(() =>
    safeReadJson<Record<string, number>>(PLAY_COUNTS_KEY, {})
  );
  const [customSongNames, setCustomSongNames] = useState<
    Record<string, string>
  >(() => {
    const primary = safeReadJson<Record<string, string>>(
      CUSTOM_SONG_NAMES_KEY,
      {}
    );
    const alias = safeReadJson<Record<string, string>>(CUSTOM_TITLES_KEY, {});
    return { ...alias, ...primary };
  });

  // Session-scoped local audio files imported from user's device via URL.createObjectURL
  const [sessionLocalTracks, setSessionLocalTracks] = useState<Track[]>([]);
  const sessionLocalBlobUrlsRef = useRef<Set<string>>(new Set());

  // Cross-app playlist & recommendations importer modal state
  const [isImportPlaylistOpen, setIsImportPlaylistOpen] = useState(false);
  const [highlightedImportedPlaylistId, setHighlightedImportedPlaylistId] =
    useState<string | null>(null);

  // Spotify Playlist & Taste Sync state (Capacitor-safe PKCE + zero-config public links)
  const [spotifySession, setSpotifySession] =
    useState<SpotifyAuthSession | null>(() => readStoredSpotifySession());
  const [spotifySyncState, setSpotifySyncState] = useState<SpotifySyncState>(
    () => readSpotifySyncState()
  );
  const [isConnectingSpotify, setIsConnectingSpotify] = useState(false);
  const [isSyncingSpotify, setIsSyncingSpotify] = useState(false);
  const [isImportingPublicSpotify, setIsImportingPublicSpotify] =
    useState(false);
  const [spotifyFeedback, setSpotifyFeedback] =
    useState<SpotifySyncPanelFeedback | null>(null);
  const [importedPlaylists, setImportedPlaylists] = useState<
    ImportedPlaylistRecord[]
  >(() => {
    const stored = loadImportedPlaylists();
    if (stored.length > 0) return stored;
    // Hydrate any valid non-empty Spotify playlists already present in kafal_spotify_sync_v1
    const legacy = readSpotifySyncState().playlists.filter(
      (pl) => Array.isArray(pl.tracks) && pl.tracks.length > 0
    );
    let next = stored;
    for (const pl of legacy) {
      next = upsertImportedPlaylist({
        id: pl.id,
        spotifyId: pl.spotifyId,
        title: pl.name,
        description: pl.description,
        coverUrl: pl.coverUrl || pl.tracks[0]?.thumbnailUrl || '',
        source: 'spotify',
        sourceUrl: `https://open.spotify.com/playlist/${pl.spotifyId}`,
        ownerName: pl.ownerName,
        tracks: pl.tracks.map((t, idx) => ({
          id: t.id || `sp-imp-${pl.spotifyId}-${idx}`,
          title: t.title,
          artist: t.artist,
          album: t.album,
          durationSeconds: t.durationSeconds || 210,
          thumbnailUrl: t.thumbnailUrl || pl.coverUrl,
        })),
        importedAt: pl.importedAt || Date.now(),
        updatedAt: Date.now(),
      });
    }
    return next;
  });
  const [activeImportedPlaylist, setActiveImportedPlaylist] =
    useState<ImportedPlaylistRecord | null>(null);
  const [refreshingImportedPlaylistId, setRefreshingImportedPlaylistId] =
    useState<string | null>(null);

  useEffect(() => {
    const urlSet = sessionLocalBlobUrlsRef.current;
    return () => {
      urlSet.forEach((blobUrl) => {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      });
      urlSet.clear();
    };
  }, []);

  // Enriched track metadata overrides (360° AI Dossier + verified playable metadata)
  const [trackOverrides, setTrackOverrides] = useState<
    Record<string, Partial<Track>>
  >({});

  // Hydrate playlists, custom tracks, imported playlists, and Spotify sync state from IndexedDB
  const libraryHydratedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      loadCustomTracksFromIdb(),
      loadCustomPlaylistsFromIdb<SavedCustomPlaylist>(),
      hydrateImportedPlaylistsFromIdb(),
      hydrateSpotifySyncStateFromIdb(),
    ])
      .then(([idbTracks, idbPlaylists, idbImported, idbSync]) => {
        if (cancelled) return;
        if (idbTracks.length > 0) {
          setCustomTracks((prev) => mergeUniqueTracks(idbTracks, prev));
        }
        if (idbPlaylists.length > 0) {
          setCustomPlaylists((prev) => {
            const byId = new Map<string, SavedCustomPlaylist>();
            for (const p of idbPlaylists) byId.set(p.id, p);
            for (const p of prev) {
              if (!byId.has(p.id)) byId.set(p.id, p);
            }
            return Array.from(byId.values()).sort(
              (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
            );
          });
        }
        if (idbImported.length > 0) {
          setImportedPlaylists((prev) => {
            const byId = new Map<string, ImportedPlaylistRecord>();
            for (const p of idbImported) byId.set(p.id, p);
            for (const p of prev) {
              if (!byId.has(p.id)) byId.set(p.id, p);
            }
            return Array.from(byId.values());
          });
        }
        if (idbSync && (idbSync.lastSyncedAt || idbSync.playlists.length > 0)) {
          setSpotifySyncState(idbSync);
        }
        libraryHydratedRef.current = true;
      })
      .catch(() => {
        libraryHydratedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persisted side effects: heavy libraries live in IndexedDB (never block main thread or hit localStorage quota)
  useEffect(() => {
    if (!libraryHydratedRef.current && customTracks.length === 0) return;
    const timer = globalThis.setTimeout(() => {
      void saveCustomTracksToIdb(customTracks);
    }, 150);
    return () => globalThis.clearTimeout(timer);
  }, [customTracks]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_ARTISTS_KEY, JSON.stringify(customArtists));
    } catch {
      // ignore
    }
  }, [customArtists]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_ALBUMS_KEY, JSON.stringify(customAlbums));
    } catch {
      // ignore
    }
  }, [customAlbums]);

  useEffect(() => {
    if (!libraryHydratedRef.current && customPlaylists.length === 0) return;
    const timer = globalThis.setTimeout(() => {
      void saveCustomPlaylistsToIdb(customPlaylists);
    }, 120);
    return () => globalThis.clearTimeout(timer);
  }, [customPlaylists]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FOLLOWED_ARTISTS_KEY,
        JSON.stringify(followedArtists)
      );
    } catch {
      // ignore
    }
  }, [followedArtists]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_TRACKS_KEY, JSON.stringify(recentTrackIds));
    } catch {
      // ignore
    }
  }, [recentTrackIds]);

  useEffect(() => {
    try {
      localStorage.setItem(PLAY_COUNTS_KEY, JSON.stringify(playCounts));
    } catch {
      // ignore
    }
  }, [playCounts]);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(customSongNames);
      localStorage.setItem(CUSTOM_SONG_NAMES_KEY, serialized);
      localStorage.setItem(CUSTOM_TITLES_KEY, serialized);
    } catch {
      // ignore
    }
  }, [customSongNames]);

  const allArtists = useMemo(
    () =>
      mergeUniqueArtists(
        [...ARTISTS, ...MULTI_LANGUAGE_ARTISTS, ...CURATED_2025_2026_ARTISTS],
        customArtists
      ),
    [customArtists]
  );

  const selectedArtistNames = useMemo(() => {
    const selectedSet = new Set(selectedArtists);
    return allArtists
      .filter((a) => selectedSet.has(a.id))
      .map((a) => a.name.trim())
      .filter(Boolean);
  }, [allArtists, selectedArtists]);

  // Unified catalog pool: fresh 2025-2026 curated pool + live synced tracks + custom tracks
  // with legacy repetitive fallbacks purged and exact deduplication by youtubeId & title+artist
  const allTracks = useMemo(() => {
    const baseCuratedPool = mergeCurated2025Catalog([
      ...TRACKS,
      ...MULTI_LANGUAGE_TRACKS,
    ]);
    const cleanSyncedAndCustom = [...latestSyncedTracks, ...customTracks].filter(
      (t) => !isLegacyBannedFallbackTrack(t)
    );
    const combined = mergeUniqueTracks(baseCuratedPool, cleanSyncedAndCustom);
    const cleanedAndNormalized = combined.map((t) => {
      const merged = trackOverrides[t.id] ? { ...t, ...trackOverrides[t.id] } : t;
      const sanitized = enrichTrackWithMusicDna(
        sanitizeTrackMetadata(normalizeTrackLanguageMetadata(merged))
      );
      const customTitle = customSongNames[t.id]?.trim();
      return customTitle ? { ...sanitized, title: customTitle } : sanitized;
    });
    return filterCleanSingleTracks(cleanedAndNormalized).filter(
      (t) =>
        !isLegacyBannedFallbackTrack(t) &&
        isTrustedOfficialTrack(t, selectedArtists, allArtists)
    );
  }, [
    latestSyncedTracks,
    customTracks,
    trackOverrides,
    customSongNames,
    selectedArtists,
    allArtists,
  ]);

  const allAlbums = useMemo(() => {
    const map = new Map<string, Album>();
    for (const a of ALBUMS) map.set(a.id, a);
    for (const a of customAlbums) map.set(a.id, a);
    return Array.from(map.values());
  }, [customAlbums]);

  const allCuratedPlaylists = useMemo(
    () => [...CURATED_PLAYLISTS, ...OTHER_LANGUAGE_PLAYLISTS],
    []
  );

  // 1. STRICT MASTER PRE-FILTER before any ranking, deduplication, or Explore shelf generation.
  // Excludes missing, "unknown", unmapped, and non-matching languages whenever selectedLanguages is non-empty.
  const languageLockedMasterTracks = useMemo(
    () => filterTracksBySelectedLanguagesStrict(allTracks, selectedLanguages),
    [allTracks, selectedLanguages]
  );

  // Resolve artists, playlists & FM stations strictly from languageLockedMasterTracks
  // with minTracksPerLanguage: 0 so zero synthetic/unrelated padding tracks are ever injected.
  const resolvedLanguageCatalog = useMemo(
    () =>
      resolveCatalogForSelectedLanguages({
        selectedLanguages,
        customLanguages,
        baseTracks: languageLockedMasterTracks,
        baseArtists: allArtists,
        basePlaylists: allCuratedPlaylists,
        basePodcasts: [],
        baseRadioStations: RADIO_STATIONS,
        minTracksPerLanguage: 0,
      }),
    [
      selectedLanguages,
      customLanguages,
      languageLockedMasterTracks,
      allArtists,
      allCuratedPlaylists,
    ]
  );

  // Unified track lookup pool for search/artist lookups (kept separate from strict Explore feed)
  const resolvedAllTracksPool = useMemo(
    () => mergeUniqueTracks(allTracks, resolvedLanguageCatalog.tracks),
    [allTracks, resolvedLanguageCatalog.tracks]
  );

  const resolvedAllArtistsPool = useMemo(
    () => mergeUniqueArtists(allArtists, resolvedLanguageCatalog.artists),
    [allArtists, resolvedLanguageCatalog.artists]
  );

  // Strictly language-locked "My Languages" Explore pool sorted newest-first & deduplicated
  const modeTracks = useMemo(
    () =>
      deduplicateTrackList(sortTracksNewestFirst(languageLockedMasterTracks)),
    [languageLockedMasterTracks]
  );

  // Classic, retro & evergreen subset for the Cassettes sub-panel (strictly language-locked)
  const retroVaultTracks = useMemo(
    () => modeTracks.filter((t) => isClassicOrRetroTrack(t)),
    [modeTracks]
  );

  // Albums containing at least one track inside the user's selected languages
  const scopedExploreAlbums = useMemo(() => {
    const allowedAlbumIds = new Set(
      modeTracks.map((t) => t.albumId).filter(Boolean)
    );
    const allowedAlbumTitles = new Set(
      modeTracks
        .map((t) => (t.albumTitle || '').trim().toLowerCase())
        .filter(Boolean)
    );
    return allAlbums.filter(
      (al) =>
        allowedAlbumIds.has(al.id) ||
        allowedAlbumTitles.has(al.title.trim().toLowerCase())
    );
  }, [allAlbums, modeTracks]);

  const modeArtists = useMemo(
    () =>
      artistScopeMode === 'all'
        ? resolvedAllArtistsPool
        : resolvedLanguageCatalog.artists,
    [artistScopeMode, resolvedAllArtistsPool, resolvedLanguageCatalog.artists]
  );

  const modePlaylists = useMemo(
    () =>
      rankPlaylistsByFreshness(
        resolvedLanguageCatalog.playlists,
        modeTracks,
        'All'
      ),
    [resolvedLanguageCatalog.playlists, modeTracks]
  );

  const modeRadioStations = resolvedLanguageCatalog.radioStations;

  // --------------------------------------------------------------------------
  // 3. PLAYBACK ENGINE, QUEUE & FULL-SCREEN DOSSIER STATE
  // --------------------------------------------------------------------------
  // Single source of truth for Up Next, Next, Previous, and active track
  const [activeQueue, setActiveQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const activeQueueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const currentTrackKeyRef = useRef<string>('');
  const unshuffledQueueRef = useRef<Track[]>([]);
  const playbackEngine = useAudioEngine();
  activeQueueRef.current = activeQueue;
  currentIndexRef.current = currentIndex;

  const currentTrack = useMemo<Track | null>(() => {
    if (currentIndex < 0 || currentIndex >= activeQueue.length) return null;
    return activeQueue[currentIndex] || null;
  }, [activeQueue, currentIndex]);
  currentTrackKeyRef.current = currentTrack
    ? getCanonicalTrackKey(currentTrack)
    : '';

  const [isPlaying, setIsPlaying] = useState(false);
  const [hasUserInitiatedPlayback, setHasUserInitiatedPlayback] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const isShuffleRef = useRef<boolean>(false);
  isShuffleRef.current = isShuffle;
  const [isSmartShuffle, setIsSmartShuffle] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kafal_smart_shuffle_v1') === 'true';
    } catch {
      return false;
    }
  });
  const isSmartShuffleRef = useRef<boolean>(false);
  isSmartShuffleRef.current = isSmartShuffle;
  const [smartShuffleTrackIds, setSmartShuffleTrackIds] = useState<string[]>([]);
  const [activeExploreMood, setActiveExploreMood] =
    useState<ActiveExploreMood>('All');
  const [tasteProfile, setTasteProfile] = useState<TasteProfile>(() =>
    readTasteProfile()
  );
  const completed70TrackIdRef = useRef<string | null>(null);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const isLoop = repeatMode === 'one';
  const durationRef = useRef<number>(240);
  const [isEndOfSongSleepFading, setIsEndOfSongSleepFading] = useState(false);
  const [volume, setVolume] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('kafal_fm_volume_v1');
      if (raw !== null && raw.trim() !== '') {
        const saved = Number(raw);
        if (Number.isFinite(saved) && saved >= 0 && saved <= 100) {
          return Math.round(saved);
        }
      }
    } catch {
      // ignore
    }
    return 92;
  });
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kafal_fm_muted_v1') === '1';
    } catch {
      return false;
    }
  });
  const lastNonZeroVolumeRef = useRef<number>(volume > 0 ? volume : 92);
  if (volume > 0) {
    lastNonZeroVolumeRef.current = volume;
  }

  useEffect(() => {
    try {
      const effectiveLevel = isMuted || volume <= 0 ? 0 : Math.max(0, Math.min(1, volume / 100));
      audioEngine.setVolume(effectiveLevel);
    } catch {
      // never freeze UI if audio element is unavailable
    }
  }, [volume, isMuted]);

  const handleVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(nextVol) ? nextVol : 92)));
    setVolume(clamped);
    if (clamped > 0) {
      lastNonZeroVolumeRef.current = clamped;
      setIsMuted(false);
    } else {
      setIsMuted(true);
    }
    try {
      localStorage.setItem('kafal_fm_volume_v1', String(clamped));
      localStorage.setItem('kafal_fm_muted_v1', clamped <= 0 ? '1' : '0');
    } catch {
      // ignore
    }
    try {
      audioEngine.setVolume(clamped / 100);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const currentlyMuted = isMuted || volume <= 0;
    if (currentlyMuted) {
      const restore =
        lastNonZeroVolumeRef.current >= 10 ? lastNonZeroVolumeRef.current : 92;
      setIsMuted(false);
      setVolume(restore);
      try {
        localStorage.setItem('kafal_fm_muted_v1', '0');
        localStorage.setItem('kafal_fm_volume_v1', String(restore));
      } catch {
        // ignore
      }
      try {
        audioEngine.setVolume(restore / 100);
      } catch {
        // ignore
      }
    } else {
      if (volume > 0) lastNonZeroVolumeRef.current = volume;
      setIsMuted(true);
      try {
        localStorage.setItem('kafal_fm_muted_v1', '1');
      } catch {
        // ignore
      }
      try {
        audioEngine.setVolume(0);
      } catch {
        // ignore
      }
    }
  }, [isMuted, volume]);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [seekRequest, setSeekRequest] = useState<{
    time: number;
    timestamp: number;
  } | null>(null);
  const [audioSourceFilter, setAudioSourceFilter] =
    useState<AudioSourceFilterMode>(() => readAudioSourceFilter());
  const [copyrightFreeTracks, setCopyrightFreeTracks] = useState<Track[]>(
    () => readCachedCopyrightFreeCatalog().tracks
  );
  const [isRefreshingCopyrightFree, setIsRefreshingCopyrightFree] =
    useState(false);
  const [skipHistory, setSkipHistory] = useState<SkipHistoryEntry[]>(() =>
    readSkipHistory()
  );
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('direct-audio');
  const [playbackTrigger, setPlaybackTrigger] = useState<
    'user-tap' | 'natural-end' | 'auto-skip'
  >('user-tap');
  const [modalMusicVideoTrack, setModalMusicVideoTrack] =
    useState<Track | null>(null);
  const [forceYouTubeFallback, setForceYouTubeFallback] = useState<{
    trackId: string;
    nonce: number;
  } | null>(null);
  const [isYouTubeFallbackActive, setIsYouTubeFallbackActive] = useState(false);
  const [resolvedSourceLabel, setResolvedSourceLabel] = useState<string | null>(null);
  const [versionPickerTrack, setVersionPickerTrack] = useState<Track | null>(null);
  const [manualVersionOverride, setManualVersionOverride] = useState<{
    trackId: string;
    kind: 'audio' | 'youtube';
    audio?: ResolvedAudioStreamResult;
    youtube?: YouTubeFallbackResult;
    nonce: number;
  } | null>(null);
  const handleResolvedAudioSourceChange = useCallback(
    (info: {
      source: ResolvedStreamSource | 'youtube-fallback' | null;
      label: string | null;
    }) => {
      setResolvedSourceLabel(info.label);
    },
    []
  );
  const [playbackIssuesTick, setPlaybackIssuesTick] = useState(0);

  useEffect(() => {
    return subscribePlaybackIssues(() => setPlaybackIssuesTick((n) => n + 1));
  }, []);
  const [backgroundPlayEnabled, setBackgroundPlayEnabled] = useState<boolean>(
    () => {
      try {
        const stored = localStorage.getItem('kafal_fm_background_play_v1');
        return stored === null ? true : stored === 'true';
      } catch {
        return true;
      }
    }
  );
  const [isFullScreenOpen, setIsFullScreenOpen] = useState(false);
  const [isMiniPlayerCollapsed, setIsMiniPlayerCollapsed] = useState(false);
  const [requestedDossierTab] = useState<{
    tab: DossierTabId;
    nonce: number;
  } | null>(null);
  const [activeMediaOverride, setActiveMediaOverride] = useState<{
    title: string;
    youtubeId?: string;
    searchQuery: string;
  } | null>(null);
  const [webSources, setWebSources] = useState<GroundedSource[]>([]);
  const [activeMix, setActiveMix] = useState<PahadiMixResult | null>(null);
  const [activeAutoMixId, setActiveAutoMixId] = useState<string | null>(null);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeRadioStationId, setActiveRadioStationId] = useState<
    string | null
  >(null);

  useEffect(() => {
    void hydratePlaybackIssuesStore();
  }, []);

  // Sync currentTrack with any enriched trackOverrides
  const resolvedCurrentTrack = useMemo<Track | null>(() => {
    if (!currentTrack) return null;
    const override = trackOverrides[currentTrack.id];
    return override ? { ...currentTrack, ...override } : currentTrack;
  }, [currentTrack, trackOverrides]);

  // Offline & Network status
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [offlineCachedMap, setOfflineCachedMap] = useState<
    Record<string, OfflineCachedTrackEntry>
  >(() => getAllOfflineCachedTracks());
  const [autoCacheEnabled, setAutoCacheEnabled] = useState<boolean>(() =>
    getOfflineCacheAutoToggle()
  );
  const [streamQuality, setStreamQuality] = useState<StreamQualityMode>(() =>
    readStreamQuality()
  );
  const [audioQuality, setAudioQuality] = useState<
    '96kbps' | '192kbps' | '320kbps'
  >(() => streamQualityToAudioBitrate(readStreamQuality()));
  const [crossfadeEnabled, setCrossfadeEnabled] = useState<boolean>(() =>
    readCrossfadeEnabled()
  );
  const [eqPreset, setEqPreset] = useState<EqualizerPreset>(() =>
    readStoredEqPreset()
  );
  const [eqBands, setEqBands] = useState<number[]>(() =>
    readStoredEqBands(readStoredEqPreset())
  );
  const [isEqualizerOpen, setIsEqualizerOpen] = useState<boolean>(false);
  const [isWebAudioEqActive, setIsWebAudioEqActive] = useState<boolean>(false);
  const [vibeMixRatio, setVibeMixRatio] = useState<VibeMixRatioMode>(() =>
    readVibeMixRatio()
  );

  const handleChangeVibeMixRatio = useCallback((nextMode: VibeMixRatioMode) => {
    setVibeMixRatio(nextMode);
    saveVibeMixRatio(nextMode);
  }, []);

  useEffect(() => {
    return subscribeAudioDspSettings((next) => {
      setCrossfadeEnabled(next.crossfadeSeconds > 0);
      setEqBands(next.eqBands);
    });
  }, []);
  const [sleepTimerMode, setSleepTimerMode] = useState<SleepTimerMode>('off');
  const [sleepTimeRemainingSec, setSleepTimeRemainingSec] = useState<
    number | null
  >(null);
  const [sleepFadeGain, setSleepFadeGain] = useState<number>(1);
  const sleepDeadlineRef = useRef<number | null>(null);
  const [autoDownloadFavPlaylists, setAutoDownloadFavPlaylists] =
    useState(false);
  const [isSyncingOfflineBlobs, setIsSyncingOfflineBlobs] = useState(false);
  const [offlineSyncProgress, setOfflineSyncProgress] = useState<{
    active: boolean;
    completed: number;
    total: number;
    currentTitle: string;
    lastSyncedAt: number | null;
  }>({
    active: false,
    completed: 0,
    total: 0,
    currentTitle: '',
    lastSyncedAt: null,
  });
  const [totalThumbnailBlobBytes, setTotalThumbnailBlobBytes] = useState<number>(
    () => getTotalCachedThumbnailBytes()
  );

  // Sync subtle region-adaptive accent tint CSS variable to active track or primary selected language
  const activeRegionTintInfo = useMemo(() => {
    const langId = resolvedCurrentTrack
      ? getTrackLanguageId(resolvedCurrentTrack)
      : selectedLanguages[0] || 'pahadi';
    const entry = getLanguageEntry(langId, customLanguages);
    return {
      id: langId,
      label: entry?.shortLabel || entry?.name || 'Pahadi',
      hex: getLanguageAccentHex(langId, customLanguages),
    };
  }, [resolvedCurrentTrack, selectedLanguages, customLanguages]);

  useEffect(() => {
    const root = document.documentElement;
    if (regionAccentTintEnabled) {
      root.style.setProperty('--region-adaptive-accent', activeRegionTintInfo.hex);
    } else {
      root.style.removeProperty('--region-adaptive-accent');
    }
  }, [regionAccentTintEnabled, activeRegionTintInfo.hex]);

  // PWA install & Wake Lock hooks
  const pwa = usePWAInstall();
  const wakeLock = useWakeLock();

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Unified Sleep Timer Countdown with 10-second smooth volume fade-out before pausing
  useEffect(() => {
    if (sleepTimerMode === 'off') {
      sleepDeadlineRef.current = null;
      setSleepTimeRemainingSec(null);
      setSleepFadeGain(1);
      return;
    }
    if (sleepTimerMode === 'end-of-song') {
      sleepDeadlineRef.current = null;
      setSleepTimeRemainingSec(null);
      return;
    }
    if (typeof sleepTimerMode !== 'number' || !Number.isFinite(sleepTimerMode) || sleepTimerMode <= 0) {
      sleepDeadlineRef.current = null;
      setSleepTimeRemainingSec(null);
      setSleepFadeGain(1);
      return;
    }

    const totalMs = sleepTimerMode * 60 * 1000;
    sleepDeadlineRef.current = Date.now() + totalMs;
    setSleepTimeRemainingSec(Math.round(sleepTimerMode * 60));
    setSleepFadeGain(1);

    const interval = window.setInterval(() => {
      const deadline = sleepDeadlineRef.current;
      if (!deadline) return;
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        sleepDeadlineRef.current = null;
        setSleepTimeRemainingSec(null);
        setIsPlaying(false);
        setSleepTimerMode('off');
        setSleepFadeGain(1);
        showToast('Sleep timer gently faded out and paused playback');
        return;
      }

      const nextSec = Math.ceil(remainingMs / 1000);
      setSleepTimeRemainingSec((prev) => (prev === nextSec ? prev : nextSec));

      // 10-second smooth fade-out curve prior to pause
      if (remainingMs <= 10000) {
        const gain = Math.max(0.04, Math.min(1, remainingMs / 10000));
        setSleepFadeGain(gain);
      } else {
        setSleepFadeGain((prev) => (prev === 1 ? prev : 1));
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [sleepTimerMode, showToast]);

  // Reset end-of-song fade indicator when sleep timer mode changes
  useEffect(() => {
    if (sleepTimerMode !== 'end-of-song') {
      setIsEndOfSongSleepFading(false);
    }
  }, [sleepTimerMode]);

  // Combined sleep-timer gain passed into YouTubePlayerEngine (zero per-second App re-renders)
  const effectiveCrossfadeGain = useMemo(() => {
    return Math.max(0.04, Math.min(1, sleepFadeGain));
  }, [sleepFadeGain]);

  const isSleepFadingOut = useMemo(() => {
    if (sleepTimerMode === 'off') return false;
    if (sleepTimerMode === 'end-of-song') {
      return isPlaying && Boolean(resolvedCurrentTrack) && isEndOfSongSleepFading;
    }
    return sleepTimeRemainingSec !== null && sleepTimeRemainingSec <= 10;
  }, [
    sleepTimerMode,
    isPlaying,
    resolvedCurrentTrack,
    isEndOfSongSleepFading,
    sleepTimeRemainingSec,
  ]);

  // Stale-while-revalidate background sync for Audius & Internet Archive copyright-free direct MP3 tracks
  const handleRefreshCopyrightFreeCatalog = useCallback(
    async (force = false) => {
      if (isOffline) return;
      setIsRefreshingCopyrightFree(true);
      try {
        const refreshed = await refreshCopyrightFreeCatalog(force);
        if (refreshed.length > 0) {
          setCopyrightFreeTracks(refreshed);
          if (force) {
            showToast(`Synced ${refreshed.length} copyright-free direct MP3 tracks`);
          }
        }
      } finally {
        setIsRefreshingCopyrightFree(false);
      }
    },
    [isOffline, showToast]
  );

  useEffect(() => {
    if (isOffline) return;
    const timer = window.setTimeout(() => {
      void refreshCopyrightFreeCatalog(false).then((refreshed) => {
        if (refreshed.length > 0) {
          setCopyrightFreeTracks(refreshed);
        }
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isOffline]);

  const handleChangeAudioSourceFilter = useCallback(
    (mode: AudioSourceFilterMode) => {
      setAudioSourceFilter(mode);
      saveAudioSourceFilter(mode);
      showToast(
        mode === 'copyright-free'
          ? 'Source Filter: Copyright-Free Direct MP3 Only'
          : mode === 'regional-mainstream'
            ? 'Source Filter: Regional & Mainstream Only'
            : 'Source Filter: All Sources'
      );
    },
    [showToast]
  );

  const handleChangeStreamQuality = useCallback(
    (mode: StreamQualityMode) => {
      setStreamQuality(mode);
      const mapped = streamQualityToAudioBitrate(mode);
      setAudioQuality(mapped);
      saveStreamQuality(mode);
      showToast(
        mode === 'data-saver'
          ? 'Streaming quality: Data Saver (Low Bandwidth)'
          : mode === 'high-clarity'
            ? 'Streaming quality: High Clarity (320 kbps)'
            : 'Streaming quality: Auto (Adaptive)'
      );
    },
    [showToast]
  );

  const handleToggleCrossfade = useCallback(() => {
    const next = !crossfadeEnabled;
    setCrossfadeEnabled(next);
    saveCrossfadeEnabled(next);
    sharedAudioDspEngine.updateSettings({
      crossfadeSeconds: next ? 3 : 0,
    });
    showToast(
      next
        ? 'Smooth Dual-Deck Crossfade enabled (3s)'
        : 'Smooth Crossfade turned off'
    );
  }, [crossfadeEnabled, showToast]);

  const handleToggleRegionAccentTint = useCallback(() => {
    const next = !regionAccentTintEnabled;
    setRegionAccentTintEnabled(next);
    saveRegionAccentTint(next);
    showToast(
      next
        ? 'Region-adaptive accent tint enabled'
        : 'Standard titanium palette active'
    );
  }, [regionAccentTintEnabled, showToast]);

  const handleChangeBottomNavStyle = useCallback(
    (style: BottomNavStyle) => {
      setBottomNavStyle(style);
      saveBottomNavStyle(style);
      showToast(
        style === 'floating-pill'
          ? 'Bottom Nav: Floating Pill'
          : 'Bottom Nav: Full-Width Docked'
      );
    },
    [showToast]
  );

  const handleChangeCornerRadius = useCallback(
    (scale: CornerRadiusScale) => {
      setCornerRadius(scale);
      saveCornerRadiusScale(scale);
      showToast(
        scale === 'compact'
          ? 'Corner Radius: Compact'
          : scale === 'soft-pill'
            ? 'Corner Radius: Soft Pill'
            : 'Corner Radius: Rounded'
      );
    },
    [showToast]
  );

  const handleSelectEqPreset = useCallback(
    (preset: EqualizerPreset) => {
      const normalized = normalizeEqPreset(preset);
      const nextBands =
        normalized === 'Custom' ? [...eqBands] : getPresetBands(normalized);
      setEqPreset(normalized);
      setEqBands(nextBands);
      saveStoredEqPreset(normalized);
      saveStoredEqBands(nextBands);
      sharedAudioDspEngine.updateSettings({
        eqPreset: mapLegacyEqPresetToDsp(normalized),
        eqBands: nextBands,
      });
      showToast(`Equalizer: ${normalized}`);
    },
    [eqBands, showToast]
  );

  const handleChangeEqBand = useCallback((bandIndex: number, gainDb: number) => {
    setEqBands((prev) => {
      const next = [...prev];
      next[bandIndex] = gainDb;
      saveStoredEqBands(next);
      sharedAudioDspEngine.updateSettings({
        eqPreset: 'Custom',
        eqBands: next,
      });
      return next;
    });
    setEqPreset('Custom');
    saveStoredEqPreset('Custom');
  }, []);

  const handleResetEqFlat = useCallback(() => {
    const flatBands = getPresetBands('Flat');
    setEqPreset('Flat');
    setEqBands(flatBands);
    saveStoredEqPreset('Flat');
    saveStoredEqBands(flatBands);
    sharedAudioDspEngine.updateSettings({
      eqPreset: 'Balanced',
      eqBands: flatBands,
    });
    showToast('Equalizer reset to Balanced');
  }, [showToast]);

  const handleClearCachedMetadata = useCallback(() => {
    clearCachedMetadataStorage();
    clearLatestReleasesCache();
    clearLyricsCache();
    clearAllOfflineCache();
    setLatestSyncedTracks([]);
    setOfflineCachedMap({});
    setTotalThumbnailBlobBytes(0);
    setTrackOverrides({});
    setRecentTrackIds([]);
    setPlayCounts({});
    showToast('Cleared cached metadata · Favorites & languages preserved');
  }, [showToast]);

  const handleResetAllPreferences = useCallback(() => {
    resetAllPreferencesStorage();
    clearLatestReleasesCache();
    clearLyricsCache();
    clearAllOfflineCache();
    setThemePreference('light');
    setVisualStyle('glacier-copper');
    setBottomNavStyle('full-docked');
    setCornerRadius('rounded');
    setRegionAccentTintEnabled(true);
    setStreamQuality('auto');
    setAudioQuality('192kbps');
    setAudioSourceFilter('all');
    setCrossfadeEnabled(true);
    setSleepTimerMode('off');
    setSleepTimeRemainingSec(null);
    setSleepFadeGain(1);
    setEqPreset('Flat');
    setEqBands(getPresetBands('Flat'));
    setBackgroundPlayEnabled(true);
    setSelectedLanguages([]);
    clearArtists();
    setIsArtistPickerOpen(false);
    reopenWelcomeScreen();
    setLatestSyncedTracks([]);
    setLatestReleasesSyncedAt(null);
    setOfflineCachedMap({});
    setTotalThumbnailBlobBytes(0);
    setTrackOverrides({});
    setRecentTrackIds([]);
    setPlayCounts({});
    showToast('All preferences reset to Kafal FM defaults');
  }, [setSelectedLanguages, clearArtists, reopenWelcomeScreen, showToast]);

  // Hydrate offline thumbnails + network listeners
  useEffect(() => {
    void hydrateThumbnailBlobsFromIdb();
    const unsub = subscribeThumbnailBlobUpdates(() => {
      setTotalThumbnailBlobBytes(getTotalCachedThumbnailBytes());
    });
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // --------------------------------------------------------------------------
  // 4. NAVIGATION, FILTERS & MODAL STATE
  // --------------------------------------------------------------------------
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace(/^#\/?/, '').split(/[?&]/)[0];
      if (hash === 'vault') return 'media-player';
      if (
        hash === 'explore' ||
        hash === 'artists' ||
        hash === 'media-player' ||
        hash === 'profile'
      ) {
        return hash;
      }
    }
    return 'explore';
  });
  const [mediaPlayerFocus, setMediaPlayerFocus] = useState<{
    mode: 'music' | 'video';
    musicSource?: 'streaming' | 'local';
    nonce: number;
  } | null>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace(/^#\/?/, '').split(/[?&]/)[0];
      if (hash === 'vault') {
        return { mode: 'music', musicSource: 'streaming', nonce: Date.now() };
      }
    }
    return null;
  });
  const [profileSubTab, setProfileSubTab] = useState<'settings' | 'profile'>(
    'profile'
  );
  const [exploreActiveLanguage, setExploreActiveLanguage] = useState<
    'all' | LanguageId
  >('all');
  const [activeGenreShuffle, setActiveGenreShuffle] = useState<{
    genre: string;
    count: number;
  } | null>(null);
  const [exploreSongQuery, setExploreSongQuery] = useState('');
  const [selectedExploreGenres, setSelectedExploreGenres] = useState<string[]>(
    []
  );
  const [exploreSortBy, setExploreSortBy] =
    useState<ExploreSortOption>('newest');
  const [selectedPlaylist, setSelectedPlaylist] =
    useState<CuratedPlaylist | null>(null);
  const [exploreSubPanel, setExploreSubPanel] =
    useState<ExploreSubPanel>('none');
  const [selectedDecade, setSelectedDecade] = useState<DecadeBucketId>('all');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [savedAlbumIds, setSavedAlbumIds] = useState<string[]>(() =>
    readSavedAlbumIds()
  );
  const [customUserAlbums, setCustomUserAlbums] = useState<
    CustomUserAlbumRecord[]
  >(() => readCustomUserAlbums());
  const [activeDetailAlbum, setActiveDetailAlbum] =
    useState<CatalogAlbum | null>(null);
  const [isCreateAlbumOpen, setIsCreateAlbumOpen] = useState(false);
  const [searchFilterTab, setSearchFilterTab] = useState<
    'all' | 'songs' | 'albums' | 'artists'
  >('all');
  const allScopedAlbumsRef = useRef<CatalogAlbum[]>([]);
  const allTracksRef = useRef<Track[]>([]);

  // Artists tab state
  const [selectedArtist, setSelectedArtist] = useState<ArtistProfile | null>(
    null
  );
  const [artistQuery, setArtistQuery] = useState('');
  const [artistOnlyFollowing, setArtistOnlyFollowing] = useState(false);
  const [artistLanguageFilter, setArtistLanguageFilter] = useState<
    'all' | LanguageId
  >('all');
  const [artistSongCounts, setArtistSongCounts] = useState<
    Record<string, number>
  >({});
  const [recentArtistSearches, setRecentArtistSearches] = useState<string[]>(
    () => readRecentArtistSearches()
  );
  const [recentDiscoveredArtists, setRecentDiscoveredArtists] = useState<
    ArtistProfile[]
  >(() => readRecentDiscoveredArtists());

  // Keep quick-tap Explore language filter synced if user edits selectedLanguages in Settings
  useEffect(() => {
    if (exploreActiveLanguage === 'all') return;
    const activeNormalized = new Set(selectedLanguages.map(normalizeLanguageId));
    if (!activeNormalized.has(normalizeLanguageId(exploreActiveLanguage))) {
      setExploreActiveLanguage('all');
    }
  }, [selectedLanguages, exploreActiveLanguage]);

  // Keep Artists quick-jump language filter valid when switching scope or selected languages
  useEffect(() => {
    if (artistLanguageFilter === 'all') return;
    if (artistScopeMode === 'my-languages') {
      const activeNormalized = new Set(
        selectedLanguages.map(normalizeLanguageId)
      );
      if (!activeNormalized.has(normalizeLanguageId(artistLanguageFilter))) {
        setArtistLanguageFilter('all');
      }
    }
  }, [artistScopeMode, selectedLanguages, artistLanguageFilter]);

  // Prune selectedArtists in localStorage whenever selectedLanguages changes so orphaned artists never bias Explore or sync
  const handleUpdateSelectedLanguages = useCallback(
    (nextLanguages: LanguageId[]): LanguageId[] => {
      const saved = setSelectedLanguages(nextLanguages);
      const artistById = new Map<string, ArtistProfile>();
      for (const a of allArtists) {
        if (a?.id) artistById.set(a.id, a);
      }
      const prunedArtists = selectedArtists.filter((id) => {
        const profile = artistById.get(id);
        return !!profile && artistMatchesSelectedLanguages(profile, saved);
      });
      if (prunedArtists.length !== selectedArtists.length) {
        setSelectedArtists(prunedArtists);
      }
      if (
        exploreActiveLanguage !== 'all' &&
        !saved.map(normalizeLanguageId).includes(normalizeLanguageId(exploreActiveLanguage))
      ) {
        setExploreActiveLanguage('all');
      }
      if (
        artistLanguageFilter !== 'all' &&
        !saved.map(normalizeLanguageId).includes(normalizeLanguageId(artistLanguageFilter))
      ) {
        setArtistLanguageFilter('all');
      }
      setActiveRadioStationId(null);
      setActiveAutoMixId(null);
      setActiveGenreShuffle(null);
      return saved;
    },
    [
      setSelectedLanguages,
      allArtists,
      selectedArtists,
      setSelectedArtists,
      exploreActiveLanguage,
      artistLanguageFilter,
    ]
  );

  // Vault tab state
  const [vaultSubTab, setVaultSubTab] = useState<VaultSubTab>('liked');

  // Search modal state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchQueryRef = useRef('');
  searchQueryRef.current = searchQuery;
  const discoverSeqRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [isDiscoveringInternet, setIsDiscoveringInternet] = useState(false);
  const [internetDiscoveredTrack, setInternetDiscoveredTrack] =
    useState<Track | null>(null);

  const handleSearchChange = useCallback((nextQuery: string) => {
    discoverSeqRef.current += 1;
    setSearchQuery(nextQuery);
    setInternetDiscoveredTrack(null);
    setIsDiscoveringInternet(false);
  }, []);

  // Track recent search queries (debounced) so the AI curator learns from searches
  const [recentSearchQueries, setRecentSearchQueries] = useState<string[]>(() =>
    readRecentSearches()
  );
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 3) return;
    const t = window.setTimeout(() => {
      recordRecentSearch(trimmed);
      setRecentSearchQueries(readRecentSearches());
    }, 900);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  // Add Song & Community Free Modals
  const [isAddSongOpen, setIsAddSongOpen] = useState(false);
  const [communityModal, setCommunityModal] = useState<
    null | 'submit-indie' | 'credits'
  >(null);
  const [indieForm, setIndieForm] = useState({
    artistName: '',
    songTitle: '',
    dialect: 'Garhwali' as RegionType,
    youtubeOrAudioLink: '',
    licenseNote: 'Artist-Approved (100% Free Stream)',
  });

  // Sync top-level tab navigation with hash URL (#explore, #artists, #vault, #profile)
  // so navigation stays 100% relative/hash-safe inside Capacitor Android packages.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetHash = `#${activeTab}`;
    if (window.location.hash !== targetHash) {
      try {
        window.history.replaceState(null, '', targetHash);
      } catch {
        window.location.hash = targetHash;
      }
    }
  }, [activeTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, '').split(/[?&]/)[0];
      if (hash === 'vault') {
        setMediaPlayerFocus({ mode: 'music', musicSource: 'streaming', nonce: Date.now() });
        setActiveTab('media-player');
        return;
      }
      if (
        hash === 'explore' ||
        hash === 'artists' ||
        hash === 'media-player' ||
        hash === 'profile'
      ) {
        setActiveTab(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Synchronous persistence flush triggered on Android backgrounding / pagehide / beforeunload
  const flushPersistedAppState = useCallback(() => {
    try {
      if (selectedLanguages.length > 0) {
        saveSelectedLanguages(selectedLanguages, {
          markOnboardingCompleted: onboardingCompleted,
        });
      }
      const serializedTitles = JSON.stringify(customSongNames);
      localStorage.setItem(CUSTOM_SONG_NAMES_KEY, serializedTitles);
      localStorage.setItem(CUSTOM_TITLES_KEY, serializedTitles);
      void saveCustomPlaylistsToIdb(customPlaylists);
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
      localStorage.setItem(
        FOLLOWED_ARTISTS_KEY,
        JSON.stringify(followedArtists)
      );
      localStorage.setItem(RECENT_TRACKS_KEY, JSON.stringify(recentTrackIds));
      localStorage.setItem(PLAY_COUNTS_KEY, JSON.stringify(playCounts));
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      localStorage.setItem(STYLE_STORAGE_KEY, visualStyle);
      saveThemePreference(themePreference);
    } catch {
      // ignore storage quota errors
    }
  }, [
    selectedLanguages,
    onboardingCompleted,
    customSongNames,
    customPlaylists,
    favorites,
    followedArtists,
    recentTrackIds,
    playCounts,
    theme,
    visualStyle,
    themePreference,
  ]);

  // Android hardware back-button hierarchy: dismiss modals -> full-screen Now Playing
  // -> artist profile -> explore sub-panel -> Explore root tab -> double-tap to exit.
  const handleAndroidBackPress = useCallback((): boolean => {
    if (isQuickLanguageEditorOpen) {
      setIsQuickLanguageEditorOpen(false);
      return true;
    }
    if (isArtistPickerOpen) {
      setIsArtistPickerOpen(false);
      return true;
    }
    if (isPalettePickerOpen) {
      setIsPalettePickerOpen(false);
      return true;
    }
    if (isCreateAlbumOpen) {
      setIsCreateAlbumOpen(false);
      return true;
    }
    if (activeDetailAlbum !== null) {
      setActiveDetailAlbum(null);
      return true;
    }
    if (communityModal !== null) {
      setCommunityModal(null);
      return true;
    }
    if (isSearchOpen) {
      setIsSearchOpen(false);
      return true;
    }
    if (isAddSongOpen) {
      setIsAddSongOpen(false);
      return true;
    }
    if (selectedPlaylist !== null) {
      setSelectedPlaylist(null);
      return true;
    }
    if (selectedAlbumId !== null) {
      setSelectedAlbumId(null);
      return true;
    }
    if (isFullScreenOpen) {
      setIsFullScreenOpen(false);
      return true;
    }
    if (selectedArtist !== null) {
      setSelectedArtist(null);
      return true;
    }
    if (activeTab === 'explore' && exploreSubPanel !== 'none') {
      setExploreSubPanel('none');
      return true;
    }
    if (activeTab !== 'explore') {
      setActiveTab('explore');
      return true;
    }
    return false;
  }, [
    isCreateAlbumOpen,
    activeDetailAlbum,
    isQuickLanguageEditorOpen,
    isArtistPickerOpen,
    isPalettePickerOpen,
    communityModal,
    isSearchOpen,
    isAddSongOpen,
    selectedPlaylist,
    selectedAlbumId,
    isFullScreenOpen,
    selectedArtist,
    activeTab,
    exploreSubPanel,
  ]);

  useAndroidBackNavigation({
    onBackPress: handleAndroidBackPress,
    onFlushPersistState: flushPersistedAppState,
    onRootBackHint: showToast,
  });

  /**
   * Strict Selected-Language & Fresh-2026 Feed Engine:
   * Fetches latest 2026 releases strictly for `kafal_user_languages` via auto-sync
   * YouTube RSS + search queries, sorts newest release date descending, and caches
   * results in `localStorage` with a 12-hour TTL (`force=true` bypasses TTL).
   */
  const didInitialAppOpenFreshSyncRef = useRef(false);

  const refreshLatestReleases = useCallback(
    async (force = false, silent = false): Promise<Track[]> => {
      if (force) {
        setExploreImpressionsSnapshot(readRecentExploreImpressions());
        setRecentPlayedIds(readRecentPlayedIds());
        setExploreRotationEpoch((prev) => prev + 1);
      }
      const targetLanguages = [...selectedLanguages];
      const targetArtists = [...selectedArtists];
      const cached = readLatestReleasesCache(targetLanguages, targetArtists);

      if (!force && isLatestReleasesCacheFresh(cached)) {
        const cleanCached = filterCleanSingleTracks(
          cached!.tracks.map((t) => sanitizeTrackMetadata(t))
        ).filter(
          (t) =>
            hasCleanTrackIdentity(t) &&
            isTrustedOfficialTrack(t, targetArtists, allArtists)
        );
        const scopedCached = sortTracksNewestFirst(
          targetLanguages.length > 0
            ? cleanCached.filter((t) =>
                trackMatchesSelectedLanguages(t, targetLanguages)
              )
            : cleanCached
        );
        setLatestSyncedTracks(scopedCached);
        setLatestReleasesSyncedAt(cached!.fetchedAt);
        return scopedCached;
      }

      if (isOffline) {
        if (cached?.tracks?.length) {
          const cleanCached = filterCleanSingleTracks(cached.tracks);
          setLatestSyncedTracks(sortTracksNewestFirst(cleanCached));
          setLatestReleasesSyncedAt(cached.fetchedAt);
          return cleanCached;
        }
        return [];
      }

      const requestId = ++latestReleasesRequestIdRef.current;
      setIsRefreshingLatestReleases(true);

      try {
        const targetYear = Math.max(2026, getCurrentYear());
        const autoSync = await fetchAutoSyncDiscoveryFeed({
          languages: targetLanguages,
          artists: selectedArtistNames,
          year: targetYear,
          force,
        });

        let rawMatches: LiveYouTubeMatch[] = autoSync.songs || [];

        // Fallback to direct per-artist & per-language 2026 YouTube search if auto-sync returned empty
        if (rawMatches.length === 0) {
          const querySpecs = getFreshFetchQueriesForSelectedLanguages(
            targetLanguages,
            customLanguages,
            selectedArtistNames
          ).slice(0, 5);
          const batches = await Promise.allSettled(
            querySpecs.map(async (spec) => {
              const items = await searchLiveYouTubeMatches(spec.query, []);
              return items.slice(0, 4).map((item) => ({
                ...item,
                languageId: spec.languageId,
                releaseYear: item.releaseYear,
              }));
            })
          );
          rawMatches = batches.flatMap((b) =>
            b.status === 'fulfilled' ? b.value : []
          );
        }

        if (requestId !== latestReleasesRequestIdRef.current) {
          return [];
        }

        const baseTs = Date.now();
        const builtTracks = filterCleanSingleTracks(
          rawMatches.map((item, idx) => {
            const built = sanitizeTrackMetadata(
              buildTrackFromLiveMatch(
                item,
                undefined,
                undefined,
                baseTs - idx,
                item.languageId
              )
            );
            const parsedYear = Number(built.releaseYear) || 0;
            return {
              ...built,
              releaseYear: parsedYear > 0 ? String(parsedYear) : '',
              releaseDateTag: parsedYear > 0 ? `${parsedYear} Drop` : '',
              isLatestRelease: parsedYear >= targetYear,
            };
          })
        ).filter(
          (t) =>
            hasCleanTrackIdentity(t) &&
            isTrustedOfficialTrack(t, targetArtists, allArtists)
        );

        const strictlyScoped =
          targetLanguages.length > 0
            ? builtTracks.filter((t) =>
                trackMatchesSelectedLanguages(t, targetLanguages)
              )
            : builtTracks;

        const sortedNewest = sortTracksNewestFirst(
          mergeUniqueTracks(strictlyScoped, [])
        );

        if (sortedNewest.length > 0) {
          preloadArtwork(sortedNewest.map((t) => getInstantArtwork(t)));
          const written = writeLatestReleasesCache(
            targetLanguages,
            sortedNewest,
            targetArtists
          );
          setLatestSyncedTracks(sortedNewest);
          setLatestReleasesSyncedAt(written.fetchedAt);
          if (force && !silent) {
            setExploreImpressionsSnapshot(readRecentExploreImpressions());
            setExploreRotationEpoch((prev) => prev + 1);
            showToast(
              `Refreshed ${sortedNewest.length} latest ${targetYear} releases`
            );
          }
        } else {
          // Stamp current sync time even when curated 2026 drops are already up-to-date
          setLatestReleasesSyncedAt(Date.now());
          if (force) {
            setExploreImpressionsSnapshot(readRecentExploreImpressions());
            setExploreRotationEpoch((prev) => prev + 1);
          }
        }
        return sortedNewest;
      } catch {
        setLatestReleasesSyncedAt((prev) => prev ?? Date.now());
        return cached?.tracks ? filterCleanSingleTracks(cached.tracks) : [];
      } finally {
        if (requestId === latestReleasesRequestIdRef.current) {
          setIsRefreshingLatestReleases(false);
        }
      }
    },
    [
      selectedLanguages,
      selectedArtists,
      selectedArtistNames,
      allArtists,
      customLanguages,
      isOffline,
      showToast,
    ]
  );

  const handleRefreshCatalogAndClearStaleCache = useCallback(() => {
    clearCachedMetadataStorage();
    clearLatestReleasesCache();
    clearLyricsCache();
    setTrackOverrides({});
    setExploreImpressionsSnapshot(readRecentExploreImpressions());
    setExploreRotationEpoch((prev) => prev + 1);
    if (isOffline) {
      showToast('Cleared stale caches (offline mode)');
      return;
    }
    void refreshLatestReleases(true);
    void handleRefreshCopyrightFreeCatalog(true);
    showToast('Refreshing catalog and cleared stale caches');
  }, [isOffline, refreshLatestReleases, handleRefreshCopyrightFreeCatalog, showToast]);

  // Immediately refresh all Explore shelves & drop stale synced tracks whenever selectedLanguages or selectedArtists change
  const selectedLanguagesKey = selectedLanguages.join(',');
  const selectedArtistsKey = selectedArtists.join(',');
  useEffect(() => {
    const cached = readLatestReleasesCache(selectedLanguages, selectedArtists);
    const strictCached = cached?.tracks
      ? sortTracksNewestFirst(
          filterCleanSingleTracks(
            filterTracksBySelectedLanguagesStrict(
              cached.tracks.map((t) => sanitizeTrackMetadata(t)),
              selectedLanguages
            )
          ).filter(
            (t) =>
              hasCleanTrackIdentity(t) &&
              isTrustedOfficialTrack(t, selectedArtists, allArtists)
          )
        )
      : [];
    setLatestSyncedTracks(strictCached);
    setLatestReleasesSyncedAt(strictCached.length > 0 ? cached?.fetchedAt || null : null);
    setExploreImpressionsSnapshot(readRecentExploreImpressions());
    setSelectedExploreGenres([]);
    setSelectedPlaylist(null);
    setActiveMix((prev) =>
      prev &&
      selectedLanguages.length > 0 &&
      !isValidTrackForLanguages(prev.seedTrack, selectedLanguages)
        ? null
        : prev
    );
    // Prune any non-selected language or ad/filler tracks from activeQueue immediately
    if (selectedLanguages.length > 0 && activeQueueRef.current.length > 0) {
      const currentActive =
        currentIndexRef.current >= 0
          ? activeQueueRef.current[currentIndexRef.current]
          : null;
      const validQueue = activeQueueRef.current.filter((t) =>
        isValidTrackForLanguages(t, selectedLanguages)
      );
      if (validQueue.length !== activeQueueRef.current.length) {
        const nextIdx = currentActive
          ? validQueue.findIndex((t) => t.id === currentActive.id)
          : -1;
        activeQueueRef.current = validQueue;
        unshuffledQueueRef.current = unshuffledQueueRef.current.filter((t) =>
          isValidTrackForLanguages(t, selectedLanguages)
        );
        currentIndexRef.current =
          validQueue.length === 0 ? -1 : nextIdx >= 0 ? nextIdx : 0;
        setActiveQueue(validQueue);
        setCurrentIndex(currentIndexRef.current);
        if (validQueue.length === 0) {
          setIsPlaying(false);
        }
      }
    }
  }, [
    selectedLanguagesKey,
    selectedArtistsKey,
    selectedLanguages,
    selectedArtists,
    allArtists,
  ]);

  // Auto-refresh Fresh 2026 Drops on initial app open (silently updating "Synced just now"),
  // and honor cache TTL on subsequent language updates
  useEffect(() => {
    if (showWelcomeScreen) return;
    if (!didInitialAppOpenFreshSyncRef.current) {
      didInitialAppOpenFreshSyncRef.current = true;
      void refreshLatestReleases(true, true);
      return;
    }
    void refreshLatestReleases(false, true);
  }, [refreshLatestReleases, showWelcomeScreen]);

  const lastTimeUpdateRef = useRef<number>(0);

  const handleToggleBackgroundPlay = useCallback(() => {
    const next = !backgroundPlayEnabled;
    setBackgroundPlayEnabled(next);
    try {
      localStorage.setItem('kafal_fm_background_play_v1', String(next));
    } catch {
      // ignore
    }
    showToast(
      next
        ? 'Background Play enabled — music continues when minimized'
        : 'Background Play paused when app is hidden'
    );
  }, [backgroundPlayEnabled, showToast]);

  // --------------------------------------------------------------------------
  // 5. CORE PLAYBACK & QUEUE HANDLERS
  // --------------------------------------------------------------------------
  const recordRecentlyPlayed = useCallback((track: Track) => {
    setRecentTrackIds((prev) => {
      const next = [track.id, ...prev.filter((id) => id !== track.id)].slice(
        0,
        24
      );
      return next;
    });
    setPlayCounts((prev) => ({
      ...prev,
      [track.id]: (prev[track.id] || 0) + 1,
    }));
  }, []);

  const lastTrackEndedAtRef = useRef<number>(0);

  const activateTrackSession = useCallback(
    (track: Track, startAtSeconds?: number, forceSeekReset = false) => {
      setHasUserInitiatedPlayback(true);
      setIsPlaying(true);
      setIsMiniPlayerCollapsed(false);
      setActiveMediaOverride(null);
      const trackDur = track.durationSeconds || 240;
      durationRef.current = trackDur;
      const initialTime =
        typeof startAtSeconds === 'number' && startAtSeconds > 0
          ? startAtSeconds
          : 0;
      lastTimeUpdateRef.current = initialTime;
      resetPlaybackProgress(trackDur, track.id);
      setPlaybackBuffering(true, track.id);
      if (initialTime > 0) {
        updatePlaybackProgress(initialTime, trackDur, track.id);
      }
      if (initialTime > 0 || forceSeekReset) {
        setSeekRequest({ time: initialTime, timestamp: Date.now() });
      } else {
        setSeekRequest(null);
      }
      setActiveMix((prev) =>
        prev && prev.isPahadiMix !== isPahadiTrack(track) ? null : prev
      );
      completed70TrackIdRef.current = null;
      recordRecentlyPlayed(track);
      recordExploreTrackPlayed(track);
      recordSignalPlayStart(track);
      recordMixPlayStart(track);
      setTasteProfile(recordTastePlayedTrack(track));
      setRecentPlayedIds(readRecentPlayedIds());

      // Refresh recommendations automatically in the background after every 5 songs played
      songsPlayedSinceRefreshRef.current += 1;
      if (songsPlayedSinceRefreshRef.current >= 5) {
        songsPlayedSinceRefreshRef.current = 0;
        globalThis.setTimeout(() => {
          setPersonalizationRevision((v) => v + 1);
        }, 0);
      }

      // Defer non-essential enrichment & offline caching so audio start gets 100% network & CPU priority
      if (deferredActivateTimerRef.current !== null) {
        globalThis.clearTimeout(deferredActivateTimerRef.current);
        deferredActivateTimerRef.current = null;
      }
      deferredActivateTimerRef.current = globalThis.setTimeout(() => {
        deferredActivateTimerRef.current = null;
        // Background free API enrichment (Deezer, 7-day IndexedDB cache, zero keys)
        if (!isCopyrightFreeTrack(track)) {
          const artistName = parseTrackEntities(track).primaryArtist || track.artist;
          if (artistName) {
            void enrichArtistInBackground(artistName);
          }
          void enrichTrackSimilarityInBackground(track);
        }

        // Auto-cache offline only if ToS-compliant (allowOffline: true)
        if (autoCacheEnabled && canSaveTrackOffline(track)) {
          try {
            cacheTrackInLocalStorage(track);
            setOfflineCachedMap(getAllOfflineCachedTracks());
          } catch {
            // ignore
          }
        }
      }, 1200);

      setWebSources(track.sources || []);
    },
    [autoCacheEnabled, recordRecentlyPlayed]
  );

  const handleSelectTrack = useCallback(
    (
      track: Track,
      customQueue?: Track[],
      startAtSeconds?: number,
      scopeMode: 'track-language' | 'selected-languages' = 'track-language',
      autoMixId: string | null = null
    ) => {
      setPlaybackTrigger('user-tap');
      markTrackTap(getCanonicalTrackKey(track), track.title);
      if (track.youtubeId) {
        cacheResolvedVideoId(track);
      }

      // Local device audio files (blob: ObjectURL) and user-imported custom/Spotify playlist tracks play immediately with their full queue
      if (
        track.audioUrl?.startsWith('blob:') ||
        (track.isCustom &&
          customQueue &&
          customQueue.length > 0 &&
          (track.id.startsWith('sp-') ||
            track.albumId?.startsWith('sp-') ||
            track.languageLabel === 'Spotify Import' ||
            !isValidTrackForLanguages(track, selectedLanguages)))
      ) {
        const rawLocalSource =
          customQueue && customQueue.length > 0
            ? customQueue
            : sessionLocalTracks.length > 0
              ? sessionLocalTracks
              : [track];
        const localSource = normalizeQueueWithCanonicalKeys(rawLocalSource);
        const targetKey = getCanonicalTrackKey(track);
        const foundIdx = findTrackIndexByKey(localSource, targetKey, track.id);
        const nextQueue = foundIdx >= 0 ? localSource : [track, ...localSource];
        const nextIndex = foundIdx >= 0 ? foundIdx : 0;
        const selectedTrack = nextQueue[nextIndex] || track;
        unshuffledQueueRef.current = nextQueue;
        activeQueueRef.current = nextQueue;
        currentIndexRef.current = nextIndex;
        currentTrackKeyRef.current = getCanonicalTrackKey(selectedTrack);
        audioEngine.beginTrackSelection(selectedTrack, nextQueue);
        setActiveAutoMixId(autoMixId);
        setActiveGenreShuffle(null);
        setActiveQueue(nextQueue);
        setCurrentIndex(nextIndex);
        activateTrackSession(selectedTrack, startAtSeconds);
        return;
      }

      // Build a strictly language-scoped activeQueue so Next / Up Next stay language-clean,
      // while ALWAYS preserving and playing the tapped track itself.
      const normalizedSource = normalizeQueueWithCanonicalKeys(
        customQueue && customQueue.length > 0 ? customQueue : modeTracks
      );
      let baseQueue = normalizeQueueWithCanonicalKeys(
        buildLanguageScopedQueue({
          track,
          sourceQueue: normalizedSource,
          catalogPool: modeTracks,
          selectedLanguages,
          scopeMode,
        })
      );
      const requestedKey = getCanonicalTrackKey(track);
      const baseIdx = findTrackIndexByKey(baseQueue, requestedKey, track.id);
      if (baseIdx === -1) {
        baseQueue = [track, ...baseQueue];
      }
      const targetTrack = baseIdx >= 0 ? baseQueue[baseIdx] : track;
      const targetKey = getCanonicalTrackKey(targetTrack);

      // Always store the clean unshuffled order so toggling Shuffle Off restores it.
      // When Shuffle is active, pre-shuffle deterministically with targetTrack pinned at index 0
      // so Up Next (`activeQueue.slice(currentIndex + 1)`), Next, and Previous match 100%.
      unshuffledQueueRef.current = baseQueue;
      let nextQueue =
        isShuffleRef.current && baseQueue.length > 1
          ? createDeterministicShuffledQueue(baseQueue, targetTrack)
          : baseQueue;
      const foundIdx = findTrackIndexByKey(nextQueue, targetKey, targetTrack.id);
      let nextIndex = foundIdx >= 0 ? foundIdx : 0;

      if (isSmartShuffleRef.current && !isCopyrightFreeTrack(targetTrack)) {
        const smartResult = buildSmartShuffleQueue({
          baseQueue: nextQueue,
          currentIndex: nextIndex,
          catalogPool: modeTracks,
          selectedLanguages,
          selectedArtistNames,
          tasteProfile,
        });
        nextQueue = smartResult.queue;
        nextIndex = smartResult.currentIndex;
        setSmartShuffleTrackIds(smartResult.wovenTrackIds);
      } else {
        setSmartShuffleTrackIds([]);
      }

      activeQueueRef.current = nextQueue;
      currentIndexRef.current = nextIndex;
      currentTrackKeyRef.current = targetKey;
      audioEngine.beginTrackSelection(targetTrack, nextQueue);
      setActiveAutoMixId(autoMixId);
      setActiveGenreShuffle(null);
      setActiveQueue(nextQueue);
      setCurrentIndex(nextIndex);
      activateTrackSession(targetTrack, startAtSeconds);
    },
    [
      modeTracks,
      selectedLanguages,
      selectedArtistNames,
      tasteProfile,
      sessionLocalTracks,
      activateTrackSession,
      showToast,
    ]
  );

  const handleImportLocalAudioFiles = useCallback(
    (files: FileList) => {
      const picked = Array.from(files).filter(
        (file) =>
          file.type.startsWith('audio/') ||
          /\.(mp3|m4a|wav|ogg|aac|flac|opus|webm)$/i.test(file.name)
      );
      if (picked.length === 0) {
        showToast('Select audio files (MP3, M4A, WAV, FLAC, OGG)');
        return;
      }

      const primaryLangId = selectedLanguages[0] || 'hindi';
      const langEntry = getLanguageEntry(primaryLangId);
      const langLabel = langEntry?.shortLabel || 'Local Audio';
      const now = Date.now();

      const created: Track[] = picked.map((file, idx) => {
        const objectUrl = URL.createObjectURL(file);
        sessionLocalBlobUrlsRef.current.add(objectUrl);

        const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
        const dashSplit = baseName.split(/\s+[-–—]\s+/);
        const artist =
          dashSplit.length >= 2 && dashSplit[0].trim()
            ? dashSplit[0].trim()
            : 'Local Device Audio';
        const title =
          dashSplit.length >= 2 && dashSplit.slice(1).join(' - ').trim()
            ? dashSplit.slice(1).join(' - ').trim()
            : baseName || `Audio Track ${idx + 1}`;
        const id = `local-file-${now}-${idx}-${Math.random().toString(36).slice(2, 7)}`;

        // Probe real track duration asynchronously in background
        try {
          const probe = new Audio(objectUrl);
          probe.preload = 'metadata';
          probe.addEventListener(
            'loadedmetadata',
            () => {
              if (Number.isFinite(probe.duration) && probe.duration > 1) {
                const dur = Math.round(probe.duration);
                setSessionLocalTracks((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, durationSeconds: dur } : item
                  )
                );
              }
            },
            { once: true }
          );
        } catch {
          // ignore duration probe errors
        }

        return {
          id,
          title,
          devanagariTitle: title,
          artist,
          artistId: 'local-device-artist',
          albumId: 'local-device-album',
          albumTitle: 'Local Device Audio',
          releaseYear: String(new Date().getFullYear()),
          releaseDateTag: 'Local File',
          addedAt: now + idx,
          valley: 'Local Device',
          era: 'Modern Indie',
          region: (langEntry?.shortLabel as Track['region']) || 'Global',
          language: langEntry?.name || 'Local Audio',
          languageId: primaryLangId,
          languageGroup: langEntry?.languageGroup || 'other',
          languageLabel: langLabel,
          dialect: 'Local Audio',
          folkForm: 'Local Audio File',
          instruments: [],
          youtubeId: '',
          audioUrl: objectUrl,
          audioSource: 'cc0-starter',
          license: 'CC0',
          allowOffline: true,
          sourceName: 'Local Device',
          durationSeconds: 180,
          moods: ['roadtrip'],
          culturalNote: 'Imported locally from your device.',
          lyrics: { devanagari: [], romanized: [], meaning: [] },
          credits: {
            leadSingers: artist,
            coSingers: '',
            lyricist: '',
            composer: artist,
            arranger: '',
            studio: 'Local Device',
            label: 'Local Audio',
            director: '',
            cast: '',
          },
          behindTheScenes: {
            originAndInspiration: 'Loaded from local device storage.',
            makingAndAnecdotes: 'Plays natively via HTML5 audio.',
          },
          glossary: [],
          musicology: {
            folkFormDescription: 'Local Audio File',
            bpm: 100,
            taal: '4/4',
            raagInfluence: 'Local',
            instrumentRoles: [],
          },
          mediaAppearances: [],
          isCustom: true,
        };
      });

      const nextList = [...created, ...sessionLocalTracks];
      setSessionLocalTracks(nextList);
      handleSelectTrack(created[0], nextList);
      showToast(
        `Playing ${created.length} local audio ${created.length === 1 ? 'file' : 'files'}`
      );
    },
    [selectedLanguages, sessionLocalTracks, handleSelectTrack, showToast]
  );

  const handleRemoveLocalAudioTrack = useCallback((trackId: string) => {
    setSessionLocalTracks((prev) => {
      const target = prev.find((t) => t.id === trackId);
      if (target?.audioUrl?.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.audioUrl);
        } catch {
          // ignore
        }
        sessionLocalBlobUrlsRef.current.delete(target.audioUrl);
      }
      return prev.filter((t) => t.id !== trackId);
    });
  }, []);

  // Clicking "Play Mix" or "Play All" on any Explore shelf queues ONLY those
  // strictly language-filtered shelf tracks into activeQueue with zero outside padding.
  const handlePlayShelfMix = useCallback(
    (shelfTracks: Track[]) => {
      const strictTracks = filterTracksBySelectedLanguagesStrict(
        shelfTracks,
        selectedLanguages
      );
      if (strictTracks.length === 0) return;
      handleSelectTrack(
        strictTracks[0],
        strictTracks,
        undefined,
        'selected-languages',
        null
      );
    },
    [selectedLanguages, handleSelectTrack]
  );

  // Tapping an Editorial or "More like [Artist]" Mix card loads that exact mix's
  // strictly language-locked track list into activeQueue starting at index 0.
  const handlePlayAutoMix = useCallback(
    (mix: AutoMixCard) => {
      const strictTracks = filterTracksBySelectedLanguagesStrict(
        mix.tracks,
        selectedLanguages
      );
      if (strictTracks.length === 0) return;

      const activeTrack =
        currentIndexRef.current >= 0
          ? activeQueueRef.current[currentIndexRef.current]
          : null;
      if (
        activeAutoMixId === mix.id &&
        activeTrack &&
        strictTracks.some((t) => t.id === activeTrack.id)
      ) {
        setIsPlaying((prev) => !prev);
        return;
      }

      handleSelectTrack(
        strictTracks[0],
        strictTracks,
        0,
        'selected-languages',
        mix.id
      );
      showToast(`Playing ${mix.title}`);
    },
    [activeAutoMixId, selectedLanguages, handleSelectTrack, showToast]
  );

  // Select a track directly inside the existing activeQueue (e.g. from Up Next)
  // without reconstructing or reordering activeQueue.
  const handleSelectQueueIndex = useCallback(
    (targetIndex: number) => {
      const q = activeQueueRef.current;
      if (q.length === 0) return;
      setPlaybackTrigger('user-tap');
      const safeIndex = ((targetIndex % q.length) + q.length) % q.length;
      const sameTrack = safeIndex === currentIndexRef.current;
      const targetTrack = q[safeIndex];
      if (targetTrack) {
        markTrackTap(getCanonicalTrackKey(targetTrack), targetTrack.title);
      }
      currentIndexRef.current = safeIndex;
      setCurrentIndex(() => safeIndex);
      activateTrackSession(targetTrack, 0, sameTrack);
    },
    [activateTrackSession]
  );

  // Reorder tracks inside activeQueue (drag-to-reorder / move up-down in Up Next)
  // while keeping currentIndex pointing to the currently playing track.
  const handleReorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    const q = activeQueueRef.current;
    if (
      q.length < 2 ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= q.length ||
      toIndex >= q.length
    ) {
      return;
    }
    const next = [...q];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    const prevCurrent = currentIndexRef.current;
    let nextCurrent = prevCurrent;
    if (prevCurrent === fromIndex) {
      nextCurrent = toIndex;
    } else if (fromIndex < prevCurrent && toIndex >= prevCurrent) {
      nextCurrent = prevCurrent - 1;
    } else if (fromIndex > prevCurrent && toIndex <= prevCurrent) {
      nextCurrent = prevCurrent + 1;
    }

    activeQueueRef.current = next;
    currentIndexRef.current = nextCurrent;
    setActiveQueue(next);
    setCurrentIndex(nextCurrent);
  }, []);

  const handleDismissPlayer = useCallback(() => {
    activeQueueRef.current = [];
    unshuffledQueueRef.current = [];
    currentIndexRef.current = -1;
    setIsPlaying(false);
    setIsFullScreenOpen(false);
    setIsMiniPlayerCollapsed(false);
    setActiveAutoMixId(null);
    setActiveGenreShuffle(null);
    setActiveQueue([]);
    setCurrentIndex(-1);
    resetPlaybackProgress(240, null);
    setSeekRequest(null);
  }, []);

  const handlePlayCopyrightFreeTrack = useCallback(
    (track: Track, queue: Track[]) => {
      setPlaybackTrigger('user-tap');
      const cleanQueue = queue.length > 0 ? queue : [track];
      const idx = Math.max(
        0,
        cleanQueue.findIndex((t) => t.id === track.id)
      );
      unshuffledQueueRef.current = cleanQueue;
      activeQueueRef.current = cleanQueue;
      currentIndexRef.current = idx;
      setActiveAutoMixId(null);
      setActiveRadioStationId(null);
      setActiveQueue(cleanQueue);
      setCurrentIndex(idx);
      activateTrackSession(cleanQueue[idx] || track, 0, true);
    },
    [activateTrackSession]
  );

  const handlePlayPause = useCallback(() => {
    setHasUserInitiatedPlayback(true);
    if (!resolvedCurrentTrack) {
      if (audioSourceFilter === 'copyright-free' && copyrightFreeTracks[0]) {
        handlePlayCopyrightFreeTrack(copyrightFreeTracks[0], copyrightFreeTracks);
        return;
      }
      if (modeTracks[0]) {
        handleSelectTrack(modeTracks[0], modeTracks);
      }
      return;
    }
    setIsPlaying((prev) => !prev);
  }, [
    resolvedCurrentTrack,
    audioSourceFilter,
    copyrightFreeTracks,
    handlePlayCopyrightFreeTrack,
    modeTracks,
    handleSelectTrack,
  ]);

  // Deterministic pre-shuffled Shuffle toggle: keeps activeQueue, Up Next, Next, and Previous
  // bound to the exact same ordered queue with zero random jumps on skip.
  const handleToggleShuffle = useCallback(() => {
    const nextShuffle = !isShuffleRef.current;
    isShuffleRef.current = nextShuffle;
    setIsShuffle(nextShuffle);

    const q = activeQueueRef.current;
    const activeTrack =
      currentIndexRef.current >= 0 && currentIndexRef.current < q.length
        ? q[currentIndexRef.current]
        : null;

    if (q.length > 1) {
      if (nextShuffle) {
        if (unshuffledQueueRef.current.length === 0) {
          unshuffledQueueRef.current = [...q];
        }
        const shuffled = createDeterministicShuffledQueue(q, activeTrack);
        const newIdx = activeTrack
          ? Math.max(
              0,
              shuffled.findIndex((t) => t.id === activeTrack.id)
            )
          : 0;
        activeQueueRef.current = shuffled;
        currentIndexRef.current = newIdx;
        setActiveQueue(shuffled);
        setCurrentIndex(() => newIdx);
      } else {
        const restored =
          unshuffledQueueRef.current.length > 0
            ? [...unshuffledQueueRef.current]
            : [...q];
        const restoredIdx = activeTrack
          ? Math.max(
              0,
              restored.findIndex((t) => t.id === activeTrack.id)
            )
          : 0;
        activeQueueRef.current = restored;
        currentIndexRef.current = restoredIdx;
        setActiveQueue(restored);
        setCurrentIndex(() => restoredIdx);
      }
    }

    showToast(nextShuffle ? 'Shuffle: On' : 'Shuffle: Off');
  }, [showToast]);

  const handleToggleSmartShuffle = useCallback(() => {
    const nextSmart = !isSmartShuffleRef.current;
    isSmartShuffleRef.current = nextSmart;
    setIsSmartShuffle(nextSmart);
    try {
      localStorage.setItem('kafal_smart_shuffle_v1', String(nextSmart));
    } catch {
      // ignore
    }

    const q = activeQueueRef.current;
    const currIdx = currentIndexRef.current;
    const activeTrack = currIdx >= 0 && currIdx < q.length ? q[currIdx] : null;

    if (q.length > 0 && activeTrack) {
      if (nextSmart) {
        if (unshuffledQueueRef.current.length === 0) {
          unshuffledQueueRef.current = [...q];
        }
        const smartResult = buildSmartShuffleQueue({
          baseQueue: q,
          currentIndex: currIdx,
          catalogPool: modeTracks,
          selectedLanguages,
          selectedArtistNames,
          tasteProfile,
        });
        activeQueueRef.current = smartResult.queue;
        currentIndexRef.current = smartResult.currentIndex;
        setActiveQueue(smartResult.queue);
        setCurrentIndex(() => smartResult.currentIndex);
        setSmartShuffleTrackIds(smartResult.wovenTrackIds);
        showToast(
          smartResult.wovenTrackIds.length > 0
            ? `Smart Shuffle On · Woven ${smartResult.wovenTrackIds.length} fresh discoveries`
            : 'Smart Shuffle: On'
        );
        return;
      } else {
        const wovenSet = new Set(smartShuffleTrackIds);
        const restored = q.filter(
          (item) => item.id === activeTrack.id || !wovenSet.has(item.id)
        );
        const restoredIdx = Math.max(
          0,
          restored.findIndex((item) => item.id === activeTrack.id)
        );
        activeQueueRef.current = restored;
        currentIndexRef.current = restoredIdx;
        setActiveQueue(restored);
        setCurrentIndex(() => restoredIdx);
        setSmartShuffleTrackIds([]);
      }
    } else if (!nextSmart) {
      setSmartShuffleTrackIds([]);
    }

    showToast(nextSmart ? 'Smart Shuffle: On' : 'Smart Shuffle: Off');
  }, [
    modeTracks,
    selectedLanguages,
    selectedArtistNames,
    tasteProfile,
    smartShuffleTrackIds,
    showToast,
  ]);

  const handleNextTrack = useCallback(
    (triggerOrigin?: 'user-tap' | 'natural-end' | 'auto-skip' | unknown) => {
      const q = activeQueueRef.current;
      if (q.length === 0) return;

      const resolvedTrigger: 'user-tap' | 'natural-end' | 'auto-skip' =
        triggerOrigin === 'natural-end' || triggerOrigin === 'auto-skip'
          ? triggerOrigin
          : 'user-tap';
      setPlaybackTrigger(resolvedTrigger);

      // Record early skip into taste profile (-3 within first 10s) and skipHistory (< 25s)
      const canonicalIdx = findTrackIndexByKey(
        q,
        currentTrackKeyRef.current,
        q[currentIndexRef.current]?.id
      );
      const prevIdx = canonicalIdx >= 0 ? canonicalIdx : currentIndexRef.current;
      const skippedCandidate =
        prevIdx >= 0 && prevIdx < q.length ? q[prevIdx] : null;
      if (
        skippedCandidate &&
        lastTimeUpdateRef.current > 0 &&
        lastTimeUpdateRef.current <= 10
      ) {
        setTasteProfile(recordTasteEarlySkipSignal(skippedCandidate));
      }
      if (
        skippedCandidate &&
        lastTimeUpdateRef.current > 0 &&
        lastTimeUpdateRef.current <= 15
      ) {
        recordMixSkip15s(skippedCandidate);
      }
      if (
        skippedCandidate &&
        lastTimeUpdateRef.current > 0 &&
        lastTimeUpdateRef.current < 25
      ) {
        recordExploreTrackSkipped(skippedCandidate);
        recordSignalSkip(skippedCandidate);
        setSkipHistory(recordSkippedTrack(skippedCandidate));
      }

      // Autoplay / Song Radio: when reaching the end of the queue (Repeat Off),
      // automatically fill the queue with 10 similar radio songs (max 2 consecutive same artist)
      const isAtQueueEnd = prevIdx >= q.length - 1;
      if (isAtQueueEnd && repeatMode === 'off' && q.length > 0) {
        const seedTrack = q[prevIdx] || q[q.length - 1];
        if (seedTrack && !isCopyrightFreeTrack(seedTrack)) {
          const enrichedSeed = getCachedTrackEnrichment(seedTrack.title, seedTrack.artist);
          const baseRadioPool =
            allTracksRef.current.length > 0 ? allTracksRef.current : q;
          const radioCandidatePool = enrichedSeed?.matchedPlayableTracks?.length
            ? [...enrichedSeed.matchedPlayableTracks, ...baseRadioPool]
            : baseRadioPool;
          const radioBatch = buildSongRadioQueue(
            seedTrack,
            radioCandidatePool,
            readTasteProfile(),
            {
              excludeIds: new Set(q.map((t) => t.id)),
              relatedArtistsMap: getCachedRelatedArtistsMap(),
              limit: 10,
            }
          );
          if (radioBatch.length > 0) {
            const extendedQueue = [...q, ...radioBatch];
            activeQueueRef.current = extendedQueue;
            setActiveQueue(extendedQueue);
            const nextIdx = prevIdx + 1;
            currentIndexRef.current = nextIdx;
            setCurrentIndex(nextIdx);
            activateTrackSession(radioBatch[0], 0, false);
            showToast(`Autoplay radio · Added ${radioBatch.length} similar songs`);
            return;
          }
        }
      }

      // Always advance deterministically by +1 within activeQueue (already pre-shuffled when Shuffle is ON)
      const nextIdx = prevIdx >= 0 ? (prevIdx + 1) % q.length : 0;
      const nextTrack = q[nextIdx];
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);

      if (nextTrack) {
        const nextKey = getCanonicalTrackKey(nextTrack);
        currentTrackKeyRef.current = nextKey;
        if (resolvedTrigger === 'user-tap') {
          markTrackTap(nextKey, nextTrack.title);
        }
        audioEngine.beginTrackSelection(nextTrack, q);
        activateTrackSession(nextTrack, 0, q.length === 1);
      }
    },
    [activateTrackSession, repeatMode, showToast]
  );

  const handlePrevTrack = useCallback(() => {
    setPlaybackTrigger('user-tap');
    if (lastTimeUpdateRef.current > 4) {
      lastTimeUpdateRef.current = 0;
      const activeTrackId =
        activeQueueRef.current[currentIndexRef.current]?.id ?? null;
      updatePlaybackProgress(0, durationRef.current, activeTrackId);
      setSeekRequest({ time: 0, timestamp: Date.now() });
      return;
    }
    const q = activeQueueRef.current;
    if (q.length === 0) return;

    const canonicalIdx = findTrackIndexByKey(
      q,
      currentTrackKeyRef.current,
      q[currentIndexRef.current]?.id
    );
    const prevIdx = canonicalIdx >= 0 ? canonicalIdx : currentIndexRef.current;
    const targetIdx =
      prevIdx >= 0
        ? (prevIdx - 1 + q.length) % q.length
        : Math.max(0, q.length - 1);
    const prevTrack = q[targetIdx];
    currentIndexRef.current = targetIdx;
    setCurrentIndex(targetIdx);

    if (prevTrack) {
      const prevKey = getCanonicalTrackKey(prevTrack);
      currentTrackKeyRef.current = prevKey;
      markTrackTap(prevKey, prevTrack.title);
      audioEngine.beginTrackSelection(prevTrack, q);
      activateTrackSession(prevTrack, 0, q.length === 1);
    }
  }, [activateTrackSession]);

  const handleCycleRepeatMode = useCallback(() => {
    const next: RepeatMode =
      repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    setRepeatMode(next);
    showToast(
      next === 'off'
        ? 'Repeat: Off'
        : next === 'all'
          ? 'Repeat: All tracks'
          : 'Repeat: Current track'
    );
  }, [repeatMode, showToast]);

  const handleTrackEnded = useCallback(() => {
    // Guard against duplicate ended events fired during track teardown / source switch
    const now = Date.now();
    if (now - lastTrackEndedAtRef.current < 1200) {
      return;
    }
    lastTrackEndedAtRef.current = now;

    if (sleepTimerMode === 'end-of-song') {
      setIsPlaying(false);
      setSleepTimerMode('off');
      setSleepFadeGain(1);
      showToast('Sleep timer gently faded out and paused at end of track');
      return;
    }
    if (repeatMode === 'one') {
      lastTimeUpdateRef.current = 0;
      const activeTrackId =
        activeQueueRef.current[currentIndexRef.current]?.id ?? null;
      updatePlaybackProgress(0, durationRef.current, activeTrackId);
      setSeekRequest({ time: 0, timestamp: Date.now() });
      setIsPlaying(true);
      return;
    }
    if (activeQueueRef.current.length === 0) {
      setIsPlaying(false);
      return;
    }
    // Always wrap cleanly within activeQueue ((currentIndex + 1) % activeQueue.length),
    // never falling back to an unfiltered all-language catalog.
    handleNextTrack('natural-end');
  }, [sleepTimerMode, repeatMode, handleNextTrack, showToast]);

  useEffect(() => {
    audioEngine.setPreferredQuality(audioQuality);
  }, [audioQuality]);

  useEffect(() => {
    audioEngine.setQueue(activeQueue, currentTrack);
  }, [activeQueue, currentTrack]);

  useEffect(() => {
    audioEngine.setTransportCallbacks({
      onNext: () => handleNextTrack('user-tap'),
      onPrevious: () => handlePrevTrack(),
      onEnded: () => handleTrackEnded(),
      onPlayStateExternal: (playing) => setIsPlaying(playing),
    });
  }, [handleNextTrack, handlePrevTrack, handleTrackEnded]);

  const handlePlayerError = useCallback(
    (context: string, detail?: unknown) => {
      const d =
        detail && typeof detail === 'object'
          ? (detail as {
              trackId?: string;
              title?: string;
              artist?: string;
              reason?: string;
              failedTiers?: AudioFailureTier[];
              youtubeId?: string;
            })
          : {};
      const active =
        activeQueueRef.current[currentIndexRef.current] || resolvedCurrentTrack;
      const trackId = d.trackId || active?.id || 'unknown';
      const title = d.title || active?.title || 'Unknown Track';
      const artist = d.artist || active?.artist;
      const youtubeId = d.youtubeId || active?.youtubeId;
      const failedTiers: AudioFailureTier[] =
        Array.isArray(d.failedTiers) && d.failedTiers.length > 0
          ? d.failedTiers
          : context === 'offline_unavailable'
            ? ['offline']
            : context === 'html5_audio_play_failed'
              ? ['html5_audio']
              : ['jiosaavn', 'audius', 'preview', 'alternates'];
      const reason =
        d.reason ||
        (detail instanceof Error ? detail.message : undefined) ||
        context;

      console.warn(
        `[KafalFM Playback Issue] trackId=${trackId} title=${JSON.stringify(title)} context=${context} failedTiers=${failedTiers.join(',')} reason=${reason}`
      );

      recordPlaybackIssue({
        trackId,
        title,
        artist,
        reason,
        failedTiers,
        youtubeId,
        status:
          context === 'stream_stalled'
            ? 'stalled'
            : youtubeId
              ? 'audio unavailable, video only'
              : 'stream unavailable',
      });
    },
    [resolvedCurrentTrack]
  );

  const handleTryYouTubeFallback = useCallback(
    (track: Track, queue?: Track[]) => {
      setHasUserInitiatedPlayback(true);
      handleSelectTrack(track, queue);
      setForceYouTubeFallback({ trackId: track.id, nonce: Date.now() });
      setIsPlaying(true);
      setIsFullScreenOpen(true);
      showToast(`Switching "${track.title}" to YouTube Fallback...`);
    },
    [handleSelectTrack, showToast]
  );

  const handleSeek = useCallback((newSec: number) => {
    lastTimeUpdateRef.current = newSec;
    const activeTrackId =
      activeQueueRef.current[currentIndexRef.current]?.id ?? null;
    updatePlaybackProgress(newSec, durationRef.current, activeTrackId);
    setSeekRequest({ time: newSec, timestamp: Date.now() });
  }, []);

  const handleTimeUpdate = useCallback(
    (time: number, dur: number) => {
      if (dur > 0) {
        durationRef.current = dur;
      }
      lastTimeUpdateRef.current = time;

      // Implicit +2 taste completion signal once a song passes 70% duration (zero per-tick re-renders)
      const effectiveDur = dur > 15 ? dur : durationRef.current;
      if (effectiveDur > 15 && time / effectiveDur >= 0.7) {
        const q = activeQueueRef.current;
        const idx = currentIndexRef.current;
        const active = idx >= 0 && idx < q.length ? q[idx] : null;
        if (active && completed70TrackIdRef.current !== active.id) {
          completed70TrackIdRef.current = active.id;
          recordSignalCompleted(active);
          recordMixCompleted(active);
          setTasteProfile(recordTasteComplete70Signal(active));
        }
      }

      // Zero React re-renders during normal playback! Only update fade gain if end-of-song sleep timer is active.
      if (sleepTimerMode === 'end-of-song' && dur > 15) {
        const remaining = dur - time;
        if (remaining > 0 && remaining <= 10) {
          setIsEndOfSongSleepFading(true);
          setSleepFadeGain(Math.max(0.04, Math.min(1, remaining / 10)));
        } else {
          setIsEndOfSongSleepFading(false);
          setSleepFadeGain((prev) => (prev === 1 ? prev : 1));
        }
      }
    },
    [sleepTimerMode]
  );

  const handlePlayNext = useCallback(
    (track: Track) => {
      if (
        selectedLanguages.length > 0 &&
        !isValidTrackForLanguages(track, selectedLanguages)
      ) {
        return;
      }
      if (!resolvedCurrentTrack || activeQueueRef.current.length === 0) {
        handleSelectTrack(track);
        return;
      }
      const currentId = resolvedCurrentTrack.id;
      const base = activeQueueRef.current;
      const filtered = base.filter((item) => item.id !== track.id);
      const currIdx = filtered.findIndex((item) => item.id === currentId);
      const insertIdx = currIdx >= 0 ? currIdx + 1 : 0;
      const nextQueue = [
        ...filtered.slice(0, insertIdx),
        track,
        ...filtered.slice(insertIdx),
      ];
      const syncedIdx = nextQueue.findIndex((item) => item.id === currentId);
      const nextCurrIdx = syncedIdx >= 0 ? syncedIdx : 0;
      activeQueueRef.current = nextQueue;
      currentIndexRef.current = nextCurrIdx;
      setActiveQueue(nextQueue);
      setCurrentIndex(nextCurrIdx);
      showToast(`Playing next: "${track.title}"`);
    },
    [resolvedCurrentTrack, selectedLanguages, handleSelectTrack, showToast]
  );

  const handleAddToQueue = useCallback(
    (track: Track, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (
        selectedLanguages.length > 0 &&
        !isValidTrackForLanguages(track, selectedLanguages)
      ) {
        return;
      }
      const base = activeQueueRef.current;
      const currentId =
        currentIndexRef.current >= 0 && currentIndexRef.current < base.length
          ? base[currentIndexRef.current]?.id
          : null;
      const filtered = base.filter((item) => item.id !== track.id);
      const nextQueue = [...filtered, track];
      activeQueueRef.current = nextQueue;
      setActiveQueue(nextQueue);
      if (currentId) {
        const syncedIdx = nextQueue.findIndex((item) => item.id === currentId);
        if (syncedIdx >= 0) {
          currentIndexRef.current = syncedIdx;
          setCurrentIndex(syncedIdx);
        }
      }
      showToast(`Added "${track.title}" to Up Next`);
    },
    [selectedLanguages, showToast]
  );

  // Local-first IndexedDB Albums, Queue Mutations & Batch Selection State
  const [localAlbums, setLocalAlbums] = useState<LibraryAlbum[]>([]);
  const [localPlayTick, setLocalPlayTick] = useState(0);
  const [localAlbumDraft, setLocalAlbumDraft] = useState<{
    open: boolean;
    tracks: Track[];
    suggestedTitle?: string;
  }>({ open: false, tracks: [] });
  const [activeLocalAlbumView, setActiveLocalAlbumView] = useState<{
    album: LibraryAlbum;
    tracks: Track[];
  } | null>(null);
  const lastRecordedPlayKeyRef = useRef<string>('');

  // Hydrate local-first IndexedDB albums on startup & passively sync catalog tracks
  useEffect(() => {
    let cancelled = false;
    void getAllLibraryAlbums().then((rows) => {
      if (!cancelled) setLocalAlbums(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (modeTracks.length === 0) return;
    const timer = window.setTimeout(() => {
      void upsertLibraryTracks(modeTracks);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [modeTracks]);

  // Track local play counts strictly inside IndexedDB/localStorage for Heavy Rotation
  useEffect(() => {
    if (!isPlaying || !resolvedCurrentTrack) return;
    const key = getCanonicalTrackKey(resolvedCurrentTrack);
    if (!key || lastRecordedPlayKeyRef.current === key) return;
    lastRecordedPlayKeyRef.current = key;
    recordLocalTrackPlay(key);
    setLocalPlayTick((n) => n + 1);
  }, [isPlaying, resolvedCurrentTrack]);

  const handleRemoveQueueIndex = useCallback(
    (queueIndex: number) => {
      const base = activeQueueRef.current;
      if (queueIndex < 0 || queueIndex >= base.length) return;
      const removed = base[queueIndex];
      const next = base.filter((_, idx) => idx !== queueIndex);
      const prevCurrent = currentIndexRef.current;
      let nextCurrent = prevCurrent;
      if (queueIndex < prevCurrent) {
        nextCurrent = Math.max(0, prevCurrent - 1);
      } else if (queueIndex === prevCurrent) {
        nextCurrent = Math.min(prevCurrent, Math.max(0, next.length - 1));
      }
      activeQueueRef.current = next;
      currentIndexRef.current = nextCurrent;
      setActiveQueue(next);
      setCurrentIndex(nextCurrent);
      if (removed) showToast(`Removed "${removed.title}" from queue`);
    },
    [showToast]
  );

  const handlePlayNextTracks = useCallback(
    (tracksToInsert: Track[]) => {
      if (!tracksToInsert || tracksToInsert.length === 0) return;
      if (!resolvedCurrentTrack || activeQueueRef.current.length === 0) {
        handleSelectTrack(tracksToInsert[0], tracksToInsert);
        return;
      }
      const currentId = resolvedCurrentTrack.id;
      const removeIds = new Set(tracksToInsert.map((t) => t.id));
      const base = activeQueueRef.current.filter(
        (t) => t.id === currentId || !removeIds.has(t.id)
      );
      const currIdx = base.findIndex((t) => t.id === currentId);
      const insertAt = currIdx >= 0 ? currIdx + 1 : 0;
      const dedupedInsert = tracksToInsert.filter((t) => t.id !== currentId);
      const nextQueue = [
        ...base.slice(0, insertAt),
        ...dedupedInsert,
        ...base.slice(insertAt),
      ];
      const nextCurrIdx = Math.max(0, nextQueue.findIndex((t) => t.id === currentId));
      activeQueueRef.current = nextQueue;
      currentIndexRef.current = nextCurrIdx;
      setActiveQueue(nextQueue);
      setCurrentIndex(nextCurrIdx);
      showToast(
        dedupedInsert.length === 1
          ? `Playing next: "${dedupedInsert[0].title}"`
          : `Queued ${dedupedInsert.length} songs next`
      );
    },
    [handleSelectTrack, resolvedCurrentTrack, showToast]
  );

  const handleAddTracksToQueue = useCallback(
    (tracksToAdd: Track[]) => {
      if (!tracksToAdd || tracksToAdd.length === 0) return;
      const base = activeQueueRef.current;
      const currentId =
        currentIndexRef.current >= 0 && currentIndexRef.current < base.length
          ? base[currentIndexRef.current]?.id
          : null;
      const addIds = new Set(tracksToAdd.map((t) => t.id));
      const kept = base.filter((t) => t.id === currentId || !addIds.has(t.id));
      const toAppend = tracksToAdd.filter((t) => t.id !== currentId);
      const nextQueue = [...kept, ...toAppend];
      activeQueueRef.current = nextQueue;
      setActiveQueue(nextQueue);
      if (currentId) {
        const synced = nextQueue.findIndex((t) => t.id === currentId);
        if (synced >= 0) {
          currentIndexRef.current = synced;
          setCurrentIndex(synced);
        }
      }
      showToast(
        tracksToAdd.length === 1
          ? `Added "${tracksToAdd[0].title}" to Up Next`
          : `Added ${tracksToAdd.length} songs to Up Next`
      );
    },
    [showToast]
  );

  const handleCreateLocalAlbum = useCallback(
    async (payload: {
      title: string;
      language: string;
      tracks: Track[];
      mosaicUrls: string[];
    }) => {
      const trackKeys = Array.from(
        new Set(payload.tracks.map((t) => getCanonicalTrackKey(t)).filter(Boolean))
      );
      const newAlbum: LibraryAlbum = {
        albumId: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: payload.title,
        artist: 'Custom Album',
        language: payload.language || 'All',
        artworkUrl: payload.mosaicUrls[0] || payload.tracks[0]?.thumbnailUrl || '',
        mosaicUrls: payload.mosaicUrls,
        isCustom: true,
        trackKeys,
        updatedAt: Date.now(),
      };
      setLocalAlbums((prev) => [newAlbum, ...prev]);
      await putLibraryAlbum(newAlbum);
      void upsertLibraryTracks(payload.tracks);
      showToast(`Saved album "${newAlbum.title}"`);
    },
    [showToast]
  );

  const handleAddTracksToLocalAlbum = useCallback(
    async (albumId: string, tracksToAdd: Track[]) => {
      const existing = localAlbums.find((a) => a.albumId === albumId);
      if (!existing) return;
      const mergedKeys = Array.from(
        new Set([...existing.trackKeys, ...tracksToAdd.map((t) => getCanonicalTrackKey(t))])
      );
      const updated: LibraryAlbum = {
        ...existing,
        trackKeys: mergedKeys,
        mosaicUrls:
          existing.mosaicUrls && existing.mosaicUrls.length >= 4
            ? existing.mosaicUrls
            : buildAlbumMosaicUrls(tracksToAdd),
        updatedAt: Date.now(),
      };
      setLocalAlbums((prev) =>
        prev.map((a) => (a.albumId === albumId ? updated : a))
      );
      setActiveLocalAlbumView((prev) => {
        if (!prev || prev.album.albumId !== albumId) return prev;
        const present = new Set(prev.tracks.map((t) => getCanonicalTrackKey(t)));
        const appended = tracksToAdd.filter((t) => !present.has(getCanonicalTrackKey(t)));
        const nextTracks = [...prev.tracks, ...appended];
        return {
          album: {
            ...updated,
            mosaicUrls: buildAlbumMosaicUrls(nextTracks),
            artworkUrl: updated.artworkUrl || nextTracks[0]?.thumbnailUrl || '',
          },
          tracks: nextTracks,
        };
      });
      await putLibraryAlbum(updated);
      showToast(`Added ${tracksToAdd.length} song${tracksToAdd.length === 1 ? '' : 's'} to "${updated.title}"`);
    },
    [localAlbums, showToast]
  );

  const handleRenameLocalAlbum = useCallback(
    async (albumId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      const existing = localAlbums.find((a) => a.albumId === albumId);
      if (!existing) return;
      const updated: LibraryAlbum = {
        ...existing,
        title: trimmed,
        updatedAt: Date.now(),
      };
      setLocalAlbums((prev) =>
        prev.map((a) => (a.albumId === albumId ? updated : a))
      );
      setActiveLocalAlbumView((prev) =>
        prev && prev.album.albumId === albumId
          ? { ...prev, album: updated }
          : prev
      );
      await putLibraryAlbum(updated);
      showToast(`Renamed album to "${trimmed}"`);
    },
    [localAlbums, showToast]
  );

  const handleReorderLocalAlbumTrack = useCallback(
    async (albumId: string, fromIndex: number, toIndex: number) => {
      const existing = localAlbums.find((a) => a.albumId === albumId);
      if (!existing) return;
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= existing.trackKeys.length ||
        toIndex >= existing.trackKeys.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const nextKeys = [...existing.trackKeys];
      const [movedKey] = nextKeys.splice(fromIndex, 1);
      nextKeys.splice(toIndex, 0, movedKey);
      const updated: LibraryAlbum = {
        ...existing,
        trackKeys: nextKeys,
        updatedAt: Date.now(),
      };
      setLocalAlbums((prev) =>
        prev.map((a) => (a.albumId === albumId ? updated : a))
      );
      setActiveLocalAlbumView((prev) => {
        if (!prev || prev.album.albumId !== albumId) return prev;
        if (fromIndex >= prev.tracks.length || toIndex >= prev.tracks.length) {
          return { ...prev, album: updated };
        }
        const nextTracks = [...prev.tracks];
        const [movedTrack] = nextTracks.splice(fromIndex, 1);
        nextTracks.splice(toIndex, 0, movedTrack);
        return { album: updated, tracks: nextTracks };
      });
      await putLibraryAlbum(updated);
    },
    [localAlbums]
  );

  const handleRemoveTracksFromLocalAlbum = useCallback(
    async (albumId: string, removeKeys: string[]) => {
      const existing = localAlbums.find((a) => a.albumId === albumId);
      if (!existing) return;
      const drop = new Set(removeKeys);
      const updated: LibraryAlbum = {
        ...existing,
        trackKeys: existing.trackKeys.filter((k) => !drop.has(k)),
        updatedAt: Date.now(),
      };
      setLocalAlbums((prev) =>
        prev.map((a) => (a.albumId === albumId ? updated : a))
      );
      setActiveLocalAlbumView((prev) =>
        prev && prev.album.albumId === albumId
          ? {
              album: updated,
              tracks: prev.tracks.filter((t) => !drop.has(getCanonicalTrackKey(t))),
            }
          : prev
      );
      await putLibraryAlbum(updated);
      showToast(`Removed ${removeKeys.length} song${removeKeys.length === 1 ? '' : 's'} from album`);
    },
    [localAlbums, showToast]
  );

  const handleDeleteLocalAlbum = useCallback(
    async (albumId: string) => {
      setLocalAlbums((prev) => prev.filter((a) => a.albumId !== albumId));
      await deleteLibraryAlbum(albumId);
      showToast('Album deleted');
    },
    [showToast]
  );

  const handleStartArtistRadio = useCallback(
    (seedTrack: Track, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const parsedSeed = parseTrackEntities(seedTrack);
      const seedArtistLower = parsedSeed.primaryArtist.trim().toLowerCase();
      const seedLangId = getTrackLanguageId(seedTrack);
      const seedFormLower = (seedTrack.folkForm || '').trim().toLowerCase();

      const strictPool =
        selectedLanguages.length > 0
          ? filterTracksBySelectedLanguagesStrict(modeTracks, selectedLanguages)
          : modeTracks;

      const sameArtist = strictPool.filter((t) => {
        if (t.id === seedTrack.id) return false;
        if (seedTrack.artistId && t.artistId === seedTrack.artistId) return true;
        const p = parseTrackEntities(t);
        return (
          p.primaryArtist.trim().toLowerCase() === seedArtistLower ||
          p.featuredArtists.some((f) => f.trim().toLowerCase() === seedArtistLower)
        );
      });

      const relatedMoodOrLang = strictPool.filter((t) => {
        if (t.id === seedTrack.id) return false;
        if (sameArtist.some((a) => a.id === t.id)) return false;
        const tLangId = getTrackLanguageId(t);
        const tFormLower = (t.folkForm || '').trim().toLowerCase();
        return (
          (seedFormLower && tFormLower === seedFormLower) ||
          tLangId === seedLangId ||
          t.moods.some((m) => seedTrack.moods.includes(m))
        );
      });

      const enrichedSeed = getCachedTrackEnrichment(seedTrack.title, seedTrack.artist);
      const radioCandidatePool = enrichedSeed?.matchedPlayableTracks?.length
        ? [...enrichedSeed.matchedPlayableTracks, ...modeTracks]
        : modeTracks;
      const radioBatch = buildSongRadioQueue(seedTrack, radioCandidatePool, readTasteProfile(), {
        excludeIds: new Set([seedTrack.id]),
        relatedArtistsMap: getCachedRelatedArtistsMap(),
        limit: 10,
      });
      const radioQueue = deduplicateTrackList([
        seedTrack,
        ...(radioBatch.length > 0 ? radioBatch : [...sameArtist, ...relatedMoodOrLang]),
      ]).slice(0, 12);

      if (isCopyrightFreeTrack(seedTrack)) {
        handlePlayCopyrightFreeTrack(seedTrack, radioQueue);
      } else {
        handleSelectTrack(seedTrack, radioQueue, undefined, 'selected-languages');
      }
      showToast(`Started Song Radio · ${parsedSeed.primaryArtist || seedTrack.title}`);
    },
    [
      modeTracks,
      selectedLanguages,
      handleSelectTrack,
      handlePlayCopyrightFreeTrack,
      showToast,
    ]
  );

  const handleToggleTrackInPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      let targetPlaylistName = 'Playlist';
      let wasAdded = false;
      setCustomPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          targetPlaylistName = pl.name;
          const exists = pl.trackIds.includes(trackId);
          wasAdded = !exists;
          return {
            ...pl,
            trackIds: exists
              ? pl.trackIds.filter((id) => id !== trackId)
              : [...pl.trackIds, trackId],
          };
        })
      );
      showToast(
        wasAdded
          ? `Added to "${targetPlaylistName}"`
          : `Removed from "${targetPlaylistName}"`
      );
    },
    [showToast]
  );

  const handleCreatePlaylistFromPlayer = useCallback(
    (name: string, initialTrackId: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const newPl: SavedCustomPlaylist = {
        id: `custom-pl-${Date.now()}`,
        name: cleanName,
        description: 'Custom listener playlist',
        trackIds: [initialTrackId],
        createdAt: Date.now(),
      };
      setCustomPlaylists((prev) => [newPl, ...prev]);
      showToast(`Created "${cleanName}" & added song`);
    },
    [showToast]
  );

  const handleCreateCustomPlaylist = useCallback(
    (name: string, description?: string, initialTrackId?: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const newPl: SavedCustomPlaylist = {
        id: `custom-pl-${Date.now()}`,
        name: cleanName,
        description: description?.trim() || 'Custom listener playlist',
        trackIds: initialTrackId ? [initialTrackId] : [],
        createdAt: Date.now(),
      };
      setCustomPlaylists((prev) => [newPl, ...prev]);
      showToast(
        initialTrackId
          ? `Created "${cleanName}" & added song`
          : `Created playlist "${cleanName}"`
      );
    },
    [showToast]
  );

  const handleSaveQueueAsPlaylist = useCallback(
    (name: string, trackIds: string[]) => {
      const cleanName = name.trim();
      const uniqueIds = Array.from(new Set(trackIds.filter(Boolean)));
      if (!cleanName || uniqueIds.length === 0) return;
      const newPl: SavedCustomPlaylist = {
        id: `custom-pl-q-${Date.now()}`,
        name: cleanName,
        description: `Saved from Up Next queue (${uniqueIds.length} songs)`,
        trackIds: uniqueIds,
        createdAt: Date.now(),
      };
      setCustomPlaylists((prev) => [newPl, ...prev]);
      showToast(`Saved "${cleanName}" (${uniqueIds.length} songs)`);
    },
    [showToast]
  );

  const handleRenameCustomPlaylist = useCallback(
    (playlistId: string, newName: string) => {
      const cleanName = newName.trim();
      if (!cleanName) return;
      setCustomPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId ? { ...pl, name: cleanName } : pl
        )
      );
      showToast(`Renamed playlist to "${cleanName}"`);
    },
    [showToast]
  );

  const handleDeleteCustomPlaylist = useCallback(
    (playlistId: string) => {
      const target = customPlaylists.find((pl) => pl.id === playlistId);
      setCustomPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      showToast(target ? `Deleted "${target.name}"` : 'Deleted playlist');
    },
    [customPlaylists, showToast]
  );

  const handleImportExternalPlaylist = useCallback(
    (payload: ImportPlaylistCompletePayload) => {
      if (payload.tracks.length === 0) {
        showToast('Cannot save an empty 0-track playlist.');
        return;
      }

      if (payload.newCustomTracks.length > 0) {
        setCustomTracks((prev) =>
          mergeUniqueTracks(payload.newCustomTracks, prev)
        );
      }

      const newPlId = payload.spotifyId
        ? `sp-pl-${payload.spotifyId}`
        : `custom-pl-${Date.now()}`;
      const trackIds = payload.tracks.map((t) => t.id);
      const newPlaylist: SavedCustomPlaylist = {
        id: newPlId,
        name: payload.playlistName,
        description: payload.description,
        moodTags: payload.moodTags,
        trackIds,
        createdAt: Date.now(),
      };

      setCustomPlaylists((prev) => {
        const filtered = prev.filter((p) => p.id !== newPlId);
        return [newPlaylist, ...filtered];
      });

      // Persist valid imported Spotify playlists into `kafal_imported_playlists_v1`
      if (payload.sourceApp === 'spotify' || payload.spotifyId) {
        const importedRecord: ImportedPlaylistRecord = {
          id: newPlId,
          spotifyId: payload.spotifyId || newPlId,
          title: payload.playlistName,
          description: payload.description,
          coverUrl:
            payload.coverUrl || payload.tracks[0]?.thumbnailUrl || '',
          source: 'spotify',
          sourceUrl:
            payload.sourceUrl ||
            (payload.spotifyId
              ? `https://open.spotify.com/playlist/${payload.spotifyId}`
              : ''),
          tracks: payload.tracks.map((t, idx) => ({
            id: t.id || `sp-imp-${newPlId}-${idx}`,
            title: t.title,
            artist: t.artist,
            album: t.album || t.albumTitle,
            durationSeconds: t.durationSeconds || 210,
            thumbnailUrl: t.thumbnailUrl || payload.coverUrl,
          })),
          importedAt: Date.now(),
          updatedAt: Date.now(),
        };
        const nextImported = upsertImportedPlaylist(importedRecord);
        setImportedPlaylists(nextImported);
        setActiveImportedPlaylist(importedRecord);
      }

      if (payload.alsoLikeTracks && trackIds.length > 0) {
        const topLikeIds = trackIds.slice(0, 25);
        setFavorites((prev) => {
          const seen = new Set(prev);
          const additions = topLikeIds.filter((id) => !seen.has(id));
          return [...additions, ...prev];
        });
      }

      setHighlightedImportedPlaylistId(newPlId);
      setVaultSubTab('playlists');
      setMediaPlayerFocus({ mode: 'music', musicSource: 'streaming', nonce: Date.now() });
      setActiveTab('media-player');
      showToast(
        `Imported "${payload.playlistName}" (${trackIds.length} tracks)`
      );
    },
    [showToast]
  );

  // Persist each completed import batch immediately to IndexedDB so partial imports are never lost
  const handleImportPlaylistBatch = useCallback(
    async (batch: {
      playlistId: string;
      playlistName: string;
      description: string;
      moodTags?: string[];
      trackIds: string[];
      newCustomTracks: Track[];
      sourceApp: ImportPlaylistCompletePayload['sourceApp'];
      spotifyId?: string;
      sourceUrl?: string;
      coverUrl?: string;
      batchTracks: Track[];
    }) => {
      if (batch.newCustomTracks.length > 0) {
        await upsertCustomTracksBatchInIdb(batch.newCustomTracks);
        setCustomTracks((prev) =>
          mergeUniqueTracks(batch.newCustomTracks, prev)
        );
      }
      const partialPlaylist: SavedCustomPlaylist = {
        id: batch.playlistId,
        name: batch.playlistName,
        description: batch.description,
        moodTags: batch.moodTags,
        trackIds: batch.trackIds,
        createdAt: Date.now(),
      };
      await upsertCustomPlaylistInIdb(partialPlaylist);
      setCustomPlaylists((prev) => {
        const filtered = prev.filter((p) => p.id !== batch.playlistId);
        return [partialPlaylist, ...filtered];
      });
      if ((batch.sourceApp === 'spotify' || batch.spotifyId) && batch.batchTracks.length > 0) {
        const partialImported: ImportedPlaylistRecord = {
          id: batch.playlistId,
          spotifyId: batch.spotifyId || batch.playlistId,
          title: batch.playlistName,
          description: batch.description,
          coverUrl: batch.coverUrl || batch.batchTracks[0]?.thumbnailUrl || '',
          source: 'spotify',
          sourceUrl:
            batch.sourceUrl ||
            (batch.spotifyId ? `https://open.spotify.com/playlist/${batch.spotifyId}` : ''),
          tracks: batch.batchTracks.map((t, idx) => ({
            id: t.id || `sp-imp-${batch.playlistId}-${idx}`,
            title: t.title,
            artist: t.artist,
            album: t.album || t.albumTitle,
            durationSeconds: t.durationSeconds || 210,
            thumbnailUrl: t.thumbnailUrl || batch.coverUrl,
            youtubeId: t.youtubeId || undefined,
          })),
          importedAt: Date.now(),
          updatedAt: Date.now(),
        };
        upsertImportedPlaylist(partialImported);
      }
    },
    []
  );

  const applySyncedSpotifyStateToLibrary = useCallback(
    (
      nextSyncState: SpotifySyncState,
      focusPlaylistId?: string | null
    ): { importedPlaylists: number; totalTracks: number; matchedArtists: number } => {
      const accumulatedCustomTracks: Track[] = [];
      const allResolvedTracks: Track[] = [];
      const syncedPlaylistEntries: SavedCustomPlaylist[] = [];

      for (const spPlaylist of nextSyncState.playlists) {
        const converted = convertSpotifyPlaylistToKafalTracks({
          playlist: spPlaylist,
          catalogTracks: allTracks,
          selectedLanguages,
        });
        if (converted.newCustomTracks.length > 0) {
          accumulatedCustomTracks.push(...converted.newCustomTracks);
        }
        allResolvedTracks.push(...converted.resolvedTracks);
        if (converted.resolvedTrackIds.length > 0) {
          syncedPlaylistEntries.push({
            id: spPlaylist.id,
            name: spPlaylist.name,
            description: spPlaylist.description,
            trackIds: converted.resolvedTrackIds,
            createdAt: spPlaylist.importedAt || Date.now(),
          });
        }
      }

      if (accumulatedCustomTracks.length > 0) {
        setCustomTracks((prev) =>
          mergeUniqueTracks(accumulatedCustomTracks, prev)
        );
      }

      if (syncedPlaylistEntries.length > 0) {
        setCustomPlaylists((prev) => {
          const byId = new Map<string, SavedCustomPlaylist>();
          for (const pl of prev) byId.set(pl.id, pl);
          for (const incoming of syncedPlaylistEntries) {
            const existing = byId.get(incoming.id);
            if (existing) {
              const mergedIds = Array.from(
                new Set([...incoming.trackIds, ...existing.trackIds])
              );
              byId.set(incoming.id, {
                ...existing,
                name: incoming.name,
                description: incoming.description,
                trackIds: mergedIds,
              });
            } else {
              byId.set(incoming.id, incoming);
            }
          }
          const incomingIds = new Set(syncedPlaylistEntries.map((p) => p.id));
          const updatedTop = syncedPlaylistEntries.map(
            (p) => byId.get(p.id) as SavedCustomPlaylist
          );
          const remaining = prev.filter((p) => !incomingIds.has(p.id));
          return [...updatedTop, ...remaining];
        });
      }

      const prefUpdates = deriveSpotifyPreferenceUpdates({
        syncState: nextSyncState,
        resolvedTracks: allResolvedTracks,
        allArtists,
        currentSelectedArtists: selectedArtists,
        currentSelectedLanguages: selectedLanguages,
        customLanguages,
      });

      if (prefUpdates.mergedArtistIds.length > selectedArtists.length) {
        setSelectedArtists(prefUpdates.mergedArtistIds);
      }

      // Mirror all non-empty synced Spotify playlists into `kafal_imported_playlists_v1`
      let latestImportedList = loadImportedPlaylists();
      for (const spPlaylist of nextSyncState.playlists) {
        if (!Array.isArray(spPlaylist.tracks) || spPlaylist.tracks.length === 0) {
          continue;
        }
        latestImportedList = upsertImportedPlaylist({
          id: spPlaylist.id,
          spotifyId: spPlaylist.spotifyId,
          title: spPlaylist.name,
          description: spPlaylist.description,
          coverUrl:
            spPlaylist.coverUrl || spPlaylist.tracks[0]?.thumbnailUrl || '',
          source: 'spotify',
          sourceUrl: `https://open.spotify.com/playlist/${spPlaylist.spotifyId}`,
          ownerName: spPlaylist.ownerName,
          tracks: spPlaylist.tracks.map((t, idx) => ({
            id: t.id || `sp-imp-${spPlaylist.spotifyId}-${idx}`,
            title: t.title,
            artist: t.artist,
            album: t.album,
            durationSeconds: t.durationSeconds || 210,
            thumbnailUrl: t.thumbnailUrl || spPlaylist.coverUrl,
          })),
          importedAt: spPlaylist.importedAt || Date.now(),
          updatedAt: Date.now(),
        });
      }
      setImportedPlaylists(latestImportedList);

      if (focusPlaylistId) {
        setHighlightedImportedPlaylistId(focusPlaylistId);
        setVaultSubTab('playlists');
        setMediaPlayerFocus({ mode: 'music', musicSource: 'streaming', nonce: Date.now() });
        setActiveTab('media-player');
      }

      return {
        importedPlaylists: syncedPlaylistEntries.length,
        totalTracks: allResolvedTracks.length,
        matchedArtists: prefUpdates.addedArtistNames.length,
      };
    },
    [
      allArtists,
      allTracks,
      customLanguages,
      selectedArtists,
      selectedLanguages,
      setSelectedArtists,
    ]
  );

  const handleSyncSpotifyNow = useCallback(async () => {
    setIsSyncingSpotify(true);
    setSpotifyFeedback(null);
    try {
      const result = await syncConnectedSpotifyAccount();
      setSpotifySession(readStoredSpotifySession());
      if (!result.ok) {
        setSpotifyFeedback({ ok: false, message: result.userMessage });
        return;
      }
      setSpotifySyncState(result.data.state);
      const summary = applySyncedSpotifyStateToLibrary(result.data.state);
      const warningText =
        result.data.warnings.length > 0
          ? ` (${result.data.warnings[0]})`
          : '';
      const msg = `Synced ${summary.importedPlaylists} Spotify playlists & ${result.data.state.topArtists.length} top artists into Vault & Taste DNA${warningText}.`;
      setSpotifyFeedback({ ok: true, message: msg });
      showToast(`Synced ${summary.importedPlaylists} Spotify playlists`);
    } catch {
      setSpotifyFeedback({
        ok: false,
        message: 'Could not sync Spotify right now. Cached library stays intact.',
      });
    } finally {
      setIsSyncingSpotify(false);
    }
  }, [applySyncedSpotifyStateToLibrary, showToast]);

  const processSpotifyCallbackUrl = useCallback(
    async (callbackUrl: string) => {
      setIsConnectingSpotify(true);
      try {
        const res = await handleSpotifyCallbackUrl(callbackUrl);
        if (!res.ok) {
          setSpotifyFeedback({ ok: false, message: res.userMessage });
          return;
        }
        setSpotifySession(res.data);
        setSpotifyFeedback({
          ok: true,
          message: 'Spotify connected! Syncing your playlists and taste profile...',
        });
        await handleSyncSpotifyNow();
      } catch {
        setSpotifyFeedback({
          ok: false,
          message: 'Spotify sign-in could not be completed cleanly.',
        });
      } finally {
        setIsConnectingSpotify(false);
      }
    },
    [handleSyncSpotifyNow]
  );

  // Listen for Capacitor Android deep-link callbacks (`kafalfm://callback`) + Web `/callback` & popup messages
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Web `/callback` route handler (handles `http://127.0.0.1:5173/callback?code=...&state=...`)
    if (
      window.location.pathname === '/callback' &&
      (window.location.search.includes('code=') ||
        window.location.search.includes('error='))
    ) {
      const currentHref = window.location.href;
      if (window.opener && window.opener !== window) {
        try {
          window.opener.postMessage(
            { type: 'KAFAL_SPOTIFY_OAUTH_CALLBACK', url: currentHref },
            window.location.origin
          );
          window.close();
          return;
        } catch {
          // Fall through to in-tab completion if opener is unavailable
        }
      }
      window.history.replaceState({}, document.title, '/');
      void processSpotifyCallbackUrl(currentHref);
    }

    const handleWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; url?: string } | null;
      if (
        data &&
        data.type === 'KAFAL_SPOTIFY_OAUTH_CALLBACK' &&
        typeof data.url === 'string'
      ) {
        void processSpotifyCallbackUrl(data.url);
      }
    };
    window.addEventListener('message', handleWindowMessage);

    // 2. Native Capacitor `@capacitor/app` deep link listener (`kafalfm://callback`)
    let appUrlHandle: { remove: () => Promise<void> } | null = null;
    let disposed = false;
    if (isCapacitorNative()) {
      CapacitorApp.getLaunchUrl()
        .then((launch) => {
          if (!disposed && launch?.url?.startsWith('kafalfm://callback')) {
            void processSpotifyCallbackUrl(launch.url);
          }
        })
        .catch(() => {
          // ignore
        });

      CapacitorApp.addListener('appUrlOpen', ({ url }) => {
        if (url && url.startsWith('kafalfm://callback')) {
          void processSpotifyCallbackUrl(url);
        }
      })
        .then((handle) => {
          if (disposed) {
            void handle.remove();
          } else {
            appUrlHandle = handle;
          }
        })
        .catch(() => {
          // ignore
        });
    }

    return () => {
      disposed = true;
      window.removeEventListener('message', handleWindowMessage);
      if (appUrlHandle) {
        void appUrlHandle.remove();
      }
    };
  }, [processSpotifyCallbackUrl]);

  const handleConnectSpotify = useCallback(async (clientIdOverride?: string) => {
    setIsConnectingSpotify(true);
    setSpotifyFeedback(null);
    try {
      const res = await startSpotifyPkceAuth({ clientIdOverride });
      if (!res.ok) {
        setSpotifyFeedback({ ok: false, message: res.userMessage });
        setIsConnectingSpotify(false);
        return;
      }
      if (!res.data.openedPopup) {
        setSpotifyFeedback({
          ok: false,
          message:
            'Popup was blocked by the browser. Allow popups for Kafal FM or paste a public Spotify playlist link below.',
        });
        setIsConnectingSpotify(false);
      } else {
        setSpotifyFeedback({
          ok: true,
          message: `Complete sign-in in Spotify and approve access (${res.data.redirectUri}).`,
        });
        // Reset spinner safely if user closes popup manually
        globalThis.setTimeout(() => setIsConnectingSpotify(false), 12_000);
      }
    } catch {
      setSpotifyFeedback({
        ok: false,
        message: 'Could not start Spotify connection.',
      });
      setIsConnectingSpotify(false);
    }
  }, []);

  const handleDisconnectSpotify = useCallback(() => {
    clearSpotifySession();
    setSpotifySession(null);
    setSpotifyFeedback({
      ok: true,
      message: 'Disconnected Spotify account. Synced playlists remain saved in Vault.',
    });
    showToast('Disconnected Spotify');
  }, [showToast]);

  const handleImportPublicSpotifyUrl = useCallback(
    async (rawUrl: string): Promise<boolean> => {
      setIsImportingPublicSpotify(true);
      setSpotifyFeedback(null);
      try {
        // Primary CORS-safe Spotify oEmbed + embed/proxy chain (never saves 0-track playlists)
        const directRes = await fetchAndImportSpotifyPlaylist(rawUrl, {
          onPartialPlaylist: (partial) => {
            setImportedPlaylists(loadImportedPlaylists());
            setActiveImportedPlaylist((prev) =>
              prev && prev.id === partial.id ? partial : prev
            );
          },
          onProgress: (p) => {
            setSpotifyFeedback({ ok: true, message: p.message });
          },
        });
        if (directRes.ok) {
          const imported = directRes.data;
          setImportedPlaylists(loadImportedPlaylists());
          const kafalTracks = importedPlaylistToKafalTracks(imported);
          if (kafalTracks.length > 0) {
            setCustomTracks((prev) => mergeUniqueTracks(kafalTracks, prev));
            setCustomPlaylists((prev) => {
              const filtered = prev.filter((p) => p.id !== imported.id);
              return [
                {
                  id: imported.id,
                  name: imported.title,
                  description:
                    imported.description ||
                    `Imported from Spotify · ${imported.tracks.length} tracks`,
                  trackIds: kafalTracks.map((t) => t.id),
                  createdAt: imported.importedAt,
                },
                ...filtered,
              ];
            });
          }
          setActiveImportedPlaylist(imported);
          const cacheNote = directRes.notice ? ` ${directRes.notice}` : '';
          const msg = `Imported "${imported.title}" (${imported.tracks.length} playable tracks).${cacheNote}`;
          setSpotifyFeedback({ ok: true, message: msg });
          showToast(
            `Imported "${imported.title}" (${imported.tracks.length} tracks)`
          );
          return true;
        }

        // Secondary fallback via legacy spotifySyncService (e.g., if user pasted a profile URL or signed-in item)
        const res = await importPublicSpotifyPlaylistByUrl(rawUrl);
        if (!res.ok) {
          setSpotifyFeedback({
            ok: false,
            message: directRes.userMessage || res.userMessage,
          });
          return false;
        }
        const nextState = readSpotifySyncState();
        setSpotifySyncState(nextState);
        const summary = applySyncedSpotifyStateToLibrary(
          nextState,
          res.data.playlist.id
        );
        const cacheNote = res.data.notice ? ` ${res.data.notice}` : '';
        const msg = `Imported "${res.data.playlist.name}" (${res.data.playlist.tracks.length} tracks${summary.matchedArtists > 0 ? `, +${summary.matchedArtists} taste artists` : ''}).${cacheNote}`;
        setSpotifyFeedback({ ok: true, message: msg });
        showToast(
          `Imported "${res.data.playlist.name}" (${res.data.playlist.tracks.length} tracks)`
        );
        return true;
      } catch {
        setSpotifyFeedback({
          ok: false,
          message: 'Could not import that Spotify link right now.',
        });
        return false;
      } finally {
        setIsImportingPublicSpotify(false);
      }
    },
    [applySyncedSpotifyStateToLibrary, showToast]
  );

  const handlePlayImportedPlaylistTrack = useCallback(
    (track: Track, queue: Track[]) => {
      if (queue.length > 0) {
        setCustomTracks((prev) => mergeUniqueTracks(queue, prev));
      }
      handleSelectTrack(track, queue);
    },
    [handleSelectTrack]
  );

  const handlePlayImportedPlaylist = useCallback(
    (playlist: ImportedPlaylistRecord) => {
      const tracks = importedPlaylistToKafalTracks(playlist);
      if (tracks.length === 0) return;
      const isCurrent = Boolean(
        resolvedCurrentTrack && tracks.some((t) => t.id === resolvedCurrentTrack.id)
      );
      if (isCurrent) {
        handlePlayPause();
        return;
      }
      setCustomTracks((prev) => mergeUniqueTracks(tracks, prev));
      handleSelectTrack(tracks[0], tracks);
    },
    [resolvedCurrentTrack, handlePlayPause, handleSelectTrack]
  );

  const handleShuffleImportedPlaylist = useCallback(
    (tracks: Track[]) => {
      if (tracks.length === 0) return;
      setCustomTracks((prev) => mergeUniqueTracks(tracks, prev));
      const shuffled = [...tracks].sort(() => Math.random() - 0.5);
      handleSelectTrack(shuffled[0], shuffled);
    },
    [handleSelectTrack]
  );

  const handleRefreshImportedPlaylist = useCallback(
    async (playlist: ImportedPlaylistRecord) => {
      if (!playlist.sourceUrl) {
        showToast('No source Spotify URL available to refresh.');
        return;
      }
      setRefreshingImportedPlaylistId(playlist.id);
      try {
        const res = await fetchAndImportSpotifyPlaylist(playlist.sourceUrl, {
          bypassCache: true,
          onPartialPlaylist: (partial) => {
            setImportedPlaylists(loadImportedPlaylists());
            setActiveImportedPlaylist((prev) =>
              prev && prev.id === partial.id ? partial : prev
            );
          },
        });
        if (!res.ok) {
          showToast(res.userMessage);
          return;
        }
        const updated = res.data;
        setImportedPlaylists(loadImportedPlaylists());
        setActiveImportedPlaylist((prev) =>
          prev && prev.id === updated.id ? updated : prev
        );
        showToast(
          `Refreshed "${updated.title}" (${updated.tracks.length} tracks)`
        );
      } finally {
        setRefreshingImportedPlaylistId(null);
      }
    },
    [showToast]
  );

  const handleDeleteImportedPlaylist = useCallback(
    (playlist: ImportedPlaylistRecord) => {
      const next = deleteImportedPlaylist(playlist.id);
      setImportedPlaylists(next);
      setCustomPlaylists((prev) => prev.filter((pl) => pl.id !== playlist.id));
      setActiveImportedPlaylist((prev) =>
        prev && prev.id === playlist.id ? null : prev
      );
      showToast(`Removed "${playlist.title}" from Imported Playlists`);
    },
    [showToast]
  );

  const handleRenameSong = useCallback(
    (trackId: string, customTitle: string | null) => {
      const trimmed = customTitle?.trim() || '';
      setCustomSongNames((prev) => {
        const next = { ...prev };
        if (trimmed) {
          next[trackId] = trimmed;
        } else {
          delete next[trackId];
        }
        return next;
      });
      showToast(
        trimmed ? `Renamed song to "${trimmed}"` : 'Restored original song title'
      );
    },
    [showToast]
  );

  const handleRemoveFromHistory = useCallback(
    (trackId: string) => {
      setRecentTrackIds((prev) => prev.filter((id) => id !== trackId));
      showToast('Removed from Recently Played');
    },
    [showToast]
  );

  const handleToggleDynamicThumbnailAccent = useCallback(() => {
    const next = !dynamicThumbnailAccentEnabled;
    setDynamicThumbnailAccentEnabled(next);
    saveDynamicThumbnailAccent(next);
    showToast(
      next
        ? 'Dynamic Thumbnail Accent enabled'
        : 'Dynamic Thumbnail Accent disabled'
    );
  }, [dynamicThumbnailAccentEnabled, showToast]);

  const handlePlayerDownloadOffline = useCallback(
    (track: Track) => {
      const existing = offlineCachedMap[track.id];
      if (existing) {
        removeCachedTrackFromLocalStorage(track.id);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Removed "${track.title}" from Downloads`);
      } else {
        cacheTrackInLocalStorage(track);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Downloaded "${track.title}" for offline playback`);
      }
    },
    [offlineCachedMap, showToast]
  );

  const handleGoToAlbum = useCallback(
    (track: Track) => {
      const matchedCatalogAlbum = findAlbumForTrack(
        track,
        allScopedAlbumsRef.current
      );
      if (matchedCatalogAlbum) {
        setActiveDetailAlbum(matchedCatalogAlbum);
        return;
      }

      const fallbackTitle =
        track.album?.trim() || track.albumTitle?.trim() || `${track.title} — Single`;
      const fallbackYear =
        track.releaseYearNumber ||
        parseInt(String(track.releaseYear || '2026').replace(/[^0-9]/g, ''), 10) ||
        2026;

      setActiveDetailAlbum({
        id: track.albumId || `album-single-${track.id}`,
        title: fallbackTitle,
        artist: track.artist,
        artistId: track.artistId,
        albumType: track.albumType || 'Single',
        coverUrl: track.thumbnailUrl || '',
        coverYoutubeId: track.youtubeId || '',
        releaseYear: fallbackYear,
        language: track.language || getTrackLanguageLabel(track),
        languageId: track.languageId || 'punjabi',
        tracks: [{ ...track, trackNumber: track.trackNumber || 1 }],
        totalDurationSeconds: track.durationSeconds || 210,
      });
    },
    []
  );

  const handleSharePlayerTrack = useCallback(
    async (track: Track): Promise<boolean> => {
      const shareText = `Listening to "${track.title}" by ${track.artist} on Kafal FM`;
      const shareUrl =
        typeof window !== 'undefined' ? window.location.href : '';
      try {
        if (navigator.share) {
          await navigator.share({
            title: `${track.title} — ${track.artist}`,
            text: shareText,
            url: shareUrl,
          });
          showToast('Shared track details');
          return true;
        }
      } catch {
        // User cancelled native share or fallback to clipboard
      }
      try {
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(`${shareText} · ${shareUrl}`);
          showToast(`Copied share link for "${track.title}"`);
          return true;
        }
      } catch {
        // ignore
      }
      showToast(`Ready to share "${track.title}"`);
      return false;
    },
    [showToast]
  );

  const handleShuffleQueue = useCallback(
    (tracksToShuffle: Track[]) => {
      const clean = sanitizeSingleTrackQueue(tracksToShuffle);
      const pool = filterTracksBySelectedLanguagesStrict(
        clean,
        selectedLanguages
      );
      if (pool.length === 0) return;
      const shuffled = createDeterministicShuffledQueue(pool);
      unshuffledQueueRef.current = pool;
      isShuffleRef.current = true;
      setIsShuffle(true);
      activeQueueRef.current = shuffled;
      currentIndexRef.current = 0;
      setActiveAutoMixId(null);
      setActiveGenreShuffle(null);
      setActiveQueue(shuffled);
      setCurrentIndex(0);
      activateTrackSession(shuffled[0], 0);
    },
    [selectedLanguages, activateTrackSession]
  );

  const handleToggleFavorite = useCallback(
    (trackId: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const targetTrack = allTracks.find((t) => t.id === trackId) || null;
      let removed = false;
      setFavorites((prev) => {
        const exists = prev.includes(trackId);
        removed = exists;
        const nextFavorites = exists
          ? prev.filter((id) => id !== trackId)
          : [trackId, ...prev];
        try {
          localStorage.setItem(
            FAVORITES_STORAGE_KEY,
            JSON.stringify(nextFavorites)
          );
        } catch {
          // ignore quota errors
        }
        return nextFavorites;
      });
      recordSignalLike(trackId, !removed);
      if (targetTrack) {
        recordMixLike(targetTrack, !removed);
        setTasteProfile(recordTasteLikeSignal(targetTrack, !removed));
      }
      showToast(
        removed ? 'Removed from Liked Vault' : 'Saved to Liked Vault'
      );
    },
    [allTracks, showToast]
  );

  const handleToggleFollowArtist = useCallback(
    (artistId: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      const exists = followedArtists.includes(artistId);
      setFollowedArtists((prev) =>
        prev.includes(artistId)
          ? prev.filter((id) => id !== artistId)
          : [artistId, ...prev]
      );
      showToast(exists ? 'Unfollowed artist' : 'Following artist');
    },
    [followedArtists, showToast]
  );

  const handleToggleCacheTrack = useCallback(
    (track: Track, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (!canSaveTrackOffline(track)) {
        showToast(
          'Downloads are available for Creative Commons & Artist-Approved tracks.'
        );
        return;
      }
      const existing = offlineCachedMap[track.id];
      if (existing) {
        removeCachedTrackFromLocalStorage(track.id);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Removed "${track.title}" from Downloads`);
      } else {
        cacheTrackInLocalStorage(track);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Saved "${track.title}" to Downloads`);
      }
    },
    [offlineCachedMap, showToast]
  );

  const handleResolvedPlayableVideoId = useCallback(
    (trackId: string, newVideoId: string) => {
      setTrackOverrides((prev) => ({
        ...prev,
        [trackId]: { ...prev[trackId], youtubeId: newVideoId },
      }));
    },
    []
  );

  const handleSaveTrackToLibrary = useCallback(
    (track: Track) => {
      const stampedTrack: Track = {
        ...track,
        addedAt:
          typeof track.addedAt === 'number' && track.addedAt > 0
            ? track.addedAt
            : Date.now(),
      };
      setCustomTracks((prev) =>
        prev.some((t) => t.id === stampedTrack.id)
          ? prev
          : [stampedTrack, ...prev]
      );
      setFavorites((prev) =>
        prev.includes(stampedTrack.id) ? prev : [stampedTrack.id, ...prev]
      );
      showToast(`Saved "${stampedTrack.title}" to your Vault`);
    },
    [showToast]
  );

  const handleGeneratePahadiMix = useCallback(
    (playImmediately = false) => {
      const validSeed = resolvedCurrentTrack || modeTracks[0];
      if (!validSeed) return;
      const mix = generatePahadiMix({
        allTracks: modeTracks,
        selectedLanguages,
        selectedRegion: 'All',
        selectedEra: 'All',
        seedTrack: validSeed,
        maxItems: 16,
      });
      setActiveMix(mix);
      const mixTracks = mix.items.map((item) => item.track);
      if (playImmediately && mixTracks.length > 0) {
        handleSelectTrack(mixTracks[0], mixTracks);
      }
      showToast(`Generated "${mix.title}" (${mixTracks.length} songs)`);
    },
    [
      modeTracks,
      selectedLanguages,
      resolvedCurrentTrack,
      handleSelectTrack,
      showToast,
    ]
  );

  const handleTuneRadioStation = useCallback(
    (station: RadioStation) => {
      const langId = station.languageId
        ? normalizeLanguageId(station.languageId)
        : null;
      let stationPool: Track[] = [];

      if (
        langId &&
        resolvedLanguageCatalog.byLanguage[langId]?.starterTracks.length
      ) {
        stationPool = sortTracksNewestFirst(
          resolvedLanguageCatalog.byLanguage[langId].starterTracks
        );
      } else if (isPahadiSelected) {
        const scopedPahadi = modeTracks.filter(isPahadiTrack);
        if (station.id === 'garhwali-classics') {
          stationPool = scopedPahadi.filter((t) => t.region === 'Garhwali');
        } else if (station.id === 'kumaoni-jhora') {
          stationPool = scopedPahadi.filter((t) => t.region === 'Kumaoni');
        } else if (station.id === 'modern-indie') {
          stationPool = scopedPahadi.filter(
            (t) => t.isLatestRelease || t.era === 'Modern Indie'
          );
        } else if (station.id === 'jagar-devotional') {
          stationPool = scopedPahadi.filter(
            (t) =>
              t.moods.includes('jagar') ||
              /jagar|bhajan|maangal/i.test(t.folkForm)
          );
        }
      }

      const list = stationPool.length > 0 ? stationPool : modeTracks;
      const shuffled = [...list].sort(() => Math.random() - 0.5);
      setActiveRadioStationId(station.id);
      if (shuffled[0]) {
        handleSelectTrack(shuffled[0], shuffled);
        showToast(`Tuned into ${station.name} (${station.frequency})`);
      }
    },
    [
      resolvedLanguageCatalog.byLanguage,
      isPahadiSelected,
      modeTracks,
      handleSelectTrack,
      showToast,
    ]
  );

  // --------------------------------------------------------------------------
  // 6. DERIVED EXPLORE, ARTISTS & VAULT COLLECTIONS
  // --------------------------------------------------------------------------
  const cachedTrackIds = useMemo(
    () => new Set(Object.keys(offlineCachedMap)),
    [offlineCachedMap]
  );
  const savedVideoIds = useMemo(
    () =>
      new Set(
        allTracks.map((t) => t.youtubeId).filter((v): v is string => Boolean(v))
      ),
    [allTracks]
  );
  const savedAudioUrls = useMemo(
    () =>
      new Set(
        allTracks.map((t) => t.audioUrl).filter((v): v is string => Boolean(v))
      ),
    [allTracks]
  );

  // Strictly language-filtered recommendation seeds so past likes, Vault items,
  // or plays in unselected languages NEVER pull outside tracks into Explore.
  const {
    scopedLikedSeedIds,
    scopedRecentSeedIds,
    scopedPlayCountsForExplore,
    scopedFollowedArtistIdsForExplore,
  } = useMemo(() => {
    const allowedTrackIds = new Set(languageLockedMasterTracks.map((t) => t.id));
    const likedSeedIds = favorites.filter((id) => allowedTrackIds.has(id));
    const recentSeedIds = recentTrackIds.filter((id) => allowedTrackIds.has(id));
    const filteredCounts: Record<string, number> = {};
    for (const [id, count] of Object.entries(playCounts)) {
      if (count > 0 && allowedTrackIds.has(id)) {
        filteredCounts[id] = count;
      }
    }
    const allowedArtistIds = new Set(
      resolvedAllArtistsPool
        .filter((a) => artistMatchesSelectedLanguages(a, selectedLanguages))
        .map((a) => a.id)
    );
    const filteredFollowed = followedArtists.filter((id) =>
      allowedArtistIds.has(id)
    );
    return {
      scopedLikedSeedIds: likedSeedIds,
      scopedRecentSeedIds: recentSeedIds,
      scopedPlayCountsForExplore: filteredCounts,
      scopedFollowedArtistIdsForExplore: filteredFollowed,
    };
  }, [
    languageLockedMasterTracks,
    favorites,
    recentTrackIds,
    playCounts,
    resolvedAllArtistsPool,
    followedArtists,
    selectedLanguages,
  ]);

  // Quick-tap Explore language chips ("All Selected" + active languages) to narrow shelves on the fly
  const exploreQuickLanguages = useMemo(() => {
    const seen = new Set<string>();
    const chips: Array<{ id: LanguageId; label: string; count: number }> = [];
    for (const rawId of selectedLanguages) {
      const langId = normalizeLanguageId(rawId);
      if (!langId || seen.has(langId)) continue;
      seen.add(langId);
      const entry = getLanguageEntry(langId, customLanguages);
      const count = modeTracks.filter((t) =>
        trackMatchesLanguageId(t, langId)
      ).length;
      chips.push({
        id: langId,
        label: entry?.name || langId,
        count,
      });
    }
    return chips;
  }, [selectedLanguages, customLanguages, modeTracks]);

  const exploreScopedLanguages = useMemo<LanguageId[]>(
    () =>
      exploreActiveLanguage === 'all'
        ? selectedLanguages
        : [exploreActiveLanguage],
    [exploreActiveLanguage, selectedLanguages]
  );

  const exploreLanguageBaseTracks = useMemo<Track[]>(() => {
    if (exploreActiveLanguage === 'all') return modeTracks;
    return modeTracks.filter((t) =>
      trackMatchesLanguageId(t, exploreActiveLanguage)
    );
  }, [modeTracks, exploreActiveLanguage]);

  const exploreScopedTracks = useMemo<Track[]>(() => {
    if (activeExploreMood === 'All') return exploreLanguageBaseTracks;
    const moodMatched = exploreLanguageBaseTracks.filter((t) =>
      trackHasDiscoveryMood(t, activeExploreMood)
    );
    if (moodMatched.length >= 3) {
      const selectedLower = new Set(
        selectedArtistNames.map((n) => n.toLowerCase())
      );
      return [...moodMatched].sort(
        (a, b) =>
          scoreTrackWithTasteProfile(b, tasteProfile, {
            selectedArtistNamesLower: selectedLower,
            activeMood: activeExploreMood,
          }) -
          scoreTrackWithTasteProfile(a, tasteProfile, {
            selectedArtistNamesLower: selectedLower,
            activeMood: activeExploreMood,
          })
      );
    }
    return moodMatched.length > 0 ? moodMatched : exploreLanguageBaseTracks;
  }, [
    exploreLanguageBaseTracks,
    activeExploreMood,
    selectedArtistNames,
    tasteProfile,
  ]);

  const handlePlayMoodStation = useCallback(
    (mood: Exclude<ActiveExploreMood, 'All'>) => {
      const station = buildInstantMoodStation({
        tracks: exploreLanguageBaseTracks,
        mood,
        selectedLanguages: exploreScopedLanguages,
        selectedArtistNames,
        tasteProfile,
      });
      if (!station || station.tracks.length === 0) {
        showToast(`No ${mood} tracks available in your active languages yet.`);
        return;
      }
      handlePlayAutoMix(station);
    },
    [
      exploreLanguageBaseTracks,
      exploreScopedLanguages,
      selectedArtistNames,
      tasteProfile,
      handlePlayAutoMix,
      showToast,
    ]
  );

  // Latest 10 tracks added to the user's library (`customTracks`), strictly sorted by `addedAt` timestamp descending
  const recentlyAddedTracks = useMemo<Track[]>(() => {
    if (customTracks.length === 0) return [];
    return [...customTracks]
      .map((t, idx) => {
        const merged = trackOverrides[t.id] ? { ...t, ...trackOverrides[t.id] } : t;
        const normalized = sanitizeTrackMetadata(
          normalizeTrackLanguageMetadata(merged)
        );
        return {
          track: normalized,
          ts: typeof normalized.addedAt === 'number' ? normalized.addedAt : 0,
          orderIdx: idx,
        };
      })
      .sort((a, b) => {
        if (b.ts !== a.ts) return b.ts - a.ts;
        return a.orderIdx - b.orderIdx;
      })
      .filter(
        (entry) =>
          isCleanSingleTrack(entry.track) &&
          isValidTrackForLanguages(entry.track, selectedLanguages)
      )
      .slice(0, 10)
      .map((entry) => entry.track);
  }, [customTracks, trackOverrides, selectedLanguages]);

  // Genre Shuffle: picks a single random genre from the user's active Explore scope,
  // builds a temporary shuffled queue strictly from that genre excluding the currently playing track.
  const handleTriggerGenreShuffle = useCallback(() => {
    const activeId = resolvedCurrentTrack?.id;
    const activeYtId = resolvedCurrentTrack?.youtubeId?.trim().toLowerCase();

    const eligiblePool = sanitizeSingleTrackQueue(exploreScopedTracks).filter(
      (t) => {
        if (activeId && t.id === activeId) return false;
        if (
          activeYtId &&
          t.youtubeId &&
          t.youtubeId.trim().toLowerCase() === activeYtId
        ) {
          return false;
        }
        return true;
      }
    );

    if (eligiblePool.length === 0) {
      showToast('No other tracks available to shuffle in this language view.');
      return;
    }

    const genreBuckets = new Map<string, Track[]>();
    for (const track of eligiblePool) {
      const rawGenre = (track.folkForm || '').trim();
      if (
        !rawGenre ||
        /^(unknown|other|n\/a|none|live\s*\/\s*interview|live stream|general)$/i.test(
          rawGenre
        )
      ) {
        continue;
      }
      const key = rawGenre.toLowerCase();
      const existing = genreBuckets.get(key);
      if (existing) {
        existing.push(track);
      } else {
        genreBuckets.set(key, [track]);
      }
    }

    // Build labeled genre list (prefer buckets with >= 2 tracks when available)
    const normalizedBuckets: Array<{ label: string; tracks: Track[] }> = [];
    for (const [, list] of genreBuckets.entries()) {
      const label = (list[0]?.folkForm || '').trim();
      if (label && list.length > 0) {
        normalizedBuckets.push({ label, tracks: list });
      }
    }

    // Supplement with curated Explore genre buckets if distinct folkForms are sparse
    if (normalizedBuckets.length < 2) {
      for (const fallbackGenre of EXPLORE_FEED_FILTERS.slice(1)) {
        const alreadyPresent = normalizedBuckets.some(
          (b) => b.label.toLowerCase() === fallbackGenre.toLowerCase()
        );
        if (alreadyPresent) continue;
        const matched = eligiblePool.filter((t) =>
          matchesExploreFeedFilter(t, fallbackGenre)
        );
        if (matched.length > 0) {
          normalizedBuckets.push({ label: fallbackGenre, tracks: matched });
        }
      }
    }

    if (normalizedBuckets.length === 0) {
      showToast('No genre pools available for Genre Shuffle right now.');
      return;
    }

    const richBuckets = normalizedBuckets.filter((b) => b.tracks.length >= 2);
    const poolOfGenres =
      richBuckets.length > 0 ? richBuckets : normalizedBuckets;

    // Avoid picking the exact same genre twice in a row when multiple genres exist
    const nonRepeatingGenres =
      activeGenreShuffle && poolOfGenres.length > 1
        ? poolOfGenres.filter(
            (b) =>
              b.label.toLowerCase() !== activeGenreShuffle.genre.toLowerCase()
          )
        : poolOfGenres;

    const candidates =
      nonRepeatingGenres.length > 0 ? nonRepeatingGenres : poolOfGenres;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    const shuffledGenreQueue = createDeterministicShuffledQueue(chosen.tracks);

    if (shuffledGenreQueue.length === 0) return;

    unshuffledQueueRef.current = chosen.tracks;
    isShuffleRef.current = true;
    setIsShuffle(true);
    activeQueueRef.current = shuffledGenreQueue;
    currentIndexRef.current = 0;
    setActiveAutoMixId(null);
    setActiveGenreShuffle({
      genre: chosen.label,
      count: shuffledGenreQueue.length,
    });
    setActiveQueue(shuffledGenreQueue);
    setCurrentIndex(0);
    activateTrackSession(shuffledGenreQueue[0], 0);
    showToast(
      `Genre Shuffle: ${chosen.label} (${shuffledGenreQueue.length} ${
        shuffledGenreQueue.length === 1 ? 'track' : 'tracks'
      })`
    );
  }, [
    exploreScopedTracks,
    resolvedCurrentTrack,
    activeGenreShuffle,
    activateTrackSession,
    showToast,
  ]);

  // Cross-Section Deduplication (`usedTrackIds` Set checking id, youtubeId & normalized title+artist)
  // Strictly pre-filtered by `exploreScopedLanguages` (`exploreScopedTracks`) with ZERO outside-language padding:
  //   a) Spotlight 2026 Banner (hard-gated to verified 2026 releases only)
  //   b) Fresh 2026 Drops (hard-gated to verified 2026 releases only, excludes Spotlight)
  //   c) Popular Hits & Throwbacks (2021–2025 favorites & earlier hits with honest year badges)
  //   d) Recommended for You (strictly language-filtered seeds -> excludes higher shelves)
  //   e) Auto-Generated Editorial Hit Mixes & "More like [Artist] Mix" shelves (distinct covers via `usedCoverIds`)
  const {
    deterministicRankedTracks,
    spotlightTracks,
    latestFreshDrops,
    popularThrowbacks,
    recommendedItems,
    editorialHitMixes,
    moreLikeArtistShelves,
  } = useMemo(() => {
    const scoredEntries = rankTracksDeterministically(exploreScopedTracks, {
      selectedLanguages: exploreScopedLanguages,
      selectedArtists,
      allArtists: resolvedAllArtistsPool,
      likedTrackIds: scopedLikedSeedIds,
      allKnownTracks: allTracks,
      playCounts: scopedPlayCountsForExplore,
      skipHistory,
    });
    const baseRankedPool =
      scoredEntries.length > 0
        ? scoredEntries.map((entry) => entry.track)
        : deduplicateTrackList(sortTracksNewestFirst(exploreScopedTracks));

    const activeRotationSeed =
      sessionRotationSeed + exploreRotationEpoch * 9973;

    const freshRotatedPool = applySessionRotationAndAntiRepeat(baseRankedPool, {
      recentPlayedIds,
      impressions: exploreImpressionsSnapshot,
      selectedArtistIds: selectedArtists,
      rotationSeed: activeRotationSeed,
    });
    const usedTrackIds = new Set<string>();
    const totalUnique = freshRotatedPool.length;

    if (totalUnique === 0) {
      return {
        deterministicRankedTracks: [] as Track[],
        spotlightTracks: [] as Track[],
        latestFreshDrops: [] as Track[],
        popularThrowbacks: [] as Track[],
        recommendedItems: [] as ReturnType<typeof computeRecommendedTracks>,
        editorialHitMixes: [] as AutoMixCard[],
        moreLikeArtistShelves: [] as ReturnType<
          typeof generateAutoMixShelves
        >['moreLikeArtistShelves'],
      };
    }

    const targetYear = Math.max(2026, getCurrentYear());
    const strict2026Pool = freshRotatedPool.filter((track) =>
      isVerified2026Track(track, targetYear)
    );
    const curated2025Pool = freshRotatedPool.filter((track) => {
      if (isVerified2026Track(track, targetYear)) return false;
      const yr = getVerifiedReleaseYear(track) || 0;
      return yr >= 2025;
    });
    const rawFresh2025_2026Pool =
      strict2026Pool.length >= 10
        ? [...strict2026Pool, ...curated2025Pool]
        : [...strict2026Pool, ...curated2025Pool];

    // Rank verified 2025-2026 tracks strictly within exploreScopedLanguages across 3 priority tiers
    // while preserving session rotation & anti-repeat order within each tier.
    const peerArtistIdSet = new Set<string>();
    for (const selId of selectedArtists) {
      const meta =
        MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
      for (const relId of meta?.relatedArtistIds || []) {
        peerArtistIdSet.add(relId);
      }
    }
    const peerOnlyIds = Array.from(peerArtistIdSet);

    const tier1Selected: Track[] = [];
    const tier2Peers: Track[] = [];
    const tier3ChartVerified: Track[] = [];
    const seen2026Ids = new Set<string>();

    for (const track of rawFresh2025_2026Pool) {
      if (seen2026Ids.has(track.id)) continue;
      seen2026Ids.add(track.id);
      if (
        selectedArtists.length > 0 &&
        trackMatchesSelectedArtists(track, selectedArtists, resolvedAllArtistsPool)
      ) {
        tier1Selected.push(track);
      } else if (
        peerOnlyIds.length > 0 &&
        trackMatchesSelectedArtists(track, peerOnlyIds, resolvedAllArtistsPool)
      ) {
        tier2Peers.push(track);
      } else {
        tier3ChartVerified.push(track);
      }
    }

    const verified2026Pool = spaceOutConsecutiveArtists([
      ...tier1Selected,
      ...tier2Peers,
      ...tier3ChartVerified,
    ]);

    // a) Spotlight 3D Cover-Flow Carousel: rich pool of verified 2025-2026 drops
    // strictly zero duplicate covers, rotating evenly across artists
    const spotlightTarget =
      verified2026Pool.length >= 15
        ? 15
        : Math.min(verified2026Pool.length, 15);
    const spotlight: Track[] = [];
    const spotlightArtistKeys = new Set<string>();
    const spotlightCoverKeys = new Set<string>();
    for (const track of verified2026Pool) {
      if (spotlight.length >= spotlightTarget) break;
      if (isTrackUsed(track, usedTrackIds)) continue;
      if (hasTrackCoverCollision(track, spotlightCoverKeys)) continue;
      const aKey = (track.artist || '').trim().toLowerCase();
      if (
        spotlight.length < 6 &&
        aKey &&
        spotlightArtistKeys.has(aKey) &&
        verified2026Pool.length > 6
      ) {
        continue;
      }
      spotlight.push(track);
      if (aKey) spotlightArtistKeys.add(aKey);
      markTrackCoverUsed(track, spotlightCoverKeys);
      // Only reserve the first 3 tracks so Fresh Drops below stays richly populated
      if (spotlight.length <= 3) {
        markTrackUsed(track, usedTrackIds);
      }
    }

    // b) Fresh 2026 Releases (top horizontal row): strictly verified 2025-2026 drops in selectedLanguages,
    // language-interleaved & artist-capped so 3-4 mainstream stars don't crowd out regional/Uttarakhandi drops
    const unused2026AfterSpotlight = spaceOutConsecutiveArtists(
      verified2026Pool.filter((track) => !isTrackUsed(track, usedTrackIds))
    );
    const freshDrops: Track[] = [];
    const freshSeenIds = new Set<string>();
    const freshCoverKeys = new Set<string>(spotlightCoverKeys);
    const freshArtistCounts = new Map<string, number>();

    const freshByLang = new Map<string, Track[]>();
    for (const track of unused2026AfterSpotlight) {
      const lang = getTrackLanguageId(track) || 'music';
      const arr = freshByLang.get(lang) || [];
      arr.push(track);
      freshByLang.set(lang, arr);
    }
    const freshLangKeys = Array.from(freshByLang.keys());

    // Pass 1: 1 track per artist round-robin across active languages
    let freshRound = true;
    while (freshRound && freshDrops.length < 12) {
      freshRound = false;
      for (const lang of freshLangKeys) {
        if (freshDrops.length >= 12) break;
        const bucket = freshByLang.get(lang);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const track = bucket[i];
          if (freshSeenIds.has(track.id) || isTrackUsed(track, usedTrackIds)) continue;
          if (hasTrackCoverCollision(track, freshCoverKeys)) continue;
          const aKey = parseTrackEntities(track).primaryArtist.toLowerCase();
          if (aKey && (freshArtistCounts.get(aKey) || 0) >= 1) continue;
          freshDrops.push(track);
          freshSeenIds.add(track.id);
          if (aKey) freshArtistCounts.set(aKey, (freshArtistCounts.get(aKey) || 0) + 1);
          markTrackCoverUsed(track, freshCoverKeys);
          markTrackUsed(track, usedTrackIds);
          freshRound = true;
          break;
        }
      }
    }

    // Pass 2: allow up to 2 per artist if pool has fewer distinct artists
    if (freshDrops.length < 12) {
      for (const track of unused2026AfterSpotlight) {
        if (freshDrops.length >= 12) break;
        if (freshSeenIds.has(track.id) || isTrackUsed(track, usedTrackIds)) continue;
        if (hasTrackCoverCollision(track, freshCoverKeys)) continue;
        const aKey = parseTrackEntities(track).primaryArtist.toLowerCase();
        if (aKey && (freshArtistCounts.get(aKey) || 0) >= 2 && unused2026AfterSpotlight.length > 16) continue;
        freshDrops.push(track);
        freshSeenIds.add(track.id);
        if (aKey) freshArtistCounts.set(aKey, (freshArtistCounts.get(aKey) || 0) + 1);
        markTrackCoverUsed(track, freshCoverKeys);
        markTrackUsed(track, usedTrackIds);
      }
    }

    // c) Popular Hits & Throwbacks (2021–2025 favorites first, then earlier throwbacks with honest year badges)
    const likedSeedSet = new Set(scopedLikedSeedIds);
    const recentSeedSet = new Set(scopedRecentSeedIds);
    const throwbackCandidates = freshRotatedPool
      .filter((track) => !isVerified2026Track(track, targetYear))
      .map((track, idx) => {
        const year = getVerifiedReleaseYear(track) || 0;
        const in2021To2025 = year >= 2021 && year <= 2025 ? 1 : 0;
        const pickedBonus =
          selectedArtists.length > 0 &&
          trackMatchesSelectedArtists(track, selectedArtists, resolvedAllArtistsPool)
            ? 8
            : 0;
        const affinityScore =
          pickedBonus +
          (likedSeedSet.has(track.id) ? 6 : 0) +
          (recentSeedSet.has(track.id) ? 3 : 0) +
          Math.min(5, (scopedPlayCountsForExplore[track.id] || 0) * 1.5);
        return {
          track,
          in2021To2025,
          year,
          affinityScore,
          idx,
        };
      })
      .sort((a, b) => {
        if (a.in2021To2025 !== b.in2021To2025) {
          return b.in2021To2025 - a.in2021To2025;
        }
        if (Math.abs(b.affinityScore - a.affinityScore) > 0.5) {
          return b.affinityScore - a.affinityScore;
        }
        if (a.year !== b.year) return b.year - a.year;
        return a.idx - b.idx;
      })
      .map((entry) => entry.track);

    const throwbacks: Track[] = [];
    const throwbackArtistCounts = new Map<string, number>();
    const throwbackByLang = new Map<string, Track[]>();
    for (const track of throwbackCandidates) {
      const lang = getTrackLanguageId(track) || 'music';
      const arr = throwbackByLang.get(lang) || [];
      arr.push(track);
      throwbackByLang.set(lang, arr);
    }
    const tbLangKeys = Array.from(throwbackByLang.keys());
    let tbRound = true;
    while (tbRound && throwbacks.length < 10) {
      tbRound = false;
      for (const lang of tbLangKeys) {
        if (throwbacks.length >= 10) break;
        const bucket = throwbackByLang.get(lang);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i += 1) {
          const track = bucket[i];
          if (isTrackUsed(track, usedTrackIds)) continue;
          const aKey = parseTrackEntities(track).primaryArtist.toLowerCase();
          if (aKey && (throwbackArtistCounts.get(aKey) || 0) >= 2 && throwbackCandidates.length > 14) continue;
          throwbacks.push(track);
          if (aKey) throwbackArtistCounts.set(aKey, (throwbackArtistCounts.get(aKey) || 0) + 1);
          if (totalUnique >= 14) {
            markTrackUsed(track, usedTrackIds);
          }
          tbRound = true;
          break;
        }
      }
    }
    if (throwbacks.length < 10) {
      for (const track of throwbackCandidates) {
        if (throwbacks.length >= 10) break;
        if (isTrackUsed(track, usedTrackIds)) continue;
        throwbacks.push(track);
        if (totalUnique >= 14) {
          markTrackUsed(track, usedTrackIds);
        }
      }
    }

    // d) Recommended for You: strictly language-filtered pool & seeds, excluding higher shelves
    const recommended = computeRecommendedTracks({
      allTracks: freshRotatedPool,
      allArtists: resolvedAllArtistsPool,
      selectedLanguages: exploreScopedLanguages,
      selectedArtists,
      likedIds: scopedLikedSeedIds,
      recentTrackIds: scopedRecentSeedIds,
      playCounts: scopedPlayCountsForExplore,
      followedArtists: scopedFollowedArtistIdsForExplore,
      excludeTrackKeys: usedTrackIds,
      limit: 12,
    });
    for (const item of recommended) {
      markTrackUsed(item.track, usedTrackIds);
    }

    // e) Auto-generated Spotify-style editorial & "More like [Artist] Mix" shelves (distinct covers enforced)
    const autoMixResult = generateAutoMixShelves({
      allTracks: freshRotatedPool,
      allArtists: resolvedAllArtistsPool,
      selectedLanguages: exploreScopedLanguages,
      selectedArtists,
      customLanguages,
      likedIds: scopedLikedSeedIds,
      recentTrackIds: scopedRecentSeedIds,
      playCounts: scopedPlayCountsForExplore,
      followedArtists: scopedFollowedArtistIdsForExplore,
      excludeTrackKeys: usedTrackIds,
    });

    return {
      deterministicRankedTracks: freshRotatedPool,
      spotlightTracks: spotlight,
      latestFreshDrops: freshDrops,
      popularThrowbacks: throwbacks,
      recommendedItems: recommended,
      editorialHitMixes: autoMixResult.editorialHitMixes,
      moreLikeArtistShelves: autoMixResult.moreLikeArtistShelves,
    };
  }, [
    exploreScopedTracks,
    exploreScopedLanguages,
    resolvedAllArtistsPool,
    selectedArtists,
    scopedLikedSeedIds,
    scopedRecentSeedIds,
    scopedPlayCountsForExplore,
    scopedFollowedArtistIdsForExplore,
    customLanguages,
    allTracks,
    skipHistory,
    exploreImpressionsSnapshot,
    exploreRotationEpoch,
    sessionRotationSeed,
    recentPlayedIds,
  ]);

  // Persist surfaced top Explore tracks to `recentExploreImpressions` once per epoch/language view
  // so subsequent app opens or manual refreshes rotate previously shown tracks down.
  useEffect(() => {
    if (activeTab !== 'explore' || showWelcomeScreen) return;
    const surfaced = [...spotlightTracks, ...latestFreshDrops];
    if (surfaced.length === 0) return;
    const epochKey = `${exploreRotationEpoch}|${exploreActiveLanguage}|${selectedLanguagesKey}`;
    if (lastRecordedExploreKeyRef.current === epochKey) return;
    lastRecordedExploreKeyRef.current = epochKey;
    recordExploreSurfacedTracks(surfaced);
  }, [
    activeTab,
    showWelcomeScreen,
    exploreRotationEpoch,
    exploreActiveLanguage,
    selectedLanguagesKey,
    spotlightTracks,
    latestFreshDrops,
  ]);

  // Top 2-Column "Quick Picks" Jump Grid (4-6 diverse tiles across selected artists & languages with distinct cover art)
  const quickPickItems = useMemo<QuickPickItem[]>(() => {
    const items: QuickPickItem[] = [];
    const seenKeys = new Set<string>();
    const usedCoverIds = new Set<string>();
    // Seed usedCoverIds with Spotlight covers so Quick Picks NEVER duplicates a Spotlight cover on screen
    for (const sp of spotlightTracks) {
      markTrackCoverUsed(sp, usedCoverIds);
    }
    const usedArtists = new Set<string>();
    const usedLangCounts = new Map<string, number>();

    const normalizeArtistKey = (raw?: string | null): string => {
      if (!raw) return '';
      return raw
        .split(/[,&]|(?:\s+(?:ft\.?|feat\.?|featuring|x|with)\s+)/i)[0]
        .replace(/\bmix\b$/i, '')
        .trim()
        .toLowerCase();
    };

    const getTrackArtistKey = (track?: Track | null): string => {
      if (!track) return '';
      const parsed = parseTrackEntities(track);
      return normalizeArtistKey(parsed.primaryArtist || track.artist);
    };

    const getMixPrimaryArtistKey = (mix: AutoMixCard): string => {
      const mixTitleMatch = /^(.+?)\s+mix$/i.exec(mix.title.trim());
      if (mixTitleMatch && mixTitleMatch[1]) {
        const fromTitle = normalizeArtistKey(mixTitleMatch[1]);
        if (fromTitle) return fromTitle;
      }
      return getTrackArtistKey(mix.coverTrack);
    };

    const getArtistLangKey = (artist: ArtistProfile): string =>
      String(artist.languageId || artist.language || artist.region || '')
        .trim()
        .toLowerCase();

    const getTrackLangKey = (track?: Track | null): string =>
      track ? String(getTrackLanguageId(track) || '').trim().toLowerCase() : '';

    const resolveDistinctMix = (
      mix: AutoMixCard,
      enforceUnusedArtist: boolean
    ): AutoMixCard | null => {
      const mixSeedArtist = getMixPrimaryArtistKey(mix);
      if (enforceUnusedArtist && mixSeedArtist && usedArtists.has(mixSeedArtist)) {
        return null;
      }

      const coverArtist = getTrackArtistKey(mix.coverTrack);
      const coverClean =
        !hasTrackCoverCollision(mix.coverTrack, usedCoverIds) &&
        (!enforceUnusedArtist || !coverArtist || !usedArtists.has(coverArtist));
      if (coverClean) {
        return mix;
      }

      const altCover = mix.tracks.find((t) => {
        if (hasTrackCoverCollision(t, usedCoverIds)) return false;
        if (!enforceUnusedArtist) return true;
        const aKey = getTrackArtistKey(t);
        return !aKey || !usedArtists.has(aKey);
      });
      if (altCover) {
        return { ...mix, coverTrack: altCover };
      }

      if (!enforceUnusedArtist && !hasTrackCoverCollision(mix.coverTrack, usedCoverIds)) {
        return mix;
      }
      return null;
    };

    const getArtistCoverKeys = (artist: ArtistProfile): string[] => {
      const keys: string[] = [];
      const yt = extractCleanYouTubeId(artist.photoVideoId);
      if (yt) keys.push(`yt:${yt.toLowerCase()}`);
      const extUrl =
        ARTIST_EXTENDED_META[artist.id]?.coverImageUrl ||
        MULTI_LANGUAGE_ARTIST_META[artist.id]?.coverImageUrl;
      const safeExt = sanitizeImageUrl(extUrl);
      if (safeExt) {
        const extYt = extractCleanYouTubeId(safeExt);
        keys.push(extYt ? `yt:${extYt.toLowerCase()}` : `thumb:${safeExt.toLowerCase()}`);
      }
      return keys;
    };

    const recordPlacement = (
      item: QuickPickItem,
      dedupeKey: string,
      artistKeys: string[],
      langKey: string,
      coverTrack?: Track | null,
      artistCoverKeys?: string[]
    ): boolean => {
      const normalized = dedupeKey.trim().toLowerCase();
      if (!normalized || seenKeys.has(normalized) || items.length >= 6) return false;
      seenKeys.add(normalized);
      if (coverTrack) {
        markTrackCoverUsed(coverTrack, usedCoverIds);
      }
      if (artistCoverKeys) {
        for (const k of artistCoverKeys) usedCoverIds.add(k);
      }
      for (const aKey of artistKeys) {
        if (aKey) usedArtists.add(aKey);
      }
      if (langKey) {
        usedLangCounts.set(langKey, (usedLangCounts.get(langKey) || 0) + 1);
      }
      items.push(item);
      return true;
    };

    const langPriorityScore = (langKey: string): number => {
      if (!langKey) return 10;
      return usedLangCounts.get(langKey) || 0;
    };

    const selectedArtistIdSet = new Set(selectedArtists);

    // 1. Primary editorial mix (e.g., Today's Biggest Hits)
    if (editorialHitMixes[0]) {
      const mix = resolveDistinctMix(editorialHitMixes[0], false) || editorialHitMixes[0];
      const mixArtist = getTrackArtistKey(mix.coverTrack);
      recordPlacement(
        {
          id: `qp-mix-${mix.id}`,
          kind: 'mix',
          title: mix.title,
          mix,
          isActive: Boolean(activeAutoMixId === mix.id && resolvedCurrentTrack),
          isPlaying,
        },
        `mix:${mix.title}`,
        [mixArtist],
        getTrackLangKey(mix.coverTrack),
        mix.coverTrack
      );
    }

    // 2. Top "More like [Artist] Mix" from a DIFFERENT artist (and preferring a less-represented language)
    const candidateArtistMixes = moreLikeArtistShelves
      .flatMap((s) => s.mixes)
      .slice()
      .sort((a, b) => {
        const aLang = langPriorityScore(getTrackLangKey(a.coverTrack));
        const bLang = langPriorityScore(getTrackLangKey(b.coverTrack));
        return aLang - bLang;
      });

    for (const rawMix of candidateArtistMixes) {
      if (seenKeys.has(`mix:${rawMix.title.trim().toLowerCase()}`)) continue;
      const distinctMix = resolveDistinctMix(rawMix, true);
      if (!distinctMix) continue;
      const seedArtist = getMixPrimaryArtistKey(distinctMix);
      const coverArtist = getTrackArtistKey(distinctMix.coverTrack);
      recordPlacement(
        {
          id: `qp-amix-${distinctMix.id}`,
          kind: 'mix',
          title: distinctMix.title,
          mix: distinctMix,
          isActive: Boolean(
            activeAutoMixId === distinctMix.id && resolvedCurrentTrack
          ),
          isPlaying,
        },
        `mix:${distinctMix.title}`,
        [seedArtist, coverArtist],
        getTrackLangKey(distinctMix.coverTrack),
        distinctMix.coverTrack
      );
      break;
    }

    // 3. Second editorial mix (preferring an underrepresented language & unused primary artist)
    const remainingEditorials = editorialHitMixes
      .slice(1)
      .sort(
        (a, b) =>
          langPriorityScore(getTrackLangKey(a.coverTrack)) -
          langPriorityScore(getTrackLangKey(b.coverTrack))
      );
    for (const rawEditorial of remainingEditorials) {
      if (seenKeys.has(`mix:${rawEditorial.title.trim().toLowerCase()}`)) continue;
      const distinctMix = resolveDistinctMix(rawEditorial, true);
      if (!distinctMix) continue;
      recordPlacement(
        {
          id: `qp-mix-${distinctMix.id}`,
          kind: 'mix',
          title: distinctMix.title,
          mix: distinctMix,
          isActive: Boolean(
            activeAutoMixId === distinctMix.id && resolvedCurrentTrack
          ),
          isPlaying,
        },
        `mix:${distinctMix.title}`,
        [getTrackArtistKey(distinctMix.coverTrack)],
        getTrackLangKey(distinctMix.coverTrack),
        distinctMix.coverTrack
      );
      break;
    }

    // 4. Distinct Artist Tile (prioritize user's selectedArtists & underrepresented language, never repeat artist)
    const rawArtistCandidates = [
      ...resolvedAllArtistsPool.filter(
        (artist) =>
          selectedArtistIdSet.has(artist.id) &&
          artistMatchesSelectedLanguages(artist, exploreScopedLanguages)
      ),
      ...moreLikeArtistShelves
        .map((s) => s.seedArtistProfile)
        .filter((a): a is ArtistProfile => Boolean(a)),
      ...resolvedAllArtistsPool.filter((artist) =>
        artistMatchesSelectedLanguages(artist, exploreScopedLanguages)
      ),
    ];
    const uniqueArtistCandidates: ArtistProfile[] = [];
    const seenArtistIds = new Set<string>();
    for (const artist of rawArtistCandidates) {
      if (!artist?.id || seenArtistIds.has(artist.id)) continue;
      seenArtistIds.add(artist.id);
      uniqueArtistCandidates.push(artist);
    }
    uniqueArtistCandidates.sort((a, b) => {
      const aLang = langPriorityScore(getArtistLangKey(a));
      const bLang = langPriorityScore(getArtistLangKey(b));
      if (aLang !== bLang) return aLang - bLang;
      const aSel = selectedArtistIdSet.has(a.id) ? 0 : 1;
      const bSel = selectedArtistIdSet.has(b.id) ? 0 : 1;
      return aSel - bSel;
    });

    const distinctArtist = uniqueArtistCandidates.find((artist) => {
      const aKey = normalizeArtistKey(artist.name);
      if (aKey && usedArtists.has(aKey)) return false;
      const keys = getArtistCoverKeys(artist);
      return keys.length === 0 || !keys.some((k) => usedCoverIds.has(k));
    });

    if (distinctArtist) {
      recordPlacement(
        {
          id: `qp-artist-${distinctArtist.id}`,
          kind: 'artist',
          title: distinctArtist.name,
          artist: distinctArtist,
          isActive: Boolean(
            resolvedCurrentTrack &&
              (resolvedCurrentTrack.artistId === distinctArtist.id ||
                parseTrackEntities(resolvedCurrentTrack).primaryArtist.toLowerCase() ===
                  distinctArtist.name.toLowerCase())
          ),
          isPlaying,
        },
        `artist:${distinctArtist.name}`,
        [normalizeArtistKey(distinctArtist.name)],
        getArtistLangKey(distinctArtist),
        null,
        getArtistCoverKeys(distinctArtist)
      );
    }

    // 5-6. Diverse tracks across selected artists & languages (strictly 1 tile per artist first)
    // Strictly exclude 100% of Spotlight & Fresh 2026 Drops tracks so the exact same track
    // NEVER appears simultaneously across Quick Picks, Spotlight, and Fresh 2026 Drops.
    const spotlightAndFreshUsedIds = new Set<string>();
    const spotlightAndFreshTitles = new Set<string>();
    for (const usedDrop of [...spotlightTracks, ...latestFreshDrops]) {
      markTrackUsed(usedDrop, spotlightAndFreshUsedIds);
      const normTitle = (parseTrackEntities(usedDrop).cleanTitle || usedDrop.title)
        .trim()
        .toLowerCase();
      if (normTitle) spotlightAndFreshTitles.add(normTitle);
    }

    const isAlreadyInSpotlightOrFresh = (track: Track): boolean => {
      if (isTrackUsed(track, spotlightAndFreshUsedIds)) return true;
      const normTitle = (parseTrackEntities(track).cleanTitle || track.title)
        .trim()
        .toLowerCase();
      return Boolean(normTitle && spotlightAndFreshTitles.has(normTitle));
    };

    const rawCandidateTracks = [
      ...recommendedItems.map((r) => r.track).slice(0, 14),
      ...popularThrowbacks.slice(0, 14),
      ...deterministicRankedTracks.slice(0, 20),
    ].filter(
      (track) =>
        isValidTrackForLanguages(track, exploreScopedLanguages) &&
        hasCleanTrackIdentity(track) &&
        isTrustedOfficialTrack(track, selectedArtists, resolvedAllArtistsPool) &&
        !isAlreadyInSpotlightOrFresh(track)
    );

    const pickNextDiverseTrack = (strictArtistCap: boolean): Track | null => {
      let bestTrack: Track | null = null;
      let bestScore = Infinity;

      for (const track of rawCandidateTracks) {
        if (hasTrackCoverCollision(track, usedCoverIds)) continue;
        const parsed = parseTrackEntities(track);
        const dedupeKey = `track:${(parsed.cleanTitle || track.title).trim().toLowerCase()}`;
        if (seenKeys.has(dedupeKey)) continue;

        const artistKey = getTrackArtistKey(track);
        if (strictArtistCap && artistKey && usedArtists.has(artistKey)) continue;

        const langScore = langPriorityScore(getTrackLangKey(track)) * 10;
        const selectedBonus =
          selectedArtists.length > 0 &&
          trackMatchesSelectedArtists(track, selectedArtists, resolvedAllArtistsPool)
            ? -8
            : 0;
        const repeatArtistPenalty = artistKey && usedArtists.has(artistKey) ? 100 : 0;
        const total = langScore + selectedBonus + repeatArtistPenalty;

        if (total < bestScore) {
          bestScore = total;
          bestTrack = track;
        }
      }
      return bestTrack;
    };

    while (items.length < 6) {
      const nextTrack = pickNextDiverseTrack(true);
      if (!nextTrack) break;
      const parsed = parseTrackEntities(nextTrack);
      recordPlacement(
        {
          id: `qp-track-${nextTrack.id}`,
          kind: 'track',
          title: parsed.cleanTitle || nextTrack.title,
          track: nextTrack,
          isActive: resolvedCurrentTrack?.id === nextTrack.id,
          isPlaying,
        },
        `track:${parsed.cleanTitle || nextTrack.title}`,
        [getTrackArtistKey(nextTrack)],
        getTrackLangKey(nextTrack),
        nextTrack
      );
    }

    // Secondary pass: add another distinct artist mix or artist tile before relaxing artist cap
    if (items.length < 6) {
      for (const rawMix of candidateArtistMixes) {
        if (items.length >= 6) break;
        if (seenKeys.has(`mix:${rawMix.title.trim().toLowerCase()}`)) continue;
        const distinctMix = resolveDistinctMix(rawMix, true);
        if (!distinctMix) continue;
        recordPlacement(
          {
            id: `qp-amix-${distinctMix.id}`,
            kind: 'mix',
            title: distinctMix.title,
            mix: distinctMix,
            isActive: Boolean(
              activeAutoMixId === distinctMix.id && resolvedCurrentTrack
            ),
            isPlaying,
          },
          `mix:${distinctMix.title}`,
          [getMixPrimaryArtistKey(distinctMix), getTrackArtistKey(distinctMix.coverTrack)],
          getTrackLangKey(distinctMix.coverTrack),
          distinctMix.coverTrack
        );
      }
    }

    // Final fallback ONLY if user's scoped catalog has fewer than 4 unique artists
    while (items.length < 4) {
      const fallbackTrack = pickNextDiverseTrack(false);
      if (!fallbackTrack) break;
      const parsed = parseTrackEntities(fallbackTrack);
      recordPlacement(
        {
          id: `qp-track-${fallbackTrack.id}`,
          kind: 'track',
          title: parsed.cleanTitle || fallbackTrack.title,
          track: fallbackTrack,
          isActive: resolvedCurrentTrack?.id === fallbackTrack.id,
          isPlaying,
        },
        `track:${parsed.cleanTitle || fallbackTrack.title}`,
        [getTrackArtistKey(fallbackTrack)],
        getTrackLangKey(fallbackTrack),
        fallbackTrack
      );
    }

    // Guarantee zero consecutive horizontal OR stacked vertical same-artist tiles in the 2-column grid
    const getQuickPickArtist = (item: QuickPickItem): string => {
      if (item.kind === 'artist' && item.artist) {
        return normalizeArtistKey(item.artist.name);
      }
      if (item.kind === 'track' && item.track) {
        return getTrackArtistKey(item.track);
      }
      if (item.kind === 'mix' && item.mix) {
        return getMixPrimaryArtistKey(item.mix);
      }
      return '';
    };

    const arranged: QuickPickItem[] = [];
    const pool = [...items];
    while (pool.length > 0) {
      const leftNeighborArtist =
        arranged.length % 2 === 1
          ? getQuickPickArtist(arranged[arranged.length - 1])
          : '';
      const aboveNeighborArtist =
        arranged.length >= 2
          ? getQuickPickArtist(arranged[arranged.length - 2])
          : '';
      const prevArtist =
        arranged.length > 0
          ? getQuickPickArtist(arranged[arranged.length - 1])
          : '';

      // Priority 1: differs from horizontal neighbor, vertical neighbor, AND previous sequential tile
      let nextIdx = pool.findIndex((cand) => {
        const aKey = getQuickPickArtist(cand);
        if (!aKey) return true;
        return (
          aKey !== leftNeighborArtist &&
          aKey !== aboveNeighborArtist &&
          aKey !== prevArtist
        );
      });
      // Priority 2: differs from horizontal & vertical neighbors in the 2-column grid
      if (nextIdx < 0) {
        nextIdx = pool.findIndex((cand) => {
          const aKey = getQuickPickArtist(cand);
          if (!aKey) return true;
          return aKey !== leftNeighborArtist && aKey !== aboveNeighborArtist;
        });
      }
      // Priority 3: differs from previous sequential tile
      if (nextIdx < 0) {
        nextIdx = pool.findIndex((cand) => {
          const aKey = getQuickPickArtist(cand);
          return !prevArtist || !aKey || aKey !== prevArtist;
        });
      }
      arranged.push(pool.splice(nextIdx >= 0 ? nextIdx : 0, 1)[0]);
    }

    // Keep an even 2-column count (4 or 6) when >= 4 tiles are available
    if (arranged.length === 5) {
      return arranged.slice(0, 4);
    }
    return arranged;
  }, [
    editorialHitMixes,
    moreLikeArtistShelves,
    resolvedAllArtistsPool,
    exploreScopedLanguages,
    selectedArtists,
    latestFreshDrops,
    popularThrowbacks,
    recommendedItems,
    deterministicRankedTracks,
    spotlightTracks,
    activeAutoMixId,
    resolvedCurrentTrack,
    isPlaying,
  ]);

  // Always-On Zero-Search Discovery: Time-of-Day Smart Mix & Daily Artist-Cluster Mixes
  // Strictly scoped to active languages with zero cover collisions against Spotlight & Quick Picks
  const { timeOfDaySmartMix, dailyClusterMixes, screenTopUsedCoverKeys } =
    useMemo(() => {
      const used = new Set<string>();
      for (const sp of spotlightTracks) {
        markTrackCoverUsed(sp, used);
      }
      for (const edMix of editorialHitMixes) {
        if (edMix?.coverTrack) {
          markTrackCoverUsed(edMix.coverTrack, used);
        }
      }
      for (const qp of quickPickItems) {
        if (qp.kind === 'track' && qp.track) {
          markTrackCoverUsed(qp.track, used);
        } else if (qp.kind === 'mix' && qp.mix?.coverTrack) {
          markTrackCoverUsed(qp.mix.coverTrack, used);
        } else if (qp.kind === 'artist' && qp.artist?.photoVideoId) {
          const yt = extractCleanYouTubeId(qp.artist.photoVideoId);
          if (yt) used.add(`yt:${yt.toLowerCase()}`);
        }
      }

      const todMix = generateTimeOfDaySmartMix({
        tracks: exploreScopedTracks,
        selectedLanguages: exploreScopedLanguages,
        selectedArtistNames,
        tasteProfile,
        excludeCoverKeys: used,
      });

      const clusters = generateDailyArtistClusterMixes({
        tracks: exploreScopedTracks,
        allArtists: resolvedAllArtistsPool,
        selectedLanguages: exploreScopedLanguages,
        selectedArtists,
        tasteProfile,
        excludeCoverKeys: used,
        maxMixes: 4,
      });
      for (const c of clusters) {
        markTrackCoverUsed(c.coverTrack, used);
      }

      return {
        timeOfDaySmartMix: todMix,
        dailyClusterMixes: clusters,
        screenTopUsedCoverKeys: used,
      };
    }, [
      spotlightTracks,
      editorialHitMixes,
      quickPickItems,
      exploreScopedTracks,
      exploreScopedLanguages,
      selectedArtistNames,
      resolvedAllArtistsPool,
      selectedArtists,
      tasteProfile,
    ]);

  // Automatic Album Grouping, Top Albums & EPs Shelf (strictly selectedLanguages-scoped),
  // and Custom User Albums hydrated from localStorage
  const { allScopedAlbums, topAlbumsShelf, artistAlbumsMap } = useMemo(
    () =>
      buildGroupedAlbumsFromTracks({
        tracks: exploreScopedTracks,
        selectedLanguages: exploreScopedLanguages,
        customUserAlbums,
        allTracksForCustom: allTracks,
        excludeTopCoverKeys: screenTopUsedCoverKeys,
      }),
    [
      exploreScopedTracks,
      exploreScopedLanguages,
      customUserAlbums,
      allTracks,
      screenTopUsedCoverKeys,
    ]
  );

  allScopedAlbumsRef.current = allScopedAlbums;
  allTracksRef.current = allTracks;

  // Cached instant personalization bundle + background rebuild (with Deezer/iTunes enrichment)
  const cachedPersonalizationBundle = useMemo(
    () =>
      readCachedPersonalizationBundle(
        allTracks,
        allScopedAlbums,
        exploreScopedLanguages
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allTracks.length, allScopedAlbums.length, exploreScopedLanguages]
  );

  const personalizationBundle = useMemo(() => {
    const activeSeed = activeQueue[currentIndex] || null;
    const relatedArtistsMap = getCachedRelatedArtistsMap();
    const enrichedSeed = activeSeed
      ? getCachedTrackEnrichment(activeSeed.title, activeSeed.artist)
      : null;
    const computed = buildPersonalizationBundle({
      allTracks,
      allArtists,
      allScopedAlbums,
      selectedLanguages: exploreScopedLanguages,
      selectedArtists,
      likedIds: favorites,
      recentTrackIds,
      playCounts,
      savedAlbumIds,
      tasteProfile,
      currentTrack: activeSeed,
      relatedArtistsMap,
      extraSimilarTracks: enrichedSeed?.matchedPlayableTracks || [],
    });
    return computed;
  }, [
    allTracks,
    allArtists,
    allScopedAlbums,
    exploreScopedLanguages,
    selectedArtists,
    favorites,
    recentTrackIds,
    playCounts,
    savedAlbumIds,
    tasteProfile,
    activeQueue,
    currentIndex,
    personalizationRevision,
    freeRecoRevision,
  ]);

  useEffect(() => {
    if (personalizationBundle.songShelves.length > 0) {
      writeCachedPersonalizationBundle(
        personalizationBundle,
        exploreScopedLanguages
      );
    }
  }, [personalizationBundle, exploreScopedLanguages]);

  const currentMoreLikeTracks = useMemo(() => {
    const seed = activeQueue[currentIndex] || null;
    if (!seed) return [];
    const enrichedSeed = getCachedTrackEnrichment(seed.title, seed.artist);
    return computeSimilarTracksForSong(seed, modeTracks, tasteProfile, {
      relatedArtistsMap: getCachedRelatedArtistsMap(),
      extraSimilarTracks: enrichedSeed?.matchedPlayableTracks || [],
      limit: 10,
    }).map((item) => item.track);
  }, [activeQueue, currentIndex, modeTracks, tasteProfile, freeRecoRevision]);

  // Idle background artwork preloader for upcoming queued tracks, shelves & first 30 Explore songs
  useEffect(() => {
    const nextThreeInQueue = activeQueue.slice(
      Math.max(0, currentIndex + 1),
      Math.max(0, currentIndex + 4)
    );
    const queueAhead = activeQueue.slice(
      Math.max(0, currentIndex - 1),
      currentIndex + 5
    );
    const dwHead = personalizationBundle.discoverWeekly.items
      .slice(0, 8)
      .map((i) => i.track);
    const rrHead = personalizationBundle.releaseRadar.items
      .slice(0, 6)
      .map((i) => i.track);
    const albHead = topAlbumsShelf
      .slice(0, 6)
      .map((alb) => alb.tracks[0])
      .filter((t): t is Track => Boolean(t));

    // Synchronously prefetch instant URLs for the next 3 queue tracks and top horizontal shelves
    prefetchTrackArtwork(nextThreeInQueue, 3);
    nextThreeInQueue.slice(0, 3).forEach((t) => {
      void resolveTrackArtwork(t);
    });
    prefetchTrackArtwork([...dwHead, ...rrHead, ...albHead], 20);

    if (!warmedExploreArtworkRef.current && exploreScopedTracks.length > 0) {
      warmedExploreArtworkRef.current = true;
      warmArtworkCacheForTracks(exploreScopedTracks, 30);
    }

    preloadSquareArtworkForTracks(
      [...queueAhead, ...dwHead, ...rrHead, ...albHead],
      24
    );
  }, [
    activeQueue,
    currentIndex,
    exploreScopedTracks,
    personalizationBundle,
    topAlbumsShelf,
  ]);

  // On Wi-Fi only, lightly prepare the first few visible songs (URL cache + preconnect + metadata probe)
  useEffect(() => {
    const visiblePool =
      exploreScopedTracks.length > 0 ? exploreScopedTracks : modeTracks;
    if (visiblePool.length === 0) return;
    warmupVisibleTracksLightly(visiblePool, audioQuality, 4);
  }, [exploreScopedTracks, modeTracks, audioQuality]);

  // All Saved Albums + Custom User Albums for Vault -> Saved Albums
  const savedCatalogAlbums = useMemo<CatalogAlbum[]>(() => {
    const savedSet = new Set(savedAlbumIds);
    const list: CatalogAlbum[] = [];
    const seen = new Set<string>();

    for (const alb of allScopedAlbums) {
      if (alb.isCustomAlbum || savedSet.has(alb.id)) {
        if (!seen.has(alb.id)) {
          seen.add(alb.id);
          list.push(alb);
        }
      }
    }

    return list;
  }, [allScopedAlbums, savedAlbumIds]);

  // 100% Free Client-Side AI Taste DNA & Playlist Analyzer (persisted in localStorage)
  const tasteLikedTracks = useMemo<Track[]>(() => {
    const byId = new Map<string, Track>();
    for (const t of allTracks) byId.set(t.id, t);
    return favorites
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [allTracks, favorites]);

  const tasteRecentTracks = useMemo<Track[]>(() => {
    const byId = new Map<string, Track>();
    for (const t of allTracks) byId.set(t.id, t);
    return recentTrackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [allTracks, recentTrackIds]);

  const {
    tasteDna,
    similarToVault,
    newFromSimilarArtists,
    isLoadingLivePeerReleases,
  } = useTasteProfile({
    allTracks,
    scopedTracks: exploreScopedTracks,
    allScopedAlbums,
    customPlaylists,
    importedPlaylists,
    savedAlbums: savedCatalogAlbums,
    likedTracks: tasteLikedTracks,
    likedTrackIds: favorites,
    recentlyPlayedTracks: tasteRecentTracks,
    selectedLanguages: exploreScopedLanguages,
    selectedArtistNames,
    tasteProfile,
    spotifySync: spotifySyncState,
  });

  const crossLanguageVibeBlend = useMemo(
    () =>
      generateCrossLanguageVibeBlend({
        tracks: vibeMixRatio === 'my-languages' ? exploreScopedTracks : allTracks,
        selectedLanguages: exploreScopedLanguages,
        customLanguages,
        mixRatio: vibeMixRatio,
        favorites,
        recentTrackIds,
        playCounts,
        targetCount: 24,
      }),
    [
      vibeMixRatio,
      allTracks,
      exploreScopedTracks,
      exploreScopedLanguages,
      customLanguages,
      favorites,
      recentTrackIds,
      playCounts,
    ]
  );

  const handlePlayCatalogAlbum = useCallback(
    (album: CatalogAlbum, startIndex = 0) => {
      if (!album || album.tracks.length === 0) return;
      const ordered = [...album.tracks].sort(
        (a, b) => (a.trackNumber || 999) - (b.trackNumber || 999)
      );
      const safeIndex = Math.max(0, Math.min(startIndex, ordered.length - 1));
      setIsShuffle(false);
      handleSelectTrack(ordered[safeIndex], ordered, safeIndex, 'selected-languages');
      showToast(`Playing album: ${album.title}`);
    },
    [handleSelectTrack, showToast]
  );

  const handleShuffleCatalogAlbum = useCallback(
    (album: CatalogAlbum) => {
      if (!album || album.tracks.length === 0) return;
      handleShuffleQueue(album.tracks);
      showToast(`Shuffling ${album.title}`);
    },
    [handleShuffleQueue, showToast]
  );

  const handleToggleSaveAlbum = useCallback(
    (album: CatalogAlbum) => {
      const exists = savedAlbumIds.includes(album.id);
      const next = exists
        ? savedAlbumIds.filter((id) => id !== album.id)
        : [album.id, ...savedAlbumIds];
      setSavedAlbumIds(next);
      writeSavedAlbumIds(next);
      showToast(
        exists
          ? `Removed "${album.title}" from Saved Albums`
          : `Saved "${album.title}" to Vault -> Saved Albums`
      );
    },
    [savedAlbumIds, showToast]
  );

  const handleCreateCustomAlbum = useCallback(
    (payload: Omit<CustomUserAlbumRecord, 'id' | 'createdAt'>) => {
      const newRecord: CustomUserAlbumRecord = {
        ...payload,
        id: `custom-album-${Date.now()}`,
        createdAt: Date.now(),
      };

      setCustomUserAlbums((prev) => {
        const next = [newRecord, ...prev];
        writeCustomUserAlbums(next);
        return next;
      });

      setSavedAlbumIds((prev) => {
        const next = prev.includes(newRecord.id)
          ? prev
          : [newRecord.id, ...prev];
        writeSavedAlbumIds(next);
        return next;
      });

      const trackMap = new Map<string, Track>();
      for (const t of allTracks) trackMap.set(t.id, t);
      const orderedTracks: Track[] = [];
      newRecord.trackIds.forEach((id, idx) => {
        const t = trackMap.get(id);
        if (t) {
          orderedTracks.push({
            ...t,
            album: newRecord.title,
            albumTitle: newRecord.title,
            albumType: newRecord.albumType,
            trackNumber: idx + 1,
            releaseYearNumber: newRecord.releaseYear,
          });
        }
      });

      if (orderedTracks.length > 0) {
        const firstTrack = orderedTracks[0];
        setActiveDetailAlbum({
          id: newRecord.id,
          title: newRecord.title,
          artist: newRecord.artist,
          albumType: newRecord.albumType,
          coverUrl: newRecord.coverUrl || firstTrack.thumbnailUrl || '',
          coverYoutubeId: firstTrack.youtubeId || '',
          releaseYear: newRecord.releaseYear,
          language: newRecord.language || firstTrack.language || 'Punjabi',
          languageId:
            newRecord.languageId || firstTrack.languageId || 'punjabi',
          tracks: orderedTracks,
          totalDurationSeconds: orderedTracks.reduce(
            (sum, t) => sum + (t.durationSeconds || 210),
            0
          ),
          isCustomAlbum: true,
        });
      }

      showToast(`Created custom album "${newRecord.title}"`);
    },
    [allTracks, showToast]
  );

  const handleDeleteCustomAlbum = useCallback(
    (albumId: string) => {
      setCustomUserAlbums((prev) => {
        const next = prev.filter((a) => a.id !== albumId);
        writeCustomUserAlbums(next);
        return next;
      });
      setSavedAlbumIds((prev) => {
        const next = prev.filter((id) => id !== albumId);
        writeSavedAlbumIds(next);
        return next;
      });
      setActiveDetailAlbum((curr) => (curr?.id === albumId ? null : curr));
      showToast('Deleted custom album');
    },
    [showToast]
  );

  const handleAddTrackToCustomAlbum = useCallback(
    (albumId: string, track: Track) => {
      let added = false;
      setCustomUserAlbums((prev) => {
        const next = prev.map((rec) => {
          if (rec.id !== albumId) return rec;
          if (rec.trackIds.includes(track.id)) return rec;
          added = true;
          return {
            ...rec,
            trackIds: [...rec.trackIds, track.id],
          };
        });
        if (added) {
          writeCustomUserAlbums(next);
        }
        return next;
      });

      setActiveDetailAlbum((curr) => {
        if (!curr || curr.id !== albumId) return curr;
        if (curr.tracks.some((t) => t.id === track.id)) return curr;
        const appended: Track = {
          ...track,
          album: curr.title,
          albumTitle: curr.title,
          albumType: curr.albumType,
          trackNumber: curr.tracks.length + 1,
        };
        const updatedTracks = [...curr.tracks, appended];
        return {
          ...curr,
          tracks: updatedTracks,
          totalDurationSeconds: updatedTracks.reduce(
            (sum, t) => sum + (t.durationSeconds || 210),
            0
          ),
        };
      });

      showToast(`Added "${track.title}" to custom album`);
    },
    [showToast]
  );

  const handleRenameCustomAlbum = useCallback(
    (albumId: string, nextTitle: string) => {
      const trimmed = nextTitle.trim();
      if (!trimmed) return;
      setCustomUserAlbums((prev) => {
        const next = prev.map((rec) =>
          rec.id === albumId ? { ...rec, title: trimmed } : rec
        );
        writeCustomUserAlbums(next);
        return next;
      });
      setActiveDetailAlbum((curr) =>
        curr && curr.id === albumId
          ? {
              ...curr,
              title: trimmed,
              tracks: curr.tracks.map((t) => ({
                ...t,
                album: trimmed,
                albumTitle: trimmed,
              })),
            }
          : curr
      );
      showToast(`Renamed album to "${trimmed}"`);
    },
    [showToast]
  );

  const handleRemoveTrackFromCustomAlbum = useCallback(
    (albumId: string, trackId: string) => {
      setCustomUserAlbums((prev) => {
        const next = prev.map((rec) =>
          rec.id === albumId
            ? { ...rec, trackIds: rec.trackIds.filter((id) => id !== trackId) }
            : rec
        );
        writeCustomUserAlbums(next);
        return next;
      });
      setActiveDetailAlbum((curr) => {
        if (!curr || curr.id !== albumId) return curr;
        const updatedTracks = curr.tracks
          .filter((t) => t.id !== trackId)
          .map((t, idx) => ({ ...t, trackNumber: idx + 1 }));
        return {
          ...curr,
          tracks: updatedTracks,
          totalDurationSeconds: updatedTracks.reduce(
            (sum, t) => sum + (t.durationSeconds || 0),
            0
          ),
        };
      });
      showToast('Removed song from album');
    },
    [showToast]
  );

  const handleReorderCustomAlbumTrack = useCallback(
    (albumId: string, fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
      setCustomUserAlbums((prev) => {
        const next = prev.map((rec) => {
          if (rec.id !== albumId) return rec;
          if (fromIndex >= rec.trackIds.length || toIndex >= rec.trackIds.length) {
            return rec;
          }
          const reordered = [...rec.trackIds];
          const [moved] = reordered.splice(fromIndex, 1);
          reordered.splice(toIndex, 0, moved);
          return { ...rec, trackIds: reordered };
        });
        writeCustomUserAlbums(next);
        return next;
      });
      setActiveDetailAlbum((curr) => {
        if (!curr || curr.id !== albumId) return curr;
        if (fromIndex >= curr.tracks.length || toIndex >= curr.tracks.length) {
          return curr;
        }
        const reordered = [...curr.tracks];
        const [moved] = reordered.splice(fromIndex, 1);
        reordered.splice(toIndex, 0, moved);
        return {
          ...curr,
          tracks: reordered.map((t, idx) => ({ ...t, trackNumber: idx + 1 })),
        };
      });
    },
    []
  );

  const copyrightFreeSourceCounts = useMemo(() => {
    let cc0 = 0;
    let audius = 0;
    let archive = 0;
    for (const t of copyrightFreeTracks) {
      const kind = getTrackAudioSourceKind(t);
      if (kind === 'audius') audius += 1;
      else if (kind === 'archive') archive += 1;
      else if (kind === 'cc0-starter') cc0 += 1;
    }
    return { cc0, audius, archive, total: copyrightFreeTracks.length };
  }, [copyrightFreeTracks]);

  // Unified "All Songs" Catalog: multi-select genre filtering + search query + Sort by ordering
  const filteredExploreTracks = useMemo(() => {
    const q = exploreSongQuery.trim().toLowerCase();
    let list = exploreScopedTracks;

    if (selectedExploreGenres.length > 0) {
      list = list.filter((t) =>
        selectedExploreGenres.some((g) => matchesExploreFeedFilter(t, g))
      );
    }

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          (t.folkForm || '').toLowerCase().includes(q) ||
          (t.albumTitle || '').toLowerCase().includes(q) ||
          t.instruments.some((inst) => inst.toLowerCase().includes(q)) ||
          t.moods.some((m) => m.toLowerCase().includes(q))
      );
    }

    if (exploreSortBy === 'alphabetical') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }

    if (exploreSortBy === 'most-played') {
      const likedSet = new Set(favorites);
      const recentSet = new Set(recentTrackIds);
      return [...list]
        .map((t, idx) => {
          const userPlays = playCounts[t.id] || 0;
          const likedBonus = likedSet.has(t.id) ? 35 : 0;
          const recentBonus = recentSet.has(t.id) ? 20 : 0;
          const basePopularity = computeTrackFreshnessScore(t, idx) * 0.1;
          return {
            track: t,
            score: userPlays * 120 + likedBonus + recentBonus + basePopularity,
          };
        })
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.track);
    }

    return list;
  }, [
    exploreScopedTracks,
    selectedExploreGenres,
    exploreSongQuery,
    exploreSortBy,
    playCounts,
    favorites,
    recentTrackIds,
  ]);

  const exploreSortLabel =
    exploreSortBy === 'most-played'
      ? 'Most played'
      : exploreSortBy === 'alphabetical'
      ? 'Alphabetical'
      : 'Newest first';

  const handleToggleExploreGenreChip = useCallback((genre: string) => {
    if (genre === 'All Songs' || genre === 'All') {
      setSelectedExploreGenres([]);
      return;
    }
    setSelectedExploreGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((item) => item !== genre)
        : [...prev, genre]
    );
  }, []);

  const showClearAllExploreFilters =
    exploreSongQuery.trim().length > 0 && selectedExploreGenres.length > 0;

  const handleClearAllExploreFilters = useCallback(() => {
    setExploreSongQuery('');
    setSelectedExploreGenres([]);
  }, []);

  const exploreGenreChips = useMemo(() => {
    const langTags =
      selectedLanguages.length > 1
        ? selectedLanguages
            .map((id) => getLanguageEntry(id, customLanguages)?.shortLabel || '')
            .filter(Boolean)
            .slice(0, 5)
        : [];
    const moodBase = isPahadiSelected
      ? [...EXPLORE_FEED_FILTERS]
      : ['All Songs', 'Romantic Ballad', 'Folk & Acoustic', 'Dance & Beats'];
    const combined: string[] = ['All Songs', ...langTags, ...moodBase.slice(1)];
    const deduped = Array.from(new Set(combined));
    const extra = selectedExploreGenres.filter(
      (g) =>
        g !== 'All Songs' &&
        g !== 'All' &&
        !deduped.some((name) => name.toLowerCase() === g.toLowerCase())
    );
    if (extra.length > 0) {
      return ['All Songs', ...extra, ...deduped.slice(1)];
    }
    return deduped;
  }, [
    selectedLanguages,
    customLanguages,
    isPahadiSelected,
    selectedExploreGenres,
  ]);

  const filteredPlaylists = modePlaylists;

  const recentlyPlayedTracks = useMemo(
    () =>
      recentTrackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
        .slice(0, 16),
    [recentTrackIds, allTracks]
  );

  // Strictly language-filtered Recently Played so past plays in unselected languages
  // never appear on Explore or influence recommendations
  const scopedRecentlyPlayedTracks = useMemo(
    () =>
      filterTracksBySelectedLanguagesStrict(
        recentlyPlayedTracks,
        selectedLanguages
      ),
    [recentlyPlayedTracks, selectedLanguages]
  );

  // Daily Mixes & Smart Playlist Discovery (zero-cost, IndexedDB-backed, 50/30/20 recipe)
  const [dailyMixBundle, setDailyMixBundle] = useState<DailyMixBundle | null>(
    null
  );
  const [isRefreshingDailyMix, setIsRefreshingDailyMix] = useState(false);
  const dailyMixFavoritesRef = useRef<string[]>(favorites);
  const dailyMixPlayCountsRef = useRef<Record<string, number>>(playCounts);
  dailyMixFavoritesRef.current = favorites;
  dailyMixPlayCountsRef.current = playCounts;
  const dailyMixHasCatalog = allTracks.length > 0;
  const dailyMixLangKey = useMemo(
    () => [...exploreScopedLanguages].sort().join(','),
    [exploreScopedLanguages]
  );

  useEffect(() => {
    if (!dailyMixHasCatalog) return;
    let cancelled = false;
    void (async () => {
      const { bundle: cached } = await hydrateDailyMixStateFromIdb();
      if (!cancelled && cached && cached.mixes.length > 0) {
        setDailyMixBundle((prev) => prev || cached);
      }
      const next = await getOrGenerateDailyMixes({
        allTracks: allTracksRef.current,
        favorites: dailyMixFavoritesRef.current,
        playCounts: dailyMixPlayCountsRef.current,
        selectedLanguages: exploreScopedLanguages,
      });
      if (!cancelled) {
        setDailyMixBundle(next);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dailyMixHasCatalog, dailyMixLangKey, exploreScopedLanguages]);

  const handleRefreshDailyMixes = useCallback(async () => {
    if (isRefreshingDailyMix || allTracksRef.current.length === 0) return;
    setIsRefreshingDailyMix(true);
    try {
      const next = await getOrGenerateDailyMixes({
        allTracks: allTracksRef.current,
        favorites: dailyMixFavoritesRef.current,
        playCounts: dailyMixPlayCountsRef.current,
        selectedLanguages: exploreScopedLanguages,
        forceRefresh: true,
      });
      setDailyMixBundle(next);
      showToast('Daily Mixes refreshed');
    } finally {
      setIsRefreshingDailyMix(false);
    }
  }, [isRefreshingDailyMix, exploreScopedLanguages, showToast]);

  const handleSaveDailyMixAsPlaylist = useCallback(
    (mix: GeneratedDailyMix) => {
      if (!mix || mix.tracks.length === 0) return;
      const existingIds = new Set(allTracksRef.current.map((t) => t.id));
      const newTracks = mix.tracks.filter((t) => !existingIds.has(t.id));
      if (newTracks.length > 0) {
        setCustomTracks((prev) => mergeUniqueTracks(newTracks, prev));
      }
      handleSaveQueueAsPlaylist(
        mix.title,
        mix.tracks.map((t) => t.id)
      );
    },
    [handleSaveQueueAsPlaylist]
  );

  // AI Music Curator (powered by server-side Gemini Interactions API)
  const aiLangSignature = useMemo(
    () => [...exploreScopedLanguages].sort().join('|') || 'all',
    [exploreScopedLanguages]
  );
  const [aiCuration, setAiCuration] = useState<AiCurationResult | null>(null);
  const [isAiCurating, setIsAiCurating] = useState(false);
  const [aiCurateError, setAiCurateError] = useState<string | null>(null);

  // Hydrate cached AI recommendations + albums immediately for instant glass rendering
  useEffect(() => {
    if (exploreScopedTracks.length === 0) return;
    const cached = readCachedAiCuration(exploreScopedTracks, aiLangSignature);
    if (cached) {
      setAiCuration(cached);
    } else {
      setAiCuration(null);
    }
  }, [aiLangSignature, exploreScopedTracks]);

  const likedTrackObjects = useMemo(() => {
    const byId = new Map<string, Track>();
    for (const t of allTracks) byId.set(t.id, t);
    return favorites
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [favorites, allTracks]);

  const hasAiSignals =
    likedTrackObjects.length > 0 ||
    scopedRecentlyPlayedTracks.length > 0 ||
    recentSearchQueries.length > 0;

  const handleGenerateAiCuration = useCallback(async () => {
    if (isAiCurating || exploreScopedTracks.length < 4) return;
    setIsAiCurating(true);
    setAiCurateError(null);
    const { data, error } = await requestAiCuration({
      catalog: exploreScopedTracks,
      likedTracks: likedTrackObjects,
      recentListens: scopedRecentlyPlayedTracks,
      searchQueries: recentSearchQueries,
      activeLanguages: exploreScopedLanguages,
      languageSignature: aiLangSignature,
    });
    setIsAiCurating(false);
    if (error) {
      setAiCurateError(error);
    } else if (data) {
      setAiCuration(data);
    }
  }, [
    isAiCurating,
    exploreScopedTracks,
    likedTrackObjects,
    scopedRecentlyPlayedTracks,
    recentSearchQueries,
    exploreScopedLanguages,
    aiLangSignature,
  ]);

  const handleSaveAiAlbum = useCallback(
    (album: AiGeneratedAlbum) => {
      const lead = album.tracks[0];
      handleCreateCustomAlbum({
        title: album.title,
        artist: 'Kafal FM AI Curator',
        albumType: 'Album',
        releaseYear: new Date().getFullYear(),
        coverUrl: lead?.thumbnailUrl,
        coverYoutubeId: lead?.youtubeId,
        trackIds: album.tracks.map((t) => t.id),
        language: lead?.languageLabel || '',
        languageId: lead?.languageId,
      });
    },
    [handleCreateCustomAlbum]
  );

  const likedTracks = useMemo(
    () =>
      favorites
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [favorites, allTracks]
  );

  const scopedLikedTracks = likedTracks;

  const offlineEntriesList = useMemo(
    () => Object.values(offlineCachedMap),
    [offlineCachedMap]
  );

  const scopedOfflineEntriesList = offlineEntriesList;

  // All Creative Commons & Artist-Approved tracks eligible for offline Vault sync
  const eligibleLicensedTracks = useMemo(() => {
    const pool = [...likedTracks, ...allTracks].filter(canSaveTrackOffline);
    const seen = new Set<string>();
    const unique: Track[] = [];
    for (const t of pool) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
    }
    return unique;
  }, [likedTracks, allTracks]);

  const scopedEligibleLicensedTracks = eligibleLicensedTracks;
  const scopedCustomPlaylists = customPlaylists;

  // Compact horizontal language quick-jump options for the Artists screen
  const artistQuickLanguages = useMemo(() => {
    const orderedIds: LanguageId[] = [];
    const seen = new Set<string>();
    const addLang = (raw?: string) => {
      if (!raw) return;
      const id = normalizeLanguageId(raw);
      if (!id || seen.has(id)) return;
      seen.add(id);
      orderedIds.push(id);
    };

    if (artistScopeMode === 'my-languages') {
      for (const id of selectedLanguages) addLang(id);
    } else {
      for (const id of selectedLanguages) addLang(id);
      const priority: LanguageId[] = [
        'hindi',
        'punjabi',
        'garhwali',
        'kumaoni',
        'jaunsari',
        'marathi',
        'bengali',
        'tamil',
        'telugu',
        'gujarati',
        'rajasthani',
        'bhojpuri',
        'haryanvi',
        'malayalam',
        'kannada',
        'english',
      ];
      for (const id of priority) addLang(id);
      for (const artist of modeArtists) {
        addLang(artist.languageId || artist.language || '');
      }
    }

    return orderedIds
      .map((langId) => {
        const count = modeArtists.filter((a) =>
          artistMatchesSelectedLanguages(a, [langId])
        ).length;
        const entry = getLanguageEntry(langId, customLanguages);
        return {
          id: langId,
          label: entry?.name || langId,
          count,
        };
      })
      .filter((item) => item.count > 0);
  }, [artistScopeMode, selectedLanguages, modeArtists, customLanguages]);

  const languageScopedArtists = useMemo(() => {
    if (artistLanguageFilter === 'all') return modeArtists;
    return modeArtists.filter((artist) =>
      artistMatchesSelectedLanguages(artist, [artistLanguageFilter])
    );
  }, [modeArtists, artistLanguageFilter]);

  const scopedFollowedArtists = useMemo(
    () => languageScopedArtists.filter((a) => followedArtists.includes(a.id)),
    [languageScopedArtists, followedArtists]
  );

  // Unified priority-ranked artist search across scoped catalog (preserving query across filters)
  const filteredArtists = useMemo(() => {
    const q = artistQuery.trim();
    const basePool = languageScopedArtists.filter((artist) =>
      artistOnlyFollowing ? followedArtists.includes(artist.id) : true
    );
    if (!q) return basePool;

    const scored = basePool
      .map((artist) => ({ artist, score: scoreArtistQueryMatch(artist, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.artist.name.localeCompare(b.artist.name));
    return scored.map((entry) => entry.artist);
  }, [languageScopedArtists, artistOnlyFollowing, followedArtists, artistQuery]);

  // Also check if query matches artists outside the current language/scope filter
  const crossScopeArtistMatches = useMemo(() => {
    const q = artistQuery.trim();
    if (q.length < 2) return [] as ArtistProfile[];
    const inFilteredIds = new Set(filteredArtists.map((a) => a.id));
    return resolvedAllArtistsPool
      .filter((a) => !inFilteredIds.has(a.id))
      .map((artist) => ({ artist, score: scoreArtistQueryMatch(artist, q) }))
      .filter((entry) => entry.score >= 55)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((entry) => entry.artist);
  }, [artistQuery, filteredArtists, resolvedAllArtistsPool]);

  // Real data-driven discovery shelves (Deezer cached related artists + local metadata fallback)
  const similarArtistsShelf = useMemo(() => {
    if (followedArtists.length === 0) return [] as ArtistProfile[];
    const followedSet = new Set(followedArtists);
    const byId = new Map(resolvedAllArtistsPool.map((a) => [a.id, a]));
    const byNameLower = new Map(
      resolvedAllArtistsPool.map((a) => [a.name.trim().toLowerCase(), a])
    );
    const deezerRelatedMap = getCachedRelatedArtistsMap();
    const relatedIds = new Set<string>();
    for (const fid of followedArtists) {
      const followedProfile = byId.get(fid);
      const dzPeers = followedProfile
        ? deezerRelatedMap[followedProfile.name.trim().toLowerCase()] || []
        : [];
      for (const peerName of dzPeers) {
        const matchedPeer = byNameLower.get(peerName.trim().toLowerCase());
        if (matchedPeer && !followedSet.has(matchedPeer.id)) {
          relatedIds.add(matchedPeer.id);
        }
      }
      const meta =
        ARTIST_EXTENDED_META[fid] || MULTI_LANGUAGE_ARTIST_META[fid];
      for (const relId of meta?.relatedArtistIds || []) {
        if (!followedSet.has(relId)) relatedIds.add(relId);
      }
    }
    return Array.from(relatedIds)
      .map((id) => byId.get(id))
      .filter((a): a is ArtistProfile => Boolean(a))
      .slice(0, 8);
  }, [followedArtists, resolvedAllArtistsPool, freeRecoRevision]);

  const recommendedArtistsShelf = useMemo(() => {
    const followedSet = new Set(followedArtists);
    const similarSet = new Set(similarArtistsShelf.map((a) => a.id));
    const pool = resolvedLanguageCatalog.artists.length > 0
      ? resolvedLanguageCatalog.artists
      : resolvedAllArtistsPool;
    return pool
      .filter((a) => !followedSet.has(a.id) && !similarSet.has(a.id))
      .slice(0, 8);
  }, [followedArtists, similarArtistsShelf, resolvedLanguageCatalog.artists, resolvedAllArtistsPool]);

  // Group artists cleanly by selected language when "My Languages" view is active
  const groupedArtistsByLanguage = useMemo(() => {
    if (artistScopeMode !== 'my-languages') return [];
    const groups: Array<{
      languageId: LanguageId;
      label: string;
      nativeName: string;
      artists: ArtistProfile[];
    }> = [];
    const usedInGroup = new Set<string>();

    for (const rawLangId of selectedLanguages) {
      const langId = normalizeLanguageId(rawLangId);
      const bucket = resolvedLanguageCatalog.byLanguage[langId];
      if (!bucket) continue;
      const bucketIds = new Set(bucket.starterArtists.map((a) => a.id));
      const matching = filteredArtists.filter((a) => bucketIds.has(a.id));
      if (matching.length > 0) {
        const entry = getLanguageEntry(langId, customLanguages);
        groups.push({
          languageId: langId,
          label: entry?.name || bucket.languageName,
          nativeName:
            entry?.nativeName && entry.nativeName !== entry.name
              ? entry.nativeName
              : '',
          artists: matching,
        });
        for (const a of matching) usedInGroup.add(a.id);
      }
    }

    const ungrouped = filteredArtists.filter((a) => !usedInGroup.has(a.id));
    if (ungrouped.length > 0) {
      groups.push({
        languageId: 'other',
        label: 'More Matching Artists',
        nativeName: '',
        artists: ungrouped,
      });
    }
    return groups;
  }, [
    artistScopeMode,
    selectedLanguages,
    resolvedLanguageCatalog.byLanguage,
    filteredArtists,
    customLanguages,
  ]);

  // Search local matches strictly scoped to selectedLanguages (plus CC0/Audius/Archive when allowed)
  const localSearchMatches = useMemo(() => {
    const strictRegionalPool =
      selectedLanguages.length > 0 ? modeTracks : allTracks;
    const searchPool =
      audioSourceFilter === 'copyright-free'
        ? copyrightFreeTracks
        : audioSourceFilter === 'regional-mainstream'
          ? strictRegionalPool.filter((t) => !isCopyrightFreeTrack(t))
          : mergeUniqueTracks(strictRegionalPool, copyrightFreeTracks);
    return runSmartLocalSearch(searchPool, searchQuery);
  }, [
    modeTracks,
    allTracks,
    selectedLanguages,
    copyrightFreeTracks,
    audioSourceFilter,
    searchQuery,
  ]);

  // Search-to-Playlist Intelligence: "[Query] Radio", "More Like [Artist]", "[Mood] Mix"
  // strictly scoped to selectedLanguages
  const searchGeneratedPlaylists = useMemo(() => {
    if (searchQuery.trim().length < 2) return [];
    const strictRegionalPool =
      selectedLanguages.length > 0 ? modeTracks : allTracks;
    return generateSearchPlaylists({
      query: searchQuery,
      matchedTracks: localSearchMatches.map((m) => m.track),
      scopedPool: strictRegionalPool,
      allArtists: resolvedAllArtistsPool,
      selectedLanguages,
      tasteProfile,
    });
  }, [
    searchQuery,
    localSearchMatches,
    modeTracks,
    allTracks,
    resolvedAllArtistsPool,
    selectedLanguages,
    tasteProfile,
  ]);

  // Search-matching Albums strictly scoped to selectedLanguages
  const searchMatchingAlbums = useMemo<CatalogAlbum[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allScopedAlbums
      .filter(
        (alb) =>
          alb.title.toLowerCase().includes(q) ||
          alb.artist.toLowerCase().includes(q) ||
          alb.language.toLowerCase().includes(q) ||
          alb.tracks.some((t) => t.title.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [allScopedAlbums, searchQuery]);

  // Search-matching Artists strictly scoped to selectedLanguages
  const searchMatchingArtists = useMemo<ArtistProfile[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return resolvedAllArtistsPool
      .filter(
        (artist) =>
          artistMatchesSelectedLanguages(artist, exploreScopedLanguages) &&
          (artist.name.toLowerCase().includes(q) ||
            artist.devanagariName.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [resolvedAllArtistsPool, exploreScopedLanguages, searchQuery]);

  // --------------------------------------------------------------------------
  // 7. LIVE SEARCH, DISCOVERY & BACKUP HANDLERS
  // --------------------------------------------------------------------------
  const handleDiscoverInternetSong = useCallback(
    async (query: string) => {
      const trimmed = query.trim();
      if (!trimmed) return;
      const seq = ++discoverSeqRef.current;
      setIsDiscoveringInternet(true);
      try {
        const res = await discoverInternetSong360(trimmed);
        if (
          discoverSeqRef.current !== seq ||
          searchQueryRef.current.trim().toLowerCase() !== trimmed.toLowerCase()
        ) {
          return;
        }
        if (res.track) {
          if (
            selectedLanguages.length > 0 &&
            !isValidTrackForLanguages(res.track, selectedLanguages)
          ) {
            showToast(
              `Skipped "${res.track.title}" because it is outside your active languages.`
            );
            return;
          }
          setInternetDiscoveredTrack(res.track);
          handleSelectTrack(res.track);
          showToast(`Discovered "${res.track.title}"`);
        } else {
          showToast('No direct match found — try the live YouTube results below.');
        }
      } finally {
        if (discoverSeqRef.current === seq) {
          setIsDiscoveringInternet(false);
        }
      }
    },
    [selectedLanguages, handleSelectTrack, showToast]
  );

  const handleAddDiscoveredMatches = useCallback(
    (matches: LiveYouTubeMatch[], yearLabel?: string) => {
      if (!matches || matches.length === 0) return;
      const baseTs = Date.now();
      const builtTracks = filterCleanSingleTracks(
        matches.map((m, idx) => {
          const t = buildTrackFromLiveMatch(
            m,
            undefined,
            undefined,
            baseTs - idx
          );
          if (!t.releaseYear && yearLabel) {
            t.releaseYear = yearLabel;
            t.releaseDateTag = `${yearLabel} Drop`;
            t.isLatestRelease =
              Number(yearLabel) >= Math.max(2026, getCurrentYear());
          }
          return t;
        })
      );
      const newTracks =
        selectedLanguages.length > 0
          ? filterTracksBySelectedLanguagesStrict(builtTracks, selectedLanguages)
          : builtTracks;
      if (newTracks.length === 0) return;
      preloadArtwork(newTracks.map((t) => getInstantArtwork(t)));
      setCustomTracks((prev) => mergeUniqueTracks(newTracks, prev));
      showToast(`Added ${newTracks.length} newest songs to top of All Songs`);
    },
    [selectedLanguages, showToast]
  );

  const handlePlayLiveFetchedMatch = useCallback(
    (
      item: LiveYouTubeMatch,
      artistOverride?: ArtistProfile,
      genreLabel?: string
    ) => {
      const track = buildTrackFromLiveMatch(
        item,
        artistOverride,
        genreLabel,
        Date.now()
      );
      preloadArtwork([getInstantArtwork(track)]);
      setCustomTracks((prev) => mergeUniqueTracks([track], prev));
      handleSelectTrack(track);
      showToast(`Streaming "${track.title}"`);
    },
    [handleSelectTrack, showToast]
  );

  const handleSaveLiveFetchedMatches = useCallback(
    (
      items: LiveYouTubeMatch[],
      artistOverride?: ArtistProfile,
      genreLabel?: string,
      options?: { silent?: boolean }
    ) => {
      if (!items || items.length === 0) return;
      const baseTs = Date.now();
      const built = items.map((item, idx) =>
        buildTrackFromLiveMatch(
          item,
          artistOverride,
          genreLabel,
          baseTs - idx
        )
      );
      preloadArtwork(built.map((t) => getInstantArtwork(t)));
      setCustomTracks((prev) => mergeUniqueTracks(built, prev));
      if (!options?.silent) {
        showToast(
          built.length === 1
            ? `Added "${built[0].title}" to top of All Songs`
            : `Added ${built.length} songs to top of All Songs`
        );
      }
    },
    [showToast]
  );

  const handlePlayGlobalFreeFetchedMatch = useCallback(
    (item: GlobalFreeTrackMatch) => {
      const track = {
        ...buildTrackFromGlobalFreeMatch(item),
        addedAt: Date.now(),
      };
      preloadArtwork([getInstantArtwork(track)]);
      setCustomTracks((prev) => mergeUniqueTracks([track], prev));
      handlePlayCopyrightFreeTrack(track, [track, ...copyrightFreeTracks]);
      showToast(`Streaming open-licensed "${track.title}"`);
    },
    [copyrightFreeTracks, handlePlayCopyrightFreeTrack, showToast]
  );

  const handleExportBackup = useCallback(() => {
    let userProfileSnapshot: Record<string, unknown> | null = null;
    const localStorageExtras: Record<string, string> = {};

    try {
      const rawProfile = localStorage.getItem('kafal_fm_user_profile_v1');
      if (rawProfile) {
        const parsedProfile = JSON.parse(rawProfile);
        if (parsedProfile && typeof parsedProfile === 'object') {
          userProfileSnapshot = parsedProfile as Record<string, unknown>;
        }
      }
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith('kafal_fm_') || key.startsWith('kafal_')) &&
          !key.includes('offline_tracks') &&
          !key.includes('dossier_cache')
        ) {
          const val = localStorage.getItem(key);
          if (typeof val === 'string' && val.length <= 250_000) {
            localStorageExtras[key] = val;
          }
        }
      }
    } catch {
      // ignore storage read errors
    }

    const payload = {
      app: 'kafal-fm',
      version: 3,
      exportedAt: new Date().toISOString(),
      favorites,
      followedArtists,
      selectedArtists,
      recentTrackIds,
      playCounts,
      customTracks,
      customArtists,
      customAlbums,
      customPlaylists,
      selectedLanguages,
      customLanguages,
      customSongNames,
      preferences: {
        themePreference,
        streamQuality,
        backgroundPlayEnabled,
        crossfadeEnabled,
        regionAccentTintEnabled,
        dynamicThumbnailAccentEnabled,
      },
      userProfile: userProfileSnapshot,
      localStorageSnapshot: localStorageExtras,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kafal-fm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    const msg = `Exported backup (${favorites.length} liked, ${customPlaylists.length} playlists, ${followedArtists.length} artists, ${selectedLanguages.length} languages).`;
    setBackupFeedback({ ok: true, message: msg });
    showToast('Exported Kafal FM backup (.json)');
  }, [
    favorites,
    followedArtists,
    selectedArtists,
    recentTrackIds,
    playCounts,
    customTracks,
    customArtists,
    customAlbums,
    customPlaylists,
    selectedLanguages,
    customLanguages,
    customSongNames,
    themePreference,
    streamQuality,
    backgroundPlayEnabled,
    crossfadeEnabled,
    regionAccentTintEnabled,
    dynamicThumbnailAccentEnabled,
    showToast,
  ]);

  const handleParseBackupJson = useCallback(
    (jsonText: string): ParsedBackupResult => {
      if (!jsonText || !jsonText.trim()) {
        return { ok: false, error: 'The selected file is empty.' };
      }

      let rawParsed: unknown;
      try {
        rawParsed = JSON.parse(jsonText);
      } catch {
        return {
          ok: false,
          error:
            'Invalid JSON syntax. Please choose a valid Kafal FM .json backup file.',
        };
      }

      if (
        !rawParsed ||
        typeof rawParsed !== 'object' ||
        Array.isArray(rawParsed)
      ) {
        return {
          ok: false,
          error:
            'Invalid backup structure. Expected a Kafal FM backup JSON object.',
        };
      }

      const parsed = rawParsed as Record<string, unknown>;
      const recognizedKeys = [
        'favorites',
        'followedArtists',
        'recentTrackIds',
        'playCounts',
        'customTracks',
        'customArtists',
        'customAlbums',
        'customPlaylists',
        'selectedLanguages',
        'customLanguages',
        'customSongNames',
        'preferences',
        'userProfile',
        'localStorageSnapshot',
      ];
      if (!recognizedKeys.some((k) => k in parsed)) {
        return {
          ok: false,
          error:
            'Unrecognized backup format. No Kafal FM library or preference fields were found.',
        };
      }

      const likedCount = Array.isArray(parsed.favorites)
        ? parsed.favorites.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          ).length
        : 0;
      const playlistsCount = Array.isArray(parsed.customPlaylists)
        ? parsed.customPlaylists.filter(
            (p) =>
              Boolean(p) &&
              typeof p === 'object' &&
              typeof (p as SavedCustomPlaylist).id === 'string' &&
              typeof (p as SavedCustomPlaylist).name === 'string'
          ).length
        : 0;
      const followedArtistsCount = Array.isArray(parsed.followedArtists)
        ? parsed.followedArtists.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          ).length
        : 0;
      const historyCount = Array.isArray(parsed.recentTrackIds)
        ? parsed.recentTrackIds.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          ).length
        : 0;
      const customSongNamesCount =
        parsed.customSongNames &&
        typeof parsed.customSongNames === 'object' &&
        !Array.isArray(parsed.customSongNames)
          ? Object.keys(parsed.customSongNames as Record<string, unknown>).length
          : 0;
      const languagesCount = Array.isArray(parsed.selectedLanguages)
        ? parsed.selectedLanguages.filter(
            (id): id is string => typeof id === 'string' && id.trim().length > 0
          ).length
        : 0;
      const customTracksCount = Array.isArray(parsed.customTracks)
        ? parsed.customTracks.length
        : 0;

      return {
        ok: true,
        payload: parsed,
        preview: {
          exportedAt:
            typeof parsed.exportedAt === 'string'
              ? parsed.exportedAt
              : undefined,
          likedCount,
          playlistsCount,
          followedArtistsCount,
          historyCount,
          customSongNamesCount,
          languagesCount,
          customTracksCount,
        },
      };
    },
    []
  );

  const handleApplyBackupPayload = useCallback(
    (
      parsed: Record<string, unknown>,
      mode: 'merge' | 'replace'
    ): { ok: boolean; message: string } => {
      const restoredParts: string[] = [];

      if (Array.isArray(parsed.favorites)) {
        const cleanFavs = Array.from(
          new Set(
            parsed.favorites.filter(
              (id): id is string =>
                typeof id === 'string' && id.trim().length > 0
            )
          )
        );
        setFavorites((prev) =>
          mode === 'merge' ? Array.from(new Set([...prev, ...cleanFavs])) : cleanFavs
        );
        restoredParts.push(`${cleanFavs.length} liked`);
      }

      if (Array.isArray(parsed.followedArtists)) {
        const cleanFollowed = Array.from(
          new Set(
            parsed.followedArtists.filter(
              (id): id is string =>
                typeof id === 'string' && id.trim().length > 0
            )
          )
        );
        setFollowedArtists((prev) =>
          mode === 'merge'
            ? Array.from(new Set([...prev, ...cleanFollowed]))
            : cleanFollowed
        );
        restoredParts.push(`${cleanFollowed.length} artists`);
      }

      if (Array.isArray(parsed.selectedArtists)) {
        const cleanSelected = Array.from(
          new Set(
            parsed.selectedArtists.filter(
              (id): id is string =>
                typeof id === 'string' && id.trim().length > 0
            )
          )
        );
        setSelectedArtists(
          mode === 'merge'
            ? Array.from(new Set([...selectedArtists, ...cleanSelected]))
            : cleanSelected
        );
      }

      if (Array.isArray(parsed.recentTrackIds)) {
        const cleanRecent = Array.from(
          new Set(
            parsed.recentTrackIds.filter(
              (id): id is string =>
                typeof id === 'string' && id.trim().length > 0
            )
          )
        ).slice(0, 60);
        setRecentTrackIds((prev) =>
          mode === 'merge'
            ? Array.from(new Set([...prev, ...cleanRecent])).slice(0, 60)
            : cleanRecent
        );
        restoredParts.push(`${cleanRecent.length} history`);
      }

      if (
        parsed.playCounts &&
        typeof parsed.playCounts === 'object' &&
        !Array.isArray(parsed.playCounts)
      ) {
        const cleanCounts: Record<string, number> = {};
        for (const [k, v] of Object.entries(
          parsed.playCounts as Record<string, unknown>
        )) {
          if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
            cleanCounts[k] = Math.floor(v);
          }
        }
        setPlayCounts((prev) => {
          if (mode === 'replace') return cleanCounts;
          const merged = { ...prev };
          for (const [k, v] of Object.entries(cleanCounts)) {
            merged[k] = Math.max(merged[k] || 0, v);
          }
          return merged;
        });
      }

      if (Array.isArray(parsed.customTracks)) {
        const baseImportTs = Date.now();
        const validTracks = parsed.customTracks.filter(
          (t): t is Track =>
            Boolean(t) &&
            typeof t === 'object' &&
            typeof (t as Track).id === 'string' &&
            typeof (t as Track).title === 'string'
        );
        const stampedImports = validTracks.map((t, idx) => ({
          ...t,
          addedAt:
            typeof t.addedAt === 'number' && t.addedAt > 0
              ? t.addedAt
              : baseImportTs - idx,
        }));
        setCustomTracks((prev) =>
          mode === 'merge'
            ? mergeUniqueTracks(prev, stampedImports)
            : stampedImports
        );
        if (stampedImports.length > 0) {
          restoredParts.push(`${stampedImports.length} custom tracks`);
        }
      }

      if (Array.isArray(parsed.customArtists)) {
        const validArtists = parsed.customArtists.filter(
          (a): a is ArtistProfile =>
            Boolean(a) &&
            typeof a === 'object' &&
            typeof (a as ArtistProfile).id === 'string' &&
            typeof (a as ArtistProfile).name === 'string'
        );
        setCustomArtists((prev) =>
          mode === 'merge'
            ? mergeUniqueArtists(prev, validArtists)
            : validArtists
        );
      }

      if (Array.isArray(parsed.customAlbums)) {
        const validAlbums = parsed.customAlbums.filter(
          (a): a is Album =>
            Boolean(a) &&
            typeof a === 'object' &&
            typeof (a as Album).id === 'string' &&
            typeof (a as Album).title === 'string'
        );
        setCustomAlbums((prev) => {
          if (mode === 'replace') return validAlbums;
          const map = new Map<string, Album>();
          for (const a of prev) map.set(a.id, a);
          for (const a of validAlbums) map.set(a.id, a);
          return Array.from(map.values());
        });
      }

      if (Array.isArray(parsed.customPlaylists)) {
        const validPlaylists = parsed.customPlaylists.filter(
          (p): p is SavedCustomPlaylist =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof (p as SavedCustomPlaylist).id === 'string' &&
            typeof (p as SavedCustomPlaylist).name === 'string' &&
            Array.isArray((p as SavedCustomPlaylist).trackIds)
        );
        setCustomPlaylists((prev) => {
          if (mode === 'replace') return validPlaylists;
          const map = new Map<string, SavedCustomPlaylist>();
          for (const pl of prev) map.set(pl.id, pl);
          for (const pl of validPlaylists) {
            const existing = map.get(pl.id);
            if (existing) {
              map.set(pl.id, {
                ...existing,
                ...pl,
                trackIds: Array.from(
                  new Set([...existing.trackIds, ...pl.trackIds])
                ),
              });
            } else {
              map.set(pl.id, pl);
            }
          }
          return Array.from(map.values());
        });
        restoredParts.push(`${validPlaylists.length} playlists`);
      }

      if (
        parsed.customSongNames &&
        typeof parsed.customSongNames === 'object' &&
        !Array.isArray(parsed.customSongNames)
      ) {
        const cleanNames: Record<string, string> = {};
        for (const [k, v] of Object.entries(
          parsed.customSongNames as Record<string, unknown>
        )) {
          if (typeof v === 'string' && v.trim()) {
            cleanNames[k] = v.trim();
          }
        }
        setCustomSongNames((prev) =>
          mode === 'merge' ? { ...prev, ...cleanNames } : cleanNames
        );
        const count = Object.keys(cleanNames).length;
        if (count > 0) {
          restoredParts.push(`${count} renamed songs`);
        }
      }

      if (Array.isArray(parsed.customLanguages)) {
        const validCustomLangs = parsed.customLanguages.filter(
          (entry): entry is CustomLanguageEntry =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as CustomLanguageEntry).id === 'string' &&
            typeof (entry as CustomLanguageEntry).name === 'string'
        );
        if (validCustomLangs.length > 0) {
          if (mode === 'merge') {
            const map = new Map<string, CustomLanguageEntry>();
            for (const c of customLanguages) map.set(c.id, c);
            for (const c of validCustomLangs) map.set(c.id, c);
            saveCustomLanguages(Array.from(map.values()));
          } else {
            saveCustomLanguages(validCustomLangs);
          }
        }
      }

      if (Array.isArray(parsed.selectedLanguages)) {
        const cleanLangs = Array.from(
          new Set(
            parsed.selectedLanguages
              .filter(
                (id): id is string =>
                  typeof id === 'string' && id.trim().length > 0
              )
              .map((id) => normalizeLanguageId(id))
          )
        );
        if (cleanLangs.length > 0) {
          const nextLangs =
            mode === 'merge'
              ? Array.from(new Set([...selectedLanguages, ...cleanLangs]))
              : cleanLangs;
          setSelectedLanguages(nextLangs);
          restoredParts.push(`${nextLangs.length} languages`);
        }
      }

      if (
        parsed.preferences &&
        typeof parsed.preferences === 'object' &&
        !Array.isArray(parsed.preferences)
      ) {
        const prefs = parsed.preferences as Record<string, unknown>;
        if (
          prefs.themePreference === 'light' ||
          prefs.themePreference === 'dark'
        ) {
          handleChangeThemePreference(prefs.themePreference);
        }
        if (
          prefs.streamQuality === 'auto' ||
          prefs.streamQuality === 'data-saver' ||
          prefs.streamQuality === 'high-clarity'
        ) {
          handleChangeStreamQuality(prefs.streamQuality);
        }
        if (typeof prefs.backgroundPlayEnabled === 'boolean') {
          setBackgroundPlayEnabled(prefs.backgroundPlayEnabled);
          try {
            localStorage.setItem(
              'kafal_fm_background_play_v1',
              String(prefs.backgroundPlayEnabled)
            );
          } catch {
            // ignore
          }
        }
        if (typeof prefs.crossfadeEnabled === 'boolean') {
          setCrossfadeEnabled(prefs.crossfadeEnabled);
          saveCrossfadeEnabled(prefs.crossfadeEnabled);
        }
        if (typeof prefs.regionAccentTintEnabled === 'boolean') {
          setRegionAccentTintEnabled(prefs.regionAccentTintEnabled);
          saveRegionAccentTint(prefs.regionAccentTintEnabled);
        }
        if (typeof prefs.dynamicThumbnailAccentEnabled === 'boolean') {
          setDynamicThumbnailAccentEnabled(prefs.dynamicThumbnailAccentEnabled);
          saveDynamicThumbnailAccent(prefs.dynamicThumbnailAccentEnabled);
        }
      }

      try {
        if (
          parsed.userProfile &&
          typeof parsed.userProfile === 'object' &&
          !Array.isArray(parsed.userProfile)
        ) {
          localStorage.setItem(
            'kafal_fm_user_profile_v1',
            JSON.stringify(parsed.userProfile)
          );
        }
        if (
          mode === 'replace' &&
          parsed.localStorageSnapshot &&
          typeof parsed.localStorageSnapshot === 'object' &&
          !Array.isArray(parsed.localStorageSnapshot)
        ) {
          const managedKeys = new Set([
            FAVORITES_STORAGE_KEY,
            FOLLOWED_ARTISTS_KEY,
            RECENT_TRACKS_KEY,
            PLAY_COUNTS_KEY,
            CUSTOM_TRACKS_KEY,
            CUSTOM_ARTISTS_KEY,
            CUSTOM_ALBUMS_KEY,
            CUSTOM_PLAYLISTS_KEY,
            CUSTOM_SONG_NAMES_KEY,
          ]);
          for (const [k, v] of Object.entries(
            parsed.localStorageSnapshot as Record<string, unknown>
          )) {
            if (
              !managedKeys.has(k) &&
              (k.startsWith('kafal_fm_') || k.startsWith('kafal_')) &&
              typeof v === 'string' &&
              v.length <= 250_000
            ) {
              localStorage.setItem(k, v);
            }
          }
        }
      } catch {
        // ignore storage quota errors
      }

      const modeLabel = mode === 'merge' ? 'Merged backup' : 'Replaced library from backup';
      const summary =
        restoredParts.length > 0
          ? `${modeLabel} (${restoredParts.join(', ')}).`
          : `${modeLabel} successfully.`;
      const res = { ok: true, message: summary };
      setBackupFeedback(res);
      showToast(mode === 'merge' ? 'Merged Kafal FM backup' : 'Restored Kafal FM backup');
      return res;
    },
    [
      customLanguages,
      selectedLanguages,
      handleChangeStreamQuality,
      handleChangeThemePreference,
      setSelectedLanguages,
      showToast,
    ]
  );

  const handleImportBackupWithResult = useCallback(
    (jsonText: string): { ok: boolean; message: string } => {
      const parsed = handleParseBackupJson(jsonText);
      if (!parsed.ok || !parsed.payload) {
        const res = {
          ok: false,
          message: parsed.error || 'Invalid backup file.',
        };
        setBackupFeedback(res);
        return res;
      }
      return handleApplyBackupPayload(parsed.payload, 'replace');
    },
    [handleParseBackupJson, handleApplyBackupPayload]
  );

  const handleImportBackupJson = useCallback(
    (jsonText: string): boolean => {
      return handleImportBackupWithResult(jsonText).ok;
    },
    [handleImportBackupWithResult]
  );

  const handleHideExploreTrack = useCallback(
    (track: Track) => {
      setHiddenExploreTrackIds((prev) => {
        if (prev.includes(track.id)) return prev;
        const next = [track.id, ...prev].slice(0, 500);
        try {
          localStorage.setItem('kafal_hidden_explore_tracks_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      showToast(`Hidden "${track.title}" from Explore`);
    },
    [showToast]
  );

  const handleRestoreHiddenExploreTracks = useCallback(() => {
    setHiddenExploreTrackIds([]);
    try {
      localStorage.removeItem('kafal_hidden_explore_tracks_v1');
    } catch {
      // ignore storage errors
    }
    showToast('Restored hidden Explore songs');
  }, [showToast]);

  const handlePlayExploreTrack = useCallback(
    (track: Track, queue: Track[]) => {
      handleSelectTrack(track, queue, undefined, 'selected-languages');
    },
    [handleSelectTrack]
  );

  const handleSaveExplorePlaylist = useCallback(
    (title: string, tracks: Track[]) => {
      handleSaveQueueAsPlaylist(
        title,
        tracks.map((t) => t.id)
      );
    },
    [handleSaveQueueAsPlaylist]
  );

  const handleRefreshDiscoverWeeklyExplore = useCallback(() => {
    refreshDiscoverWeekly();
    setPersonalizationRevision((v) => v + 1);
    showToast('Discover Weekly refreshed with new picks');
  }, [showToast]);

  const handleOpenExploreAlbum = useCallback((album: CatalogAlbum) => {
    setActiveDetailAlbum(album);
  }, []);

  const handlePlayExploreAlbum = useCallback(
    (album: CatalogAlbum) => {
      handlePlayCatalogAlbum(album, 0);
    },
    [handlePlayCatalogAlbum]
  );

  const handleToggleSaveExploreAlbum = useCallback(
    (albumId: string) => {
      const target = allScopedAlbums.find((a) => a.id === albumId);
      if (target) handleToggleSaveAlbum(target);
    },
    [allScopedAlbums, handleToggleSaveAlbum]
  );

  const handleAddToQueueTrackOnly = useCallback(
    (track: Track) => {
      handleAddToQueue(track);
    },
    [handleAddToQueue]
  );

  const handleShareEntity = useCallback(
    (title: string, text: string) => {
      if (navigator.share) {
        navigator.share({ title, text }).catch(() => {});
      } else if (navigator.clipboard) {
        navigator.clipboard
          .writeText(`${title}\n${text}`)
          .then(() => showToast('Copied share details to clipboard'))
          .catch(() => {});
      }
    },
    [showToast]
  );

  const handleSyncFavoritePlaylistsOffline = useCallback(async () => {
    const eligible =
      scopedEligibleLicensedTracks.length > 0
        ? scopedEligibleLicensedTracks
        : eligibleLicensedTracks;

    if (eligible.length === 0) {
      showToast(
        'No Creative Commons or Artist-Approved tracks available to cache offline'
      );
      return;
    }

    setIsSyncingOfflineBlobs(true);
    setOfflineSyncProgress({
      active: true,
      completed: 0,
      total: eligible.length,
      currentTitle: eligible[0]?.title || '',
      lastSyncedAt: null,
    });

    try {
      for (let i = 0; i < eligible.length; i += 1) {
        const track = eligible[i];
        setOfflineSyncProgress({
          active: true,
          completed: i,
          total: eligible.length,
          currentTitle: track.title,
          lastSyncedAt: null,
        });
        cacheTrackInLocalStorage(track);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        setTotalThumbnailBlobBytes(getTotalCachedThumbnailBytes());
        await new Promise((resolve) => window.setTimeout(resolve, 160));
      }

      setOfflineSyncProgress({
        active: false,
        completed: eligible.length,
        total: eligible.length,
        currentTitle: '',
        lastSyncedAt: Date.now(),
      });
      showToast(
        `Synced ${eligible.length} Creative Commons & Artist-Approved tracks to Downloads`
      );
    } finally {
      setIsSyncingOfflineBlobs(false);
    }
  }, [scopedEligibleLicensedTracks, eligibleLicensedTracks, showToast]);

  const handleSubmitIndieSong = (e: React.FormEvent) => {
    e.preventDefault();
    if (!indieForm.artistName.trim() || !indieForm.songTitle.trim()) return;
    const rawLink = indieForm.youtubeOrAudioLink.trim();
    let safeDirectAudioUrl: string | undefined;
    if (/\.(mp3|wav|ogg|m4a)(\?|$)/i.test(rawLink)) {
      try {
        const parsed = new URL(rawLink);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          safeDirectAudioUrl = parsed.toString();
        }
      } catch {
        safeDirectAudioUrl = undefined;
      }
    }
    const ytMatch = !safeDirectAudioUrl
      ? rawLink.match(
          /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|[?&]v=|^)([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/
        )
      : null;
    if (!safeDirectAudioUrl && !ytMatch) {
      showToast('Please enter a valid YouTube URL/ID or https:// audio link.');
      return;
    }
    const newTrack: Track = {
      id: `indie-${Date.now()}`,
      title: indieForm.songTitle.trim(),
      devanagariTitle: indieForm.songTitle.trim(),
      artist: indieForm.artistName.trim(),
      artistId: 'new-wave-2026',
      albumId: 'album-2026-drops',
      albumTitle: 'Indie Community Submissions',
      releaseYear: String(new Date().getFullYear()),
      releaseDateTag: 'Artist Approved',
      isLatestRelease: true,
      valley: `${indieForm.dialect}, Uttarakhand`,
      era: 'Modern Indie',
      region: indieForm.dialect,
      language: 'Uttarakhandi',
      languageGroup: 'pahadi',
      languageLabel: indieForm.dialect,
      folkForm: 'Independent Folk',
      instruments: ['Bansuri', 'Acoustic Guitar', 'Dhol-Damau'],
      youtubeId: !safeDirectAudioUrl && ytMatch ? ytMatch[1] : '',
      audioUrl: safeDirectAudioUrl,
      license: 'Artist-Approved',
      allowOffline: Boolean(safeDirectAudioUrl),
      durationSeconds: 230,
      moods: ['roadtrip'],
      culturalNote: `Community indie submission by ${indieForm.artistName.trim()} (${indieForm.licenseNote}).`,
      lyrics: {
        devanagari: [indieForm.songTitle.trim()],
        romanized: [indieForm.songTitle.trim()],
        meaning: [
          `${indieForm.songTitle.trim()} — independent Uttarakhandi release by ${indieForm.artistName.trim()}.`,
        ],
      },
      credits: {
        leadSingers: indieForm.artistName.trim(),
        coSingers: '',
        lyricist: indieForm.artistName.trim(),
        composer: indieForm.artistName.trim(),
        arranger: indieForm.artistName.trim(),
        studio: 'Independent',
        label: 'Artist-Approved Free Stream',
        director: indieForm.artistName.trim(),
        cast: indieForm.artistName.trim(),
      },
      behindTheScenes: {
        originAndInspiration: 'Submitted directly by the artist to Kafal FM.',
        makingAndAnecdotes: indieForm.licenseNote,
      },
      glossary: [],
      musicology: {
        folkFormDescription: `Independent ${indieForm.dialect} recording.`,
        bpm: 112,
        taal: 'Dadra',
        raagInfluence: 'Raag Pahadi',
        instrumentRoles: [],
      },
      mediaAppearances: [],
      isCustom: true,
      addedAt: Date.now(),
    };
    setCustomTracks((prev) => [newTrack, ...prev]);
    setCommunityModal(null);
    setIndieForm({
      artistName: '',
      songTitle: '',
      dialect: 'Garhwali',
      youtubeOrAudioLink: '',
      licenseNote: 'Artist-Approved (100% Free Stream)',
    });
    showToast(`Added "${newTrack.title}" to Kafal FM catalog!`);
  };

  // --------------------------------------------------------------------------
  // 8. RENDER
  // --------------------------------------------------------------------------
  const isCurrentFavorite = Boolean(
    resolvedCurrentTrack && favorites.includes(resolvedCurrentTrack.id)
  );

  const playerSourceContext = useMemo<PlayerSourceContext>(() => {
    if (!resolvedCurrentTrack) {
      return {
        caption: 'From collection',
        title: 'Kafal FM Collection',
      };
    }

    const allPlaylists = [...CURATED_PLAYLISTS, ...OTHER_LANGUAGE_PLAYLISTS];
    const activePlaylist =
      (activePlaylistId
        ? allPlaylists.find(
            (pl) =>
              pl.id === activePlaylistId &&
              pl.trackIds.includes(resolvedCurrentTrack.id)
          )
        : undefined) ||
      (selectedPlaylist &&
      selectedPlaylist.trackIds.includes(resolvedCurrentTrack.id)
        ? selectedPlaylist
        : undefined);

    if (activePlaylist) {
      return {
        caption: 'From playlist',
        title: activePlaylist.title,
        artworkVideoId: activePlaylist.coverVideoId,
      };
    }

    const trackIsPahadi = isPahadiTrack(resolvedCurrentTrack);
    if (activeMix && activeMix.isPahadiMix === trackIsPahadi) {
      return {
        caption: 'From mix',
        title: activeMix.title,
        artworkVideoId: resolvedCurrentTrack.youtubeId,
        artworkUrl: resolvedCurrentTrack.thumbnailUrl,
      };
    }

    const rawAlbum = resolvedCurrentTrack.albumTitle?.trim() || '';
    const isGenericAlbum =
      !rawAlbum ||
      /^(n\/a|na|none|null|undefined|unknown|-+)$/i.test(rawAlbum) ||
      /live youtube session|session$/i.test(rawAlbum) ||
      rawAlbum.toLowerCase() === resolvedCurrentTrack.title.trim().toLowerCase();

    return {
      caption: isGenericAlbum ? 'From collection' : 'From album',
      title: isGenericAlbum
        ? `${getTrackLanguageLabel(resolvedCurrentTrack)} Collection`
        : rawAlbum,
      artworkVideoId: resolvedCurrentTrack.youtubeId,
      artworkUrl: resolvedCurrentTrack.thumbnailUrl,
    };
  }, [activePlaylistId, selectedPlaylist, activeMix, resolvedCurrentTrack]);

  // Desktop keyboard shortcuts (ignored when typing inside inputs/textareas/selects)
  useEffect(() => {
    if (showWelcomeScreen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        if (e.key === 'Escape' && isSearchOpen) {
          setIsSearchOpen(false);
        }
        return;
      }

      if (e.code === 'Space' || e.key === ' ') {
        if (tag === 'button' || tag === 'a') return;
        e.preventDefault();
        handlePlayPause();
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) {
          handleNextTrack();
        } else {
          const snap = getPlaybackProgressSnapshot();
          const dur = snap.duration > 0 ? snap.duration : resolvedCurrentTrack?.durationSeconds || 240;
          const next = Math.min(Math.max(0, dur - 0.8), Math.max(0, snap.currentTime) + 5);
          handleSeek(next);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) {
          handlePrevTrack();
        } else {
          const snap = getPlaybackProgressSnapshot();
          const next = Math.max(0, snap.currentTime - 5);
          handleSeek(next);
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (lower === 'm') {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (lower === 'l') {
        if (resolvedCurrentTrack) {
          e.preventDefault();
          handleToggleFavorite(resolvedCurrentTrack.id);
        }
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        setIsSearchOpen(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 60);
        return;
      }

      if (e.key === 'Escape') {
        handleAndroidBackPress();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showWelcomeScreen,
    isSearchOpen,
    resolvedCurrentTrack,
    handlePlayPause,
    handleNextTrack,
    handlePrevTrack,
    handleSeek,
    handleToggleMute,
    handleToggleFavorite,
    handleAndroidBackPress,
  ]);

  // One-Time Welcome Screen: rendered ONLY on first-time visit (or after Reset All Preferences),
  // decided synchronously from localStorage before rendering the Explore shell (zero flicker).
  if (showWelcomeScreen) {
    return (
      <WelcomeOnboardingScreen
        initialLanguages={selectedLanguages}
        initialSelectedArtists={selectedArtists}
        customLanguages={customLanguages}
        allArtists={allArtists}
        onComplete={(pickedLanguages, pickedArtists, addedCustomArtists = []) => {
          if (addedCustomArtists.length > 0) {
            setCustomArtists((prev) =>
              mergeUniqueArtists(prev, addedCustomArtists)
            );
          }
          completeOnboarding(pickedLanguages);
          setSelectedArtists(pickedArtists);
          if (pickedArtists.length > 0) {
            setFollowedArtists((prev) =>
              Array.from(new Set([...pickedArtists, ...prev]))
            );
          }
          setActiveTab('explore');
          setExploreSubPanel('none');
        }}
      />
    );
  }

  return (
    <div
      data-onboarding-completed={onboardingCompleted ? 'true' : 'false'}
      data-welcome-screen="false"
      className="relative min-h-dvh kafal-canvas kafal-text-primary flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden"
    >
      {/* FULL-VIEWPORT REACTIVE AMBIENT LIGHT SYSTEM (5 orbs + rotating aurora + dual horizon washes synced to active song) */}
      <AmbientLightStage
        currentTrack={resolvedCurrentTrack}
        isPlaying={isPlaying}
        isDark={theme === 'nanda-devi-dark'}
      />

      {/* MAIN APP COLUMN */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0 lg:h-dvh lg:overflow-y-auto">
        {/* TOP HEADER (Restored Classic Centered Layout · Graphite Studio & Acid Mint Theme) */}
        <header
          className="kafal-header-frosted sticky top-0 z-30"
          style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Left: Home + Quick Search */}
            <div className="flex items-center gap-1.5 min-w-0 justify-self-start">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('explore');
                  setSelectedArtist(null);
                  setExploreSubPanel('none');
                }}
                aria-label="Go to Home"
                title="Home"
                className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 flex items-center justify-center text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95 shrink-0"
              >
                <Home className="w-[17px] h-[17px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                aria-label="Search music"
                title="Search"
                className="kafal-search-trigger w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
              >
                <Search className="kafal-search-icon w-[17px] h-[17px]" />
              </button>
            </div>

            {/* Center: Kafal FM Wordmark */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('explore');
                setSelectedArtist(null);
                setExploreSubPanel('none');
              }}
              className="flex items-center justify-center gap-2 min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-full px-2 py-1"
            >
              <span className="font-display font-extrabold text-[18px] tracking-[-0.025em] text-[var(--text-primary)] leading-none whitespace-nowrap">
                Kafal FM
              </span>
              {isPlaying && (
                <span className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                  <span className="w-[2px] h-full rounded-[1px] bg-[var(--accent)] origin-bottom animate-eq-1" />
                  <span className="w-[2px] h-full rounded-[1px] bg-[var(--accent-glow)] origin-bottom animate-eq-2" />
                  <span className="w-[2px] h-full rounded-[1px] bg-[var(--accent)] origin-bottom animate-eq-3" />
                </span>
              )}
            </button>

            {/* Right: Light/Dark Theme Toggle + Settings */}
            <div className="flex items-center gap-1.5 shrink-0 justify-self-end">
              <button
                type="button"
                onClick={() => {
                  const next = theme === 'nanda-devi-dark' ? 'light' : 'dark';
                  handleChangeThemePreference(next);
                  showToast(next === 'light' ? 'Light mode' : 'Dark mode');
                }}
                aria-label={theme === 'nanda-devi-dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
                title={theme === 'nanda-devi-dark' ? 'Light theme' : 'Dark theme'}
                className="kafal-theme-toggle w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/50"
              >
                <span key={theme} className="kafal-theme-burst" aria-hidden="true" />
                <span className="relative w-[17px] h-[17px] block" aria-hidden="true">
                  <Sun
                    className={`kafal-theme-icon w-[17px] h-[17px] ${
                      theme === 'nanda-devi-dark'
                        ? 'opacity-100 scale-100 rotate-0'
                        : 'opacity-0 scale-0 rotate-90'
                    }`}
                  />
                  <Moon
                    className={`kafal-theme-icon w-[17px] h-[17px] ${
                      theme === 'nanda-devi-dark'
                        ? 'opacity-0 scale-0 -rotate-90'
                        : 'opacity-100 scale-100 rotate-0'
                    }`}
                  />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                aria-label="Open settings and profile"
                title="Settings"
                className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 flex items-center justify-center text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95"
              >
                <Settings className="w-[17px] h-[17px]" />
              </button>
            </div>
          </div>

          {/* Offline Notice (only when offline) */}
          {isOffline && (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-2">
              <div className="px-3.5 py-1.5 rounded-full bg-[var(--accent)]/12 border border-[var(--accent)]/30 text-[var(--accent-text)] text-xs font-semibold flex items-center justify-center gap-2">
                <WifiOff className="w-3.5 h-3.5" />
                <span>
                  Offline — {offlineEntriesList.length} saved Vault tracks ready.
                </span>
              </div>
            </div>
          )}

          {/* Optional PWA Install Notice */}
          {(pwa.isInstallable || pwa.isIOS) && !pwa.isInstalled && !pwa.isDismissed && (
            <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-2">
              <div className="px-3.5 py-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-between gap-2.5 text-xs">
                <span className="font-medium text-[var(--text-secondary)] truncate">
                  {pwa.isInstallable
                    ? 'Install Kafal FM for lock-screen playback'
                    : 'Tap Share → Add to Home Screen'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {pwa.isInstallable && (
                    <button
                      type="button"
                      onClick={() => void pwa.install()}
                      className="px-3 py-1 rounded-full bg-[var(--accent)] text-[#080A09] text-[11px] font-bold cursor-pointer"
                    >
                      Install
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={pwa.dismissBanner}
                    aria-label="Dismiss install banner"
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* QUICK DISCOVERY UTILITY STRIP (Albums · Languages · Shuffle) */}
        {activeTab === 'explore' && exploreSubPanel === 'none' && (
          <nav
            aria-label="Quick discovery controls"
            className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-3 flex items-center gap-2 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              onClick={() => setExploreSubPanel('albums')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-colors"
            >
              <Disc3 className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Albums</span>
            </button>
            <button
              type="button"
              onClick={openQuickLanguageEditor}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-colors"
            >
              <Music className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>
                {formatActiveLanguagesSummary(selectedLanguages, customLanguages) || 'Languages'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                const pool = exploreScopedTracks.length > 0 ? exploreScopedTracks : modeTracks;
                if (pool.length === 0) return;
                const shuffled = [...pool].sort(() => Math.random() - 0.5);
                setIsShuffle(true);
                handleSelectTrack(shuffled[0], shuffled);
                showToast('Shuffling your library');
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--accent)] text-[#080A09] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer active:scale-95 transition-transform"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Shuffle</span>
            </button>
          </nav>
        )}

        {/* MAIN SCROLLABLE CONTENT */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-5 kafal-main-clearance space-y-8">
          {/* ============================================================== */}
          {/* TAB 1: EXPLORE                                                 */}
          {/* ============================================================== */}
          {activeTab === 'explore' && (
            <div className="space-y-8 animate-fade-in-up">
              {/* Sub-panel toggle view (Landing Showcase, Albums, AI Mood, Sonic Atlas, FM Radio) */}
              {exploreSubPanel === 'albums' ? (
                <AlbumsHubBrowser
                  albums={allScopedAlbums}
                  savedAlbumIds={savedAlbumIds}
                  currentTrackId={resolvedCurrentTrack?.id || null}
                  isPlaying={isPlaying}
                  languageSummary={exploreScopedLanguages
                    .map(
                      (id) =>
                        getLanguageEntry(id, customLanguages)?.shortLabel || id
                    )
                    .join(' · ')}
                  onBack={() => setExploreSubPanel('none')}
                  onOpenAlbum={(album) => setActiveDetailAlbum(album)}
                  onPlayAlbum={(album) => handlePlayCatalogAlbum(album, 0)}
                  onTogglePlayPause={handlePlayPause}
                  onToggleSaveAlbum={handleToggleSaveAlbum}
                  onCreateAlbum={() => setIsCreateAlbumOpen(true)}
                />
              ) : exploreSubPanel === 'showcase' ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setExploreSubPanel('none')}
                    className="text-xs font-bold kafal-accent-text hover:underline cursor-pointer"
                  >
                    ← Back to Explore
                  </button>
                  <LandingPage
                    allTracks={modeTracks}
                    allArtists={modeArtists}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    cachedTrackIds={cachedTrackIds}
                    offlineCount={offlineEntriesList.length}
                    onStartListening={() => {
                      setExploreSubPanel('none');
                      if (modeTracks[0]) {
                        handleSelectTrack(modeTracks[0], modeTracks);
                      }
                    }}
                    onOpenDecade={(decadeId, autoPlay) => {
                      setSelectedDecade(decadeId);
                      setSelectedYear(null);
                      setExploreSubPanel('none');
                      if (autoPlay && modeTracks[0]) {
                        handleSelectTrack(modeTracks[0], modeTracks);
                      }
                    }}
                    onSelectTrack={(t, q) => handleSelectTrack(t, q)}
                    onSelectArtist={(artist) => {
                      setSelectedArtist(artist);
                      setActiveTab('artists');
                    }}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleCacheTrack={handleToggleCacheTrack}
                    onNavigateTab={(tab) => {
                      setExploreSubPanel('none');
                      setActiveTab(tab);
                    }}
                  />
                </div>
              ) : audioSourceFilter === 'copyright-free' ? (
                <div className="space-y-5">
                  <CopyrightFreeShelf
                    tracks={copyrightFreeTracks}
                    currentTrackId={resolvedCurrentTrack?.id}
                    isPlaying={isPlaying}
                    isRefreshing={isRefreshingCopyrightFree}
                    onSelectTrack={handlePlayCopyrightFreeTrack}
                    onRefresh={() => {
                      void handleRefreshCopyrightFreeCatalog(true);
                    }}
                    onPlayNext={handlePlayNext}
                    onAddToQueue={handleAddToQueue}
                    onStartArtistRadio={handleStartArtistRadio}
                    standaloneMode={true}
                  />
                </div>
              ) : (
                <>
                  {/* 1. Side-by-Side Tall Portrait Spotlight Carousel */}
                  <SpotlightCarousel
                    tracks={spotlightTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    isDark={theme === 'nanda-devi-dark'}
                    badgePrefix="Spotlight"
                    sectionAriaLabel="Spotlight"
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onPlayPause={handlePlayPause}
                  />

                  {/* 1b. Editorial Showcase (Exclusive Banners · Blast Today Discs · Ranked Portrait Strip) */}
                  <EditorialVeloraShowcase
                    tracks={exploreScopedTracks}
                    mixes={dailyClusterMixes}
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    onSelectTrack={(track, q) =>
                      handleSelectTrack(track, q, undefined, 'selected-languages')
                    }
                    onPlayMix={handlePlayAutoMix}
                    onTogglePlayPause={handlePlayPause}
                    onOpenAlbums={() => setExploreSubPanel('albums')}
                  />

                  {/* 2. Quick Picks Jump Grid */}
                  <QuickPicksGrid
                    items={quickPickItems}
                    onSelectItem={(item) => {
                      if (item.kind === 'mix' && item.mix) {
                        handlePlayAutoMix(item.mix);
                      } else if (item.kind === 'artist' && item.artist) {
                        setSelectedArtist(item.artist);
                        setActiveTab('artists');
                      } else if (item.kind === 'track' && item.track) {
                        handleSelectTrack(
                          item.track,
                          [
                            item.track,
                            ...exploreScopedTracks.filter(
                              (t) => t.id !== item.track!.id
                            ),
                          ],
                          undefined,
                          'selected-languages'
                        );
                      }
                    }}
                  />

                  {/* Smart Local-First Auto-Albums (My Albums · Fresh Drops · Heavy Rotation · Languages) */}
                  <SmartAutoAlbumsStrip
                    tracks={modeTracks}
                    allTracksForResolve={allTracks}
                    customAlbums={localAlbums}
                    selectedLanguages={exploreScopedLanguages}
                    playEventTick={localPlayTick}
                    onOpenAlbum={(album, resolved) =>
                      setActiveLocalAlbumView({ album, tracks: resolved })
                    }
                    onCreateNewAlbum={() =>
                      setLocalAlbumDraft({
                        open: true,
                        tracks: resolvedCurrentTrack ? [resolvedCurrentTrack] : modeTracks.slice(0, 4),
                        suggestedTitle: 'My Kafal Album',
                      })
                    }
                  />

                  {/* 3. Top Albums & EPs Showcase */}
                  <TopAlbumsShelf
                    albums={topAlbumsShelf}
                    totalAlbumCount={allScopedAlbums.length}
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    savedAlbumIds={savedAlbumIds}
                    languageLabel={exploreScopedLanguages
                      .map(
                        (id) =>
                          getLanguageEntry(id, customLanguages)?.shortLabel ||
                          id
                      )
                      .join(' · ')}
                    onOpenAlbum={(album) => setActiveDetailAlbum(album)}
                    onPlayAlbum={(album) => handlePlayCatalogAlbum(album, 0)}
                    onTogglePlayPause={handlePlayPause}
                    onToggleSaveAlbum={handleToggleSaveAlbum}
                    onCreateAlbum={() => setIsCreateAlbumOpen(true)}
                    onViewAllAlbums={() => setExploreSubPanel('albums')}
                  />

                  {/* 3a. Soft-Glass Gemini AI Music Curator (Recommendations & AI-Created Albums) */}
                  <AiCuratedGlassSection
                    result={aiCuration}
                    isLoading={isAiCurating}
                    error={aiCurateError}
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    hasSignals={hasAiSignals}
                    onGenerate={() => {
                      void handleGenerateAiCuration();
                    }}
                    onPlayTrack={(track, queue) =>
                      handleSelectTrack(track, queue, undefined, 'selected-languages')
                    }
                    onSaveAlbum={handleSaveAiAlbum}
                  />

                  {/* 3a. Daily Mixes & Smart Discovery (50% favorites · 30% new · 20% discovery) */}
                  <DailyMixShelf
                    bundle={dailyMixBundle}
                    isRefreshing={isRefreshingDailyMix}
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    onRefresh={() => {
                      void handleRefreshDailyMixes();
                    }}
                    onPlayTrack={(track, queue) =>
                      handleSelectTrack(track, queue, undefined, 'selected-languages')
                    }
                    onTogglePlayPause={handlePlayPause}
                    onSaveMixAsPlaylist={handleSaveDailyMixAsPlaylist}
                  />

                  {/* 3b. Personalized Discovery (Release Radar, Song Shelves, Album Shelves) */}
                  <PersonalizedDiscoveryHub
                    bundle={
                      personalizationBundle.songShelves.length > 0
                        ? personalizationBundle
                        : cachedPersonalizationBundle || personalizationBundle
                    }
                    isLoading={
                      personalizationBundle.songShelves.length === 0 &&
                      !cachedPersonalizationBundle
                    }
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    savedAlbumIds={savedAlbumIds}
                    hiddenTrackIds={hiddenExploreTrackSet}
                    onPlayTrack={handlePlayExploreTrack}
                    onTogglePlayPause={handlePlayPause}
                    onToggleFavorite={handleToggleFavorite}
                    onPlayNext={handlePlayNext}
                    onAddToQueue={handleAddToQueueTrackOnly}
                    onNotInterested={handleHideExploreTrack}
                    onRestoreHiddenTracks={handleRestoreHiddenExploreTracks}
                    onSavePlaylist={handleSaveExplorePlaylist}
                    onRefreshDiscoverWeekly={handleRefreshDiscoverWeeklyExplore}
                    onOpenAlbum={handleOpenExploreAlbum}
                    onPlayAlbum={handlePlayExploreAlbum}
                    onToggleSaveAlbum={handleToggleSaveExploreAlbum}
                  />

                  {/* 4. Vibe Mix Ratio + Import Spotify + Playlists & Similar Songs */}
                  <PlaylistAiDiscoveryHub
                    tasteDna={tasteDna}
                    vibeBlend={crossLanguageVibeBlend}
                    vibeMixRatio={vibeMixRatio}
                    onChangeVibeMixRatio={(nextMode) => {
                      handleChangeVibeMixRatio(nextMode);
                      const label =
                        nextMode === 'my-languages'
                          ? 'My Languages Only'
                          : nextMode === '70-30'
                            ? '70/30 Cross-Language Vibe Blend'
                            : 'Global Vibe Match';
                      showToast(`Vibe Mix Ratio · ${label}`);
                    }}
                    onPlayVibeBlend={(blendTracks) => {
                      if (blendTracks.length === 0) return;
                      handleSelectTrack(
                        blendTracks[0],
                        blendTracks,
                        0,
                        vibeMixRatio === 'my-languages'
                          ? 'selected-languages'
                          : 'track-language'
                      );
                      showToast(
                        `Playing ${crossLanguageVibeBlend.mixTitle} (${blendTracks.length} tracks)`
                      );
                    }}
                    similarToVault={similarToVault}
                    newFromSimilarArtists={newFromSimilarArtists}
                    isLoadingLivePeerReleases={isLoadingLivePeerReleases}
                    currentTrackId={resolvedCurrentTrack?.id || null}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    importedPlaylists={importedPlaylists}
                    onOpenImportedPlaylist={(pl) => setActiveImportedPlaylist(pl)}
                    onPlayImportedPlaylist={handlePlayImportedPlaylist}
                    onPlayTrack={(track, queue) =>
                      handleSelectTrack(track, queue, undefined, 'selected-languages')
                    }
                    onTogglePlayPause={handlePlayPause}
                    onToggleFavorite={handleToggleFavorite}
                    onPlayNext={(track) => handlePlayNext(track)}
                    onOpenVault={() => {
                      setVaultSubTab('playlists');
                      setMediaPlayerFocus({ mode: 'music', musicSource: 'streaming', nonce: Date.now() });
                      setActiveTab('media-player');
                    }}
                    onOpenImportPlaylist={() => setIsImportPlaylistOpen(true)}
                  />

                  {/* 5. Fresh 2026 Drops Horizontal Shelf */}
                  <LatestReleasesShelf
                    latestTracks={latestFreshDrops}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    selectedLanguages={exploreScopedLanguages}
                    customLanguages={customLanguages}
                    syncedAt={latestReleasesSyncedAt}
                    isRefreshingLatest={isRefreshingLatestReleases}
                    onRefreshLatestReleases={() => {
                      void refreshLatestReleases(true);
                    }}
                    onEditLanguages={openQuickLanguageEditor}
                    onSelectTrack={(t) =>
                      handleSelectTrack(t, latestFreshDrops)
                    }
                    onPlayAllNewDrops={(tracks) => handlePlayShelfMix(tracks)}
                    onAddFetched2026Drops={(matches) =>
                      handleAddDiscoveredMatches(
                        matches,
                        String(Math.max(2026, getCurrentYear()))
                      )
                    }
                    onPlayNext={handlePlayNext}
                    onAddToQueue={handleAddToQueue}
                    onStartArtistRadio={handleStartArtistRadio}
                  />

                  {/* 6. Daily Artist-Cluster Mixes */}
                  <DailyArtistClusterShelf
                    mixes={dailyClusterMixes}
                    activeMixId={activeAutoMixId}
                    isPlaying={isPlaying}
                    onPlayMix={handlePlayAutoMix}
                  />

                  {/* Recently Added Shelf (Only shown when user uploads custom songs) */}
                  {recentlyAddedTracks.length > 0 && (
                    <RecentlyAddedShelf
                      tracks={recentlyAddedTracks}
                      currentTrack={resolvedCurrentTrack}
                      isPlaying={isPlaying}
                      favorites={favorites}
                      onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                      onPlayAll={(tracks) => {
                        if (tracks.length > 0) {
                          handleSelectTrack(tracks[0], tracks);
                        }
                      }}
                      onToggleFavorite={handleToggleFavorite}
                      onOpenAddSong={() => setIsAddSongOpen(true)}
                    />
                  )}

                  {/* Compact Single-Line Discovery Bar (More tools tucked out of the main feed) */}
                  <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pr-2">
                      <button
                        type="button"
                        onClick={() =>
                          setExploreSubPanel((p) => (p === 'radio' ? 'none' : 'radio'))
                        }
                        className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          exploreSubPanel === 'radio'
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#F7F7F8] dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border border-black/[0.08] dark:border-white/[0.06] hover:text-[#09090B] dark:hover:text-white'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Live FM</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExploreSubPanel((p) => (p === 'ai-mood' ? 'none' : 'ai-mood'))
                        }
                        className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          exploreSubPanel === 'ai-mood'
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#F7F7F8] dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border border-black/[0.08] dark:border-white/[0.06] hover:text-[#09090B] dark:hover:text-white'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>AI Mix</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExploreSubPanel((p) => (p === 'atlas' ? 'none' : 'atlas'))
                        }
                        className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          exploreSubPanel === 'atlas'
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#F7F7F8] dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border border-black/[0.08] dark:border-white/[0.06] hover:text-[#09090B] dark:hover:text-white'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Sonic Atlas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreSubPanel('showcase')}
                        className="min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors bg-[#F7F7F8] dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] border border-black/[0.08] dark:border-white/[0.06] hover:text-[#09090B] dark:hover:text-white"
                      >
                        <Home className="w-3.5 h-3.5" />
                        <span>Heritage</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddSongOpen(true)}
                        className="min-h-[38px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-[#059669] dark:text-[#10B981] hover:bg-[#10B981]/10 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Song</span>
                      </button>
                    </div>
                  </div>

                  {/* Expandable Feature Panels */}
                  {exploreSubPanel === 'radio' && (
                    <section className="kafal-card rounded-2xl p-4 space-y-3 animate-fade-in-up">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="font-display font-bold text-sm kafal-text-primary flex items-center gap-1.5">
                            <Radio className="w-4 h-4 kafal-accent-text" />
                            <span>Regional Live FM Radio Stations</span>
                          </h3>
                          <p className="text-xs kafal-text-muted">
                            Synced to your selected languages · Non-stop streams
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExploreSubPanel('none')}
                          className="p-1.5 rounded-lg kafal-elevated kafal-text-muted hover:kafal-text-primary cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {modeRadioStations.map((st) => {
                          const isTuned =
                            activeRadioStationId === st.id && isPlaying;
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => handleTuneRadioStation(st)}
                              className={`p-3 rounded-xl text-left flex items-center justify-between gap-3 cursor-pointer transition-all ${
                                isTuned
                                  ? 'kafal-card-active'
                                  : 'kafal-elevated hover:opacity-90'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded kafal-amber-pill">
                                    {st.frequency}
                                  </span>
                                  <span className="font-display font-bold text-xs kafal-text-primary truncate">
                                    {st.name}
                                  </span>
                                </div>
                                <p className="text-[11px] kafal-text-secondary truncate mt-1">
                                  {st.subtitle}
                                </p>
                              </div>
                              <div className="w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center shrink-0">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {exploreSubPanel === 'ai-mood' && (
                    <section className="animate-fade-in-up">
                      <AiMoodPlaylistGenerator
                        allTracks={modeTracks}
                        currentTrack={resolvedCurrentTrack}
                        isPlaying={isPlaying}
                        onSelectTrack={(t, q) =>
                          handleSelectTrack(
                            t,
                            q,
                            undefined,
                            'selected-languages'
                          )
                        }
                        onSavePlaylist={(pl) => {
                          setCustomPlaylists((prev) => [
                            {
                              id: `ai-pl-${Date.now()}`,
                              name: pl.name,
                              description: pl.description,
                              curatorNote: pl.curatorNote,
                              moodTags: pl.moodTags,
                              trackIds: pl.trackIds,
                              createdAt: Date.now(),
                            },
                            ...prev,
                          ]);
                          showToast(`Saved AI playlist "${pl.name}" to Vault`);
                        }}
                      />
                    </section>
                  )}

                  {exploreSubPanel === 'atlas' && (
                    <section className="animate-fade-in-up">
                      <SonicAtlasMap
                        allTracks={modeTracks.filter(isPahadiTrack)}
                        onPlayValleyQueue={(tracks, valleyName) => {
                          if (tracks[0]) {
                            handlePlayShelfMix(tracks);
                            showToast(`Playing ${valleyName} valley queue`);
                          }
                        }}
                      />
                    </section>
                  )}

                  {/* 3. Curated Playlists (Strictly Scoped to Active Languages) */}
                  <CuratedPlaylistsList
                    playlists={filteredPlaylists}
                    allTracks={modeTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    playbackRate={playbackRate}
                    sectionTitle="Curated Playlists"
                    favorites={favorites}
                    cachedTrackIds={cachedTrackIds}
                    selectedPlaylist={selectedPlaylist}
                    activePlaylistId={activePlaylistId}
                    onSelectPlaylist={setSelectedPlaylist}
                    onPlayPlaylist={(pl, tracks) => {
                      setActivePlaylistId(pl.id);
                      handlePlayShelfMix(tracks);
                    }}
                    onPlayPause={handlePlayPause}
                    onSelectTrack={(t, q) => handleSelectTrack(t, q)}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleCacheTrack={handleToggleCacheTrack}
                    onAddTrackToQueue={handleAddToQueue}
                  />

                  {/* 4. Live Catalog Fetcher Card */}
                  <FetchSongsByArtistGenre
                    artists={modeArtists}
                    allTracks={modeTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    savedVideoIds={savedVideoIds}
                    onPlayLiveMatch={handlePlayLiveFetchedMatch}
                    onSaveLiveMatches={handleSaveLiveFetchedMatches}
                    onPlayGlobalFreeMatch={handlePlayGlobalFreeFetchedMatch}
                  />

                  {/* 5. Main Song Feed ("All Songs" — Unified Newest First) */}
                  <section
                    ref={exploreCatalogSectionRef}
                    className="space-y-3 scroll-mt-24"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <h3 className="font-display font-bold text-[17px] sm:text-[18px] tracking-tight kafal-text-primary">
                          All Songs
                        </h3>
                        <p className="text-xs kafal-text-muted kafal-tabular">
                          {filteredExploreTracks.length}{' '}
                          {filteredExploreTracks.length === 1
                            ? 'track'
                            : 'tracks'}{' '}
                          • {exploreSortLabel}
                          {selectedExploreGenres.length > 0
                            ? ` • ${selectedExploreGenres.join(' + ')}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full kafal-elevated text-xs font-bold kafal-text-secondary">
                          <span className="text-[11px] kafal-text-muted">
                            Sort by:
                          </span>
                          <select
                            aria-label="Sort songs by"
                            value={exploreSortBy}
                            onChange={(e) =>
                              setExploreSortBy(
                                e.target.value as ExploreSortOption
                              )
                            }
                            className="bg-transparent font-bold kafal-text-primary focus:outline-none cursor-pointer"
                          >
                            <option value="newest">Newest first</option>
                            <option value="most-played">Most played</option>
                            <option value="alphabetical">Alphabetical</option>
                          </select>
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            handleShuffleQueue(filteredExploreTracks)
                          }
                          className="px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          <span>Shuffle</span>
                        </button>
                      </div>
                    </div>

                    {/* Quick Search Input + Multi-Select Genre/Mood Filter Row */}
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                          <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={exploreSongQuery}
                            onChange={(e) => setExploreSongQuery(e.target.value)}
                            placeholder="Filter songs by title, artist, or genre..."
                            className="w-full pl-9 pr-8 py-2 rounded-xl kafal-card text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                          />
                          {exploreSongQuery && (
                            <button
                              type="button"
                              onClick={() => setExploreSongQuery('')}
                              aria-label="Clear search text"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Dedicated 'Clear All Filters' button — visible ONLY when BOTH text search AND genre/mood pill filter are active */}
                        <AnimatePresence initial={false}>
                          {showClearAllExploreFilters && (
                            <motion.button
                              key="clear-all-explore-filters"
                              type="button"
                              initial={{ opacity: 0, scale: 0.92, x: 6 }}
                              animate={{ opacity: 1, scale: 1, x: 0 }}
                              exit={{ opacity: 0, scale: 0.92, x: 6 }}
                              transition={{
                                duration: 0.2,
                                ease: [0.4, 0, 0.2, 1],
                              }}
                              onClick={handleClearAllExploreFilters}
                              className="px-3 py-2 rounded-xl kafal-highlight-bg text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer shadow-xs kafal-press"
                            >
                              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                              <span>Clear All Filters</span>
                            </motion.button>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* Multi-Select Filter Row: All Songs, Lok Geet, Romantic Ballad, Folk & Acoustic, Dance & Beats */}
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {exploreGenreChips.map((genre) => {
                          const isAllChip =
                            genre === 'All Songs' || genre === 'All';
                          const active = isAllChip
                            ? selectedExploreGenres.length === 0
                            : selectedExploreGenres.includes(genre);
                          return (
                            <button
                              key={genre}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleToggleExploreGenreChip(genre)}
                              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1 kafal-press ${
                                active
                                  ? 'kafal-btn-primary'
                                  : 'kafal-elevated kafal-text-secondary hover:kafal-text-primary'
                              }`}
                            >
                              <span>{genre}</span>
                              {!isAllChip && active && (
                                <Check className="w-3 h-3 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filteredExploreTracks.length === 0 ? (
                      <div className="kafal-card rounded-2xl p-6 text-center space-y-2">
                        <p className="font-display font-bold text-sm kafal-text-primary">
                          No songs match your filter
                        </p>
                        <button
                          type="button"
                          onClick={handleClearAllExploreFilters}
                          className="px-3.5 py-1.5 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
                        >
                          Reset to All Songs
                        </button>
                      </div>
                    ) : (
                      <div
                        key={`explore-rows-${exploreActiveLanguage}-${selectedExploreGenres.join(',')}-${exploreSortBy}-${exploreSongQuery.trim().toLowerCase()}`}
                        className="divide-y divide-[var(--border-hairline)]"
                      >
                        {filteredExploreTracks.map((track, idx) => (
                          <EditorialTrackRow
                            key={track.id}
                            index={idx}
                            track={track}
                            isCurrent={resolvedCurrentTrack?.id === track.id}
                            isPlaying={isPlaying}
                            isFavorite={favorites.includes(track.id)}
                            isCached={cachedTrackIds.has(track.id)}
                            onPlay={() =>
                              handleSelectTrack(track, filteredExploreTracks)
                            }
                            onToggleFavorite={(e) =>
                              handleToggleFavorite(track.id, e)
                            }
                            onToggleCache={(e) =>
                              handleToggleCacheTrack(track, e)
                            }
                            onPlayNext={(e) => {
                              e.stopPropagation();
                              handlePlayNext(track);
                            }}
                            onAddToQueue={(e) => handleAddToQueue(track, e)}
                            onStartArtistRadio={(e) =>
                              handleStartArtistRadio(track, e)
                            }
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 7. Recently Played Shelf */}
                  <RecentlyPlayedShelf
                    tracks={scopedRecentlyPlayedTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    onSelectTrack={(t) =>
                      handleSelectTrack(t, scopedRecentlyPlayedTracks)
                    }
                    onToggleFavorite={handleToggleFavorite}
                    onClearHistory={() => {
                      setRecentTrackIds([]);
                      showToast('Cleared recently played history');
                    }}
                  />

                  {/* 8. Browse by Decade & Year */}
                  <YearMusicExplorer
                    allTracks={modeTracks}
                    selectedDecade={selectedDecade}
                    selectedYear={selectedYear}
                    onSelectDecade={setSelectedDecade}
                    onSelectYear={setSelectedYear}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    cachedTrackIds={cachedTrackIds}
                    onSelectTrack={(t, q) => handleSelectTrack(t, q)}
                    onShuffleQueue={handleShuffleQueue}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleCacheTrack={handleToggleCacheTrack}
                    onAddToQueue={handleAddToQueue}
                    onAddDiscoveredTracks={handleAddDiscoveredMatches}
                  />
                </>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: ARTISTS (Matched Layout + Full ArtistProfileSheet)      */}
          {/* ============================================================== */}
          {activeTab === 'artists' && (
            <div className="space-y-5 pb-44 animate-fade-in-up">
              {selectedArtist ? (
                <ArtistProfileSheet
                  artist={selectedArtist}
                  allTracks={
                    artistScopeMode === 'my-languages' ? modeTracks : allTracks
                  }
                  allAlbums={allAlbums}
                  allArtists={allArtists}
                  currentTrack={resolvedCurrentTrack}
                  isPlaying={isPlaying}
                  favorites={favorites}
                  followedArtists={followedArtists}
                  onBack={() => setSelectedArtist(null)}
                  onSelectArtist={(nextArtist) => setSelectedArtist(nextArtist)}
                  onToggleFollowArtist={handleToggleFollowArtist}
                  onShareEntity={handleShareEntity}
                  onSelectTrack={(t, q) => handleSelectTrack(t, q)}
                  onShuffleQueue={handleShuffleQueue}
                  onSaveToVault={(t, e) => {
                    if (e) e.stopPropagation();
                    handleSaveTrackToLibrary(t);
                  }}
                  onOpenVaultAlbum={(album) => {
                    setSelectedAlbumId(album.id);
                    setSelectedArtist(null);
                    setMediaPlayerFocus({ mode: 'music', musicSource: 'streaming', nonce: Date.now() });
                    setActiveTab('media-player');
                    setVaultSubTab('albums');
                  }}
                  artistGroupedAlbums={
                    artistAlbumsMap.get(selectedArtist.name.toLowerCase()) || []
                  }
                  onOpenCatalogAlbum={(album) => setActiveDetailAlbum(album)}
                  onPlayCatalogAlbum={(album) =>
                    handlePlayCatalogAlbum(album, 0)
                  }
                  onSelectGenre={(genre) => {
                    setSelectedArtist(null);
                    setActiveTab('explore');
                    setExploreSubPanel('none');
                    setSelectedExploreGenres((prev) =>
                      prev.includes(genre) ? prev : [...prev, genre]
                    );
                    showToast(`Added Explore genre filter: ${genre}`);
                    window.setTimeout(() => {
                      exploreCatalogSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }, 120);
                  }}
                  onSongCountResolved={(artistId, count) => {
                    setArtistSongCounts((prev) => ({
                      ...prev,
                      [artistId]: count,
                    }));
                  }}
                />
              ) : (
                <>
                  {/* Header + Top Scope Toggle Pill ("My Languages" vs "Explore All Languages") */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
                        Voices &amp; Creators
                      </p>
                      <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
                        {artistScopeMode === 'my-languages'
                          ? 'Artists in My Languages'
                          : 'Explore All Artists'}
                      </h2>
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={artistQuery}
                        onChange={(e) => setArtistQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && artistQuery.trim().length >= 2) {
                            setRecentArtistSearches(
                              saveRecentArtistSearch(artistQuery.trim())
                            );
                          }
                        }}
                        placeholder="Search any artist..."
                        aria-label="Search any artist"
                        className="w-full pl-9 pr-9 py-2.5 rounded-xl kafal-card text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                      />
                      {artistQuery && (
                        <button
                          type="button"
                          onClick={() => setArtistQuery('')}
                          aria-label="Clear artist search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Recent Artist Search Chips */}
                  {!artistQuery.trim() && recentArtistSearches.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <span className="text-[11px] font-semibold kafal-text-muted shrink-0 pr-0.5">
                        Recent:
                      </span>
                      {recentArtistSearches.map((term) => (
                        <button
                          key={term}
                          type="button"
                          onClick={() => setArtistQuery(term)}
                          className="px-2.5 py-1 rounded-full kafal-elevated border border-[var(--border-hairline)] text-[11px] font-semibold kafal-text-secondary hover:kafal-text-primary whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {term}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          clearRecentArtistSearches();
                          setRecentArtistSearches([]);
                        }}
                        className="text-[11px] font-semibold kafal-text-muted hover:kafal-accent-text whitespace-nowrap shrink-0 px-1.5 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  {/* Clean Top Toggle Pill: My Languages vs Explore All Languages */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div
                      role="tablist"
                      aria-label="Artist language scope"
                      className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={artistScopeMode === 'my-languages'}
                        onClick={() => setArtistScopeMode('my-languages')}
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          artistScopeMode === 'my-languages'
                            ? 'kafal-btn-primary'
                            : 'kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        My Languages ({resolvedLanguageCatalog.artists.length})
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={artistScopeMode === 'all'}
                        onClick={() => setArtistScopeMode('all')}
                        className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          artistScopeMode === 'all'
                            ? 'kafal-btn-primary'
                            : 'kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        Explore All Languages ({resolvedAllArtistsPool.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const targetArtists = artistOnlyFollowing
                            ? scopedFollowedArtists
                            : filteredArtists;
                          const nameSet = new Set(
                            targetArtists.map((a) => a.name.toLowerCase())
                          );
                          const pool = (
                            artistScopeMode === 'my-languages' ? modeTracks : allTracks
                          ).filter((t) => {
                            if (
                              artistLanguageFilter !== 'all' &&
                              t.language !== artistLanguageFilter
                            ) {
                              return false;
                            }
                            if (nameSet.size === 0) return true;
                            const artLower = (t.artist || '').toLowerCase();
                            for (const n of nameSet) {
                              if (artLower.includes(n)) return true;
                            }
                            return false;
                          });
                          const queue =
                            pool.length > 0
                              ? pool
                              : artistScopeMode === 'my-languages'
                                ? modeTracks
                                : allTracks;
                          if (queue.length > 0) {
                            handleSelectTrack(queue[0], queue, 0);
                            showToast(`Playing top songs (${queue.length})`);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--accent)] text-[#080A09] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 active:scale-95 transition-transform"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play Top</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const targetArtists = artistOnlyFollowing
                            ? scopedFollowedArtists
                            : filteredArtists;
                          const nameSet = new Set(
                            targetArtists.map((a) => a.name.toLowerCase())
                          );
                          const pool = (
                            artistScopeMode === 'my-languages' ? modeTracks : allTracks
                          ).filter((t) => {
                            if (
                              artistLanguageFilter !== 'all' &&
                              t.language !== artistLanguageFilter
                            ) {
                              return false;
                            }
                            if (nameSet.size === 0) return true;
                            const artLower = (t.artist || '').toLowerCase();
                            for (const n of nameSet) {
                              if (artLower.includes(n)) return true;
                            }
                            return false;
                          });
                          const queue =
                            pool.length > 0
                              ? pool
                              : artistScopeMode === 'my-languages'
                                ? modeTracks
                                : allTracks;
                          if (queue.length > 0) {
                            handleShuffleQueue(queue);
                            showToast(`Shuffling ${queue.length} artist songs`);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/50 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 text-[var(--text-primary)] active:scale-95 transition-all"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>Shuffle</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setArtistOnlyFollowing((prev) => !prev)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all flex items-center gap-1.5 kafal-press ${
                          artistOnlyFollowing
                            ? 'kafal-highlight-bg'
                            : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            artistOnlyFollowing ? 'fill-current' : ''
                          }`}
                        />
                        <span>Following ({scopedFollowedArtists.length})</span>
                      </button>
                    </div>
                  </div>

                  {/* Compact Horizontal Language Quick-Filter Pills (Hindi, Punjabi, Garhwali, Kumaoni, Jaunsari, etc.) */}
                  {artistQuickLanguages.length > 0 && (
                    <div
                      role="tablist"
                      aria-label="Filter artists by language"
                      className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-0.5 px-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={artistLanguageFilter === 'all'}
                        onClick={() => setArtistLanguageFilter('all')}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                          artistLanguageFilter === 'all'
                            ? 'kafal-btn-primary shadow-xs'
                            : 'kafal-elevated kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        All
                      </button>
                      {artistQuickLanguages.map((lang) => {
                        const isActive = artistLanguageFilter === lang.id;
                        return (
                          <button
                            key={lang.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() =>
                              setArtistLanguageFilter((prev) =>
                                prev === lang.id ? 'all' : lang.id
                              )
                            }
                            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                              isActive
                                ? 'kafal-btn-primary shadow-xs'
                                : 'kafal-elevated kafal-text-secondary hover:kafal-text-primary'
                            }`}
                          >
                            {lang.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Unified Live Search & Discovery immediately surfaced while searching */}
                  {artistQuery.trim().length >= 2 && (
                    <div className="space-y-3">
                      {crossScopeArtistMatches.length > 0 && (
                        <section className="space-y-2">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <h3 className="font-display font-bold text-sm kafal-text-primary">
                              Matches in Other Languages
                            </h3>
                            {artistScopeMode !== 'all' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setArtistScopeMode('all');
                                  setArtistLanguageFilter('all');
                                }}
                                className="text-[11px] font-bold kafal-accent-text hover:underline cursor-pointer"
                              >
                                Show All Languages
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {crossScopeArtistMatches.map((artist) => {
                              const isFollowing = followedArtists.includes(artist.id);
                              return (
                                <div
                                  key={`cross-${artist.id}`}
                                  className="kafal-card rounded-2xl p-3 flex items-center justify-between gap-3 border border-[var(--border-hairline)]"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setSelectedArtist(artist)}
                                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                                  >
                                    <ArtistPortraitAvatar
                                      artist={artist}
                                      name={artist.name}
                                      sizeClass="w-11 h-11"
                                      roundedClass="rounded-full"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-display font-bold text-sm kafal-text-primary truncate">
                                        {artist.name}
                                      </p>
                                      <p className="text-[11px] kafal-text-muted truncate">
                                        {getArtistLanguageLabel(artist)}
                                      </p>
                                    </div>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleToggleFollowArtist(artist.id, e)}
                                    className={`min-h-[34px] px-3 rounded-full text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer ${
                                      isFollowing
                                        ? 'kafal-highlight-bg'
                                        : 'kafal-elevated border border-[var(--border-hairline)] kafal-text-primary'
                                    }`}
                                  >
                                    <Heart className={`w-3.5 h-3.5 ${isFollowing ? 'fill-current' : ''}`} />
                                    <span>{isFollowing ? 'Following' : 'Follow'}</span>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}

                      <LiveArtistSearchResults
                        query={artistQuery}
                        existingArtists={allArtists}
                        followedArtistIds={followedArtists}
                        selectedLanguages={selectedLanguages}
                        customLanguages={customLanguages}
                        hasLocalMatches={
                          filteredArtists.length > 0 || crossScopeArtistMatches.length > 0
                        }
                        onArtistDiscovered={(artist) => {
                          setRecentDiscoveredArtists((prev) =>
                            [artist, ...prev.filter((a) => a.id !== artist.id)].slice(0, 12)
                          );
                        }}
                        onRecentSearchesChanged={setRecentArtistSearches}
                        onFollowArtist={(artist) => {
                          setCustomArtists((prev) =>
                            mergeUniqueArtists(prev, [artist])
                          );
                          setFollowedArtists((prev) =>
                            prev.includes(artist.id)
                              ? prev.filter((id) => id !== artist.id)
                              : [artist.id, ...prev]
                          );
                          setSelectedArtists(
                            selectedArtists.includes(artist.id)
                              ? selectedArtists
                              : [...selectedArtists, artist.id]
                          );
                          showToast(
                            followedArtists.includes(artist.id)
                              ? `Unfollowed ${artist.name}`
                              : `Following ${artist.name}`
                          );
                        }}
                        onOpenArtist={(artist) => {
                          setCustomArtists((prev) =>
                            mergeUniqueArtists(prev, [artist])
                          );
                          setSelectedArtist(artist);
                        }}
                      />
                    </div>
                  )}

                  {/* Real Data-Driven Discovery Shelves (hidden while searching) */}
                  {!artistQuery.trim() && !artistOnlyFollowing && (
                    <div className="space-y-4">
                      {similarArtistsShelf.length > 0 && (
                        <section className="space-y-2.5">
                          <h3 className="font-display font-bold text-sm kafal-text-primary px-0.5">
                            Similar to Artists You Follow
                          </h3>
                          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                            {similarArtistsShelf.map((artist) => (
                              <button
                                key={`sim-${artist.id}`}
                                type="button"
                                onClick={() => setSelectedArtist(artist)}
                                className="w-24 shrink-0 flex flex-col items-center text-center gap-1.5 cursor-pointer group"
                              >
                                <ArtistPortraitAvatar
                                  artist={artist}
                                  name={artist.name}
                                  sizeClass="w-16 h-16"
                                  roundedClass="rounded-full"
                                  ringClass="ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all"
                                />
                                <span className="text-[11.5px] font-bold kafal-text-primary truncate w-full">
                                  {artist.name}
                                </span>
                                <span className="text-[10px] kafal-text-muted truncate w-full">
                                  {getArtistLanguageLabel(artist)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {recentDiscoveredArtists.length > 0 && (
                        <section className="space-y-2.5">
                          <h3 className="font-display font-bold text-sm kafal-text-primary px-0.5">
                            Recently Discovered
                          </h3>
                          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                            {recentDiscoveredArtists.map((artist) => (
                              <button
                                key={`disc-${artist.id}`}
                                type="button"
                                onClick={() => {
                                  setCustomArtists((prev) =>
                                    mergeUniqueArtists(prev, [artist])
                                  );
                                  setSelectedArtist(artist);
                                }}
                                className="w-24 shrink-0 flex flex-col items-center text-center gap-1.5 cursor-pointer group"
                              >
                                <ArtistPortraitAvatar
                                  artist={artist}
                                  name={artist.name}
                                  coverImageUrl={artist.photoUrl}
                                  sizeClass="w-16 h-16"
                                  roundedClass="rounded-full"
                                  ringClass="ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all"
                                />
                                <span className="text-[11.5px] font-bold kafal-text-primary truncate w-full">
                                  {artist.name}
                                </span>
                                <span className="text-[10px] kafal-text-muted truncate w-full">
                                  {getArtistLanguageLabel(artist)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}

                      {recommendedArtistsShelf.length > 0 && artistLanguageFilter === 'all' && (
                        <section className="space-y-2.5">
                          <h3 className="font-display font-bold text-sm kafal-text-primary px-0.5">
                            Recommended in Your Languages
                          </h3>
                          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                            {recommendedArtistsShelf.map((artist) => (
                              <button
                                key={`rec-${artist.id}`}
                                type="button"
                                onClick={() => setSelectedArtist(artist)}
                                className="w-24 shrink-0 flex flex-col items-center text-center gap-1.5 cursor-pointer group"
                              >
                                <ArtistPortraitAvatar
                                  artist={artist}
                                  name={artist.name}
                                  sizeClass="w-16 h-16"
                                  roundedClass="rounded-full"
                                  ringClass="ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all"
                                />
                                <span className="text-[11.5px] font-bold kafal-text-primary truncate w-full">
                                  {artist.name}
                                </span>
                                <span className="text-[10px] kafal-text-muted truncate w-full">
                                  {getArtistLanguageLabel(artist)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </section>
                      )}
                    </div>
                  )}

                  {/* Featured Top Artist Spotlight Card with "Play Artist Mix" CTA */}
                  {filteredArtists.length > 0 && (() => {
                    const spotlightArtist = filteredArtists[0];
                    const spotlightMeta =
                      ARTIST_EXTENDED_META[spotlightArtist.id] ||
                      MULTI_LANGUAGE_ARTIST_META[spotlightArtist.id];
                    const spotlightTrackSource =
                      artistScopeMode === 'my-languages'
                        ? modeTracks
                        : resolvedAllTracksPool;
                    const spotlightTracks = spotlightTrackSource.filter(
                      (t) =>
                        t.artistId === spotlightArtist.id ||
                        parseTrackEntities(t).primaryArtist.toLowerCase() ===
                          spotlightArtist.name.toLowerCase() ||
                        t.artist
                          .toLowerCase()
                          .includes(spotlightArtist.name.toLowerCase())
                    );
                    return (
                      <section className="kafal-card rounded-3xl p-4 sm:p-5 relative overflow-hidden">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full opacity-15 blur-2xl"
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                        />
                        <div className="relative z-10 flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => setSelectedArtist(spotlightArtist)}
                            className="shrink-0 rounded-2xl shadow-md cursor-pointer kafal-press"
                          >
                            <ArtistPortraitAvatar
                              artist={spotlightArtist}
                              name={spotlightArtist.name}
                              sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                              roundedClass="rounded-2xl"
                              textClass="text-lg sm:text-xl"
                              ringClass="ring-2 ring-[var(--accent-primary)]/25"
                            />
                          </button>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider kafal-accent-text">
                              <Sparkles className="w-3 h-3" />
                              <span>Artist Spotlight</span>
                            </span>
                            <h3
                              onClick={() => setSelectedArtist(spotlightArtist)}
                              className="font-display font-extrabold text-base sm:text-lg kafal-text-primary truncate cursor-pointer hover:kafal-accent-text"
                            >
                              {spotlightArtist.name}
                            </h3>
                            <p className="text-xs kafal-text-secondary line-clamp-1">
                              {spotlightArtist.roleTitle}
                              {spotlightMeta?.monthlyListeners
                                ? ` · ${spotlightMeta.monthlyListeners} listeners`
                                : ''}
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const pool =
                                    spotlightTracks.length > 0
                                      ? spotlightTracks
                                      : modeTracks;
                                  if (pool[0]) {
                                    handleSelectTrack(
                                      pool[0],
                                      pool,
                                      0,
                                      artistScopeMode === 'my-languages'
                                        ? 'selected-languages'
                                        : 'track-language'
                                    );
                                  }
                                }}
                                className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-highlight-bg text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer kafal-press"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Play Artist Mix</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedArtist(spotlightArtist)}
                                className="min-h-[36px] px-3 py-1.5 rounded-full kafal-elevated text-xs font-semibold kafal-text-primary cursor-pointer kafal-press"
                              >
                                Profile
                              </button>
                            </div>
                          </div>
                        </div>
                      </section>
                    );
                  })()}

                  {/* Artists Grid (Grouped by Language in "My Languages" Mode, Unified Grid in "Explore All") */}
                  {filteredArtists.length === 0 ? (
                    artistQuery.trim().length >= 2 ? null : artistOnlyFollowing &&
                    scopedFollowedArtists.length === 0 ? (
                      <div className="kafal-card rounded-2xl p-8 text-center space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-2xl kafal-elevated flex items-center justify-center">
                          <Heart className="w-5 h-5 kafal-accent-text" />
                        </div>
                        <div className="space-y-1 max-w-xs mx-auto">
                          <p className="font-display font-bold text-sm kafal-text-primary">
                            You aren&apos;t following any artists yet
                          </p>
                          <p className="text-xs kafal-text-secondary leading-relaxed">
                            Tap the heart on artists you enjoy to build your roster
                            and personalize your More like Mix shelves on Explore.
                          </p>
                        </div>
                        <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                          <button
                            type="button"
                            onClick={() => setArtistOnlyFollowing(false)}
                            className="min-h-[40px] px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer kafal-press"
                          >
                            Browse Artists
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="kafal-card rounded-2xl p-8 text-center space-y-3">
                        <Users className="w-8 h-8 mx-auto kafal-text-muted" />
                        <p className="font-display font-bold text-sm kafal-text-primary">
                          No artists match these filters
                        </p>
                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setArtistQuery('');
                              setArtistOnlyFollowing(false);
                              setArtistLanguageFilter('all');
                            }}
                            className="min-h-[40px] px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer kafal-press"
                          >
                            Reset Filters
                          </button>
                        </div>
                      </div>
                    )
                  ) : (() => {
                    const spotlightExcludedId =
                      !artistQuery.trim() && filteredArtists.length > 1
                        ? filteredArtists[0].id
                        : null;
                    const displayGroups = groupedArtistsByLanguage
                      .map((group) => ({
                        ...group,
                        artists: spotlightExcludedId
                          ? group.artists.filter((a) => a.id !== spotlightExcludedId)
                          : group.artists,
                      }))
                      .filter((group) => group.artists.length > 0);
                    const displayFlatArtists = spotlightExcludedId
                      ? filteredArtists.filter((a) => a.id !== spotlightExcludedId)
                      : filteredArtists;

                    return artistScopeMode === 'my-languages' &&
                      displayGroups.length > 0 ? (
                    <div className="space-y-6">
                      {displayGroups.map((group) => (
                        <section key={group.languageId} className="space-y-3">
                          <div className="flex items-baseline justify-between gap-2 px-0.5">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <h3 className="font-display font-bold text-base kafal-text-primary truncate">
                                {group.label}
                              </h3>
                              {group.nativeName && (
                                <span className="text-xs kafal-text-muted truncate">
                                  {group.nativeName}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-semibold kafal-text-muted kafal-tabular shrink-0">
                              {group.artists.length}{' '}
                              {group.artists.length === 1 ? 'artist' : 'artists'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                            {group.artists.map((artist) => {
                              const meta =
                                ARTIST_EXTENDED_META[artist.id] ||
                                MULTI_LANGUAGE_ARTIST_META[artist.id];
                              const isFollowing = followedArtists.includes(
                                artist.id
                              );
                              const localCount = resolvedAllTracksPool.filter(
                                (t) =>
                                  t.artistId === artist.id ||
                                  t.artist
                                    .toLowerCase()
                                    .includes(artist.name.toLowerCase())
                              ).length;
                              const displayCount = Math.max(
                                localCount,
                                artistSongCounts[artist.id] || 0
                              );

                              return (
                                <div
                                  key={`${group.languageId}-${artist.id}`}
                                  onClick={() => setSelectedArtist(artist)}
                                  role="button"
                                  tabIndex={0}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setSelectedArtist(artist);
                                    }
                                  }}
                                  className="kafal-card rounded-2xl p-3.5 flex flex-col items-center text-center gap-2.5 cursor-pointer group hover:-translate-y-0.5 transition-all"
                                >
                                  <div className="relative">
                                    <ArtistPortraitAvatar
                                      artist={artist}
                                      name={artist.name}
                                      sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                                      roundedClass="rounded-full"
                                      textClass="text-lg sm:text-xl"
                                      ringClass="ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all"
                                    />
                                    <button
                                      type="button"
                                      onClick={(e) =>
                                        handleToggleFollowArtist(artist.id, e)
                                      }
                                      aria-label={
                                        isFollowing
                                          ? `Unfollow ${artist.name}`
                                          : `Follow ${artist.name}`
                                      }
                                      className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center shadow-sm cursor-pointer transition-transform active:scale-90 ${
                                        isFollowing
                                          ? 'kafal-highlight-bg'
                                          : 'kafal-card kafal-text-secondary hover:kafal-accent-text'
                                      }`}
                                    >
                                      <Heart
                                        className={`w-3.5 h-3.5 ${
                                          isFollowing ? 'fill-current' : ''
                                        }`}
                                      />
                                    </button>
                                  </div>

                                  <div className="w-full min-w-0 space-y-0.5">
                                    <h4 className="font-display font-bold text-xs sm:text-sm kafal-text-primary truncate group-hover:kafal-accent-text">
                                      {artist.name}
                                    </h4>
                                    {artist.devanagariName &&
                                      artist.devanagariName !== artist.name && (
                                        <p className="font-devanagari text-[11px] kafal-text-muted truncate">
                                          {artist.devanagariName}
                                        </p>
                                      )}
                                  </div>

                                  <span className="text-[10.5px] font-semibold kafal-text-muted kafal-tabular">
                                    {displayCount > 0
                                      ? `${displayCount} ${displayCount === 1 ? 'song' : 'songs'}`
                                      : getArtistLanguageLabel(artist)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {displayFlatArtists.map((artist) => {
                        const meta =
                          ARTIST_EXTENDED_META[artist.id] ||
                          MULTI_LANGUAGE_ARTIST_META[artist.id];
                        const isFollowing = followedArtists.includes(artist.id);
                        const localCount = resolvedAllTracksPool.filter(
                          (t) =>
                            t.artistId === artist.id ||
                            t.artist
                              .toLowerCase()
                              .includes(artist.name.toLowerCase())
                        ).length;
                        const displayCount = Math.max(
                          localCount,
                          artistSongCounts[artist.id] || 0
                        );

                        return (
                          <div
                            key={artist.id}
                            onClick={() => setSelectedArtist(artist)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedArtist(artist);
                              }
                            }}
                            className="kafal-card rounded-2xl p-3.5 flex flex-col items-center text-center gap-2.5 cursor-pointer group hover:-translate-y-0.5 transition-all"
                          >
                            <div className="relative">
                              <ArtistPortraitAvatar
                                artist={artist}
                                name={artist.name}
                                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                                roundedClass="rounded-full"
                                textClass="text-lg sm:text-xl"
                                ringClass="ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all"
                              />
                              <button
                                type="button"
                                onClick={(e) =>
                                  handleToggleFollowArtist(artist.id, e)
                                }
                                aria-label={
                                  isFollowing
                                    ? `Unfollow ${artist.name}`
                                    : `Follow ${artist.name}`
                                }
                                className={`absolute -bottom-1 -right-1 w-7 h-7 rounded-full flex items-center justify-center shadow-sm cursor-pointer transition-transform active:scale-90 ${
                                  isFollowing
                                    ? 'kafal-highlight-bg'
                                    : 'kafal-card kafal-text-secondary hover:kafal-accent-text'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isFollowing ? 'fill-current' : ''
                                  }`}
                                />
                              </button>
                            </div>

                            <div className="w-full min-w-0 space-y-0.5">
                              <h3 className="font-display font-bold text-xs sm:text-sm kafal-text-primary truncate group-hover:kafal-accent-text">
                                {artist.name}
                              </h3>
                              <p className="text-[11px] kafal-text-muted truncate">
                                {getArtistLanguageLabel(artist)}
                              </p>
                            </div>

                            <span className="text-[10.5px] font-semibold kafal-text-muted kafal-tabular">
                              {displayCount > 0
                                ? `${displayCount} ${displayCount === 1 ? 'song' : 'songs'}`
                                : getArtistLanguageLabel(artist)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                  })()}

                  {/* Live catalog discovery is rendered above while searching so users never hit a dead end */}

                  {/* Fetch Songs for Any Artist or Genre directly from Artists Tab */}
                  <FetchSongsByArtistGenre
                    artists={modeArtists}
                    allTracks={
                      artistScopeMode === 'my-languages' ? modeTracks : allTracks
                    }
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    savedVideoIds={savedVideoIds}
                    onPlayLiveMatch={handlePlayLiveFetchedMatch}
                    onSaveLiveMatches={handleSaveLiveFetchedMatches}
                    onPlayGlobalFreeMatch={handlePlayGlobalFreeFetchedMatch}
                  />
                </>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: MEDIA PLAYER (Local Audio/Video + Preserved Vault)      */}
          {/* ============================================================== */}
          {activeTab === 'media-player' && (() => {
            const downloadedTracks = [...sessionLocalTracks, ...allTracks].filter(
              (t) => cachedTrackIds.has(t.id)
            );
            return (
              <div className="animate-fade-in-up">
                <MediaPlayerScreen
                  preferredFocus={mediaPlayerFocus}
                  onOpenGlobalEqualizer={() => setIsEqualizerOpen(true)}
                  onPauseStreamingMusic={() => setIsPlaying(false)}
                  streamingLibrary={{
                    recentTracks: scopedRecentlyPlayedTracks,
                    likedTracks: scopedLikedTracks,
                    recommendedTracks: exploreScopedTracks,
                    downloadedTracks,
                    savedAlbums: savedCatalogAlbums,
                    playlists: scopedCustomPlaylists,
                    allTracks: [...sessionLocalTracks, ...allTracks],
                    onPlayTrack: (t, q) => handleSelectTrack(t, q),
                    onPlayAlbum: (album) => handlePlayCatalogAlbum(album, 0),
                    onOpenAlbum: (album) => setActiveDetailAlbum(album),
                    onPlayPlaylist: (_pl, tracks) => {
                      if (tracks[0]) handleSelectTrack(tracks[0], tracks);
                    },
                    onGoToExplore: () => setActiveTab('explore'),
                  }}
                />
              </div>
            );
          })()}

          {/* ============================================================== */}
          {/* TAB 4: PROFILE & SETTINGS                                      */}
          {/* ============================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-5 pb-44 animate-fade-in-up">
              {/* Top Segmented Switcher: Profile & Studio | Settings */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div
                  role="tablist"
                  aria-label="Profile and Settings sections"
                  className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileSubTab === 'profile'}
                    onClick={() => setProfileSubTab('profile')}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      profileSubTab === 'profile'
                        ? 'kafal-btn-primary'
                        : 'kafal-text-secondary hover:kafal-text-primary'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Profile &amp; Studio</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={profileSubTab === 'settings'}
                    onClick={() => setProfileSubTab('settings')}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                      profileSubTab === 'settings'
                        ? 'kafal-btn-primary'
                        : 'kafal-text-secondary hover:kafal-text-primary'
                    }`}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>UI &amp; Audio Settings</span>
                  </button>
                </div>
              </div>

              {profileSubTab === 'settings' ? (
                <SettingsScreen
                  selectedLanguages={selectedLanguages}
                  selectedArtists={selectedArtists}
                  allArtists={allArtists}
                  customLanguages={customLanguages}
                  onChangeSelectedLanguages={(next) => {
                    handleUpdateSelectedLanguages(next);
                  }}
                  onUpdateLanguagesAndPickArtists={(next) => {
                    handleUpdateSelectedLanguages(next);
                    setIsArtistPickerOpen(true);
                  }}
                  onOpenArtistPicker={() => setIsArtistPickerOpen(true)}
                  onAddCustomLanguage={(name, nativeName) => {
                    const created = addCustomLanguage(name, {
                      nativeName,
                      autoSelect: true,
                    });
                    if (created) {
                      showToast(`Added custom language: ${created.name}`);
                    }
                    return created;
                  }}
                  onRemoveCustomLanguage={(langId) => {
                    removeCustomLanguage(langId);
                    showToast('Removed custom language');
                  }}
                  themePreference={themePreference}
                  resolvedTheme={theme}
                  onChangeThemePreference={(pref) => {
                    handleChangeThemePreference(pref);
                    showToast(
                      pref === 'light'
                        ? 'Theme: White'
                        : 'Theme: Obsidian Pulse (Dark)'
                    );
                  }}
                  streamQuality={streamQuality}
                  onChangeStreamQuality={handleChangeStreamQuality}
                  audioSourceFilter={audioSourceFilter}
                  onChangeAudioSourceFilter={handleChangeAudioSourceFilter}
                  copyrightFreeSourceCounts={copyrightFreeSourceCounts}
                  onRefreshCopyrightFree={() => {
                    void handleRefreshCopyrightFreeCatalog(true);
                  }}
                  eqPreset={eqPreset}
                  onOpenEqualizer={() => setIsEqualizerOpen(true)}
                  backgroundPlayEnabled={backgroundPlayEnabled}
                  onToggleBackgroundPlay={handleToggleBackgroundPlay}
                  crossfadeEnabled={crossfadeEnabled}
                  onToggleCrossfade={handleToggleCrossfade}
                  sleepTimerMode={sleepTimerMode}
                  sleepTimeRemainingSec={sleepTimeRemainingSec}
                  isSleepFadingOut={isSleepFadingOut}
                  onSelectSleepTimer={(mode) => {
                    setSleepTimerMode(mode);
                    showToast(
                      mode === 'off'
                        ? 'Sleep timer turned off'
                        : mode === 'end-of-song'
                          ? 'Sleep timer set for end of current track'
                          : `Sleep timer set for ${mode} minutes`
                    );
                  }}
                  offlineCachedCount={offlineEntriesList.length}
                  totalThumbnailBlobBytes={totalThumbnailBlobBytes}
                  favoritesCount={favorites.length}
                  isRefreshingCatalog={
                    isRefreshingLatestReleases || isRefreshingCopyrightFree
                  }
                  onRefreshCatalogAndClearStaleCache={
                    handleRefreshCatalogAndClearStaleCache
                  }
                  onClearCachedMetadata={handleClearCachedMetadata}
                  onResetAllPreferences={handleResetAllPreferences}
                  onResetRecommendations={() => {
                    resetRecommendationsCache();
                    setPersonalizationRevision((v) => v + 1);
                    showToast('Recommendations rebuilt for your languages');
                  }}
                  onClearPersonalizationHistory={() => {
                    resetPersonalizationHistory();
                    setTasteProfile(readTasteProfile());
                    setPersonalizationRevision((v) => v + 1);
                    showToast('Cleared local listening & skip history');
                  }}
                  onClearArtworkCache={() => {
                    clearSquareArtworkCache();
                    void clearAllCachedThumbnailBlobs().then(() => {
                      setTotalThumbnailBlobBytes(0);
                      showToast('Cleared cached artwork');
                    });
                  }}
                  playbackLogCount={playbackEngine.logCount}
                  onCopyPlaybackLog={playbackEngine.copyPlaybackLog}
                  onClearPlaybackLog={playbackEngine.clearPlaybackLog}
                  onExportBackup={handleExportBackup}
                  onImportBackupJson={handleImportBackupWithResult}
                />
              ) : (
                <div className="space-y-4 sm:space-y-5 overflow-x-hidden">
                  <ProfileHeaderCard
                    favoritesCount={favorites.length}
                    followedArtistsCount={followedArtists.length}
                    recentlyPlayedCount={recentlyPlayedTracks.length}
                    offlineCachedCount={offlineEntriesList.length}
                    onOpenSettings={() => setProfileSubTab('settings')}
                  />

                  <ProfileHubSection
                    selectedLanguages={selectedLanguages}
                    selectedArtists={selectedArtists}
                    allArtists={allArtists}
                    customLanguages={customLanguages}
                    onChangeSelectedLanguages={(next) => {
                      handleUpdateSelectedLanguages(next);
                    }}
                    onOpenArtistPicker={() => setIsArtistPickerOpen(true)}
                    onFinishedEditingLanguages={() =>
                      setIsArtistPickerOpen(true)
                    }
                    onAddCustomLanguage={(name, nativeName) => {
                      const created = addCustomLanguage(name, {
                        nativeName,
                        autoSelect: true,
                      });
                      if (created) {
                        showToast(`Added custom language: ${created.name}`);
                      }
                      return created;
                    }}
                    onRemoveCustomLanguage={(langId) => {
                      removeCustomLanguage(langId);
                      showToast('Removed custom language');
                    }}
                    allTracks={allTracks}
                    favorites={favorites}
                    recentTrackIds={recentTrackIds}
                    playCounts={playCounts}
                    followedArtists={allArtists.filter((a) =>
                      followedArtists.includes(a.id)
                    )}
                    recentlyPlayedTracks={scopedRecentlyPlayedTracks}
                    resolvedTheme={theme}
                    onSelectThemeMode={(mode) => {
                      handleChangeThemePreference(mode);
                      showToast(
                        mode === 'light'
                          ? 'Theme: White'
                          : 'Theme: Obsidian Pulse (Dark)'
                      );
                    }}
                    dynamicThumbnailAccentEnabled={
                      dynamicThumbnailAccentEnabled
                    }
                    onToggleDynamicThumbnailAccent={
                      handleToggleDynamicThumbnailAccent
                    }
                    onExportBackup={handleExportBackup}
                    onParseBackupJson={handleParseBackupJson}
                    onApplyBackupPayload={handleApplyBackupPayload}
                    backupFeedback={backupFeedback}
                    onDismissBackupFeedback={() => setBackupFeedback(null)}
                    onOpenArtist={(artist) => {
                      setSelectedArtist(artist);
                      setActiveTab('artists');
                    }}
                    onPlayTrack={(t, q) => handleSelectTrack(t, q)}
                    spotifySyncProps={{
                      spotifySession,
                      spotifySyncState,
                      isConnectingSpotify,
                      isSyncingSpotify,
                      isImportingPublicLink: isImportingPublicSpotify,
                      feedback: spotifyFeedback,
                      onDismissFeedback: () => setSpotifyFeedback(null),
                      onConnectSpotify: handleConnectSpotify,
                      onSyncSpotifyNow: handleSyncSpotifyNow,
                      onDisconnectSpotify: handleDisconnectSpotify,
                      onImportPublicSpotifyUrl: handleImportPublicSpotifyUrl,
                    }}
                    onOpenOtherImportModal={() => setIsImportPlaylistOpen(true)}
                  />

                  {/* Media Player Integration, Downloads & Authorized CMS (hidden for ordinary users) */}
                  <AdminAndProfileTab
                    isAuthorizedAdmin={false}
                    theme={theme}
                    activeThemeName={
                      theme === 'nanda-devi-dark' ? 'Obsidian Pulse' : 'White'
                    }
                    onToggleTheme={handleToggleLightDark}
                    allTracks={allTracks}
                    allArtists={allArtists}
                    allAlbums={allAlbums}
                    favoritesCount={favorites.length}
                    followedArtistsCount={followedArtists.length}
                    recentlyPlayedCount={recentlyPlayedTracks.length}
                    offlineCachedCount={offlineEntriesList.length}
                    cachedEntriesList={offlineEntriesList}
                    totalThumbnailBlobBytes={totalThumbnailBlobBytes}
                    autoCacheEnabled={autoCacheEnabled}
                    onToggleAutoCache={() => {
                      const next = !autoCacheEnabled;
                      setAutoCacheEnabled(next);
                      setOfflineCacheAutoToggle(next);
                    }}
                    autoDownloadFavPlaylists={autoDownloadFavPlaylists}
                    onToggleAutoDownloadFavPlaylists={() =>
                      setAutoDownloadFavPlaylists((p) => !p)
                    }
                    onSyncFavoritePlaylistsOffline={
                      handleSyncFavoritePlaylistsOffline
                    }
                    onClearOfflineCache={() => {
                      clearAllOfflineCache();
                      setOfflineCachedMap({});
                      setTotalThumbnailBlobBytes(0);
                    }}
                    isSyncingOfflineBlobs={isSyncingOfflineBlobs}
                    onAddOrUpdateArtist={(artist) => {
                      setCustomArtists((prev) => {
                        const exists = prev.some((a) => a.id === artist.id);
                        return exists
                          ? prev.map((a) => (a.id === artist.id ? artist : a))
                          : [artist, ...prev];
                      });
                    }}
                    onAddTrack={(track) => {
                      const stamped: Track = attachInstantArtwork({
                        ...track,
                        addedAt:
                          typeof track.addedAt === 'number' && track.addedAt > 0
                            ? track.addedAt
                            : Date.now(),
                      });
                      preloadArtwork([getInstantArtwork(stamped)]);
                      setCustomTracks((prev) => [stamped, ...prev]);
                    }}
                    onAddAlbum={(album) => {
                      setCustomAlbums((prev) => [album, ...prev]);
                    }}
                    onOpenLocalMusic={() => {
                      setMediaPlayerFocus({
                        mode: 'music',
                        musicSource: 'local',
                        nonce: Date.now(),
                      });
                      setActiveTab('media-player');
                    }}
                    onOpenLocalVideo={() => {
                      setMediaPlayerFocus({
                        mode: 'video',
                        nonce: Date.now(),
                      });
                      setActiveTab('media-player');
                    }}
                    onOpenDownloads={() => {
                      setMediaPlayerFocus({
                        mode: 'music',
                        musicSource: 'streaming',
                        nonce: Date.now(),
                      });
                      setActiveTab('media-player');
                    }}
                    onOpenSettings={() => setProfileSubTab('settings')}
                    onOpenEqualizer={() => setIsEqualizerOpen(true)}
                    onExportBackup={handleExportBackup}
                    onParseBackupJson={handleParseBackupJson}
                    onApplyBackupPayload={handleApplyBackupPayload}
                    backupFeedback={backupFeedback}
                    onDismissBackupFeedback={() => setBackupFeedback(null)}
                  />

                  {/* 100% Free & Community-First Card */}
                  <section className="kafal-card rounded-3xl p-4 sm:p-5 space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-2xl kafal-sync-pill flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <span className="text-[10.5px] font-bold uppercase tracking-wider text-purple-400">
                          100% Free &amp; Community-First
                        </span>
                        <h3 className="font-display font-extrabold text-sm sm:text-base kafal-text-primary leading-snug">
                          Ad-free listening celebrating regional &amp; world music.
                        </h3>
                        <p className="text-xs kafal-text-secondary leading-relaxed">
                          Downloads support local media imports alongside Creative Commons and artist-approved releases.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setCommunityModal('submit-indie')}
                        className="px-3.5 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Music className="w-3.5 h-3.5" />
                        <span>Submit Your Song</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommunityModal('credits')}
                        className="px-3.5 py-2 rounded-xl kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Credits &amp; Policy</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void wakeLock.toggleWakeLock()}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press ${
                          wakeLock.isWakeLockActive
                            ? 'kafal-sync-pill'
                            : 'kafal-feature-pill'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>
                          Keep Screen Awake: {wakeLock.isWakeLockActive ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </main>

        {/* UNIFIED BOTTOM FLOATING CAPSULE DOCK (Interactive Track Bar + 4-Tab Pill Switcher) */}
        <UnifiedBottomCapsuleDock
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
            if (tab !== 'artists') setSelectedArtist(null);
          }}
          currentTrack={resolvedCurrentTrack}
          isPlaying={isPlaying}
          isNowPlayingOpen={isFullScreenOpen}
          onOpenFullPlayer={() => {
            setHasUserInitiatedPlayback(true);
            setIsFullScreenOpen(true);
          }}
          onPlayPause={handlePlayPause}
          onNextTrack={handleNextTrack}
          onPreviousTrack={handlePrevTrack}
          onDismissPlayer={handleDismissPlayer}
          onSeek={handleSeek}
          onOpenSearch={() => {
            setIsSearchOpen(true);
            window.setTimeout(() => searchInputRef.current?.focus(), 60);
          }}
          isYouTubeFallbackActive={isYouTubeFallbackActive}
          isSearchOpen={isSearchOpen}
          isDark={theme === 'nanda-devi-dark'}
          heroPlayer={
            <HeroThreeStatePlayer
              currentTrack={resolvedCurrentTrack}
              activeQueue={activeQueue}
              allTracks={modeTracks}
              currentIndex={currentIndex}
              isPlaying={isPlaying}
              isFavorite={isCurrentFavorite}
              isShuffle={isShuffle}
              repeatMode={repeatMode}
              volume={volume}
              isMuted={isMuted}
              sleepTimerMode={sleepTimerMode}
              sleepTimeRemainingSec={sleepTimeRemainingSec}
              isSleepFadingOut={isSleepFadingOut}
              playbackRate={playbackRate}
              eqPreset={eqPreset}
              isDark={theme === 'nanda-devi-dark'}
              isExpandedControlled={isFullScreenOpen}
              onExpandedChange={(expanded) => {
                if (expanded) setHasUserInitiatedPlayback(true);
                setIsFullScreenOpen(expanded);
              }}
              onPlayPause={handlePlayPause}
              onSetPlaying={(playing) => {
                if (playing) setHasUserInitiatedPlayback(true);
                setIsPlaying(playing);
              }}
              onNotify={(msg) => showToast(msg)}
              onNextTrack={() => handleNextTrack()}
              onPreviousTrack={handlePrevTrack}
              onSeek={handleSeek}
              onSelectQueueIndex={handleSelectQueueIndex}
              onSelectLibraryTrack={(t, list) =>
                handleSelectTrack(t, list, undefined, 'selected-languages')
              }
              onToggleFavorite={(id) => handleToggleFavorite(id)}
              onToggleShuffle={handleToggleShuffle}
              onCycleRepeatMode={handleCycleRepeatMode}
              onVolumeChange={handleVolumeChange}
              onToggleMute={handleToggleMute}
              onSelectSleepTimer={(mode) => {
                setSleepTimerMode(mode);
                showToast(
                  mode === 'off'
                    ? 'Sleep timer off'
                    : mode === 'end-of-song'
                      ? 'Sleep timer: End of track'
                      : `Sleep timer: ${mode}m`
                );
              }}
              onSelectPlaybackRate={(rate) => {
                setPlaybackRate(rate);
                showToast(`Speed ${rate === 1.25 ? '1.25×' : `${rate.toFixed(1)}×`}`);
              }}
              onSelectEqPreset={(preset) => {
                handleSelectEqPreset(preset);
                showToast(`EQ: ${preset === 'Bass Boost' ? 'Bass' : preset === 'Vocal Clarity' ? 'Vocal' : preset === 'Acoustic' ? 'Studio' : preset}`);
              }}
              onOpenVersionPicker={(pickerTrack) => setVersionPickerTrack(pickerTrack)}
              sourceQualityLabel={
                resolvedSourceLabel
                  ? resolvedSourceLabel.length > 14
                    ? 'Audio · HQ'
                    : resolvedSourceLabel
                  : 'Audio · HQ'
              }
              onReorderQueue={handleReorderQueue}
              onRemoveQueueIndex={handleRemoveQueueIndex}
              onPlayNextTracks={handlePlayNextTracks}
              onAddTracksToQueue={handleAddTracksToQueue}
              onSaveQueueAsAlbum={(tracks) =>
                setLocalAlbumDraft({
                  open: true,
                  tracks,
                  suggestedTitle: 'Saved Queue',
                })
              }
              onAddToAlbum={(tracks) =>
                setLocalAlbumDraft({
                  open: true,
                  tracks,
                })
              }
            />
          }
        />
      </div>

      {/* PERSISTENT RIGHT-DOCK (Desktop) & FULL-SCREEN NOW PLAYING SHEET */}
      <Dossier360Sheet
        hideVisualOverlay={true}
        isDark={theme === 'nanda-devi-dark'}
        track={resolvedCurrentTrack}
        activeQueue={activeQueue}
        currentIndex={currentIndex}
        onSelectQueueIndex={handleSelectQueueIndex}
        onReorderQueue={handleReorderQueue}
        onSaveQueueAsPlaylist={handleSaveQueueAsPlaylist}
        allTracks={modeTracks}
        selectedLanguages={selectedLanguages}
        albums={allAlbums}
        isPlaying={isPlaying}
        isShuffle={isShuffle}
        isSmartShuffle={isSmartShuffle}
        onToggleSmartShuffle={handleToggleSmartShuffle}
        smartShuffleTrackIds={smartShuffleTrackIds}
        isLoop={isLoop}
        repeatMode={repeatMode}
        onCycleRepeatMode={handleCycleRepeatMode}
        isFavorite={isCurrentFavorite}
        shouldMountEngine={hasUserInitiatedPlayback}
        volume={volume}
        crossfadeGain={effectiveCrossfadeGain}
        isMuted={isMuted}
        playbackRate={playbackRate}
        seekRequest={seekRequest}
        playbackMode={playbackMode}
        onPlaybackModeChange={setPlaybackMode}
        isFullScreenOpen={isFullScreenOpen}
        webSources={webSources}
        activeMediaOverride={activeMediaOverride}
        onSetActiveMediaOverride={setActiveMediaOverride}
        onOpenFullScreen={() => setIsFullScreenOpen(true)}
        onCloseFullScreen={() => setIsFullScreenOpen(false)}
        onPlayPause={handlePlayPause}
        onSetPlaying={setIsPlaying}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onToggleShuffle={handleToggleShuffle}
        onToggleLoop={handleCycleRepeatMode}
        onToggleFavorite={(id, e) => handleToggleFavorite(id, e)}
        onSeek={handleSeek}
        onTimeUpdate={handleTimeUpdate}
        onTrackEnded={handleTrackEnded}
        onSelectTrack={(t) => handleSelectTrack(t)}
        onSaveToPermanentLibrary={handleSaveTrackToLibrary}
        selectedRegion="All"
        selectedEra="All"
        activeMix={activeMix}
        onGeneratePahadiMix={handleGeneratePahadiMix}
        onClearPahadiMix={() => setActiveMix(null)}
        requestedTab={requestedDossierTab}
        onResolvedPlayableVideoId={handleResolvedPlayableVideoId}
        isOffline={isOffline}
        cachedTrackEntry={
          resolvedCurrentTrack
            ? offlineCachedMap[resolvedCurrentTrack.id] || null
            : null
        }
        isCurrentTrackCached={Boolean(
          resolvedCurrentTrack && offlineCachedMap[resolvedCurrentTrack.id]
        )}
        onToggleCacheCurrentTrack={() => {
          if (resolvedCurrentTrack) {
            handleToggleCacheTrack(resolvedCurrentTrack);
          }
        }}
        autoCacheEnabled={autoCacheEnabled}
        onToggleAutoCache={() => {
          const next = !autoCacheEnabled;
          setAutoCacheEnabled(next);
          setOfflineCacheAutoToggle(next);
        }}
        artists={allArtists}
        sourceContext={playerSourceContext}
        customPlaylists={customPlaylists}
        sleepTimerMode={sleepTimerMode}
        sleepTimeRemainingSec={sleepTimeRemainingSec}
        audioQuality={audioQuality}
        eqPreset={eqPreset}
        eqBands={eqBands}
        onOpenEqualizer={() => setIsEqualizerOpen(true)}
        onWebAudioEqActiveChange={setIsWebAudioEqActive}
        onStartArtistRadio={(t) => handleStartArtistRadio(t)}
        moreLikeTracks={currentMoreLikeTracks}
        onPlaySimilarTrack={(t, q) =>
          handleSelectTrack(t, q, undefined, 'selected-languages')
        }
        onPlayNext={handlePlayNext}
        onAddToQueue={(t) => handleAddToQueue(t)}
        onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
        onCreatePlaylist={handleCreatePlaylistFromPlayer}
        onDownloadOffline={handlePlayerDownloadOffline}
        onGoToAlbum={handleGoToAlbum}
        onSelectSleepTimer={(mode) => {
          setSleepTimerMode(mode);
          showToast(
            mode === 'off'
              ? 'Sleep timer turned off'
              : mode === 'end-of-song'
                ? 'Sleep timer set for end of song'
                : `Sleep timer set for ${mode} minutes`
          );
        }}
        onSelectPlaybackRate={(rate) => {
          setPlaybackRate(rate);
          showToast(`Playback speed set to ${rate === 1 ? '1.0x' : `${rate}x`}`);
        }}
        onSelectAudioQuality={(quality) => {
          handleChangeStreamQuality(audioBitrateToStreamQuality(quality));
        }}
        onSelectEqPreset={handleSelectEqPreset}
        backgroundPlayEnabled={backgroundPlayEnabled}
        onToggleBackgroundPlay={handleToggleBackgroundPlay}
        onShareTrack={handleSharePlayerTrack}
        onStreamToast={showToast}
        playbackTrigger={playbackTrigger}
        onAutoSkipNext={() => handleNextTrack('auto-skip')}
        onPlayerError={handlePlayerError}
        onPlayMusicVideo={(videoTrack) => {
          setIsPlaying(false);
          setModalMusicVideoTrack(videoTrack);
        }}
        forceYouTubeFallback={forceYouTubeFallback}
        isYouTubeFallbackActive={isYouTubeFallbackActive}
        onYouTubeFallbackStateChange={(active) => {
          setIsYouTubeFallbackActive(active);
          setPlaybackMode(active ? 'youtube-fallback' : 'direct-audio');
        }}
        resolvedSourceLabel={resolvedSourceLabel}
        onResolvedAudioSourceChange={handleResolvedAudioSourceChange}
        manualVersionOverride={manualVersionOverride}
        onOpenVersionPicker={(pickerTrack) => setVersionPickerTrack(pickerTrack)}
        onSelectArtist={(artistId) => {
          if (!resolvedCurrentTrack) return;
          const parsedTrack = parseTrackEntities(resolvedCurrentTrack);
          const found =
            resolvedAllArtistsPool.find((a) => a.id === artistId) ||
            resolvedAllArtistsPool.find(
              (a) =>
                a.name.trim().toLowerCase() ===
                parsedTrack.primaryArtist.trim().toLowerCase()
            );
          if (found) {
            setSelectedArtist(found);
            setActiveTab('artists');
            setIsFullScreenOpen(false);
          } else {
            const cleanArtist = parsedTrack.primaryArtist || 'Artist';
            const langLabel = getTrackLanguageLabel(resolvedCurrentTrack);
            const fallbackProfile: ArtistProfile = {
              id:
                artistId ||
                `artist-${cleanArtist.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
              name: cleanArtist,
              devanagariName: cleanArtist,
              region: resolvedCurrentTrack.region,
              language: resolvedCurrentTrack.language,
              languageId: resolvedCurrentTrack.languageId,
              languageGroup: resolvedCurrentTrack.languageGroup,
              languageLabel: langLabel,
              roleTitle:
                langLabel && langLabel !== 'Independent'
                  ? `${langLabel} Artist`
                  : 'Recording Artist',
              bio: cleanGenuineText(resolvedCurrentTrack.culturalNote),
              photoVideoId: '',
              monogram:
                cleanArtist
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase() || 'KF',
              searchKeywords: [cleanArtist],
            };
            setCustomArtists((prev) =>
              prev.some((a) => a.id === fallbackProfile.id)
                ? prev
                : [fallbackProfile, ...prev]
            );
            setSelectedArtist(fallbackProfile);
            setActiveTab('artists');
            setIsFullScreenOpen(false);
          }
        }}
      />

      {/* FULL-SCREEN SWISS AUDIO RACK SEARCH VIEW */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--bg-canvas)] overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Search"
        >
          <div className="w-full max-w-4xl mx-auto min-h-full px-4 sm:px-6 pt-4 pb-28 space-y-4">
            <div className="sticky top-0 z-10 bg-[var(--bg-canvas)] pb-3 pt-1 flex items-center justify-between border-b border-[var(--border-hairline)]">
              <div className="min-w-0">
                <h3 className="font-display font-extrabold text-[22px] leading-none tracking-[-0.025em] text-[var(--text-primary)]">
                  Search
                </h3>
                <p className="font-mono text-[10.5px] text-[var(--text-secondary)] mt-1">
                  Tracks · Playlists · Artists
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
                className="w-9 h-9 rounded-[6px] flex items-center justify-center bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--accent)]/50 cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SpotlightSearch
              searchQuery={searchQuery}
              onSearchChange={handleSearchChange}
              localMatches={localSearchMatches}
              selectedLanguages={selectedLanguages}
              onPlayLiveMatch={(item) => {
                const track = buildTrackFromLiveMatch(item);
                handleSelectTrack(track);
                setIsSearchOpen(false);
              }}
              onSaveLiveMatch={(item) => {
                const track = buildTrackFromLiveMatch(item);
                handleSaveTrackToLibrary(track);
              }}
              onPlayGlobalFreeMatch={(item) => {
                const track = buildTrackFromGlobalFreeMatch(item);
                handlePlayCopyrightFreeTrack(track, [
                  track,
                  ...copyrightFreeTracks,
                ]);
                setIsSearchOpen(false);
              }}
              onSaveGlobalFreeMatch={(item) => {
                const track = buildTrackFromGlobalFreeMatch(item);
                handleSaveTrackToLibrary(track);
              }}
              savedVideoIds={savedVideoIds}
              savedAudioUrls={savedAudioUrls}
              isDiscoveringInternet={isDiscoveringInternet}
              onDiscoverInternetSong={handleDiscoverInternetSong}
              internetDiscoveredTrack={internetDiscoveredTrack}
              onSaveDiscoveredToLibrary={handleSaveTrackToLibrary}
              inputRef={searchInputRef}
            />

            {/* Quick Search Filter Chips: All | Songs | Artists | Albums */}
            <div
              role="tablist"
              aria-label="Filter search results"
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5"
            >
              {(
                [
                  {
                    id: 'all',
                    label: 'All',
                    count:
                      searchQuery.trim().length > 0
                        ? localSearchMatches.length +
                          searchMatchingArtists.length +
                          searchMatchingAlbums.length
                        : null,
                  },
                  {
                    id: 'songs',
                    label: 'Songs',
                    count: searchQuery.trim().length > 0 ? localSearchMatches.length : null,
                  },
                  {
                    id: 'artists',
                    label: 'Artists',
                    count: searchQuery.trim().length > 0 ? searchMatchingArtists.length : null,
                  },
                  {
                    id: 'albums',
                    label: 'Albums',
                    count: searchQuery.trim().length > 0 ? searchMatchingAlbums.length : null,
                  },
                ] as const
              ).map((tab) => {
                const isSelected = searchFilterTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setSearchFilterTab(tab.id)}
                    className={`h-8 px-3.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                      isSelected
                        ? 'bg-[var(--accent)] text-[#080A09] border border-[var(--accent)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/40'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count !== null && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isSelected ? 'text-[#080A09]/75' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Scoped empty-filter hint when query has matches in another category */}
            {searchQuery.trim().length > 0 &&
              searchFilterTab !== 'all' &&
              ((searchFilterTab === 'songs' && localSearchMatches.length === 0) ||
                (searchFilterTab === 'artists' && searchMatchingArtists.length === 0) ||
                (searchFilterTab === 'albums' && searchMatchingAlbums.length === 0)) &&
              (localSearchMatches.length > 0 ||
                searchMatchingArtists.length > 0 ||
                searchMatchingAlbums.length > 0) && (
                <div className="px-4 py-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-between gap-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    No {searchFilterTab} matched &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchFilterTab('all')}
                    className="h-7 px-3 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/50 cursor-pointer shrink-0"
                  >
                    Show All
                  </button>
                </div>
              )}

            {/* Vibrant Genre & Style Browse Cards (Strict Exact Matching, Shown When Query Is Empty) */}
            {searchQuery.trim().length === 0 &&
              (searchFilterTab === 'all' || searchFilterTab === 'songs') && (
              <SearchGenreBrowseGrid
                tracks={modeTracks}
                currentTrack={resolvedCurrentTrack}
                isPlaying={isPlaying}
                onPlayTrack={(track, queue) => {
                  setIsShuffle(false);
                  if (isCopyrightFreeTrack(track)) {
                    handlePlayCopyrightFreeTrack(track, queue);
                  } else {
                    handleSelectTrack(track, queue);
                  }
                }}
                onPlayPause={handlePlayPause}
                onShuffleTracks={(list) => {
                  if (list.length === 0) return;
                  const shuffled = [...list];
                  for (let i = shuffled.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
                  }
                  setIsShuffle(true);
                  const first = shuffled[0];
                  if (isCopyrightFreeTrack(first)) {
                    handlePlayCopyrightFreeTrack(first, shuffled);
                  } else {
                    handleSelectTrack(first, shuffled);
                  }
                }}
                onSelectTrackClose={() => setIsSearchOpen(false)}
              />
            )}

            {/* Empty-query prompt when Artists or Albums chip is active */}
            {searchQuery.trim().length === 0 &&
              (searchFilterTab === 'artists' || searchFilterTab === 'albums') && (
                <div className="px-4 py-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-center space-y-1">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Search {searchFilterTab === 'artists' ? 'Artists' : 'Albums'}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Start typing above to filter {searchFilterTab} instantly.
                  </p>
                </div>
              )}

            {/* Search-to-Playlist Intelligence: Instant Generated Playlists */}
            {searchQuery.trim().length >= 2 &&
              (searchFilterTab === 'all' || searchFilterTab === 'albums') &&
              searchGeneratedPlaylists.length > 0 && (
              <SearchGeneratedPlaylistsStrip
                playlists={searchGeneratedPlaylists}
                activeMixId={activeAutoMixId}
                isPlaying={isPlaying}
                onPlayPlaylist={(pl) => {
                  handlePlayAutoMix(pl);
                  setIsSearchOpen(false);
                }}
              />
            )}

            {/* Dedicated Albums Row inside Search Overlay */}
            {searchQuery.trim().length > 0 &&
              (searchFilterTab === 'all' || searchFilterTab === 'albums') &&
              searchMatchingAlbums.length > 0 && (
                <div className="space-y-2 pt-2 border-t kafal-hairline">
                  <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
                    Albums &amp; EPs ({searchMatchingAlbums.length})
                  </p>
                  <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {searchMatchingAlbums.map((alb) => (
                      <button
                        key={alb.id}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          setActiveDetailAlbum(alb);
                        }}
                        className="w-36 shrink-0 rounded-2xl p-2 kafal-card border border-[var(--border-ink)] hover:border-[var(--accent-primary)]/50 text-left cursor-pointer transition-all"
                      >
                        <div className="aspect-square w-full rounded-xl overflow-hidden border border-[var(--border-ink)]/50 bg-[var(--bg-elevated)] mb-1.5">
                          <SafeCoverImage
                            src={alb.coverUrl}
                            videoId={alb.coverYoutubeId}
                            alt={alb.title}
                            title={alb.title}
                            artist={alb.artist}
                            className="w-full h-full"
                            imgClassName="w-full h-full object-cover"
                          />
                        </div>
                        <p className="font-display font-bold text-xs kafal-text-primary truncate">
                          {alb.title}
                        </p>
                        <p className="text-[11px] kafal-text-secondary truncate">
                          {alb.artist}
                        </p>
                        <p className="text-[10px] font-semibold kafal-text-muted truncate mt-0.5">
                          {alb.albumType} · {alb.tracks.length}{' '}
                          {alb.tracks.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Dedicated Artists Row inside Search Overlay */}
            {searchQuery.trim().length > 0 &&
              (searchFilterTab === 'all' || searchFilterTab === 'artists') &&
              searchMatchingArtists.length > 0 && (
                <div className="space-y-2 pt-2 border-t kafal-hairline">
                  <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
                    Artists ({searchMatchingArtists.length})
                  </p>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {searchMatchingArtists.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          setSelectedArtist(art);
                          setActiveTab('artists');
                        }}
                        className="px-3 py-2 rounded-2xl kafal-card border border-[var(--border-ink)] hover:border-[var(--accent-primary)]/50 flex items-center gap-2 shrink-0 cursor-pointer"
                      >
                        <ArtistPortraitAvatar
                          artist={art}
                          name={art.name}
                          sizeClass="w-8 h-8"
                          roundedClass="rounded-full"
                          textClass="text-xs"
                        />
                        <span className="text-xs font-bold kafal-text-primary whitespace-nowrap">
                          {art.name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Instant Local Song Matches inside Search Overlay */}
            {searchQuery.trim().length > 0 &&
              (searchFilterTab === 'all' || searchFilterTab === 'songs') &&
              localSearchMatches.length > 0 && (
                <div className="space-y-2 pt-2 border-t kafal-hairline">
                  <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
                    Songs in Kafal FM Catalog ({localSearchMatches.length})
                  </p>
                  <div
                    key={`search-rows-${searchQuery.trim().toLowerCase()}`}
                    className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto"
                  >
                    {localSearchMatches.slice(0, 8).map(({ track }, idx) => (
                      <EditorialTrackRow
                        key={track.id}
                        index={idx}
                        track={track}
                        isCurrent={resolvedCurrentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isFavorite={favorites.includes(track.id)}
                        isCached={cachedTrackIds.has(track.id)}
                        onPlay={() => {
                          if (isCopyrightFreeTrack(track)) {
                            handlePlayCopyrightFreeTrack(
                              track,
                              copyrightFreeTracks
                            );
                          } else {
                            handleSelectTrack(track);
                          }
                          setIsSearchOpen(false);
                        }}
                        onToggleFavorite={(e) =>
                          handleToggleFavorite(track.id, e)
                        }
                        onToggleCache={(e) => handleToggleCacheTrack(track, e)}
                        onPlayNext={(e) => {
                          e.stopPropagation();
                          handlePlayNext(track);
                        }}
                        onAddToQueue={(e) => handleAddToQueue(track, e)}
                        onStartArtistRadio={(e) =>
                          handleStartArtistRadio(track, e)
                        }
                        hasPlaybackIssue={
                          playbackIssuesTick >= 0 &&
                          Boolean(getPlaybackIssue(track.id))
                        }
                        onTryYouTube={(e) => {
                          e.stopPropagation();
                          setIsSearchOpen(false);
                          handleTryYouTubeFallback(track);
                        }}
                        onPickVersion={(e) => {
                          e.stopPropagation();
                          setIsSearchOpen(false);
                          setVersionPickerTrack(track);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
          </div>
        </div>
      )}

      {/* LOCAL-FIRST CREATE / ADD TO ALBUM SHEET */}
      <CreateLocalAlbumSheet
        open={localAlbumDraft.open}
        initialTracks={localAlbumDraft.tracks}
        suggestedTitle={localAlbumDraft.suggestedTitle}
        defaultLanguage={exploreScopedLanguages[0] || 'All'}
        existingAlbums={localAlbums}
        onClose={() => setLocalAlbumDraft((prev) => ({ ...prev, open: false }))}
        onCreateAlbum={(payload) => void handleCreateLocalAlbum(payload)}
        onAddToExistingAlbum={(albumId, tracks) =>
          void handleAddTracksToLocalAlbum(albumId, tracks)
        }
      />

      {/* LOCAL-FIRST ALBUM DETAIL OVERLAY (Sticky Play/Shuffle + Batch Mode) */}
      <LocalAlbumDetailOverlay
        album={activeLocalAlbumView?.album || null}
        tracks={activeLocalAlbumView?.tracks || []}
        allCandidateTracks={allTracks}
        currentTrackId={resolvedCurrentTrack?.id || null}
        isPlaying={isPlaying}
        onClose={() => setActiveLocalAlbumView(null)}
        onPlayAlbum={(startIdx, list, shuffle) => {
          const queueToPlay = shuffle
            ? [...list].sort(() => Math.random() - 0.5)
            : list;
          const target = queueToPlay[shuffle ? 0 : startIdx] || queueToPlay[0];
          if (target) {
            handleSelectTrack(target, queueToPlay, undefined, 'selected-languages');
          }
        }}
        onPlayNext={handlePlayNextTracks}
        onAddToQueue={handleAddTracksToQueue}
        onAddToAlbum={(tracks) => setLocalAlbumDraft({ open: true, tracks })}
        onAddTracksDirect={(albumId, tracks) =>
          void handleAddTracksToLocalAlbum(albumId, tracks)
        }
        onRemoveTracksFromAlbum={(albumId, keys) =>
          void handleRemoveTracksFromLocalAlbum(albumId, keys)
        }
        onRenameAlbum={(albumId, nextTitle) =>
          void handleRenameLocalAlbum(albumId, nextTitle)
        }
        onReorderTrack={(albumId, fromIdx, toIdx) =>
          void handleReorderLocalAlbumTrack(albumId, fromIdx, toIdx)
        }
        onDeleteAlbum={(albumId) => void handleDeleteLocalAlbum(albumId)}
      />

      {/* INTERACTIVE ALBUM DETAIL MODAL */}
      <AlbumDetailModal
        album={activeDetailAlbum}
        allScopedAlbums={allScopedAlbums}
        allCatalogTracks={allTracks}
        currentTrack={resolvedCurrentTrack}
        isPlaying={isPlaying}
        isSaved={Boolean(
          activeDetailAlbum &&
            (activeDetailAlbum.isCustomAlbum ||
              savedAlbumIds.includes(activeDetailAlbum.id))
        )}
        favorites={favorites}
        onClose={() => setActiveDetailAlbum(null)}
        onSelectAlbum={(nextAlbum) => setActiveDetailAlbum(nextAlbum)}
        onPlayAlbum={(album, startIndex = 0) =>
          handlePlayCatalogAlbum(album, startIndex)
        }
        onShuffleAlbum={handleShuffleCatalogAlbum}
        onTogglePlayPause={handlePlayPause}
        onToggleSaveAlbum={handleToggleSaveAlbum}
        onDeleteCustomAlbum={handleDeleteCustomAlbum}
        onRenameCustomAlbum={handleRenameCustomAlbum}
        onRemoveTrackFromCustomAlbum={handleRemoveTrackFromCustomAlbum}
        onReorderCustomAlbumTrack={handleReorderCustomAlbumTrack}
        onSelectArtistByName={(artistName, artistId) => {
          const found = resolvedAllArtistsPool.find(
            (a) =>
              (artistId && a.id === artistId) ||
              a.name.toLowerCase() === artistName.toLowerCase() ||
              a.name.toLowerCase().includes(artistName.toLowerCase())
          );
          setIsFullScreenOpen(false);
          if (found) {
            setSelectedArtist(found);
            setActiveTab('artists');
          } else {
            setActiveTab('artists');
            setArtistQuery(artistName);
          }
        }}
        onToggleFavorite={handleToggleFavorite}
        onPlayNext={(track) => handlePlayNext(track)}
        selectedLanguages={exploreScopedLanguages}
        tasteDna={tasteDna}
        onAddTrackToCustomAlbum={handleAddTrackToCustomAlbum}
        onPlaySingleTrack={(track, queue) =>
          handleSelectTrack(track, queue, undefined, 'selected-languages')
        }
      />

      {/* CREATE CUSTOM ALBUM MODAL (Vault -> Saved Albums) */}
      <CreateCustomAlbumModal
        isOpen={isCreateAlbumOpen}
        availableTracks={
          exploreScopedTracks.length > 0 ? exploreScopedTracks : allTracks
        }
        likedTrackIds={favorites}
        defaultLanguage={
          exploreScopedLanguages[0]
            ? getLanguageEntry(exploreScopedLanguages[0], customLanguages)
                ?.shortLabel || 'Punjabi'
            : 'Punjabi'
        }
        onClose={() => setIsCreateAlbumOpen(false)}
        onCreateAlbum={handleCreateCustomAlbum}
      />

      {/* IMPORT SPOTIFY & OTHER APP PLAYLISTS / RECOMMENDATIONS MODAL */}
      <ImportPlaylistModal
        isOpen={isImportPlaylistOpen}
        onClose={() => setIsImportPlaylistOpen(false)}
        allTracks={allTracks}
        selectedLanguages={exploreScopedLanguages}
        tasteDna={tasteDna}
        onImportBatch={handleImportPlaylistBatch}
        onImportComplete={handleImportExternalPlaylist}
      />

      {/* IMPORTED SPOTIFY PLAYLIST DETAIL VIEW / SHEET */}
      <ImportedPlaylistDetailSheet
        playlist={activeImportedPlaylist}
        currentTrackId={resolvedCurrentTrack?.id || null}
        isPlaying={isPlaying}
        isRefreshing={
          Boolean(
            activeImportedPlaylist &&
              refreshingImportedPlaylistId === activeImportedPlaylist.id
          )
        }
        onClose={() => setActiveImportedPlaylist(null)}
        onPlayTrack={handlePlayImportedPlaylistTrack}
        onShufflePlaylist={handleShuffleImportedPlaylist}
        onTogglePlayPause={handlePlayPause}
        onRefreshPlaylist={handleRefreshImportedPlaylist}
        onDeletePlaylist={handleDeleteImportedPlaylist}
        onTryYouTubeTrack={(track, queue) => {
          setActiveImportedPlaylist(null);
          handleTryYouTubeFallback(track, queue);
        }}
      />

      {/* ADD SONG MODAL */}
      <AddSongModal
        isOpen={isAddSongOpen}
        onClose={() => setIsAddSongOpen(false)}
        onAddTrack={(track) => {
          const stamped: Track = attachInstantArtwork({
            ...track,
            addedAt:
              typeof track.addedAt === 'number' && track.addedAt > 0
                ? track.addedAt
                : Date.now(),
          });
          preloadArtwork([getInstantArtwork(stamped)]);
          setCustomTracks((prev) => [stamped, ...prev]);
          handleSelectTrack(stamped);
          showToast(`Added "${stamped.title}" to catalog`);
        }}
      />

      {/* COMMUNITY MODALS (Submit Indie Song & Credits/Copyright Policy) */}
      {communityModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setCommunityModal(null)}
        >
          <div
            className="w-full max-w-lg kafal-card rounded-3xl p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-base kafal-text-primary">
                {communityModal === 'submit-indie'
                  ? 'Submit Your Song (Indie Artists)'
                  : 'Credits & Copyright Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setCommunityModal(null)}
                className="p-1.5 rounded-xl kafal-elevated kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {communityModal === 'submit-indie' ? (
              <form onSubmit={handleSubmitIndieSong} className="space-y-3">
                <p className="text-xs kafal-text-secondary leading-relaxed">
                  Are you a Garhwali, Kumaoni, Jaunsari, or indie musician? Add your official YouTube link or direct open-licensed audio URL below — 100% free with full artist credit and channel link.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={indieForm.artistName}
                    onChange={(e) =>
                      setIndieForm((p) => ({
                        ...p,
                        artistName: e.target.value,
                      }))
                    }
                    placeholder="Artist / Band Name *"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={indieForm.songTitle}
                    onChange={(e) =>
                      setIndieForm((p) => ({
                        ...p,
                        songTitle: e.target.value,
                      }))
                    }
                    placeholder="Song Title *"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={indieForm.dialect}
                    onChange={(e) =>
                      setIndieForm((p) => ({
                        ...p,
                        dialect: e.target.value as RegionType,
                      }))
                    }
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated text-xs kafal-text-primary"
                  >
                    <option value="Garhwali">Garhwali</option>
                    <option value="Kumaoni">Kumaoni</option>
                    <option value="Jaunsari">Jaunsari</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={indieForm.youtubeOrAudioLink}
                    onChange={(e) =>
                      setIndieForm((p) => ({
                        ...p,
                        youtubeOrAudioLink: e.target.value,
                      }))
                    }
                    placeholder="Official YouTube URL or .mp3/.wav URL *"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
                  >
                    Publish to Local Catalog
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs kafal-text-secondary leading-relaxed">
                <p>
                  <strong className="kafal-text-primary">
                    100% Non-Commercial &amp; Artist-First:
                  </strong>{' '}
                  Kafal FM displays zero ads, zero paywalls, and zero subscriptions.
                </p>
                <p>
                  <strong className="kafal-text-primary">
                    YouTube Terms of Service Compliance:
                  </strong>{' '}
                  YouTube-embedded music videos stream directly through YouTube&apos;s official player with clickable links to each artist&apos;s official channel. Downloading YouTube streams is disabled.
                </p>
                <p>
                  <strong className="kafal-text-primary">
                    Media Player Downloads Eligibility:
                  </strong>{' '}
                  Offline saving is only enabled for Creative Commons (CC0 / CC-BY / CC-BY-NC) and directly artist-approved independent recordings.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INLINE QUICK LANGUAGE EDITOR MODAL (from Explore top bar "+ Edit" — stays in Explore) */}
      {isQuickLanguageEditorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-lang-editor-title"
          className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in-up"
          onClick={() => setIsQuickLanguageEditorOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88dvh] kafal-canvas sm:rounded-3xl rounded-t-3xl border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 pt-4 pb-3 border-b kafal-hairline flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-widest kafal-accent-text">
                  Strict Language Lock
                </p>
                <h2
                  id="quick-lang-editor-title"
                  className="font-display text-lg font-extrabold kafal-text-primary truncate"
                >
                  Edit Active Languages
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickLanguageEditorOpen(false)}
                aria-label="Close language editor"
                className="w-10 h-10 rounded-full flex items-center justify-center kafal-text-secondary hover:bg-[var(--bg-elevated)] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto flex-1">
              <LanguageMultiSelectPicker
                selectedLanguages={draftQuickLanguages}
                customLanguages={customLanguages}
                onChangeSelected={setDraftQuickLanguages}
                showBulkActions={true}
                minSelected={1}
                onAddCustomLanguage={(name) => {
                  const created = addCustomLanguage(name, { autoSelect: false });
                  if (created) {
                    setDraftQuickLanguages((prev) =>
                      prev.includes(created.id) ? prev : [...prev, created.id]
                    );
                  }
                  return created;
                }}
                onRemoveCustomLanguage={(langId) => {
                  removeCustomLanguage(langId);
                  setDraftQuickLanguages((prev) =>
                    prev.filter((id) => id !== langId)
                  );
                }}
                listMaxHeightClass="max-h-[42dvh]"
                emptySelectionHint="Pick at least 1 language to lock your Explore feed and queue."
              />
            </div>

            <div className="px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] border-t kafal-hairline bg-[var(--bg-surface)] flex items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                disabled={draftQuickLanguages.length === 0}
                onClick={() => {
                  if (draftQuickLanguages.length === 0) return;
                  handleUpdateSelectedLanguages(draftQuickLanguages);
                  setIsQuickLanguageEditorOpen(false);
                  setIsArtistPickerOpen(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)] text-xs font-bold kafal-text-primary cursor-pointer kafal-press disabled:opacity-45"
              >
                Pick Artists
              </button>
              <button
                type="button"
                disabled={draftQuickLanguages.length === 0}
                onClick={() => {
                  if (draftQuickLanguages.length === 0) return;
                  const saved = handleUpdateSelectedLanguages(draftQuickLanguages);
                  setIsQuickLanguageEditorOpen(false);
                  showToast(
                    `Active languages: ${formatActiveLanguagesSummary(
                      saved,
                      customLanguages
                    )}`
                  );
                }}
                className="min-h-[44px] flex-1 sm:flex-initial px-5 py-2 rounded-full kafal-btn-primary text-xs font-extrabold shadow-sm cursor-pointer kafal-press disabled:opacity-45"
              >
                Apply Languages ({draftQuickLanguages.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREFERRED ARTISTS PICKER MODAL (from Settings -> Preferred Artists or Language update) */}
      {isArtistPickerOpen && (
        <ArtistSelectionScreen
          variant="modal"
          selectedLanguages={selectedLanguages}
          customLanguages={customLanguages}
          allArtists={allArtists}
          initialSelectedArtists={selectedArtists}
          onClose={() => setIsArtistPickerOpen(false)}
          onConfirm={(pickedArtists, addedCustomArtists = []) => {
            if (addedCustomArtists.length > 0) {
              setCustomArtists((prev) =>
                mergeUniqueArtists(prev, addedCustomArtists)
              );
            }
            setSelectedArtists(pickedArtists);
            if (pickedArtists.length > 0) {
              setFollowedArtists((prev) =>
                Array.from(new Set([...pickedArtists, ...prev]))
              );
            }
            setIsArtistPickerOpen(false);
            setActiveTab('explore');
            setExploreSubPanel('none');
            showToast(
              `Saved ${pickedArtists.length} preferred ${
                pickedArtists.length === 1 ? 'artist' : 'artists'
              }`
            );
          }}
        />
      )}

      {/* 5-BAND EQUALIZER & AUDIO FX MODAL */}
      <EqualizerModal
        isOpen={isEqualizerOpen}
        isDark={theme === 'nanda-devi-dark'}
        eqPreset={eqPreset}
        eqBands={eqBands}
        isWebAudioEqActive={isWebAudioEqActive}
        isYouTubeFallbackActive={isYouTubeFallbackActive}
        currentTrackTitle={resolvedCurrentTrack?.title}
        onSelectPreset={handleSelectEqPreset}
        onChangeBand={handleChangeEqBand}
        onResetFlat={handleResetEqFlat}
        onClose={() => setIsEqualizerOpen(false)}
      />

      {/* EMBEDDED MUSIC VIDEO FALLBACK MODAL (for audio-unavailable songs) */}
      {modalMusicVideoTrack && (
        <MusicVideoPlayerModal
          track={modalMusicVideoTrack}
          queue={
            activeQueue.filter((t) => Boolean(t.youtubeId)).length > 0
              ? activeQueue.filter((t) => Boolean(t.youtubeId))
              : [modalMusicVideoTrack]
          }
          onSelectTrack={(nextVidTrack) => setModalMusicVideoTrack(nextVidTrack)}
          onClose={() => setModalMusicVideoTrack(null)}
          onPauseBackgroundMusic={() => setIsPlaying(false)}
        />
      )}

      {/* WRONG SONG? PICK VERSION SHEET */}
      <VersionPickerSheet
        track={versionPickerTrack}
        preferredQuality={audioQuality}
        currentSourceLabel={
          versionPickerTrack?.id === resolvedCurrentTrack?.id
            ? resolvedSourceLabel
            : null
        }
        onClose={() => setVersionPickerTrack(null)}
        onSelectCandidate={(pickedTrack: Track, candidate: UnifiedVersionCandidate) => {
          setVersionPickerTrack(null);
          clearFailedStreamUrls(pickedTrack.id);
          if (resolvedCurrentTrack?.id !== pickedTrack.id) {
            handleSelectTrack(pickedTrack);
          } else {
            setIsPlaying(true);
          }
          if (candidate.kind === 'audio' && candidate.audioResult) {
            const locked = lockManualAudioCandidate(pickedTrack, candidate.audioResult);
            setManualVersionOverride({
              trackId: pickedTrack.id,
              kind: 'audio',
              audio: locked,
              nonce: Date.now(),
            });
            showToast(
              `Locked ${candidate.sourceLabel} version for "${pickedTrack.title}"`
            );
            return;
          }
          if (candidate.kind === 'youtube' && candidate.youtubeResult) {
            const locked = lockManualYouTubeCandidate(
              pickedTrack,
              candidate.youtubeResult
            );
            setManualVersionOverride({
              trackId: pickedTrack.id,
              kind: 'youtube',
              youtube: locked,
              nonce: Date.now(),
            });
            showToast(`Locked YouTube version for "${pickedTrack.title}"`);
          }
        }}
      />

      {/* SUBTLE TOAST NOTIFICATION */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[90] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold shadow-lg animate-fade-in-up whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
