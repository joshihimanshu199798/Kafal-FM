import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  Compass,
  Flame,
  Disc3,
  Download,
  ExternalLink,
  Headphones,
  Heart,
  History,
  Home,
  ListMusic,
  Mail,
  MapPin,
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
  ShieldCheck,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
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
} from './data/cultureAndMediaData';
import {
  MULTI_LANGUAGE_ARTISTS,
  MULTI_LANGUAGE_ARTIST_META,
  MULTI_LANGUAGE_TRACKS,
  OTHER_LANGUAGE_PLAYLISTS,
  getArtistLanguageLabel,
  getTrackLanguageLabel,
  inferLanguageMetaFromText,
  isPahadiTrack,
  normalizeTrackLanguageMetadata,
} from './data/multiLanguageCatalog';
import { SpotlightCarousel } from './components/SpotlightCarousel';
import { CuratedPlaylistsList } from './components/CuratedPlaylistsList';
import { EditorialTrackRow } from './components/EditorialTrackRow';
import { LatestReleasesShelf } from './components/LatestReleasesShelf';
import { RecentlyPlayedShelf } from './components/RecentlyPlayedShelf';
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
import { RecommendedForYouShelf } from './components/RecommendedForYouShelf';
import { computeRecommendedTracks } from './utils/recommendations';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  runSmartLocalSearch,
  searchLiveYouTubeMatches,
} from './utils/smartSearch';
import {
  computeTrackFreshnessScore,
  getCurrentYear,
  getFreshFetchQueryForLanguage,
  isClassicOrRetroTrack,
  rankPlaylistsByFreshness,
  sortTracksNewestFirst,
} from './utils/freshnessEngine';
import {
  discoverInternetSong360,
  fetchAndEnrichDossier360,
} from './utils/dossierClient';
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
import { sanitizeSingleTrackQueue } from './utils/queueUtils';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useWakeLock } from './hooks/useWakeLock';

