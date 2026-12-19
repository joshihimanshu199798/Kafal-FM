import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from './utils/shelfMotion';
import {
  Check,
  Compass,
  Flame,
  Disc3,
  Download,
  ExternalLink,
  Globe2,
  Headphones,
  Heart,
  History,
  Home,
  ListMusic,
  Mail,
  MapPin,
  Mic,
  Moon,
  Mountain,
  Music,
  Palette,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  AlertCircle,
  Settings,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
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
  EraType,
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
  PODCASTS_AND_SHOWS,
  PodcastEpisode,
} from './data/cultureAndMediaData';
import {
  CustomLanguageEntry,
  LanguageId,
  MULTI_LANGUAGE_ARTISTS,
  MULTI_LANGUAGE_ARTIST_META,
  MULTI_LANGUAGE_PODCASTS,
  MULTI_LANGUAGE_TRACKS,
  OTHER_LANGUAGE_PLAYLISTS,
  artistMatchesSelectedLanguages,
  filterTracksBySelectedLanguagesStrict,
  formatActiveLanguagesSummary,
  formatCompactActiveLanguagesPill,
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
  AudioSourceFilterMode,
  StreamQualityMode,
  ThemePreference,
  audioBitrateToStreamQuality,
  clearCachedMetadataStorage,
  readAudioSourceFilter,
  readCrossfadeEnabled,
  readRegionAccentTint,
  readStreamQuality,
  readThemePreference,
  resetAllPreferencesStorage,
  saveAudioSourceFilter,
  saveCrossfadeEnabled,
  saveRegionAccentTint,
  saveStreamQuality,
  saveThemePreference,
  streamQualityToAudioBitrate,
} from './utils/settingsStorage';
import {
  cleanGenuineText,
  hasCleanTrackIdentity,
  isLikelyLabelOrChannel,
  parseTrackEntities,
  sanitizeTrackMetadata,
} from './utils/trackMetadataParser';
import {
  resetPlaybackProgress,
  updatePlaybackProgress,
} from './utils/playbackProgressStore';
import {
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
import {
  SavedCustomPlaylist,
  VaultScreen,
  VaultSubTab,
} from './components/VaultScreen';
import {
  ParsedBackupResult,
  ProfileHubSection,
} from './components/ProfileHubSection';
import { WelcomeOnboardingScreen } from './components/WelcomeOnboardingScreen';
import { ArtistSelectionScreen } from './components/ArtistSelectionScreen';
import { LanguageMultiSelectPicker } from './components/LanguageMultiSelectPicker';
import { SpotlightCarousel } from './components/SpotlightCarousel';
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
import { SpotlightSearch } from './components/SpotlightSearch';
import { AddSongModal } from './components/AddSongModal';
import { AiMoodPlaylistGenerator } from './components/AiMoodPlaylistGenerator';
import { AlbumView } from './components/AlbumView';
import { SonicAtlasMap } from './components/SonicAtlasMap';
import { LandingPage } from './components/LandingPage';
import { FetchSongsByArtistGenre } from './components/FetchSongsByArtistGenre';
import { TrackArtwork } from './components/TrackArtwork';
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
import { computeRecommendedAlbums } from './utils/albumRecommendations';
import { RecommendedAlbumsShelf } from './components/RecommendedAlbumsShelf';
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
  readRecentExploreImpressions,
  recordExploreSurfacedTracks,
  recordExploreTrackPlayed,
  recordExploreTrackSkipped,
} from './utils/exploreImpressions';
import {
  AutoMixCard,
  generateAutoMixShelves,
  hasTrackCoverCollision,
  markTrackCoverUsed,
} from './utils/autoMixGenerator';
import { EditorialMixShelves } from './components/EditorialMixShelves';
import { QuickPickItem, QuickPicksGrid } from './components/QuickPicksGrid';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useWakeLock } from './hooks/useWakeLock';
import { useAndroidBackNavigation } from './hooks/useAndroidBackNavigation';

type MainTab = 'explore' | 'artists' | 'vault' | 'profile';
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
    name: 'Alpine Snow & Teal',
    subtitle: 'Crisp snow · Himalayan Teal & Saffron',
    defaultMode: 'nanda-devi-light',
    swatches: ['#F3F7FA', '#0F4C5C', '#E36414'],
    metaColorLight: '#F3F7FA',
    metaColorDark: '#0D1318',
  },
  {
    id: 'slate-saffron',
    name: 'Midnight Ridge & Saffron',
    subtitle: 'Midnight slate · Glacial Teal & Saffron',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#0D1318', '#2EC4B6', '#FF7B29'],
    metaColorLight: '#F3F7FA',
    metaColorDark: '#0D1318',
  },
  {
    id: 'glacier-copper',
    name: 'Nanda Devi Glacier',
    subtitle: 'Alpine Snow & Midnight Ridge · Glacier & Copper',
    defaultMode: 'nanda-devi-light',
    swatches: ['#F3F7FA', '#0284C7', '#C2592B'],
    metaColorLight: '#F3F7FA',
    metaColorDark: '#0D1318',
  },
  {
    id: 'botanical-sage',
    name: 'Botanical Sage & Clay',
    subtitle: 'Organic mist · Deodar Pine & Clay',
    defaultMode: 'nanda-devi-light',
    swatches: ['#F6F8F5', '#2D5A43', '#C85A32'],
    metaColorLight: '#F6F8F5',
    metaColorDark: '#111612',
  },
];
type ExploreSubPanel =
  | 'none'
  | 'showcase'
  | 'albums'
  | 'podcasts'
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
const AUDIO_QUALITY_KEY = 'kafal_fm_audio_quality_v1';
const EQ_PRESET_KEY = 'kafal_fm_eq_preset_v1';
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
    durationSeconds: item.durationSeconds || 240,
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

  return normalizeTrackLanguageMetadata(rawTrack);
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

  return normalizeTrackLanguageMetadata({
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
    thumbnailUrl: item.thumbnail,
    license: 'CC-BY',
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
  });
}

