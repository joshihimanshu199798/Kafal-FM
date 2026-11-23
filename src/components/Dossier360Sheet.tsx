import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  History,
  ListMusic,
  ExternalLink,
  RefreshCw,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Heart,
  BookmarkPlus,
  Globe,
  Sparkles,
  Activity,
  Wand2,
  Moon,
  MoreVertical,
  Video,
  Headphones,
  User,
  Music,
  MapPin,
  FileText,
  Sliders,
} from 'lucide-react';
import {
  ARTISTS,
  Album,
  ArtistProfile,
  EraType,
  GroundedSource,
  RegionType,
  Track,
} from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  MULTI_LANGUAGE_ARTIST_META,
  getTrackLanguageLabel,
  isPahadiTrack,
} from '../data/multiLanguageCatalog';
import { PlaybackMode, YouTubePlayerEngine } from './YouTubePlayerEngine';
import {
  MoodAtmosphereTheme,
  resolveTrackMoodTheme,
} from '../utils/pahadiDictionary';
import { PahadiMixResult, generatePahadiMix } from '../utils/pahadiMix';
import { TrackArtwork } from './TrackArtwork';
import { PlayerSourceContext } from './FullScreenCoverPlayer';
import {
  EqualizerPreset,
  PlayerOptionsSheet,
  SleepTimerMode,
  UserPlaylistSummary,
} from './PlayerOptionsSheet';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import {
  getTrackLicenseDisplay,
  resolveArtistChannelUrl,
} from '../utils/trackLicensing';

export type DossierTabId = 'queue' | 'story' | 'biography';
export type RepeatMode = 'off' | 'all' | 'one';

interface Dossier360SheetProps {
  track: Track;
  allTracks: Track[];
  albums: Album[];
  isPlaying: boolean;
  isShuffle: boolean;
  isLoop: boolean;
  repeatMode?: RepeatMode;
  onCycleRepeatMode?: () => void;
  isFavorite: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  seekRequest: { time: number; timestamp: number } | null;
  playbackMode: PlaybackMode;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  isFullScreenOpen: boolean;
  isEnrichingWeb: boolean;
  webSources: GroundedSource[];
  activeMediaOverride: {
    title: string;
    youtubeId?: string;
    searchQuery: string;
  } | null;
  onSetActiveMediaOverride: (
    override: { title: string; youtubeId?: string; searchQuery: string } | null
  ) => void;
  onCloseFullScreen: () => void;
  onPlayPause: () => void;
  onSetPlaying?: (playing: boolean) => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleShuffle: () => void;
  onToggleLoop: () => void;
  onToggleFavorite: (trackId: string, e: React.MouseEvent) => void;
  onSeek: (newTimeSeconds: number) => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onTrackEnded: () => void;
  onSelectTrack: (track: Track) => void;
  onSaveToPermanentLibrary: (track: Track) => void;
  onRefreshWebDossier: (track: Track) => void;
  selectedRegion: RegionType | 'All';
  selectedEra: EraType | 'All';
  activeMix: PahadiMixResult | null;
  onGeneratePahadiMix: (playImmediately?: boolean) => void;
  onClearPahadiMix: () => void;
  requestedTab?: { tab: DossierTabId; nonce: number } | null;
  onResolvedPlayableVideoId?: (trackId: string, newVideoId: string) => void;
  isOffline?: boolean;
  cachedTrackEntry?: OfflineCachedTrackEntry | null;
  isCurrentTrackCached?: boolean;
  onToggleCacheCurrentTrack?: () => void;
  autoCacheEnabled?: boolean;
  onToggleAutoCache?: () => void;
  artists?: ArtistProfile[];
  onSelectArtist?: (artistId: string) => void;
  analyserNode?: AnalyserNode | null;
  crossfadeGain?: number;
  sourceContext?: PlayerSourceContext;
  isDark: boolean;
  customPlaylists: UserPlaylistSummary[];
  sleepTimerMode: SleepTimerMode;
  sleepTimeRemainingSec: number | null;
  audioQuality: '96kbps' | '192kbps' | '320kbps';
  eqPreset: EqualizerPreset;
  onOpenFullScreen: () => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreatePlaylist: (name: string, initialTrackId: string) => void;
  onDownloadOffline: (track: Track) => Promise<void> | void;
  onGoToAlbum: (track: Track) => void;
  onSelectSleepTimer: (mode: SleepTimerMode) => void;
  onSelectPlaybackRate: (rate: number) => void;
  onSelectAudioQuality: (quality: '192kbps' | '320kbps') => void;
  onSelectEqPreset: (preset: EqualizerPreset) => void;
  onShareTrack: (track: Track) => Promise<boolean> | boolean;
  backgroundPlayEnabled?: boolean;
  onToggleBackgroundPlay?: () => void;
}

/**
 * Strips raw placeholder strings like "N/A", "Unknown", "None", "null", etc.
 */
function cleanMeta(value?: string | null): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (
    !trimmed ||
    /^(n\/a|na|none|null|undefined|unknown|not applicable|-+)$/i.test(trimmed)
  ) {
    return '';
  }
  return trimmed;
}

/**
 * Formats a concise, single-line genre/mood pill for the sheet header
 */