type MainTab = 'explore' | 'artists' | 'vault' | 'profile';
type VisualStyle =
  | 'rnd_82517_dark_light'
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
    id: 'rnd_82517_dark_light',
    name: 'Vesper Slate (Light)',
    subtitle: 'Auto-generated Light companion',
    defaultMode: 'nanda-devi-light',
    swatches: ['#E5E5F9', '#5640B8', '#9D29B8'],
    metaColorLight: '#E5E5F9',
    metaColorDark: '#14121F',
  },
  {
    id: 'alpine-teal',
    name: 'Alpine Snow & Teal',
    subtitle: 'Crisp snow · Himalayan Teal & Saffron',
    defaultMode: 'nanda-devi-light',
    swatches: ['#F8FAFC', '#0F4C5C', '#E36414'],
    metaColorLight: '#F8FAFC',
    metaColorDark: '#0B1117',
  },
  {
    id: 'slate-saffron',
    name: 'Himalayan Slate',
    subtitle: 'Midnight slate · Glacial Teal & Saffron',
    defaultMode: 'nanda-devi-dark',
    swatches: ['#0B1117', '#2EC4B6', '#FF7B29'],
    metaColorLight: '#F8FAFC',
    metaColorDark: '#0B1117',
  },
  {
    id: 'glacier-copper',
    name: 'Nanda Devi Glacier',
    subtitle: 'Ice blue · Glacial Cyan & Copper',
    defaultMode: 'nanda-devi-light',
    swatches: ['#F0F7FA', '#0284C7', '#C2592B'],
    metaColorLight: '#F0F7FA',
    metaColorDark: '#0C161D',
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
  | 'ai-mood'
  | 'atlas'
  | 'radio';
type VaultSubTab = 'liked' | 'offline' | 'playlists' | 'history' | 'ai-mix';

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
    track.folkForm,
    track.era,
    track.albumTitle,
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

const THEME_STORAGE_KEY = 'kafal_fm_theme_v3';
const STYLE_STORAGE_KEY = 'kafal_fm_visual_style_v2';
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

interface SavedCustomPlaylist {
  id: string;
  name: string;
  description: string;
  curatorNote?: string;
  moodTags?: string[];
  trackIds: string[];
  createdAt: number;
}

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
  addedAtTimestamp?: number
): Track {
  const inferred = inferLanguageMetaFromText(
    `${item.title} ${item.channel} ${artistOverride?.name || ''} ${genreLabel || ''}`
  );
  const artistRegion = artistOverride?.region;
  const artistIsNonPahadi =
    artistRegion === 'Hindi' ||
    artistRegion === 'Punjabi' ||
    artistRegion === 'English';

  const region =
    artistRegion ||
    (inferred.language === 'Uttarakhandi' ? 'Garhwali' : inferred.language);
  const language: Track['language'] = artistOverride
    ? artistIsNonPahadi
      ? artistRegion
      : 'Uttarakhandi'
    : inferred.language;
  const languageGroup = artistOverride
    ? artistOverride.languageGroup || (artistIsNonPahadi ? 'other' : 'pahadi')
    : inferred.languageGroup;
  const languageLabel =
    artistOverride?.languageLabel ||
    (artistIsNonPahadi ? artistRegion : inferred.languageLabel);

  const rawTrack: Track = {
    id: `yt-${item.videoId}`,
    title: item.title,
    devanagariTitle: item.title,
    artist: artistOverride?.name || item.channel || 'Artist',
    artistId: artistOverride?.id || 'new-wave-2026',
    albumId: 'album-2026-drops',
    albumTitle: `${item.channel || 'Live YouTube'} Session`,
    releaseYear: String(new Date().getFullYear()),
    releaseDateTag: 'New Drop',
    isLatestRelease: true,
    addedAt: addedAtTimestamp ?? Date.now(),
    valley:
      languageGroup === 'pahadi'
        ? `${region}, Uttarakhand`
        : `${languageLabel} Music`,
    era: 'Modern Indie',
    region,
    language,
    languageGroup,
    languageLabel,
    folkForm:
      genreLabel ||
      (languageGroup === 'pahadi' ? 'Lok Geet' : languageLabel),
    instruments:
      languageGroup === 'pahadi'
        ? ['Bansuri', 'Dhol-Damau']
        : ['Vocals', 'Acoustic'],
    youtubeId: item.videoId,
    thumbnailUrl: item.thumbnail,
    license: 'YouTube-Stream',
    allowOffline: false,
    durationSeconds: item.durationSeconds || 240,
    moods: ['roadtrip'],
    culturalNote: `Discovered live from ${item.channel || 'YouTube'}${genreLabel ? ` (${genreLabel})` : ''}. Open Track Info to enrich credits and background story.`,
    lyrics: {
      devanagari: [item.title, `${item.channel || 'Official Stream'}`],
      romanized: [item.title, `${item.channel || 'Official Stream'}`],
      meaning: [
        `${item.title} performed by ${artistOverride?.name || item.channel}.`,
      ],
    },
    credits: {
      leadSingers: artistOverride?.name || item.channel || 'Artist',
      coSingers: '',
      lyricist: 'Original',
      composer: artistOverride?.name || item.channel || 'Artist',
      arranger: 'Official Release',
      studio: item.channel || 'YouTube',
      label: item.channel || 'Official Channel',
      director: 'Official',
      cast: artistOverride?.name || item.channel || 'Artist',
    },
    behindTheScenes: {
      originAndInspiration: `Streamed directly from ${item.channel || 'YouTube'}.`,
      makingAndAnecdotes: 'Tap "Refresh Web Dossier" to fetch complete credits & song story.',
    },
    glossary: [],
    musicology: {
      folkFormDescription: `${genreLabel || languageLabel} music stream.`,
      bpm: 112,
      taal: 'Dadra / Modern',
      raagInfluence: 'Melodic',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: true,
  };

  return normalizeTrackLanguageMetadata(rawTrack);
}

function buildTrackFromGlobalFreeMatch(item: GlobalFreeTrackMatch): Track {
  const inferred = inferLanguageMetaFromText(`${item.title} ${item.artist}`);
  return {
    id: `free-${item.id}`,
    title: item.title,
    devanagariTitle: item.title,
    artist: item.artist,
    artistId: 'new-wave-2026',
    albumId: 'album-indie-fusion',
    albumTitle: `${item.sourceName} Open Archive`,
    releaseYear: String(new Date().getFullYear()),
    releaseDateTag: 'Open License',
    valley: inferred.languageLabel,
    era: 'Modern Indie',
    region:
      inferred.language === 'Uttarakhandi' ? 'Garhwali' : inferred.language,
    language: inferred.language,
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
    culturalNote: `Copyright-free indie track via ${item.sourceName} (${item.license}). Offline Vault save enabled.`,
    lyrics: {
      devanagari: [item.title],
      romanized: [item.title],
      meaning: [`${item.title} by ${item.artist} (${item.license})`],
    },
    credits: {
      leadSingers: item.artist,
      coSingers: '',
      lyricist: item.artist,
      composer: item.artist,
      arranger: item.sourceName,
      studio: item.sourceName,
      label: item.license,
      director: item.artist,
      cast: item.artist,
    },
    behindTheScenes: {
      originAndInspiration: `Open-licensed recording published on ${item.sourceName}.`,
      makingAndAnecdotes: `Licensed under ${item.license}.`,
    },
    glossary: [],
    musicology: {
      folkFormDescription: `Independent open-licensed recording from ${item.sourceName}.`,
      bpm: 110,
      taal: '4/4',
      raagInfluence: 'Indie',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: true,
  };
}

export function App() {
  // --------------------------------------------------------------------------
  // 1. THEME, STYLE & LANGUAGE MODE STATE
  // --------------------------------------------------------------------------
  const [theme, setTheme] = useState<KafalTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'nanda-devi-light' || saved === 'nanda-devi-dark') {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'nanda-devi-light';
  });

  const [visualStyle, setVisualStyle] = useState<VisualStyle>(() => {
    try {
      const saved = localStorage.getItem(STYLE_STORAGE_KEY);
      if (
        saved === 'rnd_82517_dark_light' ||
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
    return 'rnd_82517_dark_light';
  });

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

  const hasInitialFreshFetchedRef = useRef(false);
  const exploreCatalogSectionRef = useRef<HTMLElement | null>(null);

  // Sync theme & visual style to <html> element and browser theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-style', visualStyle);
    if (theme === 'nanda-devi-dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const preset =
      THEME_PRESETS.find((p) => p.id === visualStyle) || THEME_PRESETS[0];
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
  }, [theme, visualStyle]);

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
    safeReadJson<string[]>(FAVORITES_STORAGE_KEY, [
      TRACKS[0]?.id,
      TRACKS[1]?.id,
      TRACKS[2]?.id,
    ].filter(Boolean))
  );
  const [followedArtists, setFollowedArtists] = useState<string[]>(() =>
    safeReadJson<string[]>(FOLLOWED_ARTISTS_KEY, [
      'narendra-singh-negi',
      'priyanka-meher',
      'pappu-karki',
    ])
  );
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>(() =>
    safeReadJson<string[]>(RECENT_TRACKS_KEY, [])
  );
  const [playCounts, setPlayCounts] = useState<Record<string, number>>(() =>
    safeReadJson<Record<string, number>>(PLAY_COUNTS_KEY, {})
  );

  useEffect(() => {
    try {
      localStorage.setItem(PLAY_COUNTS_KEY, JSON.stringify(playCounts));
    } catch {
      // ignore
    }
  }, [playCounts]);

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

  // Unified catalog pool (custom/live-fetched tracks win dedupe to preserve newest `addedAt` timestamp)
  const allTracks = useMemo(() => {
    const combined = mergeUniqueTracks(customTracks, [
      ...TRACKS,
      ...MULTI_LANGUAGE_TRACKS,
    ]);
    return combined.map((t) => {
      const merged = trackOverrides[t.id] ? { ...t, ...trackOverrides[t.id] } : t;
      return normalizeTrackLanguageMetadata(merged);
    });
  }, [customTracks, trackOverrides]);

  const allArtists = useMemo(
    () =>
      mergeUniqueArtists(
        [...ARTISTS, ...MULTI_LANGUAGE_ARTISTS],
        customArtists
      ),
    [customArtists]
  );

  const allAlbums = useMemo(() => {
    const map = new Map<string, Album>();
    for (const a of ALBUMS) map.set(a.id, a);
    for (const a of customAlbums) map.set(a.id, a);
    return Array.from(map.values());
  }, [customAlbums]);

  // Unified "All Songs" pool sorted strictly newest-first (newly fetched & latest releases at the top)
  const modeTracks = useMemo(
    () => sortTracksNewestFirst(allTracks),
    [allTracks]
  );

  // Classic, retro & evergreen subset for the Cassettes sub-panel
  const retroVaultTracks = useMemo(
    () => modeTracks.filter((t) => isClassicOrRetroTrack(t)),
    [modeTracks]
  );

  const modeArtists = allArtists;

  const allCuratedPlaylists = useMemo(
    () => [...CURATED_PLAYLISTS, ...OTHER_LANGUAGE_PLAYLISTS],
    []
  );

  const modePlaylists = useMemo(
    () => rankPlaylistsByFreshness(allCuratedPlaylists, allTracks, 'All'),
    [allCuratedPlaylists, allTracks]
  );

  // --------------------------------------------------------------------------
  // 3. PLAYBACK ENGINE, QUEUE & FULL-SCREEN DOSSIER STATE
  // --------------------------------------------------------------------------
  const [currentTrack, setCurrentTrack] = useState<Track>(
    () => TRACKS[0]
  );
  const [queue, setQueue] = useState<Track[]>(() =>
    sanitizeSingleTrackQueue(TRACKS)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const isLoop = repeatMode === 'one';
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(TRACKS[0]?.durationSeconds || 240);
  const [volume] = useState(92);
  const [isMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [seekRequest, setSeekRequest] = useState<{
    time: number;
    timestamp: number;
  } | null>(null);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('clean-embed');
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
  const [requestedDossierTab, setRequestedDossierTab] = useState<{
    tab: DossierTabId;
    nonce: number;
  } | null>(null);
  const [activeMediaOverride, setActiveMediaOverride] = useState<{
    title: string;
    youtubeId?: string;
    searchQuery: string;
  } | null>(null);
  const [isEnrichingWeb, setIsEnrichingWeb] = useState(false);
  const [webSources, setWebSources] = useState<GroundedSource[]>([]);
  const [activeMix, setActiveMix] = useState<PahadiMixResult | null>(null);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activeRadioStationId, setActiveRadioStationId] = useState<
    string | null
  >(null);

  // Sync currentTrack with any enriched trackOverrides
  const resolvedCurrentTrack = useMemo(() => {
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
  const [audioQuality, setAudioQuality] = useState<
    '96kbps' | '192kbps' | '320kbps'
  >(() => {
    try {
      const saved = localStorage.getItem(AUDIO_QUALITY_KEY);
      if (saved === '96kbps' || saved === '192kbps' || saved === '320kbps') {
        return saved;
      }
    } catch {
      // ignore
    }
    return '192kbps';
  });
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

  // Unified Sleep Timer Countdown
  useEffect(() => {
    if (sleepTimerMode === 'off' || sleepTimerMode === 'end-of-song') {
      setSleepTimeRemainingSec(null);
      return;
    }
    setSleepTimeRemainingSec(sleepTimerMode * 60);
    const interval = window.setInterval(() => {
      setSleepTimeRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setIsPlaying(false);
          setSleepTimerMode('off');
          showToast('Sleep timer paused playback');
          return null;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sleepTimerMode, showToast]);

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
  const [activeTab, setActiveTab] = useState<MainTab>('explore');
  const [exploreSongQuery, setExploreSongQuery] = useState('');
  const [selectedExploreGenres, setSelectedExploreGenres] = useState<string[]>(
    []
  );
  const [exploreSortBy, setExploreSortBy] = useState<
    'newest' | 'most-played' | 'alphabetical'
  >('newest');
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
  const [artistSongCounts, setArtistSongCounts] = useState<
    Record<string, number>
  >({});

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

  // Initial background fetch of latest releases (prepended newest-first without language restrictions)
  useEffect(() => {
    if (isOffline || hasInitialFreshFetchedRef.current) return;
    hasInitialFreshFetchedRef.current = true;

    let cancelled = false;
    const currentYear = String(getCurrentYear());
    const freshQuery = getFreshFetchQueryForLanguage('All');
    searchLiveYouTubeMatches(freshQuery, [])
      .then((matches) => {
        if (cancelled || !matches || matches.length === 0) return;
        const baseTs = Date.now();
        const freshTracks = matches.slice(0, 4).map((item, idx) => {
          const built = buildTrackFromLiveMatch(
            item,
            undefined,
            undefined,
            baseTs - idx
          );
          return {
            ...built,
            releaseYear: currentYear,
            releaseDateTag: `${currentYear} Drop`,
            isLatestRelease: true,
          };
        });
        setCustomTracks((prev) => mergeUniqueTracks(freshTracks, prev));
      })
      .catch(() => {
        // Silent background freshness refresh; catalog remains ready
      });

    return () => {
      cancelled = true;
    };
  }, [isOffline]);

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
  }, []);

  const handleSelectTrack = useCallback(
    (track: Track, customQueue?: Track[], startAtSeconds?: number) => {
      setCurrentTrack(track);
      setIsPlaying(true);
      setActiveMediaOverride(null);
      setDuration(track.durationSeconds || 240);
      lastTimeUpdateRef.current = startAtSeconds || 0;
      setCurrentTime(startAtSeconds || 0);
      if (typeof startAtSeconds === 'number' && startAtSeconds > 0) {
        setSeekRequest({ time: startAtSeconds, timestamp: Date.now() });
      }
      setActiveMix((prev) =>
        prev && prev.isPahadiMix !== isPahadiTrack(track) ? null : prev
      );
      recordRecentlyPlayed(track);
      setPlayCounts((prev) => ({
        ...prev,
        [track.id]: (prev[track.id] || 0) + 1,
      }));

      // Keep single-track queue clean, deduped, and unified newest-first
      const sourceQueue =
        customQueue && customQueue.length > 0 ? customQueue : modeTracks;

      const sanitized = sanitizeSingleTrackQueue([track, ...sourceQueue]);
      setQueue(sanitized.length > 0 ? sanitized : [track]);

      // Auto-cache offline only if ToS-compliant (allowOffline: true)
      if (autoCacheEnabled && canSaveTrackOffline(track)) {
        try {
          cacheTrackInLocalStorage(track);
          setOfflineCachedMap(getAllOfflineCachedTracks());
        } catch {
          // ignore
        }
      }

      // Enrich 360° dossier in background when needed
      setWebSources(track.sources || []);
      fetchAndEnrichDossier360(track, false)
        .then((res) => {
          if (res.sources.length > 0) setWebSources(res.sources);
          if (res.track !== track) {
            setTrackOverrides((prev) => ({
              ...prev,
              [track.id]: { ...prev[track.id], ...res.track },
            }));
          }
        })
        .catch(() => {});
    },
    [modeTracks, autoCacheEnabled, recordRecentlyPlayed]
  );

  const handlePlayPause = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const handleNextTrack = useCallback(() => {
    const activeQueue = queue.length > 0 ? queue : modeTracks;
    if (activeQueue.length === 0) return;

    const currentIdx = activeQueue.findIndex(
      (t) => t.id === resolvedCurrentTrack.id
    );
    let nextTrack: Track;
    if (isShuffle && activeQueue.length > 1) {
      let randIdx = Math.floor(Math.random() * activeQueue.length);
      if (randIdx === currentIdx) {
        randIdx = (currentIdx + 1) % activeQueue.length;
      }
      nextTrack = activeQueue[randIdx];
    } else {
      const nextIdx =
        currentIdx >= 0 ? (currentIdx + 1) % activeQueue.length : 0;
      nextTrack = activeQueue[nextIdx];
    }
    handleSelectTrack(nextTrack, activeQueue);
  }, [queue, modeTracks, resolvedCurrentTrack.id, isShuffle, handleSelectTrack]);

  const handlePrevTrack = useCallback(() => {
    if (currentTime > 4) {
      setCurrentTime(0);
      setSeekRequest({ time: 0, timestamp: Date.now() });
      return;
    }
    const activeQueue = queue.length > 0 ? queue : modeTracks;
    if (activeQueue.length === 0) return;
    const currentIdx = activeQueue.findIndex(
      (t) => t.id === resolvedCurrentTrack.id
    );
    const prevIdx =
      currentIdx > 0 ? currentIdx - 1 : Math.max(0, activeQueue.length - 1);
    handleSelectTrack(activeQueue[prevIdx], activeQueue);
  }, [currentTime, queue, modeTracks, resolvedCurrentTrack.id, handleSelectTrack]);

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
    if (sleepTimerMode === 'end-of-song') {
      setIsPlaying(false);
      setSleepTimerMode('off');
      showToast('Sleep timer paused at end of song');
      return;
    }
    if (repeatMode === 'one') {
      setCurrentTime(0);
      setSeekRequest({ time: 0, timestamp: Date.now() });
      setIsPlaying(true);
      return;
    }
    if (repeatMode === 'off' && !isShuffle) {
      const activeQueue = queue.length > 0 ? queue : modeTracks;
      const currentIdx = activeQueue.findIndex(
        (t) => t.id === resolvedCurrentTrack.id
      );
      if (currentIdx >= 0 && currentIdx === activeQueue.length - 1) {
        setIsPlaying(false);
        return;
      }
    }
    handleNextTrack();
  }, [
    sleepTimerMode,
    repeatMode,
    isShuffle,
    queue,
    modeTracks,
    resolvedCurrentTrack.id,
    handleNextTrack,
    showToast,
  ]);

  const handleSeek = useCallback((newSec: number) => {
    lastTimeUpdateRef.current = newSec;
    setCurrentTime(newSec);
    setSeekRequest({ time: newSec, timestamp: Date.now() });
  }, []);

  const handleTimeUpdate = useCallback(
    (time: number, dur: number) => {
      if (dur > 0 && Math.abs(dur - duration) >= 0.5) {
        setDuration(dur);
      }
      if (
        time === 0 ||
        Math.abs(time - lastTimeUpdateRef.current) >= 0.45
      ) {
        lastTimeUpdateRef.current = time;
        setCurrentTime(time);
      }
    },
    [duration]
  );

  const handlePlayNext = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        const base = prev.length > 0 ? prev : [resolvedCurrentTrack];
        const filtered = base.filter((item) => item.id !== track.id);
        const currentIdx = filtered.findIndex(
          (item) => item.id === resolvedCurrentTrack.id
        );
        const insertIdx = currentIdx >= 0 ? currentIdx + 1 : 0;
        return [
          ...filtered.slice(0, insertIdx),
          track,
          ...filtered.slice(insertIdx),
        ];
      });
      showToast(`Playing next: "${track.title}"`);
    },
    [resolvedCurrentTrack, showToast]
  );

  const handleAddToQueue = useCallback(
    (track: Track, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      setQueue((prev) => {
        const filtered = prev.filter((item) => item.id !== track.id);
        return [...filtered, track];
      });
      showToast(`Added "${track.title}" to Up Next`);
    },
    [showToast]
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
      if (clean.length === 0) return;
      const shuffled = [...clean].sort(() => Math.random() - 0.5);
      setIsShuffle(true);
      handleSelectTrack(shuffled[0], shuffled);
    },
    [handleSelectTrack]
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

  const handleRefreshWebDossier = useCallback(
    async (track: Track) => {
      setIsEnrichingWeb(true);
      try {
        const res = await fetchAndEnrichDossier360(track, true);
        setWebSources(res.sources);
        setTrackOverrides((prev) => ({
          ...prev,
          [track.id]: { ...prev[track.id], ...res.track },
        }));
        showToast(`Updated 360° dossier for "${track.title}"`);
      } finally {
        setIsEnrichingWeb(false);
      }
    },
    [showToast]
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
      setCustomTracks((prev) =>
        prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
      );
      setFavorites((prev) =>
        prev.includes(track.id) ? prev : [track.id, ...prev]
      );
      showToast(`Saved "${track.title}" to your Vault`);
    },
    [showToast]
  );

  const handleGeneratePahadiMix = useCallback(
    (playImmediately = false) => {
      const mix = generatePahadiMix({
        allTracks: modeTracks.length > 0 ? modeTracks : allTracks,
        selectedRegion: 'All',
        selectedEra: 'All',
        seedTrack: resolvedCurrentTrack,
        maxItems: 16,
      });
      setActiveMix(mix);
      const mixTracks = mix.items.map((item) => item.track);
      if (playImmediately && mixTracks.length > 0) {
        handleSelectTrack(mixTracks[0], mixTracks);
      }
      showToast(`Generated "${mix.title}" (${mixTracks.length} songs)`);
    },
    [allTracks, modeTracks, resolvedCurrentTrack, handleSelectTrack, showToast]
  );

  const handleTuneRadioStation = useCallback(
    (station: RadioStation) => {
      const pahadiPool = allTracks.filter(isPahadiTrack);
      let stationPool = pahadiPool;
      if (station.id === 'garhwali-classics') {
        stationPool = pahadiPool.filter((t) => t.region === 'Garhwali');
      } else if (station.id === 'kumaoni-jhora') {
        stationPool = pahadiPool.filter((t) => t.region === 'Kumaoni');
      } else if (station.id === 'modern-indie') {
        stationPool = pahadiPool.filter(
          (t) => t.isLatestRelease || t.era === 'Modern Indie'
        );
      } else if (station.id === 'jagar-devotional') {
        stationPool = pahadiPool.filter(
          (t) =>
            t.moods.includes('jagar') ||
            /jagar|bhajan|maangal/i.test(t.folkForm)
        );
      }
      const list = stationPool.length > 0 ? stationPool : pahadiPool;
      const shuffled = [...list].sort(() => Math.random() - 0.5);
      setActiveRadioStationId(station.id);
      if (shuffled[0]) {
        handleSelectTrack(shuffled[0], shuffled);
        showToast(`Tuned into ${station.name} (${station.frequency})`);
      }
    },
    [allTracks, handleSelectTrack, showToast]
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

  // Top 4 newest releases for Hero Spotlight Carousel
  const spotlightTracks = useMemo(() => modeTracks.slice(0, 4), [modeTracks]);

  // Personalized Recommended for You Shelf items
  const recommendedTracks = useMemo(
    () =>
      computeRecommendedTracks({
        allTracks,
        likedIds: favorites,
        recentTrackIds,
        playCounts,
        followedArtists,
        limit: 12,
      }),
    [allTracks, favorites, recentTrackIds, playCounts, followedArtists]
  );

  // Unified "All Songs" Catalog: ordered by sort option, filtered by multi-select genre pills & search query
  const filteredExploreTracks = useMemo(() => {
    const q = exploreSongQuery.trim().toLowerCase();
    let list = modeTracks;

    if (selectedExploreGenres.length > 0) {
      list = list.filter((t) =>
        selectedExploreGenres.some((genre) =>
          matchesExploreFeedFilter(t, genre)
        )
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

    if (exploreSortBy === 'newest') {
      return list;
    }

    const sorted = [...list].sort((a, b) => {
      if (exploreSortBy === 'most-played') {
        const scoreA =
          (playCounts[a.id] || 0) * 100 + computeTrackFreshnessScore(a);
        const scoreB =
          (playCounts[b.id] || 0) * 100 + computeTrackFreshnessScore(b);
        return scoreB - scoreA;
      }
      if (exploreSortBy === 'alphabetical') {
        return a.title.localeCompare(b.title);
      }
      return 0;
    });

    return sorted;
  }, [
    modeTracks,
    selectedExploreGenres,
    exploreSongQuery,
    exploreSortBy,
    playCounts,
  ]);

  const showClearAllExploreFilters =
    exploreSongQuery.trim().length > 0 && selectedExploreGenres.length > 0;

  const handleClearAllExploreFilters = useCallback(() => {
    setExploreSongQuery('');
    setSelectedExploreGenres([]);
  }, []);

  const handleToggleExploreGenre = useCallback((genre: string) => {
    if (genre === 'All Songs' || genre === 'All') {
      setSelectedExploreGenres([]);
      return;
    }
    setSelectedExploreGenres((prev) => {
      const exists = prev.some(
        (g) => g.toLowerCase() === genre.toLowerCase()
      );
      if (exists) {
        return prev.filter((g) => g.toLowerCase() !== genre.toLowerCase());
      }
      return [...prev, genre];
    });
  }, []);

  const exploreGenreChips = useMemo(() => {
    const base: string[] = [...EXPLORE_FEED_FILTERS];
    const extras = selectedExploreGenres.filter(
      (g) =>
        g &&
        g !== 'All' &&
        !base.some((name) => name.toLowerCase() === g.toLowerCase())
    );
    if (extras.length > 0) {
      return ['All Songs', ...extras, ...base.slice(1)];
    }
    return base;
  }, [selectedExploreGenres]);

  const filteredPlaylists = modePlaylists;

  const latestFreshDrops = useMemo(() => modeTracks.slice(0, 12), [modeTracks]);

  const recentlyPlayedTracks = useMemo(
    () =>
      recentTrackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
        .slice(0, 16),
    [recentTrackIds, allTracks]
  );

  const scopedRecentlyPlayedTracks = recentlyPlayedTracks;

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

  const scopedFollowedArtists = useMemo(
    () => allArtists.filter((a) => followedArtists.includes(a.id)),
    [allArtists, followedArtists]
  );

  const filteredArtists = useMemo(() => {
    const q = artistQuery.trim().toLowerCase();
    return modeArtists.filter((artist) => {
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
  }, [modeArtists, artistOnlyFollowing, followedArtists, artistQuery]);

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
      const newTracks = matches.map((m, idx) => {
        const t = buildTrackFromLiveMatch(
          m,
          undefined,
          undefined,
          baseTs - idx
        );
        if (yearLabel) t.releaseYear = yearLabel;
        return t;
      });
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
    const payload = {
      exportedAt: new Date().toISOString(),
      favorites,
      followedArtists,
      customTracks,
      customArtists,
      customAlbums,
      customPlaylists,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kafal-fm-vault-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported Kafal FM Vault backup JSON');
  }, [
    favorites,
    followedArtists,
    customTracks,
    customArtists,
    customAlbums,
    customPlaylists,
    showToast,
  ]);

  const handleImportBackupJson = useCallback(
    (jsonText: string): boolean => {
      try {
        const parsed = JSON.parse(jsonText) as Partial<{
          favorites: string[];
          followedArtists: string[];
          customTracks: Track[];
          customArtists: ArtistProfile[];
          customAlbums: Album[];
          customPlaylists: SavedCustomPlaylist[];
        }>;
        if (Array.isArray(parsed.favorites)) setFavorites(parsed.favorites);
        if (Array.isArray(parsed.followedArtists)) {
          setFollowedArtists(parsed.followedArtists);
        }
        if (Array.isArray(parsed.customTracks)) {
          setCustomTracks((prev) =>
            mergeUniqueTracks(prev, parsed.customTracks || [])
          );
        }
        if (Array.isArray(parsed.customArtists)) {
          setCustomArtists((prev) =>
            mergeUniqueArtists(prev, parsed.customArtists || [])
          );
        }
        if (Array.isArray(parsed.customAlbums)) {
          setCustomAlbums(parsed.customAlbums);
        }
        if (Array.isArray(parsed.customPlaylists)) {
          setCustomPlaylists(parsed.customPlaylists);
        }
        showToast('Restored Kafal FM Vault backup');
        return true;
      } catch {
        return false;
      }
    },
    [showToast]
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
    const isDirectAudio = /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(
      indieForm.youtubeOrAudioLink.trim()
    );
    const ytMatch = indieForm.youtubeOrAudioLink.match(
      /(?:v=|youtu\.be\/|embed\/|shorts\/|^)([a-zA-Z0-9_-]{11})/
    );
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
      youtubeId: !isDirectAudio && ytMatch ? ytMatch[1] : '',
      audioUrl: isDirectAudio ? indieForm.youtubeOrAudioLink.trim() : undefined,
      license: 'Artist-Approved',
      allowOffline: true,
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
  const isCurrentFavorite = favorites.includes(resolvedCurrentTrack.id);

  const playerSourceContext = useMemo<PlayerSourceContext>(() => {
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

  return (
    <div className="min-h-dvh kafal-canvas kafal-text-primary flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden">
      {/* MAIN APP COLUMN */}
      <div className="flex-1 flex flex-col min-w-0 lg:h-dvh lg:overflow-y-auto">
        {/* TOP HEADER BAR (Mobile-Responsive with 40px+ Touch Targets & Clean Spacing) */}
        <header className="sticky top-0 z-30 kafal-glass border-b kafal-hairline">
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
                  Himalayan &amp; Independent Music Radio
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
                            setTheme(preset.defaultMode);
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

              {/* Light / Dark Mode Toggle (Borderless 44px Icon Button) */}
              <button
                type="button"
                onClick={() =>
                  setTheme((prev) =>
                    prev === 'nanda-devi-light'
                      ? 'nanda-devi-dark'
                      : 'nanda-devi-light'
                  )
                }
                title={
                  theme === 'nanda-devi-light'
                    ? 'Switch to Dark Mode'
                    : 'Switch to Light Mode'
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

          {/* Optional PWA Install Prompt */}
          {pwa.isInstallable && !pwa.isInstalled && !pwa.isDismissed && (
            <div className="px-4 py-1.5 kafal-elevated border-t kafal-hairline flex items-center justify-center gap-3 text-xs">
              <span className="font-semibold kafal-text-secondary">
                Install Kafal FM as an app for faster access
              </span>
              <button
                type="button"
                onClick={() => void pwa.install()}
                className="px-2.5 py-0.5 rounded-lg kafal-btn-primary text-[11px] font-bold cursor-pointer"
              >
                Install
              </button>
              <button
                type="button"
                onClick={pwa.dismissBanner}
                aria-label="Dismiss install banner"
                className="kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </header>

        {/* MAIN SCROLLABLE CONTENT */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-3.5 sm:px-6 pt-4 pb-48 space-y-7">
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
                    allTracks={allTracks}
                    allArtists={allArtists}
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
              ) : (
                <>
                  {/* 0. Recommended For You Horizontal Shelf */}
                  <RecommendedForYouShelf
                    items={recommendedTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    favorites={favorites}
                    hasPersonalizedHistory={
                      favorites.length > 0 || recentTrackIds.length > 0
                    }
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onToggleFavorite={handleToggleFavorite}
                  />

                  {/* 1. Immersive Featured Spotlight Carousel (Newest First) */}
                  <SpotlightCarousel
                    tracks={spotlightTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    badgePrefix="NEW"
                    sectionAriaLabel="Featured Releases"
                    onSelectTrack={(track, q) => handleSelectTrack(track, q)}
                    onPlayPause={handlePlayPause}
                  />

                  {/* 2. 3-Column Bento Quick-Action Grid ("Live FM", "Cassettes", "AI Mix") */}
                  <div className="grid grid-cols-3 gap-2.5">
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
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider kafal-accent-text">
                          <span className="w-1.5 h-1.5 rounded-full kafal-sync-dot animate-pulse" />
                          <span>Live</span>
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate">
                          Live FM
                        </p>
                        <p className="text-[10.5px] kafal-text-muted truncate">
                          Non-Stop Radio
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
                            <span>Uttarakhand Live FM Radio Stations</span>
                          </h3>
                          <p className="text-xs kafal-text-muted">
                            Non-stop curated streams by valley, genre &amp; era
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
                        {RADIO_STATIONS.map((st) => {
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
                            {retroVaultTracks.map((track) => (
                              <EditorialTrackRow
                                key={track.id}
                                track={track}
                                isCurrent={resolvedCurrentTrack.id === track.id}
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
                        albums={allAlbums}
                        allTracks={allTracks}
                        selectedAlbumId={selectedAlbumId}
                        onSelectAlbum={setSelectedAlbumId}
                        currentTrack={resolvedCurrentTrack}
                        isPlaying={isPlaying}
                        onSelectTrack={(t) => handleSelectTrack(t)}
                      />
                    </section>
                  )}

                  {exploreSubPanel === 'ai-mood' && (
                    <section className="animate-fade-in-up">
                      <AiMoodPlaylistGenerator
                        allTracks={modeTracks.length > 0 ? modeTracks : allTracks}
                        currentTrack={resolvedCurrentTrack}
                        isPlaying={isPlaying}
                        onSelectTrack={(t, q) => handleSelectTrack(t, q)}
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
                          showToast(`Saved "${pl.name}" to Vault`);
                        }}
                      />
                    </section>
                  )}

                  {exploreSubPanel === 'atlas' && (
                    <section className="animate-fade-in-up">
                      <SonicAtlasMap
                        allTracks={allTracks.filter(isPahadiTrack)}
                        onPlayValleyQueue={(tracks, valleyName) => {
                          if (tracks[0]) {
                            handleSelectTrack(tracks[0], tracks);
                            showToast(`Playing ${valleyName} valley queue`);
                          }
                        }}
                      />
                    </section>
                  )}

                  {/* 3. Curated Playlists */}
                  <CuratedPlaylistsList
                    playlists={filteredPlaylists}
                    allTracks={allTracks}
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
                      if (tracks[0]) handleSelectTrack(tracks[0], tracks);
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
                    allTracks={allTracks}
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
                          •{' '}
                          {exploreSortBy === 'most-played'
                            ? 'Most played'
                            : exploreSortBy === 'alphabetical'
                            ? 'Alphabetical'
                            : 'Newest first'}
                          {selectedExploreGenres.length > 0
                            ? ` • ${selectedExploreGenres.length} genre${selectedExploreGenres.length > 1 ? 's' : ''}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="relative flex items-center">
                          <ArrowUpDown className="w-3.5 h-3.5 kafal-accent-text absolute left-3 pointer-events-none" />
                          <select
                            aria-label="Sort by"
                            value={exploreSortBy}
                            onChange={(e) =>
                              setExploreSortBy(
                                e.target.value as
                                  | 'newest'
                                  | 'most-played'
                                  | 'alphabetical'
                              )
                            }
                            className="pl-8 pr-7 py-1.5 rounded-full kafal-feature-pill text-xs font-bold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40 cursor-pointer"
                          >
                            <option value="newest">Sort: Newest first</option>
                            <option value="most-played">Sort: Most played</option>
                            <option value="alphabetical">Sort: Alphabetical</option>
                          </select>
                        </div>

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

                    {/* Quick Search Input + Multi-Select Genre/Mood Filter Row (Zero Language Dropdowns) */}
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
                      <div
                        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                        role="group"
                        aria-label="Filter songs by one or more genres"
                      >
                        {exploreGenreChips.map((genre) => {
                          const isAllChip = genre === 'All Songs';
                          const active = isAllChip
                            ? selectedExploreGenres.length === 0
                            : selectedExploreGenres.some(
                                (g) => g.toLowerCase() === genre.toLowerCase()
                              );
                          return (
                            <button
                              key={genre}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleToggleExploreGenre(genre)}
                              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press flex items-center gap-1.5 border ${
                                active
                                  ? 'kafal-btn-primary border-[var(--accent-primary)]'
                                  : 'kafal-elevated kafal-text-secondary border-[var(--border-hairline)] hover:kafal-text-primary'
                              }`}
                            >
                              {!isAllChip && active && (
                                <Check className="w-3 h-3 shrink-0" />
                              )}
                              <span>{genre}</span>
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
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {filteredExploreTracks.map((track) => (
                          <EditorialTrackRow
                            key={track.id}
                            track={track}
                            isCurrent={resolvedCurrentTrack.id === track.id}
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

                  {/* 6. Latest Releases Shelf */}
                  <LatestReleasesShelf
                    latestTracks={latestFreshDrops}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    onSelectTrack={(t) =>
                      handleSelectTrack(t, latestFreshDrops)
                    }
                    onPlayAllNewDrops={(tracks) => {
                      if (tracks[0]) handleSelectTrack(tracks[0], tracks);
                    }}
                    onAddFetched2026Drops={(matches) =>
                      handleAddDiscoveredMatches(
                        matches,
                        String(getCurrentYear())
                      )
                    }
                  />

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
                    setSelectedExploreGenres([genre]);
                    showToast(`Filtered Explore by genre: ${genre}`);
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
                  {/* Header */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
                        Voices &amp; Creators
                      </p>
                      <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
                        All Artists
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

                  {/* Featured Top Artist Spotlight Card with "Play Artist Mix" CTA */}
                  {filteredArtists.length > 0 && (() => {
                    const spotlightArtist = filteredArtists[0];
                    const spotlightMeta =
                      ARTIST_EXTENDED_META[spotlightArtist.id] ||
                      MULTI_LANGUAGE_ARTIST_META[spotlightArtist.id];
                    const spotlightTracks = allTracks.filter(
                      (t) =>
                        t.artistId === spotlightArtist.id ||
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
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 ring-2 ring-[var(--accent-primary)]/25 shadow-md cursor-pointer kafal-press"
                          >
                            <TrackArtwork
                              videoId={spotlightArtist.photoVideoId}
                              region={spotlightArtist.region}
                              alt={spotlightArtist.name}
                              artist={spotlightArtist.name}
                              className="w-full h-full"
                              imgClassName="w-full h-full object-cover"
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
                                    handleSelectTrack(pool[0], pool);
                                  }
                                }}
                                className="px-3.5 py-1.5 rounded-full kafal-highlight-bg text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer kafal-press"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Play Artist Mix</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedArtist(spotlightArtist)}
                                className="px-3 py-1.5 rounded-full kafal-elevated text-xs font-semibold kafal-text-primary cursor-pointer kafal-press"
                              >
                                Profile
                              </button>
                            </div>
                          </div>
                        </div>
                      </section>
                    );
                  })()}

                  {/* Compact Artist Controls (Synced to Global Language Bar) */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setArtistOnlyFollowing((prev) => !prev)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all flex items-center gap-1.5 kafal-press ${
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
                    <span className="text-[11px] font-semibold kafal-text-muted kafal-tabular">
                      {filteredArtists.length} artist
                      {filteredArtists.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {/* Artists Grid */}
                  {filteredArtists.length === 0 ? (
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
                          }}
                          className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                      {filteredArtists.map((artist) => {
                        const meta =
                          ARTIST_EXTENDED_META[artist.id] ||
                          MULTI_LANGUAGE_ARTIST_META[artist.id];
                        const isFollowing = followedArtists.includes(artist.id);
                        const localCount = allTracks.filter(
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
                              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden ring-2 ring-[var(--border-hairline)] group-hover:ring-[var(--accent-primary)] transition-all">
                                <TrackArtwork
                                  videoId={artist.photoVideoId}
                                  region={artist.region}
                                  alt={artist.name}
                                  artist={artist.name}
                                  className="w-full h-full rounded-full"
                                  imgClassName="w-full h-full object-cover scale-105 group-hover:scale-110 transition-transform duration-300"
                                />
                              </div>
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
                              {artist.devanagariName &&
                                artist.devanagariName !== artist.name && (
                                  <p className="font-devanagari text-[11px] kafal-text-muted truncate">
                                    {artist.devanagariName}
                                  </p>
                                )}
                            </div>

                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              <span className="text-[10.5px] font-semibold kafal-text-muted kafal-tabular">
                                {meta?.monthlyListeners
                                  ? `${meta.monthlyListeners} listeners`
                                  : `${displayCount} songs`}
                              </span>
                            </div>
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
          {/* TAB 3: VAULT (Liked, Offline Sync Badge, Playlists, History)   */}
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
            const syncProgressPct = offlineSyncProgress.active
              ? offlineSyncProgress.total > 0
                ? Math.round(
                    (offlineSyncProgress.completed /
                      offlineSyncProgress.total) *
                      100
                  )
                : 0
              : totalEligibleCount > 0
                ? Math.round((syncedLicensedCount / totalEligibleCount) * 100)
                : 0;
            const isFullySynced =
              !offlineSyncProgress.active &&
              totalEligibleCount > 0 &&
              syncedLicensedCount >= totalEligibleCount;

            return (
              <div className="space-y-5 animate-fade-in-up">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
                      Personal Library
                    </p>
                    <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
                      Your Vault
                    </h2>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Real-Time Offline Stash Sync Indicator Badge (CC & Artist-Approved) */}
                    <button
                      type="button"
                      onClick={() => {
                        setVaultSubTab('offline');
                        if (!offlineSyncProgress.active && !isFullySynced) {
                          void handleSyncFavoritePlaylistsOffline();
                        }
                      }}
                      disabled={offlineSyncProgress.active}
                      title="Creative Commons & Artist-Approved Offline Stash Sync"
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 cursor-pointer kafal-press border transition-all ${
                        offlineSyncProgress.active
                          ? 'kafal-amber-pill border-transparent'
                          : isFullySynced
                            ? 'kafal-sync-pill border-transparent'
                            : 'kafal-card kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40'
                      }`}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 shrink-0 ${
                          offlineSyncProgress.active ? 'animate-spin' : ''
                        }`}
                      />
                      <span className="kafal-tabular">
                        {offlineSyncProgress.active
                          ? `Syncing ${offlineSyncProgress.completed}/${offlineSyncProgress.total} (${syncProgressPct}%)`
                          : isFullySynced
                            ? `CC Synced · ${syncedLicensedCount}/${totalEligibleCount}`
                            : `Sync Offline · ${syncedLicensedCount}/${totalEligibleCount}`}
                      </span>
                    </button>

                    {scopedLikedTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleShuffleQueue(scopedLikedTracks)}
                        className="px-4 py-1.5 rounded-full kafal-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Shuffle className="w-3.5 h-3.5" />
                        <span className="kafal-tabular">
                          Shuffle ({scopedLikedTracks.length})
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Offline Sync Progress Strip (Visible during active sync) */}
                {offlineSyncProgress.active && (
                  <div className="kafal-card rounded-2xl p-3.5 space-y-2 border border-[var(--accent-primary)]/30">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <RefreshCw className="w-3.5 h-3.5 kafal-accent-text animate-spin shrink-0" />
                        <span className="font-bold kafal-text-primary truncate">
                          Caching CC / Artist-Approved:{' '}
                          {offlineSyncProgress.currentTitle || 'Preparing...'}
                        </span>
                      </div>
                      <span className="font-bold kafal-accent-text kafal-tabular shrink-0">
                        {offlineSyncProgress.completed}/
                        {offlineSyncProgress.total} · {syncProgressPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full kafal-elevated overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(6, syncProgressPct)}%` }}
                        transition={{
                          type: 'spring',
                          stiffness: 260,
                          damping: 28,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* 3-Metric Summary Bar (Liked Songs · Saved Playlists · Offline Stash) */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setVaultSubTab('liked')}
                    className={`p-3 rounded-2xl text-left cursor-pointer kafal-press transition-all ${
                      vaultSubTab === 'liked' ? 'kafal-card-active' : 'kafal-card'
                    }`}
                  >
                    <p className="font-display font-extrabold text-xl kafal-text-primary kafal-tabular leading-none">
                      {scopedLikedTracks.length}
                    </p>
                    <p className="text-[11px] font-semibold kafal-text-secondary mt-1 truncate">
                      Liked Songs
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVaultSubTab('playlists')}
                    className={`p-3 rounded-2xl text-left cursor-pointer kafal-press transition-all ${
                      vaultSubTab === 'playlists'
                        ? 'kafal-card-active'
                        : 'kafal-card'
                    }`}
                  >
                    <p className="font-display font-extrabold text-xl kafal-text-primary kafal-tabular leading-none">
                      {scopedCustomPlaylists.length + modePlaylists.length}
                    </p>
                    <p className="text-[11px] font-semibold kafal-text-secondary mt-1 truncate">
                      Saved Playlists
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVaultSubTab('offline')}
                    className={`p-3 rounded-2xl text-left cursor-pointer kafal-press transition-all ${
                      vaultSubTab === 'offline'
                        ? 'kafal-card-active'
                        : 'kafal-card'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-display font-extrabold text-xl kafal-text-primary kafal-tabular leading-none">
                        {scopedOfflineEntriesList.length}
                      </p>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full kafal-tabular ${
                          isFullySynced
                            ? 'kafal-sync-pill'
                            : 'kafal-amber-pill'
                        }`}
                      >
                        {syncProgressPct}%
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold kafal-text-secondary mt-1 truncate">
                      Offline Stash
                    </p>
                  </button>
                </div>

                {/* Sub-tabs */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {(
                    [
                      {
                        id: 'liked',
                        label: `Liked (${scopedLikedTracks.length})`,
                        icon: Heart,
                      },
                      {
                        id: 'offline',
                        label: `Offline (${scopedOfflineEntriesList.length})`,
                        icon: Download,
                      },
                      {
                        id: 'playlists',
                        label: 'Playlists & Albums',
                        icon: ListMusic,
                      },
                      {
                        id: 'history',
                        label: `History (${scopedRecentlyPlayedTracks.length})`,
                        icon: History,
                      },
                      {
                        id: 'ai-mix',
                        label: 'AI Mood Mix',
                        icon: Sparkles,
                      },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setVaultSubTab(id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                        vaultSubTab === id
                          ? 'kafal-btn-primary'
                          : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {vaultSubTab === 'liked' && (
                  <section className="space-y-2">
                    {scopedLikedTracks.length === 0 ? (
                      <div className="kafal-card rounded-2xl p-8 text-center space-y-2.5">
                        <Heart className="w-8 h-8 mx-auto kafal-text-muted" />
                        <p className="font-display font-bold text-sm kafal-text-primary">
                          No liked songs yet
                        </p>
                        <p className="text-xs kafal-text-muted">
                          Tap the heart icon on any song to save it here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {scopedLikedTracks.map((track) => (
                          <EditorialTrackRow
                            key={track.id}
                            track={track}
                            isCurrent={resolvedCurrentTrack.id === track.id}
                            isPlaying={isPlaying}
                            isFavorite={true}
                            isCached={cachedTrackIds.has(track.id)}
                            onPlay={() =>
                              handleSelectTrack(track, scopedLikedTracks)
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
                )}

                {vaultSubTab === 'offline' && (
                  <section className="space-y-3">
                    <div className="kafal-card rounded-2xl p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display font-bold text-sm kafal-text-primary">
                              Offline Stash Sync (Creative Commons &amp; Artist-Approved)
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold kafal-tabular ${
                                offlineSyncProgress.active
                                  ? 'kafal-amber-pill'
                                  : isFullySynced
                                    ? 'kafal-sync-pill'
                                    : 'kafal-elevated kafal-text-secondary'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  offlineSyncProgress.active
                                    ? 'bg-amber-500 animate-ping'
                                    : isFullySynced
                                      ? 'kafal-sync-dot'
                                      : 'bg-slate-400'
                                }`}
                              />
                              <span>
                                {offlineSyncProgress.active
                                  ? 'Syncing Now'
                                  : isFullySynced
                                    ? 'Up to Date'
                                    : `${syncedLicensedCount}/${totalEligibleCount} Synced`}
                              </span>
                            </span>
                          </div>
                          <p className="text-xs kafal-text-muted">
                            Only Creative Commons and artist-approved independent releases are stored locally to stay 100% compliant with YouTube Terms of Service.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={offlineSyncProgress.active}
                          onClick={() => void handleSyncFavoritePlaylistsOffline()}
                          className="px-3.5 py-2 rounded-full kafal-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-60 shrink-0"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              offlineSyncProgress.active ? 'animate-spin' : ''
                            }`}
                          />
                          <span>
                            {offlineSyncProgress.active
                              ? `${syncProgressPct}%`
                              : isFullySynced
                                ? 'Re-Sync Stash'
                                : 'Sync Licensed Tracks'}
                          </span>
                        </button>
                      </div>

                      {/* Real-time visual progress bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] kafal-text-secondary kafal-tabular">
                          <span>
                            {offlineSyncProgress.active
                              ? `Caching "${offlineSyncProgress.currentTitle}"...`
                              : `${syncedLicensedCount} of ${totalEligibleCount} eligible tracks ready offline`}
                          </span>
                          <span className="font-bold kafal-accent-text">
                            {syncProgressPct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full kafal-elevated overflow-hidden">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                            initial={false}
                            animate={{
                              width: `${syncProgressPct}%`,
                            }}
                            transition={{
                              type: 'spring',
                              stiffness: 260,
                              damping: 28,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {scopedOfflineEntriesList.length === 0 ? (
                      <div className="kafal-card rounded-2xl p-8 text-center space-y-2.5">
                        <Download className="w-8 h-8 mx-auto kafal-text-muted" />
                        <p className="font-display font-bold text-sm kafal-text-primary">
                          No offline tracks saved yet
                        </p>
                        <p className="text-xs kafal-text-muted">
                          Tap &quot;Sync Licensed Tracks&quot; above to cache Creative Commons and artist-approved tracks for offline listening.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {scopedOfflineEntriesList.map(({ track }) => (
                          <EditorialTrackRow
                            key={track.id}
                            track={track}
                            isCurrent={resolvedCurrentTrack.id === track.id}
                            isPlaying={isPlaying}
                            isFavorite={favorites.includes(track.id)}
                            isCached={true}
                            onPlay={() =>
                              handleSelectTrack(
                                track,
                                scopedOfflineEntriesList.map((e) => e.track)
                              )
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
                )}

                {vaultSubTab === 'playlists' && (
                  <section className="space-y-6">
                    {scopedCustomPlaylists.length > 0 ? (
                      <div className="space-y-2.5">
                        <h3 className="font-display font-bold text-base kafal-text-primary">
                          Your Saved Custom &amp; AI Playlists
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {scopedCustomPlaylists.map((pl) => {
                            const tracks = pl.trackIds
                              .map((id) => allTracks.find((t) => t.id === id))
                              .filter((t): t is Track => Boolean(t));
                            return (
                              <div
                                key={pl.id}
                                className="kafal-card rounded-2xl p-4 flex flex-col justify-between gap-2.5"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 space-y-1">
                                    <h4 className="font-display font-bold text-sm kafal-text-primary truncate">
                                      {pl.name}
                                    </h4>
                                    <p className="text-xs kafal-text-secondary line-clamp-2">
                                      {tracks.length}{' '}
                                      {tracks.length === 1 ? 'song' : 'songs'} ·{' '}
                                      {pl.description}
                                    </p>
                                    {pl.curatorNote && (
                                      <p className="text-[11px] kafal-text-muted italic line-clamp-2">
                                        {pl.curatorNote}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (tracks[0]) {
                                          handleSelectTrack(tracks[0], tracks);
                                        }
                                      }}
                                      aria-label={`Play ${pl.name}`}
                                      className="w-9 h-9 rounded-full kafal-btn-primary flex items-center justify-center shrink-0 cursor-pointer kafal-press"
                                    >
                                      <Play className="w-4 h-4 fill-current ml-0.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomPlaylists((prev) =>
                                          prev.filter((item) => item.id !== pl.id)
                                        );
                                        showToast(`Removed "${pl.name}" from Vault`);
                                      }}
                                      aria-label={`Delete ${pl.name}`}
                                      className="w-8 h-8 rounded-full kafal-elevated kafal-text-muted hover:kafal-highlight-text flex items-center justify-center shrink-0 cursor-pointer kafal-press"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                {pl.moodTags && pl.moodTags.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-semibold kafal-secondary-text">
                                    {pl.moodTags.slice(0, 5).map((tag, idx) => (
                                      <span key={`${pl.id}-tag-${idx}`}>
                                        #{tag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    <CuratedPlaylistsList
                      playlists={modePlaylists}
                      allTracks={allTracks}
                      currentTrack={resolvedCurrentTrack}
                      isPlaying={isPlaying}
                      playbackRate={playbackRate}
                      sectionTitle="Saved Playlists"
                      favorites={favorites}
                      cachedTrackIds={cachedTrackIds}
                      selectedPlaylist={selectedPlaylist}
                      activePlaylistId={activePlaylistId}
                      onSelectPlaylist={setSelectedPlaylist}
                      onPlayPlaylist={(pl, tracks) => {
                        setActivePlaylistId(pl.id);
                        if (tracks[0]) handleSelectTrack(tracks[0], tracks);
                      }}
                      onPlayPause={handlePlayPause}
                      onSelectTrack={(t, q) => handleSelectTrack(t, q)}
                      onToggleFavorite={handleToggleFavorite}
                      onToggleCacheTrack={handleToggleCacheTrack}
                      onAddTrackToQueue={handleAddToQueue}
                    />

                    <AlbumView
                      albums={allAlbums}
                      allTracks={allTracks}
                      selectedAlbumId={selectedAlbumId}
                      onSelectAlbum={setSelectedAlbumId}
                      currentTrack={resolvedCurrentTrack}
                      isPlaying={isPlaying}
                      onSelectTrack={(t) => handleSelectTrack(t)}
                    />
                  </section>
                )}

                {vaultSubTab === 'history' && (
                  scopedRecentlyPlayedTracks.length === 0 ? (
                    <div className="kafal-card rounded-2xl p-8 text-center space-y-2.5">
                      <History className="w-8 h-8 mx-auto kafal-text-muted" />
                      <p className="font-display font-bold text-sm kafal-text-primary">
                        No listening history yet
                      </p>
                    </div>
                  ) : (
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
                        showToast('Cleared listening history');
                      }}
                    />
                  )
                )}

                {vaultSubTab === 'ai-mix' && (
                  <AiMoodPlaylistGenerator
                    allTracks={modeTracks.length > 0 ? modeTracks : allTracks}
                    currentTrack={resolvedCurrentTrack}
                    isPlaying={isPlaying}
                    onSelectTrack={(t, q) => handleSelectTrack(t, q)}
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
                      showToast(`Saved "${pl.name}" to Vault Playlists`);
                    }}
                  />
                )}
              </div>
            );
          })()}

          {/* ============================================================== */}
          {/* TAB 4: PROFILE (Listening Insights & Appearance)               */}
          {/* ============================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-5 animate-fade-in-up">
              {/* Listener Stats Hub */}
              <section className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                      Listening Insights
                    </p>
                    <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
                      Your Kafal FM Profile
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full kafal-amber-pill text-[11px] font-bold kafal-tabular">
                      <Flame className="w-3.5 h-3.5" />
                      <span>
                        {Math.max(
                          3,
                          Math.min(30, scopedRecentlyPlayedTracks.length + 3)
                        )}
                        -day streak
                      </span>
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-2xl kafal-elevated">
                    <p className="text-[10.5px] font-semibold kafal-text-muted">
                      Top Genre
                    </p>
                    <p className="font-display font-extrabold text-sm sm:text-base kafal-text-primary mt-1 truncate">
                      {(() => {
                        const counts: Record<string, number> = {};
                        for (const t of [
                          ...scopedRecentlyPlayedTracks,
                          ...scopedLikedTracks,
                        ]) {
                          const form = (t.folkForm || '').trim();
                          if (form) counts[form] = (counts[form] || 0) + 1;
                        }
                        const top = Object.entries(counts).sort(
                          (a, b) => b[1] - a[1]
                        )[0];
                        return top?.[0] || 'Lok Geet';
                      })()}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl kafal-elevated">
                    <p className="text-[10.5px] font-semibold kafal-text-muted">
                      Fav Artists
                    </p>
                    <p className="font-display font-extrabold text-sm sm:text-base kafal-text-primary mt-1 kafal-tabular">
                      {scopedFollowedArtists.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-2xl kafal-elevated">
                    <p className="text-[10.5px] font-semibold kafal-text-muted">
                      Played
                    </p>
                    <p className="font-display font-extrabold text-sm sm:text-base kafal-text-primary mt-1 kafal-tabular">
                      {scopedRecentlyPlayedTracks.length} tracks
                    </p>
                  </div>
                </div>

                {/* Top Artists & Recent History Preview */}
                {(scopedFollowedArtists.length > 0 ||
                  scopedRecentlyPlayedTracks.length > 0) && (
                  <div className="pt-2 border-t kafal-hairline grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {scopedFollowedArtists.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                          Top Artists
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {scopedFollowedArtists.slice(0, 4).map((artist) => (
                            <button
                              key={artist.id}
                              type="button"
                              onClick={() => {
                                setSelectedArtist(artist);
                                setActiveTab('artists');
                              }}
                              className="px-2.5 py-1 rounded-full kafal-elevated text-[11px] font-semibold kafal-text-primary hover:kafal-accent-text cursor-pointer truncate max-w-[150px]"
                            >
                              {artist.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {scopedRecentlyPlayedTracks.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                          Recent Plays
                        </p>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {scopedRecentlyPlayedTracks.slice(0, 3).map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                handleSelectTrack(t, scopedRecentlyPlayedTracks)
                              }
                              className="px-2.5 py-1 rounded-full kafal-elevated text-[11px] font-semibold kafal-text-primary hover:kafal-accent-text cursor-pointer truncate max-w-[165px]"
                            >
                              {t.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Interactive Theme Palette Preset Cards */}
              <section className="kafal-card rounded-3xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                      Appearance &amp; Palettes
                    </p>
                    <h3 className="font-display font-extrabold text-base kafal-text-primary">
                      Theme Palette Presets
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setTheme((prev) =>
                        prev === 'nanda-devi-light'
                          ? 'nanda-devi-dark'
                          : 'nanda-devi-light'
                      )
                    }
                    className="px-3 py-1.5 rounded-full kafal-elevated border border-[var(--border-hairline)] text-xs font-bold kafal-text-primary flex items-center gap-1.5 cursor-pointer kafal-press"
                  >
                    {theme === 'nanda-devi-light' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 kafal-highlight-text" />
                        <span>Light</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 kafal-accent-text" />
                        <span>Dark</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {THEME_PRESETS.map((preset) => {
                    const active = visualStyle === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setVisualStyle(preset.id);
                          setTheme(preset.defaultMode);
                          showToast(`Switched to ${preset.name}`);
                        }}
                        className={`p-3 rounded-2xl text-left flex flex-col justify-between gap-2.5 cursor-pointer kafal-press border transition-all ${
                          active
                            ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
                            : 'kafal-elevated border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {preset.swatches.map((hex, idx) => (
                              <span
                                key={idx}
                                className="w-4 h-4 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                          {active && (
                            <span className="w-5 h-5 rounded-full kafal-btn-primary flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-xs kafal-text-primary truncate">
                            {preset.name}
                          </p>
                          <p className="text-[10.5px] kafal-text-muted truncate mt-0.5">
                            {preset.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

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
                activeThemeName={
                  THEME_PRESETS.find((p) => p.id === visualStyle)?.name ||
                  'Vesper Slate (Light)'
                }
                onToggleTheme={() =>
                  setTheme((prev) =>
                    prev === 'nanda-devi-light'
                      ? 'nanda-devi-dark'
                      : 'nanda-devi-light'
                  )
                }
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
                  setAudioQuality(q);
                  try {
                    localStorage.setItem(AUDIO_QUALITY_KEY, q);
                  } catch {
                    // ignore
                  }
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
                  setCustomTracks((prev) => [track, ...prev]);
                }}
                onAddAlbum={(album) => {
                  setCustomAlbums((prev) => [album, ...prev]);
                }}
                onExportBackup={handleExportBackup}
                onImportBackupJson={handleImportBackupJson}
              />
            </div>
          )}
        </main>

        {/* FLOATING ALPINE SNOW / MIDNIGHT RIDGE MINI-PLAYER (Mobile / Tablet) */}
        <div className="lg:hidden">
          <FloatingMiniPlayer
            isDark={theme === 'nanda-devi-dark'}
            currentTrack={resolvedCurrentTrack}
            isPlaying={isPlaying}
            isFavorite={isCurrentFavorite}
            isFullScreenOpen={isFullScreenOpen}
            currentTime={currentTime}
            duration={duration}
            onOpenFullPlayer={() => {
              setIsFullScreenOpen(true);
            }}
            onPlayPause={handlePlayPause}
            onNextTrack={handleNextTrack}
            onPreviousTrack={handlePrevTrack}
            onToggleFavorite={(e) =>
              handleToggleFavorite(resolvedCurrentTrack.id, e)
            }
          />
        </div>

        {/* FLOATING BOTTOM PILL NAVIGATION (BOTTOM_PILL) */}
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-0 inset-x-0 lg:sticky lg:bottom-2 z-40 pointer-events-none px-3 pt-1"
          style={{
            paddingBottom: 'calc(10px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className="max-w-md sm:max-w-lg mx-auto pointer-events-auto kafal-nav-pill rounded-full px-2 py-1.5 grid grid-cols-4 items-center gap-1">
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
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 rounded-full min-h-[46px] cursor-pointer kafal-press ${
                    active
                      ? 'kafal-btn-primary font-bold'
                      : 'bg-transparent kafal-text-secondary hover:bg-[var(--bg-elevated)] hover:kafal-text-primary font-medium'
                  }`}
                >
                  <Icon
                    strokeWidth={1.8}
                    className="w-[19px] h-[19px]"
                  />
                  <span className="text-[10.5px] leading-none whitespace-nowrap">
                    {label}
                  </span>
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
        allTracks={allTracks}
        albums={allAlbums}
        isPlaying={isPlaying}
        isShuffle={isShuffle}
        isLoop={isLoop}
        repeatMode={repeatMode}
        onCycleRepeatMode={handleCycleRepeatMode}
        isFavorite={isCurrentFavorite}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        playbackRate={playbackRate}
        seekRequest={seekRequest}
        playbackMode={playbackMode}
        onPlaybackModeChange={setPlaybackMode}
        isFullScreenOpen={isFullScreenOpen}
        isEnrichingWeb={isEnrichingWeb}
        webSources={webSources}
        activeMediaOverride={activeMediaOverride}
        onSetActiveMediaOverride={setActiveMediaOverride}
        onOpenFullScreen={() => setIsFullScreenOpen(true)}
        onCloseFullScreen={() => setIsFullScreenOpen(false)}
        onPlayPause={handlePlayPause}
        onSetPlaying={setIsPlaying}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onToggleShuffle={() => setIsShuffle((prev) => !prev)}
        onToggleLoop={handleCycleRepeatMode}
        onToggleFavorite={(id, e) => handleToggleFavorite(id, e)}
        onSeek={handleSeek}
        onTimeUpdate={handleTimeUpdate}
        onTrackEnded={handleTrackEnded}
        onSelectTrack={(t) => handleSelectTrack(t)}
        onSaveToPermanentLibrary={handleSaveTrackToLibrary}
        onRefreshWebDossier={handleRefreshWebDossier}
        selectedRegion="All"
        selectedEra="All"
        activeMix={activeMix}
        onGeneratePahadiMix={handleGeneratePahadiMix}
        onClearPahadiMix={() => setActiveMix(null)}
        requestedTab={requestedDossierTab}
        onResolvedPlayableVideoId={handleResolvedPlayableVideoId}
        isOffline={isOffline}
        cachedTrackEntry={offlineCachedMap[resolvedCurrentTrack.id] || null}
        isCurrentTrackCached={Boolean(
          offlineCachedMap[resolvedCurrentTrack.id]
        )}
        onToggleCacheCurrentTrack={() =>
          handleToggleCacheTrack(resolvedCurrentTrack)
        }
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
          setAudioQuality(quality);
          try {
            localStorage.setItem(AUDIO_QUALITY_KEY, quality);
          } catch {
            // ignore
          }
          showToast(
            quality === '320kbps'
              ? 'Audio quality: High Lossless'
              : 'Audio quality: Standard'
          );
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
          const found =
            allArtists.find((a) => a.id === artistId) ||
            allArtists.find((a) =>
              resolvedCurrentTrack.artist
                .toLowerCase()
                .includes(a.name.toLowerCase())
            );
          if (found) {
            setSelectedArtist(found);
            setActiveTab('artists');
            setIsFullScreenOpen(false);
          } else {
            const cleanArtist =
              resolvedCurrentTrack.artist.trim() || 'Featured Artist';
            const fallbackProfile: ArtistProfile = {
              id: artistId || `artist-${cleanArtist.toLowerCase().replace(/\s+/g, '-')}`,
              name: cleanArtist,
              devanagariName: cleanArtist,
              region: resolvedCurrentTrack.region,
              language: resolvedCurrentTrack.language,
              languageGroup: resolvedCurrentTrack.languageGroup,
              languageLabel: getTrackLanguageLabel(resolvedCurrentTrack),
              roleTitle: `${getTrackLanguageLabel(resolvedCurrentTrack)} · ${resolvedCurrentTrack.folkForm} Artist`,
              bio:
                resolvedCurrentTrack.culturalNote ||
                `${cleanArtist} featured on Kafal FM.`,
              photoVideoId: resolvedCurrentTrack.youtubeId || '',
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
                <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
                  {localSearchMatches.slice(0, 8).map(({ track }) => (
                    <EditorialTrackRow
                      key={track.id}
                      track={track}
                      isCurrent={resolvedCurrentTrack.id === track.id}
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
          setCustomTracks((prev) => [track, ...prev]);
          handleSelectTrack(track);
          showToast(`Added "${track.title}" to catalog`);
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