export function App() {
  const prefersReducedMotion = useReducedMotion();
  const exploreShelfCardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );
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
    if (themePreference === 'dark') return 'nanda-devi-dark';
    if (themePreference === 'light') return 'nanda-devi-light';
    return systemPrefersDark ? 'nanda-devi-dark' : 'nanda-devi-light';
  }, [themePreference, systemPrefersDark]);

  const handleChangeThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreference(pref);
    saveThemePreference(pref);
    setVisualStyle('glacier-copper');
  }, []);

  const handleToggleLightDark = useCallback(() => {
    const nextPref: ThemePreference =
      theme === 'nanda-devi-light' ? 'dark' : 'light';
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

  // Sync theme & visual style to <html> element and browser theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-style', visualStyle);
    root.setAttribute(
      'data-region-tint',
      regionAccentTintEnabled ? 'on' : 'off'
    );
    if (theme === 'nanda-devi-dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const preset =
      THEME_PRESETS.find((p) => p.id === visualStyle) ||
      THEME_PRESETS.find((p) => p.id === 'glacier-copper') ||
      THEME_PRESETS[0];
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        theme === 'nanda-devi-dark'
          ? preset.metaColorDark
          : preset.metaColorLight
      );
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      localStorage.setItem(STYLE_STORAGE_KEY, visualStyle);
    } catch {
      // ignore
    }
  }, [theme, visualStyle, regionAccentTintEnabled]);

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

  // Enriched track metadata overrides (360° AI Dossier + verified playable videoId fixes)
  const [trackOverrides, setTrackOverrides] = useState<
    Record<string, Partial<Track>>
  >({});

  // Persisted side effects
  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_TRACKS_KEY, JSON.stringify(customTracks));
    } catch {
      // ignore
    }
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
    try {
      localStorage.setItem(
        CUSTOM_PLAYLISTS_KEY,
        JSON.stringify(customPlaylists)
      );
    } catch {
      // ignore
    }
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
        [...ARTISTS, ...MULTI_LANGUAGE_ARTISTS],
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

  // Unified catalog pool (fresh 2026 synced tracks + custom tracks win dedupe to preserve release dates)
  const allTracks = useMemo(() => {
    const combined = mergeUniqueTracks(
      [...latestSyncedTracks, ...customTracks],
      [...TRACKS, ...MULTI_LANGUAGE_TRACKS]
    );
    const cleanedAndNormalized = combined.map((t) => {
      const merged = trackOverrides[t.id] ? { ...t, ...trackOverrides[t.id] } : t;
      const sanitized = sanitizeTrackMetadata(
        normalizeTrackLanguageMetadata(merged)
      );
      const customTitle = customSongNames[t.id]?.trim();
      return customTitle ? { ...sanitized, title: customTitle } : sanitized;
    });
    return filterCleanSingleTracks(cleanedAndNormalized).filter((t) =>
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

  const allPodcasts = useMemo<PodcastEpisode[]>(
    () => [...PODCASTS_AND_SHOWS, ...MULTI_LANGUAGE_PODCASTS],
    []
  );

  // 1. STRICT MASTER PRE-FILTER before any ranking, deduplication, or Explore shelf generation.
  // Excludes missing, "unknown", unmapped, and non-matching languages whenever selectedLanguages is non-empty.
  const languageLockedMasterTracks = useMemo(
    () => filterTracksBySelectedLanguagesStrict(allTracks, selectedLanguages),
    [allTracks, selectedLanguages]
  );

  // Resolve artists, playlists, podcasts & FM stations strictly from languageLockedMasterTracks
  // with minTracksPerLanguage: 0 so zero synthetic/unrelated padding tracks are ever injected.
  const resolvedLanguageCatalog = useMemo(
    () =>
      resolveCatalogForSelectedLanguages({
        selectedLanguages,
        customLanguages,
        baseTracks: languageLockedMasterTracks,
        baseArtists: allArtists,
        basePlaylists: allCuratedPlaylists,
        basePodcasts: allPodcasts,
        baseRadioStations: RADIO_STATIONS,
        minTracksPerLanguage: 0,
      }),
    [
      selectedLanguages,
      customLanguages,
      languageLockedMasterTracks,
      allArtists,
      allCuratedPlaylists,
      allPodcasts,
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

  const modePodcasts = resolvedLanguageCatalog.podcasts;
  const modeRadioStations = resolvedLanguageCatalog.radioStations;

  // --------------------------------------------------------------------------
  // 3. PLAYBACK ENGINE, QUEUE & FULL-SCREEN DOSSIER STATE
  // --------------------------------------------------------------------------
  // Single source of truth for Up Next, Next, Previous, and active track
  const [activeQueue, setActiveQueue] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const activeQueueRef = useRef<Track[]>([]);
  const currentIndexRef = useRef<number>(-1);
  const unshuffledQueueRef = useRef<Track[]>([]);
  activeQueueRef.current = activeQueue;
  currentIndexRef.current = currentIndex;

  const currentTrack = useMemo<Track | null>(() => {
    if (currentIndex < 0 || currentIndex >= activeQueue.length) return null;
    return activeQueue[currentIndex] || null;
  }, [activeQueue, currentIndex]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [hasUserInitiatedPlayback, setHasUserInitiatedPlayback] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const isShuffleRef = useRef<boolean>(false);
  isShuffleRef.current = isShuffle;
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const isLoop = repeatMode === 'one';
  const durationRef = useRef<number>(240);
  const [isEndOfSongSleepFading, setIsEndOfSongSleepFading] = useState(false);
  const [volume] = useState(92);
  const [isMuted] = useState(false);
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
  const [requestedDossierTab, setRequestedDossierTab] = useState<{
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
  const [eqPreset, setEqPreset] = useState<EqualizerPreset>(() => {
    try {
      const saved = localStorage.getItem(EQ_PRESET_KEY);
      if (
        saved === 'Balanced' ||
        saved === 'Vocal Clarity' ||
        saved === 'Warm Bass' ||
        saved === 'Acoustic'
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'Balanced';
  });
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

    const totalMs = sleepTimerMode * 60 * 1000;
    sleepDeadlineRef.current = Date.now() + totalMs;
    setSleepTimeRemainingSec(sleepTimerMode * 60);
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
    setCrossfadeEnabled((prev) => {
      const next = !prev;
      saveCrossfadeEnabled(next);
      showToast(
        next
          ? 'Smooth Crossfade & Gentle Fade-Out enabled'
          : 'Smooth Crossfade turned off'
      );
      return next;
    });
  }, [showToast]);

  const handleToggleRegionAccentTint = useCallback(() => {
    setRegionAccentTintEnabled((prev) => {
      const next = !prev;
      saveRegionAccentTint(next);
      showToast(
        next
          ? 'Region-adaptive accent tint enabled'
          : 'Standard Glacier & Copper palette active'
      );
      return next;
    });
  }, [showToast]);

  const handleClearCachedMetadata = useCallback(() => {
    clearCachedMetadataStorage();
    clearLatestReleasesCache();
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
    clearAllOfflineCache();
    setThemePreference('light');
    setVisualStyle('glacier-copper');
    setRegionAccentTintEnabled(true);
    setStreamQuality('auto');
    setAudioQuality('192kbps');
    setCrossfadeEnabled(true);
    setSleepTimerMode('off');
    setSleepTimeRemainingSec(null);
    setSleepFadeGain(1);
    setEqPreset('Balanced');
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
      if (
        hash === 'explore' ||
        hash === 'artists' ||
        hash === 'vault' ||
        hash === 'profile'
      ) {
        return hash;
      }
    }
    return 'explore';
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

  // Vault tab state
  const [vaultSubTab, setVaultSubTab] = useState<VaultSubTab>('liked');

  // Search modal state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [isDiscoveringInternet, setIsDiscoveringInternet] = useState(false);
  const [internetDiscoveredTrack, setInternetDiscoveredTrack] =
    useState<Track | null>(null);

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
      if (
        hash === 'explore' ||
        hash === 'artists' ||
        hash === 'vault' ||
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
      localStorage.setItem(
        CUSTOM_PLAYLISTS_KEY,
        JSON.stringify(customPlaylists)
      );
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
  const refreshLatestReleases = useCallback(
    async (force = false): Promise<Track[]> => {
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
          const written = writeLatestReleasesCache(
            targetLanguages,
            sortedNewest,
            targetArtists
          );
          setLatestSyncedTracks(sortedNewest);
          setLatestReleasesSyncedAt(written.fetchedAt);
          if (force) {
            setExploreImpressionsSnapshot(readRecentExploreImpressions());
            setExploreRotationEpoch((prev) => prev + 1);
            showToast(
              `Refreshed ${sortedNewest.length} latest ${targetYear} releases`
            );
          }
        } else if (force) {
          setExploreImpressionsSnapshot(readRecentExploreImpressions());
          setExploreRotationEpoch((prev) => prev + 1);
        }
        return sortedNewest;
      } catch {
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

  // Sync latest 2026 releases on mount & whenever user languages change (honoring 12h TTL cache)
  useEffect(() => {
    if (showWelcomeScreen) return;
    void refreshLatestReleases(false);
  }, [refreshLatestReleases, showWelcomeScreen]);

  const lastTimeUpdateRef = useRef<number>(0);

  const handleToggleBackgroundPlay = useCallback(() => {
    setBackgroundPlayEnabled((prev) => {
      const next = !prev;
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
      return next;
    });
  }, [showToast]);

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
      resetPlaybackProgress(trackDur);
      if (initialTime > 0) {
        updatePlaybackProgress(initialTime, trackDur);
      }
      if (initialTime > 0 || forceSeekReset) {
        setSeekRequest({ time: initialTime, timestamp: Date.now() });
      } else {
        setSeekRequest(null);
      }
      setActiveMix((prev) =>
        prev && prev.isPahadiMix !== isPahadiTrack(track) ? null : prev
      );
      recordRecentlyPlayed(track);
      recordExploreTrackPlayed(track);

      // Auto-cache offline only if ToS-compliant (allowOffline: true)
      if (autoCacheEnabled && canSaveTrackOffline(track)) {
        try {
          cacheTrackInLocalStorage(track);
          setOfflineCachedMap(getAllOfflineCachedTracks());
        } catch {
          // ignore
        }
      }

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
      // Build a strictly language-scoped activeQueue so Next / Up Next never jump
      // into English or unrelated languages (nor fall back to an unfiltered catalog).
      const sourceQueue =
        customQueue && customQueue.length > 0 ? customQueue : modeTracks;
      const baseQueue = buildLanguageScopedQueue({
        track,
        sourceQueue,
        catalogPool: modeTracks,
        selectedLanguages,
        scopeMode,
      });
      const baseIdx = baseQueue.findIndex((t) => t.id === track.id);
      const targetTrack = baseQueue[baseIdx >= 0 ? baseIdx : 0] || track;

      // Always store the clean unshuffled order so toggling Shuffle Off restores it.
      // When Shuffle is active, pre-shuffle deterministically with targetTrack pinned at index 0
      // so Up Next (`activeQueue.slice(currentIndex + 1)`), Next, and Previous match 100%.
      unshuffledQueueRef.current = baseQueue;
      const nextQueue =
        isShuffleRef.current && baseQueue.length > 1
          ? createDeterministicShuffledQueue(baseQueue, targetTrack)
          : baseQueue;
      const foundIdx = nextQueue.findIndex((t) => t.id === targetTrack.id);
      const nextIndex = foundIdx >= 0 ? foundIdx : 0;

      activeQueueRef.current = nextQueue;
      currentIndexRef.current = nextIndex;
      setActiveAutoMixId(autoMixId);
      setActiveGenreShuffle(null);
      setActiveQueue(nextQueue);
      setCurrentIndex(nextIndex);
      activateTrackSession(targetTrack, startAtSeconds);
    },
    [
      modeTracks,
      selectedLanguages,
      activateTrackSession,
    ]
  );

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
      const safeIndex = ((targetIndex % q.length) + q.length) % q.length;
      const sameTrack = safeIndex === currentIndexRef.current;
      currentIndexRef.current = safeIndex;
      setCurrentIndex(() => safeIndex);
      activateTrackSession(q[safeIndex], 0, sameTrack);
    },
    [activateTrackSession]
  );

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
    resetPlaybackProgress(240);
    setSeekRequest(null);
  }, []);

  const handlePlayCopyrightFreeTrack = useCallback(
    (track: Track, queue: Track[]) => {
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

  const handleNextTrack = useCallback(() => {
    const q = activeQueueRef.current;
    if (q.length === 0) return;

    // Record early skip (< 25s listened) into skipHistory (-40 taste score penalty)
    const prevIdx = currentIndexRef.current;
    const skippedCandidate =
      prevIdx >= 0 && prevIdx < q.length ? q[prevIdx] : null;
    if (
      skippedCandidate &&
      lastTimeUpdateRef.current > 0 &&
      lastTimeUpdateRef.current < 25
    ) {
      recordExploreTrackSkipped(skippedCandidate);
      setSkipHistory(recordSkippedTrack(skippedCandidate));
    }

    // Always advance deterministically by +1 within activeQueue (already pre-shuffled when Shuffle is ON)
    const nextIdx = prevIdx >= 0 ? (prevIdx + 1) % q.length : 0;
    currentIndexRef.current = nextIdx;

    setCurrentIndex((prev) => (prev >= 0 ? (prev + 1) % q.length : 0));

    const nextTrack = q[nextIdx];
    if (nextTrack) {
      activateTrackSession(nextTrack, 0, q.length === 1);
    }
  }, [activateTrackSession]);

  const handlePrevTrack = useCallback(() => {
    if (lastTimeUpdateRef.current > 4) {
      lastTimeUpdateRef.current = 0;
      updatePlaybackProgress(0, durationRef.current);
      setSeekRequest({ time: 0, timestamp: Date.now() });
      return;
    }
    const q = activeQueueRef.current;
    if (q.length === 0) return;

    const prevIdx = currentIndexRef.current;
    const targetIdx =
      prevIdx >= 0
        ? (prevIdx - 1 + q.length) % q.length
        : Math.max(0, q.length - 1);
    currentIndexRef.current = targetIdx;

    setCurrentIndex((prev) =>
      prev >= 0
        ? (prev - 1 + q.length) % q.length
        : Math.max(0, q.length - 1)
    );

    const prevTrack = q[targetIdx];
    if (prevTrack) {
      activateTrackSession(prevTrack, 0, q.length === 1);
    }
  }, [activateTrackSession]);

  const handleCycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode =
        prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      showToast(
        next === 'off'
          ? 'Repeat: Off'
          : next === 'all'
            ? 'Repeat: All tracks'
            : 'Repeat: Current track'
      );
      return next;
    });
  }, [showToast]);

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
      updatePlaybackProgress(0, durationRef.current);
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
    handleNextTrack();
  }, [sleepTimerMode, repeatMode, handleNextTrack, showToast]);

  const handleSeek = useCallback((newSec: number) => {
    lastTimeUpdateRef.current = newSec;
    updatePlaybackProgress(newSec, durationRef.current);
    setSeekRequest({ time: newSec, timestamp: Date.now() });
  }, []);

  const handleTimeUpdate = useCallback(
    (time: number, dur: number) => {
      if (dur > 0) {
        durationRef.current = dur;
      }
      lastTimeUpdateRef.current = time;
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
    setDynamicThumbnailAccentEnabled((prev) => {
      const next = !prev;
      saveDynamicThumbnailAccent(next);
      showToast(
        next
          ? 'Dynamic Thumbnail Accent enabled'
          : 'Dynamic Thumbnail Accent disabled'
      );
      return next;
    });
  }, [showToast]);

  const handlePlayerDownloadOffline = useCallback(
    (track: Track) => {
      const existing = offlineCachedMap[track.id];
      if (existing) {
        removeCachedTrackFromLocalStorage(track.id);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Removed "${track.title}" from Offline Vault`);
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
      const targetTitle = track.albumTitle?.trim() || '';
      const found = allAlbums.find(
        (a) =>
          a.id === track.albumId ||
          (targetTitle && a.title.toLowerCase() === targetTitle.toLowerCase())
      );

      if (found) {
        setSelectedAlbumId(found.id);
      } else {
        const synthesizedId = track.albumId || `album-single-${track.id}`;
        const safeRegion: RegionType =
          track.region === 'Garhwali' ||
          track.region === 'Kumaoni' ||
          track.region === 'Jaunsari'
            ? track.region
            : 'Garhwali';
        const synthesizedAlbum: Album = {
          id: synthesizedId,
          title: targetTitle || `${track.title} — Single`,
          devanagariTitle: track.devanagariTitle || track.title,
          artist: track.artist,
          releaseYear: track.releaseYear || '2026',
          era: track.era || 'Modern Indie',
          region: safeRegion,
          label: track.credits?.label || 'Kafal FM',
          coverYoutubeId: track.youtubeId || '',
          linerNotes:
            track.culturalNote ||
            `${track.title} by ${track.artist}.`,
          culturalLegacy: `${getTrackLanguageLabel(track)} · ${track.folkForm}`,
        };
        setCustomAlbums((prev) =>
          prev.some((a) => a.id === synthesizedId)
            ? prev
            : [synthesizedAlbum, ...prev]
        );
        setSelectedAlbumId(synthesizedId);
      }

      setActiveTab('explore');
      setExploreSubPanel('albums');
      setIsFullScreenOpen(false);
    },
    [allAlbums]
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
      setFavorites((prev) => {
        const exists = prev.includes(trackId);
        showToast(
          exists ? 'Removed from Liked Vault' : 'Saved to Liked Vault'
        );
        return exists
          ? prev.filter((id) => id !== trackId)
          : [trackId, ...prev];
      });
    },
    [showToast]
  );

  const handleToggleFollowArtist = useCallback(
    (artistId: string, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      setFollowedArtists((prev) => {
        const exists = prev.includes(artistId);
        showToast(exists ? 'Unfollowed artist' : 'Following artist');
        return exists
          ? prev.filter((id) => id !== artistId)
          : [artistId, ...prev];
      });
    },
    [showToast]
  );

  const handleToggleCacheTrack = useCallback(
    (track: Track, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (!canSaveTrackOffline(track)) {
        showToast(
          'Offline Vault save is available for Creative Commons & Artist-Approved tracks.'
        );
        return;
      }
      const existing = offlineCachedMap[track.id];
      if (existing) {
        removeCachedTrackFromLocalStorage(track.id);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Removed "${track.title}" from Offline Vault`);
      } else {
        cacheTrackInLocalStorage(track);
        setOfflineCachedMap(getAllOfflineCachedTracks());
        showToast(`Saved "${track.title}" to Offline Vault`);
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

  const handlePlayPodcastEpisode = useCallback(
    (episode: PodcastEpisode) => {
      const epAny = episode as PodcastEpisode & {
        languageId?: LanguageId;
        languageLabel?: string;
        languageGroup?: 'pahadi' | 'other';
        language?: string;
      };
      const langId = epAny.languageId
        ? normalizeLanguageId(epAny.languageId)
        : episode.region === 'Garhwali'
          ? 'garhwali'
          : episode.region === 'Kumaoni'
            ? 'kumaoni'
            : episode.region === 'Jaunsari'
              ? 'jaunsari'
              : 'pahadi';
      const entry = getLanguageEntry(langId, customLanguages);
      const isPahadiEp =
        epAny.languageGroup === 'pahadi' ||
        langId === 'pahadi' ||
        langId === 'garhwali' ||
        langId === 'kumaoni' ||
        langId === 'jaunsari';

      const podcastTrack: Track = normalizeTrackLanguageMetadata({
        id: `podcast-${episode.id}`,
        title: episode.title,
        devanagariTitle: episode.devanagariTitle || episode.title,
        artist: episode.guest || episode.host,
        artistId: episode.artistId || 'new-wave-2026',
        albumId: 'album-podcasts',
        albumTitle: episode.host || 'Kafal FM Podcasts',
        releaseYear: episode.publishedDate || String(getCurrentYear()),
        valley: entry?.originRegion || 'Himalayan Audio',
        era: 'Modern Indie',
        region:
          episode.region === 'All'
            ? isPahadiEp
              ? 'Garhwali'
              : ((entry?.shortLabel || 'Global') as RegionType)
            : (episode.region as RegionType),
        language: epAny.language || (isPahadiEp ? 'Uttarakhandi' : entry?.shortLabel || 'Independent'),
        languageId: langId,
        languageGroup: isPahadiEp ? 'pahadi' : 'other',
        languageLabel: epAny.languageLabel || entry?.shortLabel || 'Pahadi',
        folkForm: episode.category || 'Podcast',
        instruments: [],
        youtubeId: episode.youtubeId || '',
        youtubeSearchQuery: episode.searchQuery,
        license: 'YouTube-Stream',
        allowOffline: false,
        durationSeconds: episode.durationSeconds || 1800,
        moods: [],
        culturalNote: episode.summary || '',
        lyrics: { devanagari: [], romanized: [], meaning: [] },
        credits: {
          leadSingers: episode.guest || episode.host,
          coSingers: episode.guest && episode.host ? episode.host : '',
          lyricist: '',
          composer: '',
          arranger: '',
          studio: episode.channelName || '',
          label: episode.channelName || episode.host || '',
          director: '',
          cast: '',
        },
        behindTheScenes: {
          originAndInspiration: episode.fullDescription || '',
          makingAndAnecdotes: '',
        },
        glossary: [],
        musicology: {
          folkFormDescription: episode.category || 'Podcast & Audio Show',
          bpm: 90,
          taal: 'Spoken',
          raagInfluence: '',
          instrumentRoles: [],
        },
        mediaAppearances: [],
      });

      handleSelectTrack(podcastTrack, [podcastTrack, ...modeTracks.slice(0, 10)]);
      showToast(`Playing podcast: ${episode.title}`);
    },
    [customLanguages, handleSelectTrack, modeTracks, showToast]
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

  const exploreScopedTracks = useMemo<Track[]>(() => {
    if (exploreActiveLanguage === 'all') return modeTracks;
    return modeTracks.filter((t) =>
      trackMatchesLanguageId(t, exploreActiveLanguage)
    );
  }, [modeTracks, exploreActiveLanguage]);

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
    const freshRotatedPool =
      scoredEntries.length > 0
        ? scoredEntries.map((entry) => entry.track)
        : deduplicateTrackList(sortTracksNewestFirst(exploreScopedTracks));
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
    const rawVerified2026Pool = freshRotatedPool.filter((track) =>
      isVerified2026Track(track, targetYear)
    );

    // Rank verified 2026 tracks strictly within exploreScopedLanguages across 3 priority tiers:
    // Tier 1: Matches user's selectedArtists -> Tier 2: Related chart peers -> Tier 3: Remaining verified 2026 official-label drops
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

    for (const track of rawVerified2026Pool) {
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

    const verified2026Pool = [
      ...tier1Selected,
      ...tier2Peers,
      ...tier3ChartVerified,
    ];

    // a) Spotlight 2026 Banner: strictly verified 2026 releases only, sized so Fresh 2026 Drops always stays richly populated
    const spotlightTarget =
      verified2026Pool.length >= 10
        ? 3
        : verified2026Pool.length >= 6
          ? 2
          : Math.min(1, verified2026Pool.length);
    const spotlight: Track[] = [];
    for (const track of verified2026Pool) {
      if (spotlight.length >= spotlightTarget) break;
      if (isTrackUsed(track, usedTrackIds)) continue;
      spotlight.push(track);
      markTrackUsed(track, usedTrackIds);
    }

    // b) Fresh 2026 Drops (top horizontal row): strictly verified 2026 releases in selectedLanguages
    const unused2026AfterSpotlight = verified2026Pool.filter(
      (track) => !isTrackUsed(track, usedTrackIds)
    );
    const freshDrops: Track[] = [];
    const freshSeenIds = new Set<string>();

    for (const track of unused2026AfterSpotlight) {
      if (freshDrops.length >= 10) break;
      if (freshSeenIds.has(track.id)) continue;
      freshDrops.push(track);
      freshSeenIds.add(track.id);
      markTrackUsed(track, usedTrackIds);
    }

    // If a narrow single-language selection has a smaller 2026 catalog, include additional
    // verified 2026 tracks from the same language pool so the row never sits as a lone single card.
    if (freshDrops.length < 4 && verified2026Pool.length > freshDrops.length) {
      for (const track of verified2026Pool) {
        if (freshDrops.length >= Math.min(6, verified2026Pool.length)) break;
        if (freshSeenIds.has(track.id)) continue;
        freshDrops.push(track);
        freshSeenIds.add(track.id);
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
    for (const track of throwbackCandidates) {
      if (throwbacks.length >= 10) break;
      if (isTrackUsed(track, usedTrackIds)) continue;
      throwbacks.push(track);
      // Reserve strict disjointness on larger catalogs while keeping small single-language mixes rich
      if (totalUnique >= 14) {
        markTrackUsed(track, usedTrackIds);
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
  ]);

  const recommendedAlbumItems = useMemo(
    () => computeRecommendedAlbums({
      albums: ALBUMS,
      tracks: exploreScopedTracks,
      likedIds: scopedLikedSeedIds,
      recentTrackIds: scopedRecentSeedIds,
      playCounts: scopedPlayCountsForExplore,
      followedArtists: scopedFollowedArtistIdsForExplore,
      selectedLanguages: exploreScopedLanguages,
      limit: 10,
    }),
    [
      exploreScopedTracks,
      scopedLikedSeedIds,
      scopedRecentSeedIds,
      scopedPlayCountsForExplore,
      scopedFollowedArtistIdsForExplore,
      exploreScopedLanguages,
    ]
  );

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
    // Exclude songs already visible at the top of Fresh 2026 Drops (or primary Spotlight) so
    // the exact same track (e.g. "Busy Woman") never duplicates across Quick Picks and Fresh 2026 Drops.
    const freshDropsHeadIds = new Set<string>();
    const freshDropsHeadTitles = new Set<string>();
    for (const topDrop of [
      ...latestFreshDrops.slice(0, 6),
      ...spotlightTracks.slice(0, 1),
    ]) {
      freshDropsHeadIds.add(topDrop.id);
      if (topDrop.youtubeId) {
        freshDropsHeadIds.add(`yt:${topDrop.youtubeId.trim().toLowerCase()}`);
      }
      const normTitle = (parseTrackEntities(topDrop).cleanTitle || topDrop.title)
        .trim()
        .toLowerCase();
      if (normTitle) freshDropsHeadTitles.add(normTitle);
    }

    const isVisibleInTopDrops = (track: Track): boolean => {
      if (freshDropsHeadIds.has(track.id)) return true;
      if (
        track.youtubeId &&
        freshDropsHeadIds.has(`yt:${track.youtubeId.trim().toLowerCase()}`)
      ) {
        return true;
      }
      const normTitle = (parseTrackEntities(track).cleanTitle || track.title)
        .trim()
        .toLowerCase();
      return Boolean(normTitle && freshDropsHeadTitles.has(normTitle));
    };

    const rawCandidateTracks = [
      ...recommendedItems.map((r) => r.track).slice(0, 12),
      ...popularThrowbacks.slice(0, 12),
      ...latestFreshDrops.slice(6, 14),
      ...spotlightTracks.slice(1, 6),
    ].filter(
      (track) =>
        isValidTrackForLanguages(track, exploreScopedLanguages) &&
        hasCleanTrackIdentity(track) &&
        isTrustedOfficialTrack(track, selectedArtists, resolvedAllArtistsPool) &&
        !isVisibleInTopDrops(track)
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

    // Guarantee zero consecutive same-artist tiles in the 2-column grid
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
      const prevArtist =
        arranged.length > 0
          ? getQuickPickArtist(arranged[arranged.length - 1])
          : '';
      const nextIdx = pool.findIndex((cand) => {
        const aKey = getQuickPickArtist(cand);
        return !prevArtist || !aKey || aKey !== prevArtist;
      });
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
    spotlightTracks,
    activeAutoMixId,
    resolvedCurrentTrack,
    isPlaying,
  ]);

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

  const filteredArtists = useMemo(() => {
    const q = artistQuery.trim().toLowerCase();
    return languageScopedArtists.filter((artist) => {
      if (artistOnlyFollowing && !followedArtists.includes(artist.id)) {
        return false;
      }
      if (q) {
        const hay =
          `${artist.name} ${artist.devanagariName} ${artist.roleTitle} ${artist.region} ${getArtistLanguageLabel(artist)} ${artist.searchKeywords.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [languageScopedArtists, artistOnlyFollowing, followedArtists, artistQuery]);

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

  // Search local matches
  const localSearchMatches = useMemo(
    () => runSmartLocalSearch(allTracks, searchQuery),
    [allTracks, searchQuery]
  );

  // --------------------------------------------------------------------------
  // 7. LIVE SEARCH, DISCOVERY & BACKUP HANDLERS
  // --------------------------------------------------------------------------
  const handleDiscoverInternetSong = useCallback(
    async (query: string) => {
      if (!query.trim()) return;
      setIsDiscoveringInternet(true);
      try {
        const res = await discoverInternetSong360(query.trim());
        if (res.track) {
          setInternetDiscoveredTrack(res.track);
          handleSelectTrack(res.track);
          showToast(`Discovered "${res.track.title}"`);
        } else {
          showToast('No direct match found — try the live YouTube results below.');
        }
      } finally {
        setIsDiscoveringInternet(false);
      }
    },
    [handleSelectTrack, showToast]
  );

  const handleAddDiscoveredMatches = useCallback(
    (matches: LiveYouTubeMatch[], yearLabel?: string) => {
      if (!matches || matches.length === 0) return;
      const baseTs = Date.now();
      const newTracks = filterCleanSingleTracks(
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
      if (newTracks.length === 0) return;
      setCustomTracks((prev) => mergeUniqueTracks(newTracks, prev));
      showToast(`Added ${newTracks.length} newest songs to top of All Songs`);
    },
    [showToast]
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
      setCustomTracks((prev) => mergeUniqueTracks([track], prev));
      handleSelectTrack(track);
      showToast(`Streaming open-licensed "${track.title}"`);
    },
    [handleSelectTrack, showToast]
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
          prefs.themePreference === 'dark' ||
          prefs.themePreference === 'system'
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
        `Synced ${eligible.length} Creative Commons & Artist-Approved tracks to Offline Vault`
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

  // One-Time Welcome Screen: rendered ONLY on first-time visit (or after Reset All Preferences),
  // decided synchronously from localStorage before rendering the Explore shell (zero flicker).
  if (showWelcomeScreen) {
    return (
      <WelcomeOnboardingScreen
        initialLanguages={selectedLanguages}
        initialSelectedArtists={selectedArtists}
        customLanguages={customLanguages}
        allArtists={allArtists}
        onComplete={(pickedLanguages, pickedArtists) => {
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
      className="min-h-dvh kafal-canvas kafal-text-primary flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden"
    >
      {/* MAIN APP COLUMN */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-dvh lg:overflow-y-auto">
        {/* TOP HEADER BAR (Mobile-Responsive with Safe-Area Top Padding & 40px+ Touch Targets) */}
        <header
          className="sticky top-0 z-30 kafal-glass border-b kafal-hairline"
          style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 28px)' }}
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 min-h-[60px] py-2 flex items-center justify-between gap-3">
            {/* Brand Mark */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('explore');
                setSelectedArtist(null);
                setExploreSubPanel('none');
              }}
              className="flex items-center gap-2.5 min-w-0 min-h-[40px] cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-xl kafal-btn-primary flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                <Mountain className="w-5 h-5" />
              </div>
              <div className="text-left min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display font-extrabold text-[15px] sm:text-base tracking-tight kafal-text-primary leading-none whitespace-nowrap">
                    Kafal FM
                  </span>
                  <span className="font-devanagari text-xs font-bold kafal-accent-text leading-none whitespace-nowrap">
                    काफल
                  </span>
                </div>
                <p className="text-[10px] font-medium kafal-text-muted truncate hidden sm:block mt-0.5">
                  Fresh Music in Your Languages
                </p>
              </div>
            </button>

            {/* Right Controls: Borderless 44px Utility Icons */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Theme Palette Picker Popover (Borderless 44px Icon Button) */}
              <div ref={palettePickerRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsPalettePickerOpen((prev) => !prev)}
                  title="Choose Theme Palette"
                  aria-label="Choose theme palette"
                  aria-expanded={isPalettePickerOpen}
                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press ${
                    isPalettePickerOpen
                      ? 'kafal-tab-active'
                      : 'kafal-text-secondary hover:bg-[var(--bg-elevated)] hover:kafal-accent-text'
                  }`}
                >
                  <Palette className="w-[19px] h-[19px]" />
                </button>

                {isPalettePickerOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 kafal-card rounded-2xl p-2 shadow-2xl z-50 space-y-1 animate-fade-in-up">
                    <div className="px-2.5 py-1 flex items-center justify-between">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                        Theme Palette
                      </span>
                      <span className="text-[10px] font-semibold kafal-accent-text">
                        Live Sync
                      </span>
                    </div>
                    {THEME_PRESETS.map((preset) => {
                      const active = visualStyle === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setVisualStyle(preset.id);
                            const nextPref: ThemePreference =
                              preset.defaultMode === 'nanda-devi-dark'
                                ? 'dark'
                                : 'light';
                            setThemePreference(nextPref);
                            saveThemePreference(nextPref);
                            setIsPalettePickerOpen(false);
                            showToast(`Theme: ${preset.name}`);
                          }}
                          className={`w-full p-2.5 rounded-xl text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer kafal-press ${
                            active
                              ? 'kafal-tab-active'
                              : 'hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex items-center -space-x-1 shrink-0">
                              {preset.swatches.map((hex, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="w-4 h-4 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold kafal-text-primary truncate">
                                {preset.name}
                              </p>
                              <p className="text-[10.5px] kafal-text-muted truncate">
                                {preset.subtitle}
                              </p>
                            </div>
                          </div>
                          {active && (
                            <Check className="w-4 h-4 kafal-accent-text shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Direct Settings Shortcut (Borderless 44px Icon Button) */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab('profile');
                  setProfileSubTab('settings');
                }}
                title="Open Settings"
                aria-label="Open Settings"
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press ${
                  activeTab === 'profile' && profileSubTab === 'settings'
                    ? 'kafal-tab-active'
                    : 'kafal-text-secondary hover:bg-[var(--bg-elevated)] hover:kafal-accent-text'
                }`}
              >
                <Settings className="w-[19px] h-[19px]" />
              </button>

              {/* Light / Dark Mode Toggle (Borderless 44px Icon Button) */}
              <button
                type="button"
                onClick={handleToggleLightDark}
                title={
                  theme === 'nanda-devi-light'
                    ? 'Switch to Midnight Ridge (Dark)'
                    : 'Switch to Alpine Snow (Light)'
                }
                aria-label="Toggle light and dark theme"
                className="w-11 h-11 rounded-full flex items-center justify-center kafal-text-secondary hover:bg-[var(--bg-elevated)] hover:kafal-accent-text transition-colors cursor-pointer kafal-press"
              >
                {theme === 'nanda-devi-light' ? (
                  <Moon className="w-[19px] h-[19px]" />
                ) : (
                  <Sun className="w-[19px] h-[19px]" />
                )}
              </button>

              {/* Search Modal Trigger (Borderless 44px Icon Button) */}
              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen(true);
                  window.setTimeout(() => searchInputRef.current?.focus(), 60);
                }}
                aria-label="Search songs, artists, and YouTube"
                className="w-11 h-11 rounded-full flex items-center justify-center kafal-text-secondary hover:bg-[var(--bg-elevated)] hover:kafal-text-primary transition-colors cursor-pointer kafal-press"
              >
                <Search className="w-[19px] h-[19px]" />
              </button>
            </div>
          </div>

          {/* Offline Notice Banner (only when browser is offline) */}
          {isOffline && (
            <div className="px-4 py-1.5 bg-amber-500/15 border-t border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-2">
              <WifiOff className="w-3.5 h-3.5" />
              <span>
                Offline Mode — Play your {offlineEntriesList.length} saved Vault tracks or Folk Synth.
              </span>
            </div>
          )}

          {/* Optional PWA Install Prompt (Chromium & iOS Safari) */}
          {(pwa.isInstallable || pwa.isIOS) && !pwa.isInstalled && !pwa.isDismissed && (
            <div className="px-4 py-1.5 kafal-elevated border-t kafal-hairline flex items-center justify-center gap-3 text-xs">
              <span className="font-semibold kafal-text-secondary">
                {pwa.isInstallable
                  ? 'Install Kafal FM as an app for background & lock-screen play'
                  : 'Install Kafal FM: tap Share → Add to Home Screen for background play'}
              </span>
              {pwa.isInstallable && (
                <button
                  type="button"
                  onClick={() => void pwa.install()}
                  className="px-2.5 py-0.5 rounded-lg kafal-btn-primary text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Install
                </button>
              )}
              <button
                type="button"
                onClick={pwa.dismissBanner}
                aria-label="Dismiss install banner"
                className="kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </header>

        {/* TOP LANGUAGE FILTER BAR DIRECTLY BELOW KAFAL FM HEADER (Explore View) */}
        {activeTab === 'explore' && exploreSubPanel === 'none' && (
          <nav
            aria-label="Active language filter"
            className="border-b kafal-hairline bg-[var(--bg-canvas)]/96"
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2">
              <div
                role="tablist"
                aria-label="Filter Explore shelves by language"
                className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-px-4 pr-4"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={exploreActiveLanguage === 'all'}
                  onClick={() => setExploreActiveLanguage('all')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                    exploreActiveLanguage === 'all'
                      ? 'kafal-btn-primary shadow-xs'
                      : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  All Selected
                </button>

                {exploreQuickLanguages.map((lang) => {
                  const isActive = exploreActiveLanguage === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() =>
                        setExploreActiveLanguage((prev) =>
                          prev === lang.id ? 'all' : lang.id
                        )
                      }
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                        isActive
                          ? 'kafal-btn-primary shadow-xs'
                          : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                      }`}
                    >
                      {lang.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-1 border-l kafal-hairline">
                <button
                  type="button"
                  onClick={openQuickLanguageEditor}
                  aria-label="Edit selected languages"
                  title="Add or remove active languages"
                  className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 border border-dashed border-[var(--border-hairline)] kafal-text-secondary hover:kafal-accent-text hover:border-[var(--accent-primary)] transition-colors cursor-pointer kafal-press"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  onClick={handleTriggerGenreShuffle}
                  aria-label={
                    activeGenreShuffle
                      ? `Genre Shuffle active: ${activeGenreShuffle.genre}. Tap to shuffle another random genre.`
                      : 'Genre Shuffle'
                  }
                  title={
                    activeGenreShuffle
                      ? `Shuffling ${activeGenreShuffle.genre} — tap for another genre`
                      : 'Genre Shuffle'
                  }
                  className={`w-[38px] h-[38px] rounded-full shrink-0 inline-flex items-center justify-center cursor-pointer transition-colors kafal-press ${
                    activeGenreShuffle
                      ? 'kafal-btn-primary shadow-sm'
                      : 'kafal-feature-pill hover:kafal-accent-text'
                  }`}
                >
                  <Shuffle className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </nav>
        )}

        {/* MAIN SCROLLABLE CONTENT */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4 pb-[calc(11.5rem+env(safe-area-inset-bottom,0px))] space-y-7">
          {/* ============================================================== */}
          {/* TAB 1: EXPLORE                                                 */}
          {/* ============================================================== */}
          {activeTab === 'explore' && (
            <div className="space-y-6 animate-fade-in-up">
              {/* Sub-panel toggle view (Landing Showcase, Albums, AI Mood, Sonic Atlas, FM Radio) */}
              {exploreSubPanel === 'showcase' ? (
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
                  <div
                    role="tablist"
                    aria-label="Music audio source filter"
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Sources' },
                        {
                          id: 'copyright-free',
                          label: `CC / Free MP3 (${copyrightFreeTracks.length})`,
                        },
                        {
                          id: 'regional-mainstream',
                          label: 'Regional & Mainstream',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = audioSourceFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleChangeAudioSourceFilter(opt.id)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                            active
                              ? 'bg-[#0F766E] text-white shadow-xs'
                              : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <CopyrightFreeShelf
                    tracks={copyrightFreeTracks}
                    currentTrackId={resolvedCurrentTrack?.id}
                    isPlaying={isPlaying}
                    isRefreshing={isRefreshingCopyrightFree}
                    onSelectTrack={handlePlayCopyrightFreeTrack}
                    onRefresh={() => {
                      void handleRefreshCopyrightFreeCatalog(true);
                    }}
                    standaloneMode={true}
                  />
                </div>
              ) : (
                <>
                  {/* Compact 1-Tap Audio Source Switcher (Synced with Settings & localStorage) */}
                  <div
                    role="tablist"
                    aria-label="Music audio source filter"
                    className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Sources' },
                        {
                          id: 'copyright-free',
                          label: `CC / Free MP3 (${copyrightFreeTracks.length})`,
                        },
                        {
                          id: 'regional-mainstream',
                          label: 'Regional & Mainstream',
                        },
                      ] as const
                    ).map((opt) => {
                      const active = audioSourceFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleChangeAudioSourceFilter(opt.id)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                            active
                              ? 'bg-[#0F766E] text-white shadow-xs'
                              : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 0A. Compact Balanced "Spotlight · 2026" Hero Card (Strictly Verified 2026 Releases) */}
                  <SpotlightCarousel
                    tracks={spotlightTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    isDark={theme === 'nanda-devi-dark'}
                    badgePrefix="SPOTLIGHT"
                    sectionAriaLabel="Spotlight 2026"
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onPlayPause={handlePlayPause}
                  />

                  {/* 0B. Top 2-Column Compact "Quick Picks" Grid (6 Distinct Non-Overlapping Jump Tiles) */}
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
                          latestFreshDrops.length > 0
                            ? latestFreshDrops
                            : exploreScopedTracks
                        );
                      }
                    }}
                  />

                  {/* 1. Curated Language & Mood Radio (Strictly Matching selectedLanguages) */}
                  <LanguageMoodRadioShelf
                    selectedLanguages={exploreScopedLanguages}
                    customLanguages={customLanguages}
                    rankedTracks={deterministicRankedTracks}
                    activeRadioId={activeRadioStationId}
                    isPlaying={isPlaying}
                    onPlayRadioChannel={(channel: CuratedRadioChannel) => {
                      if (channel.tracks.length === 0) return;
                      setActiveRadioStationId(channel.id);
                      handleSelectTrack(
                        channel.tracks[0],
                        channel.tracks,
                        0,
                        'selected-languages'
                      );
                    }}
                  />

                  {/* 2. Copyright-Free Focus & Chill (Audius / Internet Archive / Instant CC0 Direct MP3) */}
                  {audioSourceFilter === 'all' && (
                    <CopyrightFreeShelf
                      tracks={copyrightFreeTracks}
                      currentTrackId={resolvedCurrentTrack?.id}
                      isPlaying={isPlaying}
                      isRefreshing={isRefreshingCopyrightFree}
                      onSelectTrack={handlePlayCopyrightFreeTrack}
                      onRefresh={() => {
                        void handleRefreshCopyrightFreeCatalog(true);
                      }}
                    />
                  )}

                  {/* 3. Fresh 2026 Drops Horizontal Shelf */}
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
                  />

                  {/* 4. Popular Hits & Throwbacks (2021–2025 & Earlier Favorites with Honest Year Badges) */}
                  <PopularThrowbacksShelf
                    tracks={popularThrowbacks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    hasPersonalizedHistory={
                      scopedLikedSeedIds.length > 0 ||
                      scopedRecentSeedIds.length > 0 ||
                      scopedFollowedArtistIdsForExplore.length > 0
                    }
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onPlayAll={(tracks) => handlePlayShelfMix(tracks)}
                    onToggleFavorite={handleToggleFavorite}
                  />

                  {/* 5. "More like [Top Artist] Mix" & Editorial Hit Mixes (`[Language] 101`, `Today's biggest hits`) */}
                  <EditorialMixShelves
                    editorialHitMixes={editorialHitMixes}
                    moreLikeArtistShelves={moreLikeArtistShelves}
                    activeMixId={activeAutoMixId}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    order="artist-first"
                    onPlayMix={handlePlayAutoMix}
                    onSelectArtist={(artist) => {
                      setSelectedArtist(artist);
                      setActiveTab('artists');
                    }}
                  />

                  <RecommendedAlbumsShelf
                    items={recommendedAlbumItems}
                    onPlayAlbum={(tracks) => handlePlayShelfMix(tracks)}
                  />

                  {/* 6. Recommended for You Horizontal Shelf (Strictly Scoped to Active Languages) */}
                  <RecommendedForYouShelf
                    items={recommendedItems}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    hasPersonalizedHistory={
                      scopedLikedSeedIds.length > 0 ||
                      scopedRecentSeedIds.length > 0 ||
                      scopedFollowedArtistIdsForExplore.length > 0
                    }
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onPlayMix={(tracks) => handlePlayShelfMix(tracks)}
                    onToggleFavorite={handleToggleFavorite}
                  />

                  {/* 7. Recently Added Shelf (Shown when user has custom library uploads) */}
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

                  {/* 2. 4-Column Bento Quick-Action Grid ("Live FM", "Podcasts", "Cassettes", "AI Mix") */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExploreSubPanel((p) =>
                          p === 'radio' ? 'none' : 'radio'
                        )
                      }
                      className={`p-3 rounded-2xl text-left flex flex-col justify-between gap-2.5 cursor-pointer kafal-press border transition-all ${
                        exploreSubPanel === 'radio'
                          ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                          : 'kafal-card hover:border-[var(--accent-primary)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="w-8 h-8 rounded-xl kafal-sync-pill flex items-center justify-center">
                          <Radio className="w-4 h-4" />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider kafal-accent-text kafal-tabular">
                          {modeRadioStations.length} FM
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate">
                          Live FM
                        </p>
                        <p className="text-[10.5px] kafal-text-muted truncate">
                          Regional Radio
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExploreSubPanel((p) =>
                          p === 'podcasts' ? 'none' : 'podcasts'
                        )
                      }
                      className={`p-3 rounded-2xl text-left flex flex-col justify-between gap-2.5 cursor-pointer kafal-press border transition-all ${
                        exploreSubPanel === 'podcasts'
                          ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                          : 'kafal-card hover:border-[var(--accent-primary)]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="w-8 h-8 rounded-xl kafal-feature-pill flex items-center justify-center">
                          <Mic className="w-4 h-4" />
                        </span>
                        <span className="text-[10px] font-bold kafal-text-muted kafal-tabular">
                          {modePodcasts.length}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate">
                          Podcasts
                        </p>
                        <p className="text-[10.5px] kafal-text-muted truncate">
                          Synced Shows
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExploreSubPanel((p) =>
                          p === 'albums' ? 'none' : 'albums'
                        )
                      }
                      className={`p-3 rounded-2xl text-left flex flex-col justify-between gap-2.5 cursor-pointer kafal-press border transition-all ${
                        exploreSubPanel === 'albums'
                          ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                          : 'kafal-card hover:border-[var(--accent-primary)]/40'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-xl kafal-amber-pill flex items-center justify-center">
                        <Disc3 className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate">
                          Cassettes
                        </p>
                        <p className="text-[10.5px] kafal-text-muted truncate kafal-tabular">
                          {retroVaultTracks.length > 0
                            ? `${retroVaultTracks.length} Classics`
                            : 'Retro Vault'}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExploreSubPanel((p) =>
                          p === 'ai-mood' ? 'none' : 'ai-mood'
                        )
                      }
                      className={`p-3 rounded-2xl text-left flex flex-col justify-between gap-2.5 cursor-pointer kafal-press border transition-all ${
                        exploreSubPanel === 'ai-mood'
                          ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                          : 'kafal-card hover:border-[var(--accent-primary)]/40'
                      }`}
                    >
                      <span className="w-8 h-8 rounded-xl kafal-tab-active flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate">
                          AI Mix
                        </p>
                        <p className="text-[10.5px] kafal-text-muted truncate">
                          Smart Moods
                        </p>
                      </div>
                    </button>
                  </div>

                  {/* Subtle Secondary Utilities Row (Sonic Atlas, Heritage Home, + Add Song) */}
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() =>
                          setExploreSubPanel((p) =>
                            p === 'atlas' ? 'none' : 'atlas'
                          )
                        }
                        className={`text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                          exploreSubPanel === 'atlas'
                            ? 'kafal-highlight-text'
                            : 'kafal-text-secondary hover:kafal-accent-text'
                        }`}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Sonic Atlas</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExploreSubPanel('showcase')}
                        className="text-[11.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap kafal-text-secondary hover:kafal-accent-text cursor-pointer transition-colors"
                      >
                        <Home className="w-3.5 h-3.5" />
                        <span>Heritage Home</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsAddSongOpen(true)}
                      className="text-[11.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap kafal-accent-text hover:opacity-80 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Song</span>
                    </button>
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

                  {exploreSubPanel === 'podcasts' && (
                    <section className="kafal-card rounded-2xl p-4 space-y-3 animate-fade-in-up">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-sm kafal-text-primary flex items-center gap-1.5">
                            <Mic className="w-4 h-4 kafal-accent-text" />
                            <span>Podcasts &amp; Cultural Shows</span>
                          </h3>
                          <p className="text-xs kafal-text-muted">
                            Auto-synced to {formatActiveLanguagesSummary(selectedLanguages, customLanguages)}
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
                        {modePodcasts.map((ep) => {
                          const isCurrentEp =
                            resolvedCurrentTrack?.id === `podcast-${ep.id}`;
                          return (
                            <button
                              key={ep.id}
                              type="button"
                              onClick={() => handlePlayPodcastEpisode(ep)}
                              className={`p-3 rounded-xl text-left flex items-start justify-between gap-3 cursor-pointer transition-all ${
                                isCurrentEp
                                  ? 'kafal-card-active'
                                  : 'kafal-elevated hover:opacity-90'
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <p className="font-display font-bold text-xs kafal-text-primary line-clamp-2 leading-snug">
                                  {ep.title}
                                </p>
                                <p className="text-[11px] kafal-text-secondary truncate">
                                  {ep.host} · {ep.durationText}
                                </p>
                                <p className="text-[11px] kafal-text-muted line-clamp-2 leading-relaxed">
                                  {ep.summary}
                                </p>
                              </div>
                              <div className="w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center shrink-0 mt-0.5">
                                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {exploreSubPanel === 'albums' && (
                    <section className="space-y-4 animate-fade-in-up">
                      {retroVaultTracks.length > 0 && (
                        <div className="kafal-card rounded-2xl p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-wider kafal-highlight-text">
                                Cassettes · Retro Vault
                              </span>
                              <h3 className="font-display font-bold text-sm kafal-text-primary">
                                Classic &amp; Evergreen Archive
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleShuffleQueue(retroVaultTracks)
                              }
                              className="px-3 py-1 rounded-full kafal-amber-pill text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Shuffle className="w-3 h-3" />
                              <span>Play Classics ({retroVaultTracks.length})</span>
                            </button>
                          </div>
                          <div className="divide-y divide-[var(--border-hairline)] max-h-72 overflow-y-auto">
                            {retroVaultTracks.map((track, idx) => (
                              <EditorialTrackRow
                                key={track.id}
                                index={idx}
                                track={track}
                                isCurrent={resolvedCurrentTrack?.id === track.id}
                                isPlaying={isPlaying}
                                isFavorite={favorites.includes(track.id)}
                                isCached={cachedTrackIds.has(track.id)}
                                onPlay={() =>
                                  handleSelectTrack(track, retroVaultTracks)
                                }
                                onToggleFavorite={(e) =>
                                  handleToggleFavorite(track.id, e)
                                }
                                onToggleCache={(e) =>
                                  handleToggleCacheTrack(track, e)
                                }
                                onAddToQueue={(e) => handleAddToQueue(track, e)}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                      <AlbumView
                        albums={scopedExploreAlbums}
                        allTracks={modeTracks}
                        selectedAlbumId={selectedAlbumId}
                        onSelectAlbum={setSelectedAlbumId}
                        currentTrack={resolvedCurrentTrack}
                        isPlaying={isPlaying}
                        onSelectTrack={(t) => handleSelectTrack(t, modeTracks)}
                      />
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

                  {/* 3B. Auto-Synced Regional Podcasts Horizontal Shelf */}
                  {modePodcasts.length > 0 && (
                    <section
                      aria-label="Synced Regional Podcasts"
                      className="space-y-2.5"
                    >
                      <div className="flex items-end justify-between gap-2 px-0.5">
                        <div>
                          <h3 className="font-display font-bold text-[16px] sm:text-[17px] tracking-tight kafal-text-primary">
                            Podcasts &amp; Cultural Stories
                          </h3>
                          <p className="text-[11.5px] kafal-text-muted">
                            Auto-synced to your selected languages · {modePodcasts.length}{' '}
                            {modePodcasts.length === 1 ? 'episode' : 'episodes'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setExploreSubPanel('podcasts')}
                          className="text-xs font-bold kafal-accent-text hover:underline cursor-pointer whitespace-nowrap shrink-0"
                        >
                          See All
                        </button>
                      </div>

                      <motion.div
                        key={modePodcasts
                          .slice(0, 6)
                          .map((ep) => ep.id)
                          .join('|')}
                        variants={SHELF_CONTAINER_VARIANTS}
                        initial="hidden"
                        whileInView="visible"
                        viewport={SHELF_VIEWPORT}
                        className="flex gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6"
                      >
                        {modePodcasts.slice(0, 8).map((ep, idx) => {
                          const isCurrentEp =
                            resolvedCurrentTrack?.id === `podcast-${ep.id}`;
                          return (
                            <motion.button
                              key={ep.id}
                              custom={idx}
                              variants={exploreShelfCardVariants}
                              whileTap={
                                prefersReducedMotion ? undefined : { scale: 0.98 }
                              }
                              type="button"
                              onClick={() => handlePlayPodcastEpisode(ep)}
                              className={`snap-start w-64 sm:w-72 shrink-0 rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2.5 transition-colors cursor-pointer ${
                                isCurrentEp
                                  ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                                  : 'kafal-card'
                              }`}
                            >
                              <div className="space-y-1">
                                <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold kafal-accent-text">
                                  <span className="truncate">{ep.category}</span>
                                  <span className="kafal-text-muted kafal-tabular shrink-0">
                                    {ep.durationText}
                                  </span>
                                </div>
                                <h4 className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary line-clamp-2 leading-snug">
                                  {ep.title}
                                </h4>
                                <p className="text-[11px] kafal-text-secondary line-clamp-2 leading-relaxed">
                                  {ep.summary}
                                </p>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                                <span className="text-[11px] font-medium kafal-text-muted truncate">
                                  {ep.host}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold kafal-accent-text shrink-0">
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Listen</span>
                                </span>
                              </div>
                            </motion.button>
                          );
                        })}
                      </motion.div>
                    </section>
                  )}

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
                            onAddToQueue={(e) => handleAddToQueue(track, e)}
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
            <div className="space-y-5 animate-fade-in-up">
              {selectedArtist ? (
                <ArtistProfileSheet
                  artist={selectedArtist}
                  allTracks={allTracks}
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
                    setActiveTab('vault');
                    setVaultSubTab('playlists');
                  }}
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

                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={artistQuery}
                        onChange={(e) => setArtistQuery(e.target.value)}
                        placeholder="Filter artists..."
                        className="w-full pl-9 pr-8 py-2 rounded-xl kafal-card text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                      />
                      {artistQuery && (
                        <button
                          type="button"
                          onClick={() => setArtistQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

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

                    <div className="flex items-center gap-2">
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
                    artistOnlyFollowing &&
                    scopedFollowedArtists.length === 0 &&
                    !artistQuery.trim() ? (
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
                  ) : artistScopeMode === 'my-languages' &&
                    groupedArtistsByLanguage.length > 0 ? (
                    <div className="space-y-6">
                      {groupedArtistsByLanguage.map((group) => (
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
                                    {meta?.monthlyListeners
                                      ? `${meta.monthlyListeners} listeners`
                                      : `${displayCount} songs`}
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
                      {filteredArtists.map((artist) => {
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
                              {meta?.monthlyListeners
                                ? `${meta.monthlyListeners} listeners`
                                : `${displayCount} songs`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Fetch Songs for Any Artist or Genre directly from Artists Tab */}
                  <FetchSongsByArtistGenre
                    artists={modeArtists}
                    allTracks={allTracks}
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
          {/* TAB 3: VAULT (Personal Music Library)                          */}
          {/* ============================================================== */}
          {activeTab === 'vault' && (() => {
            const syncEligiblePool =
              scopedEligibleLicensedTracks.length > 0
                ? scopedEligibleLicensedTracks
                : eligibleLicensedTracks;
            const totalEligibleCount = syncEligiblePool.length;
            const syncedLicensedCount = syncEligiblePool.filter((t) =>
              cachedTrackIds.has(t.id)
            ).length;
            const allFollowedArtistProfiles = allArtists.filter((a) =>
              followedArtists.includes(a.id)
            );

            return (
              <VaultScreen
                activeSubTab={vaultSubTab}
                onChangeSubTab={setVaultSubTab}
                allTracks={allTracks}
                likedTracks={scopedLikedTracks}
                recentlyPlayedTracks={scopedRecentlyPlayedTracks}
                customPlaylists={scopedCustomPlaylists}
                curatedPlaylists={modePlaylists}
                allAlbums={allAlbums}
                followedArtists={allFollowedArtistProfiles}
                customSongNames={customSongNames}
                favorites={favorites}
                cachedTrackIds={cachedTrackIds}
                offlineEntries={scopedOfflineEntriesList}
                offlineSyncProgress={offlineSyncProgress}
                totalEligibleOfflineCount={totalEligibleCount}
                syncedLicensedCount={syncedLicensedCount}
                currentTrack={resolvedCurrentTrack}
                isPlaying={isPlaying}
                playbackRate={playbackRate}
                selectedCuratedPlaylist={selectedPlaylist}
                activeCuratedPlaylistId={activePlaylistId}
                selectedAlbumId={selectedAlbumId}
                onSelectCuratedPlaylist={setSelectedPlaylist}
                onSelectAlbumId={setSelectedAlbumId}
                onPlayTrack={(t, q) => handleSelectTrack(t, q)}
                onPlayPause={handlePlayPause}
                onShuffleTracks={handleShuffleQueue}
                onPlayNext={handlePlayNext}
                onAddToQueue={handleAddToQueue}
                onToggleFavorite={handleToggleFavorite}
                onToggleCacheTrack={handleToggleCacheTrack}
                onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
                onCreateCustomPlaylist={handleCreateCustomPlaylist}
                onRenameCustomPlaylist={handleRenameCustomPlaylist}
                onDeleteCustomPlaylist={handleDeleteCustomPlaylist}
                onRenameSong={handleRenameSong}
                onRemoveFromHistory={handleRemoveFromHistory}
                onClearHistory={() => {
                  setRecentTrackIds([]);
                  showToast('Cleared listening history');
                }}
                onToggleFollowArtist={handleToggleFollowArtist}
                onOpenArtist={(artist) => {
                  setSelectedArtist(artist);
                  setActiveTab('artists');
                }}
                onPlayCuratedPlaylist={(pl, tracks) => {
                  setActivePlaylistId(pl.id);
                  if (tracks[0]) handleSelectTrack(tracks[0], tracks);
                }}
                onShuffleCuratedPlaylist={(pl, tracks) => {
                  setActivePlaylistId(pl.id);
                  handleShuffleQueue(tracks);
                }}
                onSyncOfflineStash={() => {
                  if (!offlineSyncProgress.active) {
                    void handleSyncFavoritePlaylistsOffline();
                  }
                }}
                onGoToExplore={() => setActiveTab('explore')}
                onGoToArtists={() => setActiveTab('artists')}
              />
            );
          })()}

          {/* ============================================================== */}
          {/* TAB 4: PROFILE & SETTINGS                                      */}
          {/* ============================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-5 animate-fade-in-up">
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
                    <span>Audio &amp; App Settings</span>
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
                    setSelectedLanguages(next);
                  }}
                  onUpdateLanguagesAndPickArtists={(next) => {
                    setSelectedLanguages(next);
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
                        ? 'Theme: Alpine Snow (Light)'
                        : pref === 'dark'
                          ? 'Theme: Midnight Ridge (Dark)'
                          : 'Theme: System Auto'
                    );
                  }}
                  regionAccentTintEnabled={regionAccentTintEnabled}
                  onToggleRegionAccentTint={handleToggleRegionAccentTint}
                  activeTintLabel={activeRegionTintInfo.label}
                  streamQuality={streamQuality}
                  onChangeStreamQuality={handleChangeStreamQuality}
                  audioSourceFilter={audioSourceFilter}
                  onChangeAudioSourceFilter={handleChangeAudioSourceFilter}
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
                  onClearCachedMetadata={handleClearCachedMetadata}
                  onResetAllPreferences={handleResetAllPreferences}
                />
              ) : (
                <div className="space-y-5">
                  <ProfileHubSection
                    selectedLanguages={selectedLanguages}
                    selectedArtists={selectedArtists}
                    allArtists={allArtists}
                    customLanguages={customLanguages}
                    onChangeSelectedLanguages={(next) => {
                      setSelectedLanguages(next);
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
                          ? 'Theme: Alpine Snow (Light)'
                          : 'Theme: Midnight Ridge (Dark)'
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
                  />

                  {/* 100% Free & Community-First Material Card */}
                  <section className="kafal-card rounded-3xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-2xl kafal-sync-pill flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                          100% Free &amp; Community-First
                        </span>
                        <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary leading-snug">
                          Kafal FM is 100% free forever — no ads, no subscriptions, built to celebrate Uttarakhandi &amp; world music.
                        </h3>
                        <p className="text-xs kafal-text-secondary leading-relaxed">
                          Every YouTube stream links directly to the original artist&apos;s official channel, and offline Vault saving is strictly reserved for Creative Commons and artist-approved independent releases.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setCommunityModal('submit-indie')}
                        className="px-4 py-2.5 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Music className="w-3.5 h-3.5" />
                        <span>Submit Your Song (Indie Artists)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCommunityModal('credits')}
                        className="px-4 py-2.5 rounded-xl kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Credits &amp; Copyright Policy</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleToggleBackgroundPlay}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press ${
                          backgroundPlayEnabled
                            ? 'kafal-sync-pill'
                            : 'kafal-feature-pill'
                        }`}
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>
                          Background Play: {backgroundPlayEnabled ? 'On' : 'Off'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void wakeLock.toggleWakeLock()}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press ${
                          wakeLock.isWakeLockActive
                            ? 'kafal-sync-pill'
                            : 'kafal-feature-pill'
                        }`}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>
                          Keep Screen Awake:{' '}
                          {wakeLock.isWakeLockActive ? 'On' : 'Off'}
                        </span>
                      </button>
                    </div>
                  </section>

                  {/* Full Admin & Profile Tab */}
                  <AdminAndProfileTab
                    theme={theme}
                    activeThemeName="Nanda Devi Glacier & Copper"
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
                    audioQuality={audioQuality}
                    onChangeAudioQuality={(q) => {
                      handleChangeStreamQuality(audioBitrateToStreamQuality(q));
                    }}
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
                      const stamped: Track = {
                        ...track,
                        addedAt:
                          typeof track.addedAt === 'number' && track.addedAt > 0
                            ? track.addedAt
                            : Date.now(),
                      };
                      setCustomTracks((prev) => [stamped, ...prev]);
                    }}
                    onAddAlbum={(album) => {
                      setCustomAlbums((prev) => [album, ...prev]);
                    }}
                    onExportBackup={handleExportBackup}
                    onImportBackupJson={handleImportBackupJson}
                  />
                </div>
              )}
            </div>
          )}
        </main>

        {/* FLOATING ALPINE SNOW / HIMALAYAN DARK COLLAPSIBLE MINI-PLAYER */}
        <FloatingMiniPlayer
          isDark={theme === 'nanda-devi-dark'}
          currentTrack={resolvedCurrentTrack}
          isPlaying={isPlaying}
          isFavorite={isCurrentFavorite}
          isNowPlayingOpen={isFullScreenOpen}
          isMiniPlayerCollapsed={isMiniPlayerCollapsed}
          onToggleCollapse={setIsMiniPlayerCollapsed}
          onDismissPlayer={handleDismissPlayer}
          onOpenFullPlayer={() => {
            setHasUserInitiatedPlayback(true);
            setIsFullScreenOpen(true);
          }}
          onPlayPause={handlePlayPause}
          onNextTrack={handleNextTrack}
          onPreviousTrack={handlePrevTrack}
          onSeek={handleSeek}
          onToggleFavorite={(e) => {
            if (resolvedCurrentTrack) {
              handleToggleFavorite(resolvedCurrentTrack.id, e);
            }
          }}
        />

        {/* MATERIAL 3 OPAQUE BOTTOM NAVIGATION BAR */}
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-0 inset-x-0 lg:sticky lg:bottom-0 z-40 bg-[var(--bg-surface)] border-t kafal-hairline shadow-[0_-4px_20px_rgba(0,0,0,0.06)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.35)]"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <div className="max-w-5xl mx-auto px-2 h-[66px] grid grid-cols-4 items-center">
            {(
              [
                { id: 'explore', label: 'Explore', icon: Compass },
                { id: 'artists', label: 'Artists', icon: Users },
                { id: 'vault', label: 'Vault', icon: Heart },
                { id: 'profile', label: 'Profile', icon: User },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    if (id !== 'artists') setSelectedArtist(null);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer kafal-press ${
                    active
                      ? 'kafal-accent-text font-bold'
                      : 'kafal-text-muted hover:kafal-text-primary font-medium'
                  }`}
                >
                  <span
                    className={`w-14 h-7 rounded-full flex items-center justify-center transition-all duration-200 ${
                      active ? 'kafal-tab-active' : 'bg-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-[19px] h-[19px] transition-transform duration-200 ${
                        active ? 'stroke-[2.4] scale-105' : 'stroke-[1.85]'
                      }`}
                    />
                  </span>
                  <span className="text-[10.5px] leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* PERSISTENT RIGHT-DOCK (Desktop) & FULL-SCREEN NOW PLAYING SHEET */}
      <Dossier360Sheet
        isDark={theme === 'nanda-devi-dark'}
        track={resolvedCurrentTrack}
        activeQueue={activeQueue}
        currentIndex={currentIndex}
        onSelectQueueIndex={handleSelectQueueIndex}
        allTracks={modeTracks}
        selectedLanguages={selectedLanguages}
        albums={allAlbums}
        isPlaying={isPlaying}
        isShuffle={isShuffle}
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
        onSelectEqPreset={(preset) => {
          setEqPreset(preset);
          try {
            localStorage.setItem(EQ_PRESET_KEY, preset);
          } catch {
            // ignore
          }
          showToast(`Equalizer: ${preset}`);
        }}
        backgroundPlayEnabled={backgroundPlayEnabled}
        onToggleBackgroundPlay={handleToggleBackgroundPlay}
        onShareTrack={handleSharePlayerTrack}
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

      {/* SPOTLIGHT SEARCH MODAL */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl kafal-canvas rounded-3xl border border-[var(--border-ink)] shadow-2xl p-4 sm:p-5 space-y-4 my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 kafal-accent-text" />
                <h3 className="font-display font-bold text-sm kafal-text-primary">
                  Search Kafal FM, YouTube &amp; Free Indie Audio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
                className="p-1.5 rounded-xl kafal-elevated kafal-text-secondary hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <SpotlightSearch
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              localMatches={localSearchMatches}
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
                handleSelectTrack(track);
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

            {/* Instant Local Matches inside Search Overlay */}
            {searchQuery.trim().length > 0 && localSearchMatches.length > 0 && (
              <div className="space-y-2 pt-2 border-t kafal-hairline">
                <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
                  In Kafal FM Catalog ({localSearchMatches.length})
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
                        handleSelectTrack(track);
                        setIsSearchOpen(false);
                      }}
                      onToggleFavorite={(e) =>
                        handleToggleFavorite(track.id, e)
                      }
                      onToggleCache={(e) => handleToggleCacheTrack(track, e)}
                      onAddToQueue={(e) => handleAddToQueue(track, e)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD SONG MODAL */}
      <AddSongModal
        isOpen={isAddSongOpen}
        onClose={() => setIsAddSongOpen(false)}
        onAddTrack={(track) => {
          const stamped: Track = {
            ...track,
            addedAt:
              typeof track.addedAt === 'number' && track.addedAt > 0
                ? track.addedAt
                : Date.now(),
          };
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
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <a
                    href={`mailto:Joshihimanshu199798@gmail.com?subject=${encodeURIComponent(
                      `Kafal FM Indie Song Submission — ${indieForm.songTitle || 'New Track'}`
                    )}&body=${encodeURIComponent(
                      `Artist: ${indieForm.artistName}\nSong: ${indieForm.songTitle}\nDialect: ${indieForm.dialect}\nLink: ${indieForm.youtubeOrAudioLink}\nLicense: ${indieForm.licenseNote}`
                    )}`}
                    className="text-xs font-bold kafal-accent-text hover:underline inline-flex items-center gap-1"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Or email Kafal FM</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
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
                    Offline Vault Eligibility:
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
                  const saved = setSelectedLanguages(draftQuickLanguages);
                  if (
                    exploreActiveLanguage !== 'all' &&
                    !saved.includes(exploreActiveLanguage)
                  ) {
                    setExploreActiveLanguage('all');
                  }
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
                  const saved = setSelectedLanguages(draftQuickLanguages);
                  if (
                    exploreActiveLanguage !== 'all' &&
                    !saved.includes(exploreActiveLanguage)
                  ) {
                    setExploreActiveLanguage('all');
                  }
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
          onConfirm={(pickedArtists) => {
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