function formatCompactGenrePill(track: Track): string {
  const lang = cleanMeta(getTrackLanguageLabel(track)) || cleanMeta(track.region);
  const rawGenre = cleanMeta(track.folkForm);
  const compactGenre = rawGenre
    .replace(/\b(anthem|essentials?|hits?)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (lang && compactGenre && lang.toLowerCase() !== compactGenre.toLowerCase()) {
    return `${lang} · ${compactGenre}`;
  }
  return lang || compactGenre || 'Now Playing';
}

/**
 * Shortens the mood atmosphere label so the top metadata chip stays compact and non-wrapping
 */
function formatCompactMoodLabel(moodTheme: MoodAtmosphereTheme): string {
  switch (moodTheme.id) {
    case 'romantic-sunset':
      return 'Romantic Folk · Warm Sunset';
    case 'harvest-nature':
      return 'Mountain Nature · Earthy Green';
    case 'jagar-sacred':
      return 'Sacred Jagar · Saffron';
    case 'khuded-twilight':
      return 'Khuded Longing · Twilight';
    case 'cassette-warm':
      return 'Archival Cassette · Amber';
    default:
      return moodTheme.label.replace(/^Theme:\s*/i, '');
  }
}

/**
 * Extracts compact time signature / rhythm badge (e.g. "4/4 common time" -> "4/4")
 */
function formatCompactTimeSignature(taal?: string): string {
  const cleaned = cleanMeta(taal);
  if (!cleaned) return '4/4';
  const sigMatch = cleaned.match(/\b(\d+\/\d+)\b/);
  if (sigMatch) return sigMatch[1];
  const shortWord = cleaned.split(/[/(·-]/)[0]?.trim();
  if (shortWord && shortWord.length <= 12) return shortWord;
  return '4/4';
}

/**
 * Builds clean single-line subtitle (e.g. "Arijit Singh · 2024 · Tu Mil Jaaye (Single)")
 */
function buildCleanSubtitle(track: Track): string {
  const artist = cleanMeta(track.artist);
  const year = cleanMeta(track.releaseYear);
  const album = cleanMeta(track.albumTitle);
  const valley = cleanMeta(track.valley);

  const isGenericAlbum = !album || /live youtube session|session$/i.test(album);
  const isGenericValley =
    !valley ||
    /^(english|hindi|punjabi)\s+music$/i.test(valley) ||
    valley.toLowerCase() === cleanMeta(getTrackLanguageLabel(track)).toLowerCase();

  let thirdPart = '';
  if (!isGenericAlbum) {
    thirdPart =
      album.toLowerCase() === cleanMeta(track.title).toLowerCase()
        ? `${album} (Single)`
        : album;
  } else if (isPahadiTrack(track) && !isGenericValley) {
    thirdPart = valley;
  }

  return [artist, year, thirdPart].filter(Boolean).join(' · ');
}

/**
 * Caps queue vibe tags to 2–3 concise labels for crisp scannability
 */
function extractConciseVibeTags(reason?: string, fallback?: string): string[] {
  const raw = (reason || '').trim();
  const parts = raw
    ? raw
        .split(/[·,|/]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 2 && s.length <= 24)
    : [];
  const unique = Array.from(new Set(parts)).slice(0, 3);
  if (unique.length > 0) return unique;
  return fallback ? [fallback] : [];
}

export const Dossier360Sheet: React.FC<Dossier360SheetProps> = ({
  track,
  allTracks,
  isPlaying,
  isLoop,
  repeatMode: propRepeatMode,
  onCycleRepeatMode,
  isFavorite,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackRate,
  seekRequest,
  playbackMode,
  onPlaybackModeChange,
  isFullScreenOpen,
  isEnrichingWeb,
  webSources,
  activeMediaOverride,
  onSetActiveMediaOverride,
  onCloseFullScreen,
  onPlayPause,
  onSetPlaying,
  onNext,
  onPrev,
  onToggleLoop,
  onToggleFavorite,
  onSeek,
  onTimeUpdate,
  onTrackEnded,
  onSelectTrack,
  onSaveToPermanentLibrary,
  onRefreshWebDossier,
  selectedRegion,
  selectedEra,
  activeMix,
  onGeneratePahadiMix,
  onClearPahadiMix,
  requestedTab,
  onResolvedPlayableVideoId,
  isOffline = false,
  cachedTrackEntry = null,
  isCurrentTrackCached = false,
  onToggleCacheCurrentTrack,
  autoCacheEnabled = false,
  onToggleAutoCache,
  artists = ARTISTS,
  onSelectArtist,
  analyserNode = null,
  crossfadeGain = 1,
  isDark,
  customPlaylists,
  sleepTimerMode,
  sleepTimeRemainingSec,
  audioQuality,
  eqPreset,
  onPlayNext,
  onAddToQueue,
  onToggleTrackInPlaylist,
  onCreatePlaylist,
  onDownloadOffline,
  onGoToAlbum,
  onSelectSleepTimer,
  onSelectPlaybackRate,
  onSelectAudioQuality,
  onSelectEqPreset,
  onShareTrack,
  backgroundPlayEnabled = true,
  onToggleBackgroundPlay,
}) => {
  const [activeTab, setActiveTab] = useState<DossierTabId>('queue');
  const [showSleepMenu, setShowSleepMenu] = useState<boolean>(false);
  const [isOptionsOpen, setIsOptionsOpen] = useState<boolean>(false);
  const [heartBurst, setHeartBurst] = useState<boolean>(false);
  const [dragTime, setDragTime] = useState<number | null>(null);

  // Interactive vertical drag-to-dismiss state for mobile full-screen sheet
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState<boolean>(false);
  const [isDesktopDock, setIsDesktopDock] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  );
  const sheetDragStartYRef = useRef<number | null>(null);
  const sleepMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopDock(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const effectiveRepeatMode: RepeatMode =
    propRepeatMode ?? (isLoop ? 'one' : 'off');

  const handleRepeatButtonClick = () => {
    if (onCycleRepeatMode) {
      onCycleRepeatMode();
    } else {
      onToggleLoop();
    }
  };

  // Close sleep timer popover on outside click
  useEffect(() => {
    if (!showSleepMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        sleepMenuRef.current &&
        !sleepMenuRef.current.contains(e.target as Node)
      ) {
        setShowSleepMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showSleepMenu]);

  // Escape key closes full-screen sheet when options modal isn't open
  useEffect(() => {
    if (!isFullScreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isOptionsOpen) {
        onCloseFullScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreenOpen, isOptionsOpen, onCloseFullScreen]);

  const trackIsPahadi = useMemo(() => isPahadiTrack(track), [track]);
  const trackLangLabel = useMemo(() => getTrackLanguageLabel(track), [track]);

  // Resolve primary & collaborating artist profiles (always populated, never empty)
  const {
    primaryArtistProfile,
    primaryArtistInCatalog,
    primaryExtendedMeta,
    collaboratingArtistProfiles,
    artistCatalogTracks,
    styleTags,
  } = useMemo(() => {
    const artistPool = artists && artists.length > 0 ? artists : ARTISTS;
    const isGenericArtistId =
      !track.artistId || track.artistId === 'new-wave-2026';

    const byId = !isGenericArtistId
      ? artistPool.find((a) => a.id === track.artistId)
      : undefined;

    const cleanTrackArtist = cleanMeta(track.artist) || 'Featured Artist';
    const trackArtistLower = cleanTrackArtist.toLowerCase();
    const trackArtistHaystack = `${cleanTrackArtist} ${cleanMeta(
      track.credits?.leadSingers
    )} ${cleanMeta(track.credits?.coSingers)}`.toLowerCase();

    const exactNameMatch = artistPool.find(
      (a) => a.name.toLowerCase() === trackArtistLower
    );

    const matchedByKeyword = artistPool.filter((a) => {
      const nameLower = a.name.toLowerCase();
      const nameHit =
        trackArtistHaystack.includes(nameLower) ||
        nameLower.includes(trackArtistLower);
      const devHit =
        a.devanagariName &&
        a.devanagariName !== a.name &&
        trackArtistHaystack.includes(a.devanagariName.toLowerCase());
      const kwHit = a.searchKeywords.some((kw) =>
        trackArtistHaystack.includes(kw.toLowerCase())
      );
      return nameHit || devHit || kwHit;
    });

    const resolvedKnownArtist = byId || exactNameMatch || matchedByKeyword[0];

    const cleanGenre = cleanMeta(track.folkForm) || trackLangLabel;
    const cleanEra = cleanMeta(track.era);
    const cleanAlbum = cleanMeta(track.albumTitle);
    const cleanYear = cleanMeta(track.releaseYear);
    const cleanNote = cleanMeta(track.culturalNote);

    const dynamicFallbackBio = trackIsPahadi
      ? `${cleanTrackArtist} is a ${trackLangLabel} voice performing ${cleanGenre}${
          cleanEra ? ` in the ${cleanEra} tradition` : ''
        }.${cleanNote ? ` ${cleanNote}` : ''}`
      : `${cleanTrackArtist} is a celebrated ${trackLangLabel} ${cleanGenre} artist${
          cleanAlbum
            ? `, known for releases such as "${cleanAlbum}"${
                cleanYear ? ` (${cleanYear})` : ''
              }`
            : ''
        }.${cleanNote ? ` ${cleanNote}` : ''}`;

    const monogram = cleanTrackArtist
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const primary: ArtistProfile = resolvedKnownArtist
      ? {
          ...resolvedKnownArtist,
          bio: cleanMeta(resolvedKnownArtist.bio) || dynamicFallbackBio,
          roleTitle:
            cleanMeta(resolvedKnownArtist.roleTitle) ||
            `${trackLangLabel} ${cleanGenre} Artist`,
        }
      : {
          id:
            track.artistId ||
            `artist-${trackArtistLower.replace(/\s+/g, '-')}`,
          name: cleanTrackArtist,
          devanagariName: cleanTrackArtist,
          region: track.region,
          language: track.language,
          languageGroup: track.languageGroup,
          languageLabel: trackLangLabel,
          roleTitle: `${trackLangLabel} · ${cleanGenre} Artist`,
          bio: dynamicFallbackBio,
          photoVideoId: track.youtubeId || '',
          monogram: monogram || 'KF',
          searchKeywords: [cleanTrackArtist, trackLangLabel, cleanGenre].filter(
            Boolean
          ),
        };

    const extendedMeta =
      ARTIST_EXTENDED_META[primary.id] ||
      MULTI_LANGUAGE_ARTIST_META[primary.id] ||
      null;

    const collaborators = matchedByKeyword.filter((a) => a.id !== primary.id);

    const catalog = allTracks.filter(
      (t) =>
        t.artistId === primary.id ||
        t.artist.toLowerCase().includes(primary.name.toLowerCase())
    );

    const tags = Array.from(
      new Set(
        [
          trackLangLabel,
          cleanGenre,
          cleanEra,
          ...(extendedMeta?.languages || []),
        ].filter(Boolean)
      )
    ).slice(0, 3);

    return {
      primaryArtistProfile: primary,
      primaryArtistInCatalog: Boolean(resolvedKnownArtist),
      primaryExtendedMeta: extendedMeta,
      collaboratingArtistProfiles: collaborators,
      artistCatalogTracks: catalog,
      styleTags: tags,
    };
  }, [artists, track, allTracks, trackIsPahadi, trackLangLabel]);

  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.nonce, requestedTab?.tab]);

  useEffect(() => {
    setDragTime(null);
  }, [track.id]);

  // Dynamic Mood Atmosphere Theme & Clean Track Metadata
  const moodTheme = useMemo(() => resolveTrackMoodTheme(track), [track]);
  const compactMoodLabel = useMemo(
    () => formatCompactMoodLabel(moodTheme),
    [moodTheme]
  );
  const trackBpm = track.musicology?.bpm || 110;
  const compactTimeSig = useMemo(
    () => formatCompactTimeSignature(track.musicology?.taal),
    [track.musicology?.taal]
  );
  const headerPillText = useMemo(() => formatCompactGenrePill(track), [track]);
  const cleanSubtitle = useMemo(() => buildCleanSubtitle(track), [track]);
  const licenseInfo = useMemo(() => getTrackLicenseDisplay(track), [track]);
  const channelLink = useMemo(() => resolveArtistChannelUrl(track), [track]);

  const effectiveDuration = Math.max(
    duration > 0 ? duration : track.durationSeconds || 240,
    1
  );
  const displayTime = Math.min(
    effectiveDuration,
    Math.max(0, dragTime !== null ? dragTime : currentTime)
  );
  const progressPct = Math.min(
    100,
    Math.max(0, (displayTime / effectiveDuration) * 100)
  );

  // Only honor activeMix if it belongs to the same language group as the current track
  const matchingActiveMix =
    activeMix && activeMix.isPahadiMix === trackIsPahadi ? activeMix : null;

  const suggestedMixPreview = useMemo(
    () =>
      matchingActiveMix ||
      generatePahadiMix({
        allTracks,
        selectedRegion,
        selectedEra,
        seedTrack: track,
        maxItems: 15,
      }),
    [matchingActiveMix, allTracks, selectedRegion, selectedEra, track]
  );

  const upNextMixItems = useMemo(
    () =>
      suggestedMixPreview.items.filter((item) => item.track.id !== track.id),
    [suggestedMixPreview.items, track.id]
  );

  const cleanCredits = useMemo(() => {
    const entries = [
      { label: 'Lead Vocals', value: cleanMeta(track.credits?.leadSingers) },
      { label: 'Co-Singers', value: cleanMeta(track.credits?.coSingers) },
      { label: 'Lyricist', value: cleanMeta(track.credits?.lyricist) },
      {
        label: 'Composer & Label',
        value: [
          cleanMeta(track.credits?.composer),
          cleanMeta(track.credits?.label),
        ]
          .filter(Boolean)
          .filter((v, idx, arr) => arr.indexOf(v) === idx)
          .join(' · '),
      },
    ];
    return entries.filter((item) => Boolean(item.value));
  }, [track.credits]);

  // Extract concise lyrical theme snippet for the Story panel
  const lyricalThemePreview = useMemo(() => {
    const englishMeaning = (track.lyrics?.meaning || [])
      .map((line: string) => line.trim())
      .filter((line: string) => line.length > 6 && !/official stream|youtube/i.test(line))
      .slice(0, 2);
    const romanized = (track.lyrics?.romanized || [])
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 6 &&
          line.toLowerCase() !== track.title.toLowerCase() &&
          !/official stream|youtube/i.test(line)
      )
      .slice(0, 2);

    return {
      excerpt: englishMeaning[0] || romanized[0] || '',
      secondary: englishMeaning[1] || romanized[1] || '',
      themeSummary:
        cleanMeta(track.musicology?.folkFormDescription) ||
        `${cleanMeta(track.folkForm) || trackLangLabel} mood shaped around ${compactMoodLabel.toLowerCase()}, blending expressive vocals with ${
          track.instruments && track.instruments.length > 0
            ? track.instruments.slice(0, 3).join(', ')
            : 'melodic accompaniment'
        }.`,
    };
  }, [track, trackLangLabel, compactMoodLabel]);

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  const handleHeaderTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    sheetDragStartYRef.current = e.touches[0].clientY;
    setIsDraggingSheet(true);
  };

  const handleHeaderTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (sheetDragStartYRef.current === null || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - sheetDragStartYRef.current;
    if (dy > 0) {
      setSheetDragY(Math.min(dy, 260));
    }
  };

  const handleHeaderTouchEnd = () => {
    if (sheetDragStartYRef.current === null) return;
    const dragged = sheetDragY;
    sheetDragStartYRef.current = null;
    setIsDraggingSheet(false);
    setSheetDragY(0);
    if (dragged > 88) {
      onCloseFullScreen();
    }
  };

  const handleHeartToggle = (e: React.MouseEvent) => {
    setHeartBurst(true);
    window.setTimeout(() => setHeartBurst(false), 360);
    onToggleFavorite(track.id, e);
  };

  const activeTabIndex =
    activeTab === 'queue' ? 0 : activeTab === 'story' ? 1 : 2;

  const isVideoMode = playbackMode === 'clean-embed';

  return (
    <>
      {/* Smooth Spring-Faded Dimmed Backdrop for Mobile Full-Screen Sheet */}
      <AnimatePresence>
        {isFullScreenOpen && !isDesktopDock && (
          <motion.div
            key="dossier-sheet-backdrop"
            aria-hidden="true"
            onClick={onCloseFullScreen}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[52] bg-black/45 backdrop-blur-[3px] lg:hidden"
          />
        )}
      </AnimatePresence>

      <motion.aside
        role={isFullScreenOpen ? 'dialog' : undefined}
        aria-modal={isFullScreenOpen ? true : undefined}
        aria-label={`Now playing: ${track.title} by ${track.artist}`}
        initial={false}
        animate={
          isDesktopDock
            ? { y: 0, scale: 1, opacity: 1, borderRadius: 0 }
            : isFullScreenOpen
              ? {
                  y: sheetDragY,
                  scale: sheetDragY > 0 ? Math.max(0.95, 1 - sheetDragY / 1800) : 1,
                  opacity: 1,
                  borderRadius: sheetDragY > 0 ? 24 : 0,
                }
              : {
                  y: '104%',
                  scale: 0.94,
                  opacity: 0.92,
                  borderRadius: 28,
                }
        }
        transition={
          isDraggingSheet
            ? { type: 'tween', duration: 0.03 }
            : {
                type: 'spring',
                stiffness: 350,
                damping: 32,
                mass: 0.9,
              }
        }
        className={`fixed inset-0 z-[55] lg:relative lg:inset-auto lg:z-auto lg:w-[440px] lg:shrink-0 kafal-canvas lg:border-l border-[var(--border-hairline)] flex flex-col overflow-hidden will-change-transform h-[100dvh] lg:h-full ${
          isFullScreenOpen || isDesktopDock
            ? 'shadow-2xl pointer-events-auto'
            : 'pointer-events-none'
        }`}
      >
        {/* Subtle Dynamic Mood Atmospheric Tint */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 opacity-60 transition-all duration-700 ${moodTheme.backdropClass}`}
        />

        {/* ================================================================= */}
        {/* 1. SINGLE CLEAN SHEET HEADER (Zero Duplicate Controls)            */}
        {/* ================================================================= */}
        <header
          onTouchStart={handleHeaderTouchStart}
          onTouchMove={handleHeaderTouchMove}
          onTouchEnd={handleHeaderTouchEnd}
          onTouchCancel={handleHeaderTouchEnd}
          style={{
            paddingTop:
              'max(0.625rem, calc(env(safe-area-inset-top, 0px) + 0.375rem))',
          }}
          className="relative z-20 px-4 pb-2.5 border-b kafal-hairline shrink-0 kafal-glass touch-none select-none"
        >
          {/* Subtle Mobile Drag-to-Dismiss Pill */}
          <div className="flex justify-center pb-2 lg:hidden">
            <span className="w-9 h-1 rounded-full bg-[var(--text-muted)]/30" />
          </div>

          <div className="flex items-center justify-between gap-2.5">
            {/* Single Left Dismiss Button (44px Touch Target) */}
            <button
              type="button"
              onClick={onCloseFullScreen}
              aria-label="Minimize Now Playing"
              className="w-11 h-11 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] kafal-text-primary flex items-center justify-center shrink-0 cursor-pointer kafal-press lg:opacity-75 lg:hover:opacity-100"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            {/* Central Genre / Mood Pill */}
            <div className="min-w-0 max-w-[66%] px-3.5 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] kafal-text-primary text-xs font-bold tracking-tight shadow-xs flex items-center gap-2">
              <span className="w-2 h-2 rounded-full kafal-sync-dot shrink-0 animate-pulse" />
              <span className="truncate">{headerPillText}</span>
            </div>

            {/* Single Right Three-Dot Menu Button (44px Touch Target) */}
            <button
              type="button"
              onClick={() => setIsOptionsOpen(true)}
              aria-label="Track options"
              className="w-11 h-11 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] kafal-text-primary flex items-center justify-center shrink-0 cursor-pointer kafal-press"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Sheet Body */}
        <div
          className="relative z-10 flex-1 overflow-y-auto px-4 pt-3.5 space-y-4"
          style={{
            paddingBottom:
              'max(6rem, calc(env(safe-area-inset-bottom, 0px) + 4.5rem))',
          }}
        >
          {/* =============================================================== */}
          {/* 2. INTERACTIVE VIDEO / AUDIO MODE SWITCH (Sliding Pill)         */}
          {/* =============================================================== */}
          <div
            role="tablist"
            aria-label="Playback mode"
            className="relative grid grid-cols-2 p-1 rounded-2xl kafal-elevated border border-[var(--border-hairline)] shrink-0"
          >
            {/* Sliding Active Pill */}
            <div
              aria-hidden="true"
              className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-xl kafal-card shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isVideoMode ? 'translate-x-0' : 'translate-x-full'
              }`}
            />
            {(
              [
                { mode: 'clean-embed' as const, label: 'Video', icon: Video },
                {
                  mode: 'direct-audio' as const,
                  label: 'Audio',
                  icon: Headphones,
                },
              ] as const
            ).map(({ mode, label, icon: ModeIcon }) => {
              const active = playbackMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onPlaybackModeChange(mode)}
                  className={`relative z-10 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer kafal-press ${
                    active
                      ? 'kafal-accent-text'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  <ModeIcon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* =============================================================== */}
          {/* 3. UNIFIED PLAYER HERO CARD (Zero Duplicate Mini-Card!)         */}
          {/* =============================================================== */}
          <div className="p-4 rounded-2xl kafal-card space-y-3.5 transition-all duration-300">
            {/* Compact Non-Wrapping Metadata Row: Mood (Left) | Tabular BPM · Meter (Right) */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="inline-flex items-center gap-1.5 min-w-0 px-2.5 py-1 rounded-full kafal-elevated text-[11px] font-medium kafal-text-secondary">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: moodTheme.accentHex }}
                />
                <span className="truncate">{compactMoodLabel}</span>
              </div>

              <div
                className="inline-flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded-full kafal-elevated border border-[var(--border-hairline)] text-[11px] font-semibold kafal-text-primary kafal-tabular whitespace-nowrap"
                title={`Tempo: ${trackBpm} BPM · Meter: ${compactTimeSig}`}
              >
                <Activity
                  className="w-3 h-3 shrink-0"
                  style={{ color: moodTheme.accentHex }}
                />
                <span>
                  {trackBpm} BPM · {compactTimeSig}
                </span>
              </div>
            </div>

            {/* Persistent Media Transport Engine (Expands to 16:9 Video in Video Mode; Hidden in Audio Mode without Losing Position) */}
            <YouTubePlayerEngine
              currentTrack={track}
              isPlaying={isPlaying}
              volume={volume}
              isMuted={isMuted}
              playbackRate={playbackRate}
              seekRequest={seekRequest}
              activeMediaOverride={activeMediaOverride}
              onClearMediaOverride={() => onSetActiveMediaOverride(null)}
              onTimeUpdate={onTimeUpdate}
              onTrackEnded={onTrackEnded}
              onSkipNext={onNext}
              playbackMode={playbackMode}
              onPlaybackModeChange={onPlaybackModeChange}
              onResolvedPlayableVideoId={onResolvedPlayableVideoId}
              isOffline={isOffline}
              cachedTrackEntry={cachedTrackEntry}
              isCurrentTrackCached={isCurrentTrackCached}
              onToggleCacheCurrentTrack={onToggleCacheCurrentTrack}
              autoCacheEnabled={autoCacheEnabled}
              onToggleAutoCache={onToggleAutoCache}
              analyserNode={analyserNode}
              crossfadeGain={crossfadeGain}
              onPlayPauseToggle={onPlayPause}
              onSetPlaying={onSetPlaying}
              onSeek={onSeek}
              onPreviousTrack={onPrev}
              backgroundPlayEnabled={backgroundPlayEnabled}
              embeddedAudioMode={true}
            />

            {/* Consolidated Hero Row: Square Cover Art (Audio Mode) + Track Title + Artist/Release + Heart Toggle */}
            <div className="flex items-start gap-3.5">
              {!isVideoMode && (
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={track.title}
                  artist={track.artist}
                  isActive={true}
                  isPlaying={isPlaying}
                  showEqualizer={true}
                  className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl shrink-0 shadow-sm ring-1 ring-[var(--border-hairline)]"
                  imgClassName="w-full h-full object-cover object-center"
                />
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-display text-[17px] sm:text-lg font-extrabold kafal-text-primary leading-snug line-clamp-2">
                  {track.title}
                </h2>
                {cleanSubtitle && (
                  <p className="text-xs font-medium kafal-text-secondary truncate">
                    {cleanSubtitle}
                  </p>
                )}

                {/* Single Aligned Source Attribution Badge Row + Live Waveform Bars in Audio Mode */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <a
                    href={channelLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 max-w-full px-2.5 py-1 rounded-full kafal-elevated border border-[var(--border-hairline)] text-[11px] font-medium kafal-text-secondary hover:kafal-accent-text transition-colors min-w-0"
                  >
                    <span className="truncate">
                      {licenseInfo.badgeText} · {channelLink.label}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0 kafal-accent-text" />
                  </a>

                  {!isVideoMode && (
                    <div
                      aria-hidden="true"
                      className={`flex items-end gap-[3px] h-4 px-1 shrink-0 ${
                        isPlaying ? 'kafal-eq-playing' : 'kafal-eq-paused'
                      }`}
                    >
                      <span className="w-[3px] h-3.5 rounded-full bg-[var(--accent-primary)] kafal-eq-icon-bar kafal-eq-wave-1" />
                      <span className="w-[3px] h-3.5 rounded-full bg-[var(--accent-highlight)] kafal-eq-icon-bar kafal-eq-wave-2" />
                      <span className="w-[3px] h-3.5 rounded-full bg-[var(--accent-primary)] kafal-eq-icon-bar kafal-eq-wave-3" />
                      <span className="w-[3px] h-3.5 rounded-full bg-[var(--accent-primary)] kafal-eq-icon-bar kafal-eq-wave-4" />
                    </div>
                  )}
                </div>
              </div>

              {/* Right Heart Favorite Toggle + Optional Discovered Save */}
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleHeartToggle}
                  aria-label={
                    isFavorite
                      ? 'Remove from Liked Vault'
                      : 'Save to Liked Vault'
                  }
                  className={`w-10 h-10 rounded-xl kafal-elevated border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer kafal-press ${
                    isFavorite
                      ? 'kafal-highlight-text'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  <Heart
                    className={`w-[18px] h-[18px] ${
                      isFavorite ? 'fill-current' : ''
                    } ${heartBurst ? 'animate-heart-pop' : ''}`}
                  />
                </button>

                {track.isInternetDiscovered && (
                  <button
                    type="button"
                    onClick={() => onSaveToPermanentLibrary(track)}
                    title="Save to Permanent Vault"
                    className="h-7 px-2 rounded-lg kafal-sync-pill text-[10px] font-bold flex items-center gap-1 cursor-pointer kafal-press"
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    <span>Save</span>
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Progress Scrubber with Tabular Timestamps */}
            <div className="space-y-1.5 pt-0.5">
              <div className="relative h-6 flex items-center select-none">
                <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden pointer-events-none">
                  <div
                    className="h-full rounded-full transition-[width] duration-100 ease-linear"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: 'var(--accent-primary)',
                    }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[var(--bg-card)] shadow-sm transition-transform ${
                    dragTime !== null ? 'scale-125' : ''
                  }`}
                  style={{
                    left: `${progressPct}%`,
                    border: '2px solid var(--accent-primary)',
                  }}
                />
                <input
                  type="range"
                  aria-label="Seek track position"
                  min={0}
                  max={effectiveDuration}
                  step={0.5}
                  value={displayTime}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setDragTime(next);
                    onSeek(next);
                  }}
                  onMouseUp={() => setDragTime(null)}
                  onTouchEnd={() => setDragTime(null)}
                  onBlur={() => setDragTime(null)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                />
              </div>

              <div className="flex items-center justify-between text-[11px] font-medium kafal-text-muted kafal-tabular">
                <span>{formatTime(displayTime)}</span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
            </div>

            {/* Symmetrical Transport Controls: Sleep (Left) | Prev / Play / Next (Center) | Repeat (Right) */}
            <div className="flex items-center justify-between gap-2 pt-0.5 relative">
              {/* Left: Sleep Timer Button (Matches Repeat Height & Radius) */}
              <div ref={sleepMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowSleepMenu((prev) => !prev)}
                  className={`h-10 min-w-[78px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer kafal-press border ${
                    sleepTimerMode !== 'off'
                      ? 'kafal-tab-active font-bold'
                      : 'kafal-elevated border-[var(--border-hairline)] kafal-text-secondary hover:kafal-text-primary'
                  }`}
                  title="Sleep Timer"
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap kafal-tabular">
                    {sleepTimerMode === 'end-of-song'
                      ? 'End'
                      : sleepTimeRemainingSec !== null
                        ? `${Math.floor(sleepTimeRemainingSec / 60)}:${(
                            '0' +
                            (sleepTimeRemainingSec % 60)
                          ).slice(-2)}`
                        : 'Sleep'}
                  </span>
                </button>

                {showSleepMenu && (
                  <div className="absolute bottom-full mb-2 left-0 kafal-card rounded-2xl p-2 shadow-2xl z-50 flex flex-col gap-1 w-44 animate-fade-in-up">
                    <span className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted px-2.5 py-1">
                      Sleep Timer
                    </span>
                    {(
                      [
                        { label: '15 min', mode: 15 as const },
                        { label: '30 min', mode: 30 as const },
                        { label: '45 min', mode: 45 as const },
                        { label: 'End of Track', mode: 'end-of-song' as const },
                        { label: 'Off', mode: 'off' as const },
                      ] as const
                    ).map((item) => {
                      const active = sleepTimerMode === item.mode;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            onSelectSleepTimer(item.mode);
                            setShowSleepMenu(false);
                          }}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold text-left transition-colors cursor-pointer kafal-press ${
                            active
                              ? 'kafal-tab-active font-bold'
                              : 'kafal-text-primary hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Center: Skip Prev | Prominent Circular Deep-Teal Play/Pause | Skip Next */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Previous Track"
                  className="w-10 h-10 rounded-xl kafal-elevated border border-[var(--border-hairline)] kafal-text-primary flex items-center justify-center cursor-pointer kafal-press"
                  title="Previous Track"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={onPlayPause}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-12 h-12 rounded-full kafal-btn-primary flex items-center justify-center shadow-md cursor-pointer kafal-press"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Next Track"
                  className="w-10 h-10 rounded-xl kafal-elevated border border-[var(--border-hairline)] kafal-text-primary flex items-center justify-center cursor-pointer kafal-press"
                  title="Next Track"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>

              {/* Right: Repeat Mode Toggle (Off -> All -> One, Matches Sleep Height & Radius) */}
              <button
                type="button"
                onClick={handleRepeatButtonClick}
                aria-label={`Repeat mode: ${
                  effectiveRepeatMode === 'off'
                    ? 'Off'
                    : effectiveRepeatMode === 'all'
                      ? 'Repeat All'
                      : 'Repeat One'
                }`}
                className={`h-10 min-w-[78px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer kafal-press border ${
                  effectiveRepeatMode !== 'off'
                    ? 'kafal-tab-active font-bold'
                    : 'kafal-elevated border-[var(--border-hairline)] kafal-text-secondary hover:kafal-text-primary'
                }`}
                title={
                  effectiveRepeatMode === 'off'
                    ? 'Repeat: Off (tap for Repeat All)'
                    : effectiveRepeatMode === 'all'
                      ? 'Repeat: All (tap for Repeat One)'
                      : 'Repeat: One (tap to turn off)'
                }
              >
                {effectiveRepeatMode === 'one' ? (
                  <Repeat1 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Repeat className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="whitespace-nowrap">
                  {effectiveRepeatMode === 'off'
                    ? 'Repeat'
                    : effectiveRepeatMode === 'all'
                      ? 'All'
                      : 'One'}
                </span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 4. LIGHTER TAB NAVIGATION (Up Next | Story | Artist Bio)        */}
          {/* =============================================================== */}
          <div
            role="tablist"
            aria-label="Track details panels"
            className="relative grid grid-cols-3 p-1 rounded-2xl kafal-elevated border border-[var(--border-hairline)]"
          >
            {/* Subtle Sliding Active Pill (Light & Refined — Never Competes with Play/Pause) */}
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc(33.333%-2.67px)] rounded-xl kafal-tab-active shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: `translateX(${activeTabIndex * 100}%)`,
              }}
            />

            {[
              { id: 'queue' as const, label: 'Up Next', icon: ListMusic },
              { id: 'story' as const, label: 'Story', icon: History },
              { id: 'biography' as const, label: 'Artist Bio', icon: User },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative z-10 min-h-[38px] flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer kafal-press ${
                    active
                      ? 'kafal-accent-text'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* =============================================================== */}
          {/* TAB 1: UP NEXT QUEUE & TRACK RADIO MIX                          */}
          {/* =============================================================== */}
          {activeTab === 'queue' && (
            <div className="space-y-3.5 animate-fade-in-up">
              {/* Track Radio Mix Card */}
              <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10.5px] font-bold kafal-accent-text uppercase tracking-wider">
                      <Wand2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {matchingActiveMix
                          ? suggestedMixPreview.isPahadiMix
                            ? 'Active Pahadi Mix'
                            : 'Active Track Radio Mix'
                          : suggestedMixPreview.badgeLabel}
                      </span>
                    </div>
                    <p className="font-display text-sm font-extrabold kafal-text-primary truncate">
                      {suggestedMixPreview.title}
                    </p>
                    <p className="text-[11px] kafal-text-secondary line-clamp-1">
                      {suggestedMixPreview.subtitle}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onGeneratePahadiMix(true)}
                      className="h-9 px-3.5 rounded-xl kafal-tab-active text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press whitespace-nowrap"
                    >
                      {matchingActiveMix ? (
                        <RefreshCw className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>{matchingActiveMix ? 'Refresh' : 'Play Mix'}</span>
                    </button>
                    {matchingActiveMix && (
                      <button
                        type="button"
                        onClick={onClearPahadiMix}
                        className="h-9 px-2.5 rounded-xl kafal-elevated text-[11px] font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer kafal-press"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between px-1">
                <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-text-muted kafal-tabular">
                  Similar Tracks in Queue ({upNextMixItems.length})
                </h4>
              </div>

              {upNextMixItems.length === 0 ? (
                <div className="kafal-card rounded-2xl p-5 text-center space-y-1.5">
                  <p className="text-xs font-bold kafal-text-primary">
                    Queue ready for more tracks
                  </p>
                  <p className="text-[11px] kafal-text-secondary">
                    Tap Play Mix above or browse Explore to queue similar songs.
                  </p>
                </div>
              ) : (
                <div className="kafal-card rounded-2xl overflow-hidden divide-y divide-[var(--border-hairline)]">
                  {upNextMixItems.map(({ track: qt, reason }, i) => {
                    const qtYear = cleanMeta(qt.releaseYear);
                    const qtSubtitle = [cleanMeta(qt.artist), qtYear]
                      .filter(Boolean)
                      .join(' · ');
                    const vibeTags = extractConciseVibeTags(
                      reason,
                      cleanMeta(qt.folkForm)
                    );
                    return (
                      <button
                        key={qt.id}
                        type="button"
                        onClick={() => onSelectTrack(qt)}
                        className="w-full flex items-center gap-2.5 p-2.5 pr-3 text-left hover:bg-[var(--bg-elevated)]/70 transition-colors cursor-pointer kafal-press"
                      >
                        {/* Close index-to-thumbnail alignment */}
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="w-5 text-[11px] font-semibold kafal-text-muted text-right kafal-tabular">
                            {i + 1}
                          </span>
                          <TrackArtwork
                            trackId={qt.id}
                            videoId={qt.youtubeId}
                            thumbnailUrl={qt.thumbnailUrl}
                            region={qt.region}
                            alt={qt.title}
                            artist={qt.artist}
                            className="w-11 h-11 rounded-xl shrink-0 border border-[var(--border-hairline)]"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-display text-[13px] font-bold kafal-text-primary truncate leading-snug">
                            {qt.title}
                          </p>
                          {qtSubtitle && (
                            <p className="text-[11.5px] kafal-text-secondary truncate leading-snug">
                              {qtSubtitle}
                            </p>
                          )}
                          {vibeTags.length > 0 && (
                            <div className="flex items-center gap-1 pt-0.5 overflow-hidden">
                              {vibeTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-1.5 py-0.5 rounded-md kafal-elevated text-[10px] font-semibold kafal-accent-text truncate max-w-[110px]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: STORY, COMPOSITION NOTES & LYRICAL CONTEXT               */}
          {/* =============================================================== */}
          {activeTab === 'story' && (
            <div className="space-y-3.5 animate-fade-in-up">
              {/* Backstory Card */}
              <div className="p-4 rounded-2xl kafal-card space-y-2">
                <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                  Song Backstory &amp; Origin
                </h4>
                <p className="text-xs kafal-text-primary leading-relaxed">
                  {cleanMeta(track.culturalNote) ||
                    `"${track.title}" by ${track.artist} is featured in Kafal FM's ${trackLangLabel} collection.`}
                </p>
                {cleanMeta(track.behindTheScenes?.makingAndAnecdotes) && (
                  <p className="text-xs kafal-text-secondary leading-relaxed pt-1">
                    {track.behindTheScenes.makingAndAnecdotes}
                  </p>
                )}
              </div>

              {/* Mood & Composition Notes Card */}
              <div className="p-4 rounded-2xl kafal-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                    Mood &amp; Composition Notes
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold kafal-text-secondary">
                    <Sliders className="w-3 h-3 kafal-accent-text" />
                    <span>{cleanMeta(track.folkForm) || trackLangLabel}</span>
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">Tempo</p>
                    <p className="text-xs font-bold kafal-text-primary mt-0.5 kafal-tabular">
                      {trackBpm} BPM
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">Time Sig</p>
                    <p className="text-xs font-bold kafal-text-primary truncate mt-0.5 kafal-tabular">
                      {compactTimeSig}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">Scale / Style</p>
                    <p className="text-xs font-bold kafal-text-primary truncate mt-0.5">
                      {cleanMeta(track.musicology?.raagInfluence) ||
                        trackLangLabel}
                    </p>
                  </div>
                </div>

                {track.instruments && track.instruments.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider kafal-text-muted">
                      Instrumentation
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {track.instruments.slice(0, 6).map((inst) => (
                        <span
                          key={inst}
                          className="px-2.5 py-1 rounded-full kafal-elevated border border-[var(--border-hairline)] text-[11px] font-medium kafal-text-primary"
                        >
                          {inst}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Lyrical Theme Card */}
              <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-accent-text flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Lyrical Theme</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsOptionsOpen(true)}
                    className="text-[11px] font-semibold kafal-accent-text hover:underline cursor-pointer"
                  >
                    More Options
                  </button>
                </div>

                <p className="text-xs kafal-text-secondary leading-relaxed">
                  {lyricalThemePreview.themeSummary}
                </p>

                {lyricalThemePreview.excerpt && (
                  <blockquote className="pl-3 border-l-2 border-[var(--accent-primary)]/40 space-y-0.5 py-0.5">
                    <p className="text-xs font-semibold kafal-text-primary italic">
                      &ldquo;{lyricalThemePreview.excerpt}&rdquo;
                    </p>
                    {lyricalThemePreview.secondary && (
                      <p className="text-[11px] kafal-text-secondary italic">
                        {lyricalThemePreview.secondary}
                      </p>
                    )}
                  </blockquote>
                )}
              </div>

              {/* Verified Web Sources */}
              <div className="p-4 rounded-2xl kafal-card space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold kafal-text-primary">
                    <Globe className="w-3.5 h-3.5 kafal-accent-text" />
                    <span>Verified Web Sources</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRefreshWebDossier(track)}
                    disabled={isEnrichingWeb}
                    className="text-[11px] font-semibold kafal-accent-text hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {isEnrichingWeb ? 'Refreshing...' : 'Refresh Info'}
                  </button>
                </div>
                {webSources.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {webSources.map((src, i) => (
                      <a
                        key={i}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl kafal-elevated text-[11px] kafal-text-primary"
                      >
                        <span className="truncate max-w-[200px]">
                          {src.title}
                        </span>
                        <ExternalLink className="w-2.5 h-2.5 kafal-accent-text shrink-0" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] kafal-text-secondary">
                    Tap &ldquo;Refresh Info&rdquo; to pull verified web
                    citations and deeper background notes for this song.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: ARTIST BIO, HIGHLIGHTS & QUICK-PLAY TOP TRACKS           */}
          {/* =============================================================== */}
          {activeTab === 'biography' && (
            <div className="space-y-3.5 animate-fade-in-up">
              {/* Concise Artist Profile Card */}
              <div className="p-4 rounded-2xl kafal-card space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-full overflow-hidden kafal-elevated shrink-0 ring-2 ring-[var(--border-hairline)]">
                      <TrackArtwork
                        videoId={
                          primaryArtistProfile.photoVideoId || track.youtubeId
                        }
                        thumbnailUrl={
                          primaryExtendedMeta?.coverImageUrl ||
                          track.thumbnailUrl
                        }
                        region={primaryArtistProfile.region || track.region}
                        alt={primaryArtistProfile.name}
                        artist={primaryArtistProfile.name}
                        className="w-full h-full rounded-full"
                        imgClassName="w-full h-full object-cover scale-105"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                        {trackLangLabel} Artist
                      </p>
                      <h4 className="font-display text-base font-extrabold kafal-text-primary truncate">
                        {primaryArtistProfile.name}
                      </h4>
                      <p className="text-xs font-medium kafal-text-secondary truncate">
                        {primaryArtistProfile.roleTitle}
                      </p>
                    </div>
                  </div>

                  {onSelectArtist && primaryArtistInCatalog && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArtist(primaryArtistProfile.id);
                        onCloseFullScreen();
                      }}
                      className="h-9 px-3 rounded-xl kafal-tab-active text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer kafal-press"
                    >
                      Full Profile
                    </button>
                  )}
                </div>

                {/* Monthly & Catalog Highlights Strip */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">Listeners</p>
                    <p className="text-xs font-bold kafal-text-primary mt-0.5 kafal-tabular truncate">
                      {primaryExtendedMeta?.monthlyListeners || 'Featured'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">In Catalog</p>
                    <p className="text-xs font-bold kafal-text-primary mt-0.5 kafal-tabular">
                      {Math.max(1, artistCatalogTracks.length)} Tracks
                    </p>
                  </div>
                  <div className="p-2.5 rounded-xl kafal-elevated text-center">
                    <p className="text-[10px] kafal-text-muted">Primary Style</p>
                    <p className="text-xs font-bold kafal-text-primary mt-0.5 truncate">
                      {styleTags[0] || trackLangLabel}
                    </p>
                  </div>
                </div>

                {/* Concise Artist Bio Summary */}
                <p className="text-xs kafal-text-primary leading-relaxed">
                  {primaryArtistProfile.bio}
                </p>

                {/* Origin & Official Channel Row */}
                <div className="pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 flex-wrap text-[11px]">
                  {primaryExtendedMeta?.originDistrict ? (
                    <span className="inline-flex items-center gap-1 kafal-text-secondary">
                      <MapPin className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                      <span>{primaryExtendedMeta.originDistrict}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 kafal-text-secondary">
                      <Sparkles className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                      <span>Featured on Kafal FM</span>
                    </span>
                  )}

                  <a
                    href={channelLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold kafal-accent-text hover:underline"
                  >
                    <span>YouTube Channel</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Collaborating Artists (if any) */}
              {collaboratingArtistProfiles.length > 0 && (
                <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                  <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                    Featured Collaborators
                  </h4>
                  <div className="space-y-2">
                    {collaboratingArtistProfiles.map((coArtist) => (
                      <div
                        key={coArtist.id}
                        className="p-3 rounded-xl kafal-elevated flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0">
                            <TrackArtwork
                              videoId={coArtist.photoVideoId}
                              region={coArtist.region}
                              alt={coArtist.name}
                              artist={coArtist.name}
                              className="w-full h-full rounded-full"
                              imgClassName="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold kafal-text-primary truncate">
                              {coArtist.name}
                            </p>
                            <p className="text-[11px] kafal-text-secondary truncate">
                              {coArtist.roleTitle}
                            </p>
                          </div>
                        </div>
                        {onSelectArtist && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectArtist(coArtist.id);
                              onCloseFullScreen();
                            }}
                            className="px-2.5 py-1.5 rounded-lg kafal-card text-[11px] font-semibold kafal-text-primary cursor-pointer shrink-0 kafal-press"
                          >
                            View
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Track Credits */}
              {cleanCredits.length > 0 && (
                <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                  <h4 className="font-display text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                    Track Credits
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {cleanCredits.map((credit) => (
                      <div
                        key={credit.label}
                        className="p-2.5 rounded-xl kafal-elevated"
                      >
                        <p className="text-[10px] kafal-text-muted">
                          {credit.label}
                        </p>
                        <p className="font-semibold kafal-text-primary truncate mt-0.5">
                          {credit.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Top Tracks by Active Artist with Quick-Play Actions */}
              <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold kafal-text-primary">
                    <Music className="w-3.5 h-3.5 kafal-accent-text" />
                    <span className="kafal-tabular">
                      Top Tracks by {primaryArtistProfile.name} (
                      {artistCatalogTracks.length})
                    </span>
                  </span>
                  {onSelectArtist && primaryArtistInCatalog && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectArtist(primaryArtistProfile.id);
                        onCloseFullScreen();
                      }}
                      className="text-[11px] font-semibold kafal-accent-text hover:underline cursor-pointer"
                    >
                      See All
                    </button>
                  )}
                </div>

                {artistCatalogTracks.length > 0 ? (
                  <div className="space-y-1.5">
                    {artistCatalogTracks.slice(0, 8).map((at, idx) => {
                      const isCurrent = at.id === track.id;
                      const isPlayingThis = isCurrent && isPlaying;
                      const metaLine = [
                        cleanMeta(at.albumTitle),
                        cleanMeta(at.releaseYear),
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <div
                          key={at.id}
                          onClick={() => {
                            if (isCurrent) {
                              onPlayPause();
                            } else {
                              onSelectTrack(at);
                            }
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (isCurrent) onPlayPause();
                              else onSelectTrack(at);
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors cursor-pointer kafal-press ${
                            isCurrent
                              ? 'kafal-tab-active'
                              : 'kafal-elevated hover:opacity-90'
                          }`}
                        >
                          <span className="w-4 text-[11px] font-semibold kafal-text-muted text-right kafal-tabular shrink-0">
                            {idx + 1}
                          </span>
                          <TrackArtwork
                            trackId={at.id}
                            videoId={at.youtubeId}
                            thumbnailUrl={at.thumbnailUrl}
                            region={at.region}
                            alt={at.title}
                            artist={at.artist}
                            isActive={isCurrent}
                            isPlaying={isPlayingThis}
                            showEqualizer={true}
                            className="w-10 h-10 rounded-lg shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-xs font-bold kafal-text-primary truncate">
                              {at.title}
                            </p>
                            {metaLine && (
                              <p className="text-[11px] kafal-text-secondary truncate">
                                {metaLine}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isCurrent) {
                                onPlayPause();
                              } else {
                                onSelectTrack(at);
                              }
                            }}
                            aria-label={
                              isPlayingThis
                                ? `Pause ${at.title}`
                                : `Play ${at.title}`
                            }
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer kafal-press ${
                              isCurrent
                                ? 'kafal-btn-primary'
                                : 'kafal-card kafal-accent-text'
                            }`}
                          >
                            {isPlayingThis ? (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 rounded-xl kafal-elevated flex items-center justify-between gap-2">
                    <p className="text-xs kafal-text-secondary">
                      Discover more live tracks by {primaryArtistProfile.name}.
                    </p>
                    <a
                      href={channelLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg kafal-btn-primary text-[11px] font-bold shrink-0"
                    >
                      Explore
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.aside>

      {/* Complete Interactive Three-Dot (⋮) Bottom Sheet & Lyrics Overlay */}
      <PlayerOptionsSheet
        isOpen={isOptionsOpen}
        isDark={isDark}
        track={track}
        isFavorite={isFavorite}
        isOfflineCached={isCurrentTrackCached}
        customPlaylists={customPlaylists}
        sleepTimerMode={sleepTimerMode}
        sleepTimeRemainingSec={sleepTimeRemainingSec}
        playbackRate={playbackRate}
        audioQuality={audioQuality}
        eqPreset={eqPreset}
        onClose={() => setIsOptionsOpen(false)}
        onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
        onPlayNext={() => onPlayNext(track)}
        onAddToQueue={() => onAddToQueue(track)}
        onToggleTrackInPlaylist={(playlistId) =>
          onToggleTrackInPlaylist(playlistId, track.id)
        }
        onCreatePlaylist={(name) => onCreatePlaylist(name, track.id)}
        onDownloadOffline={() => onDownloadOffline(track)}
        onStartTrackRadio={() => onGeneratePahadiMix(true)}
        onGoToArtist={() => {
          if (onSelectArtist) {
            onSelectArtist(primaryArtistProfile.id);
          }
          onCloseFullScreen();
        }}
        onGoToAlbum={() => {
          onCloseFullScreen();
          onGoToAlbum(track);
        }}
        onSelectSleepTimer={onSelectSleepTimer}
        onSelectPlaybackRate={onSelectPlaybackRate}
        onSelectAudioQuality={onSelectAudioQuality}
        onSelectEqPreset={onSelectEqPreset}
        onShareTrack={() => onShareTrack(track)}
        backgroundPlayEnabled={backgroundPlayEnabled}
        onToggleBackgroundPlay={onToggleBackgroundPlay}
      />
    </>
  );
};
