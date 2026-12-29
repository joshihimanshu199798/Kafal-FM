import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Disc3,
  ExternalLink,
  GripVertical,
  Headphones,
  ListEnd,
  ListMusic,
  ListPlus,
  Loader2,
  MapPin,
  Maximize2,
  Moon,
  MoreHorizontal,
  Music,
  Pause,
  Pencil,
  Play,
  Radio,
  RefreshCw,
  Repeat,
  Repeat1,
  ShieldAlert,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  User,
  Video,
  Volume2,
  X,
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
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  MULTI_LANGUAGE_ARTIST_META,
  getLanguageEntry,
  getTrackLanguageLabel,
  isPahadiTrack,
  isValidTrackForLanguages,
} from '../data/multiLanguageCatalog';
import { PlaybackMode, YouTubePlayerEngine } from './YouTubePlayerEngine';
import type {
  ResolvedAudioStreamResult,
  ResolvedStreamSource,
} from '../services/audioResolver';
import type { YouTubeFallbackResult } from '../services/youtubeFallback';
import { PahadiMixResult } from '../utils/pahadiMix';
import { SafeCoverImage } from './SafeCoverImage';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { PlayerSourceContext } from './FullScreenCoverPlayer';
import {
  EqualizerPreset,
  PlayerOptionsSheet,
  SleepTimerMode,
  UserPlaylistSummary,
} from './PlayerOptionsSheet';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import { resolveArtistChannelUrl } from '../utils/trackLicensing';
import {
  buildStructuredCredits,
  cleanGenuineText,
  getArtistInitials,
  isBoilerplateText,
  matchVerifiedCatalogArtist,
  parseTrackEntities,
} from '../utils/trackMetadataParser';
import { usePlaybackProgress } from '../utils/playbackProgressStore';
import { SourceBadge } from './SourceBadge';
import {
  TrackLyricsPayload,
  fetchTrackLyrics,
  findActiveSyncedLineIndex,
  getCachedTrackLyrics,
  saveCustomTrackLyricsNote,
} from '../services/lyricsService';
import {
  AudioDspRuntimeStatus,
  AudioDspSettings,
  readAudioDspSettings,
  sharedAudioDspEngine,
  subscribeAudioDspSettings,
} from '../services/audioDspEngine';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';
import { AmbientBackdropGlow, ArtworkReactiveHalo } from './AmbientCoverGlow';

export type DossierTabId = 'queue' | 'biography';
export type RepeatMode = 'off' | 'all' | 'one';

interface Dossier360SheetProps {
  track: Track | null;
  activeQueue: Track[];
  currentIndex: number;
  onSelectQueueIndex?: (index: number) => void;
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onSaveQueueAsPlaylist?: (name: string, trackIds: string[]) => void;
  allTracks: Track[];
  selectedLanguages?: string[];
  albums: Album[];
  isPlaying: boolean;
  isShuffle: boolean;
  isSmartShuffle?: boolean;
  onToggleSmartShuffle?: () => void;
  smartShuffleTrackIds?: string[];
  isLoop: boolean;
  repeatMode?: RepeatMode;
  onCycleRepeatMode?: () => void;
  isFavorite: boolean;
  currentTime?: number;
  duration?: number;
  shouldMountEngine?: boolean;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  seekRequest: { time: number; timestamp: number } | null;
  playbackMode: PlaybackMode;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  isFullScreenOpen: boolean;
  hideVisualOverlay?: boolean;
  webSources?: GroundedSource[];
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
  eqBands?: number[];
  onOpenEqualizer?: () => void;
  onWebAudioEqActiveChange?: (active: boolean) => void;
  onStartArtistRadio?: (track: Track) => void;
  moreLikeTracks?: Track[];
  onPlaySimilarTrack?: (track: Track, queue: Track[]) => void;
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
  onStreamToast?: (message: string) => void;
  playbackTrigger?: 'user-tap' | 'natural-end' | 'auto-skip';
  onAutoSkipNext?: () => void;
  onPlayerError?: (context: string, detail?: unknown) => void;
  onPlayMusicVideo?: (track: Track) => void;
  forceYouTubeFallback?: { trackId: string; nonce: number } | null;
  isYouTubeFallbackActive?: boolean;
  onYouTubeFallbackStateChange?: (active: boolean) => void;
  resolvedSourceLabel?: string | null;
  onResolvedAudioSourceChange?: (info: {
    source: ResolvedStreamSource | 'youtube-fallback' | null;
    label: string | null;
  }) => void;
  manualVersionOverride?: {
    trackId: string;
    kind: 'audio' | 'youtube';
    audio?: ResolvedAudioStreamResult;
    youtube?: YouTubeFallbackResult;
    nonce: number;
  } | null;
  onOpenVersionPicker?: (track: Track) => void;
}

const WAVEFORM_BAR_COUNT = 40;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildWaveformHeights(seedKey: string, count = WAVEFORM_BAR_COUNT): number[] {
  let state = hashSeed(seedKey) || 1337;
  const bars: number[] = [];
  for (let i = 0; i < count; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const rand = (state & 0xffff) / 0xffff;
    // Musical envelope: gentle rise in center with organic rhythmic peaks
    const pos = i / Math.max(1, count - 1);
    const envelope = 0.72 + 0.28 * Math.sin(pos * Math.PI);
    const harmonic = 0.5 + 0.5 * Math.sin(i * 0.72 + (state % 7));
    const rawHeight = (0.24 + rand * 0.44 + harmonic * 0.24) * envelope;
    bars.push(Math.round(Math.max(24, Math.min(100, rawHeight * 100))));
  }
  return bars;
}

function lerpRgb(
  from: [number, number, number],
  to: [number, number, number],
  t: number
): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(from[0] + (to[0] - from[0]) * clamped);
  const g = Math.round(from[1] + (to[1] - from[1]) * clamped);
  const b = Math.round(from[2] + (to[2] - from[2]) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

interface VerifiedArtistAvatarProps {
  verifiedArtist: ArtistProfile | null;
  displayName: string;
  extendedCoverUrl?: string;
  fallbackCoverUrl?: string;
  fallbackVideoId?: string;
  sizeClass?: string;
  textClass?: string;
}

const VerifiedArtistAvatar: React.FC<VerifiedArtistAvatarProps> = ({
  verifiedArtist,
  displayName,
  extendedCoverUrl,
  fallbackCoverUrl,
  fallbackVideoId,
  sizeClass = 'w-14 h-14',
  textClass = 'text-base',
}) => {
  return (
    <ArtistPortraitAvatar
      artist={verifiedArtist}
      name={displayName}
      coverImageUrl={extendedCoverUrl || fallbackCoverUrl || undefined}
      photoVideoId={verifiedArtist?.photoVideoId || fallbackVideoId}
      sizeClass={sizeClass}
      roundedClass="rounded-full"
      textClass={textClass}
    />
  );
};

export const Dossier360Sheet: React.FC<Dossier360SheetProps> = ({
  track,
  activeQueue,
  currentIndex,
  onSelectQueueIndex,
  onReorderQueue,
  onSaveQueueAsPlaylist,
  allTracks,
  selectedLanguages,
  isPlaying,
  isShuffle,
  isSmartShuffle = false,
  onToggleSmartShuffle,
  smartShuffleTrackIds = [],
  isLoop,
  repeatMode: propRepeatMode,
  onCycleRepeatMode,
  isFavorite,
  currentTime: propCurrentTime,
  duration: propDuration,
  shouldMountEngine = true,
  volume,
  isMuted,
  playbackRate,
  seekRequest,
  playbackMode,
  onPlaybackModeChange,
  isFullScreenOpen,
  hideVisualOverlay = false,
  activeMediaOverride,
  onSetActiveMediaOverride,
  onCloseFullScreen,
  onPlayPause,
  onSetPlaying,
  onNext,
  onPrev,
  onToggleShuffle,
  onToggleLoop,
  onToggleFavorite,
  onSeek,
  onTimeUpdate,
  onTrackEnded,
  onSelectTrack,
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
  eqBands,
  onOpenEqualizer,
  onWebAudioEqActiveChange,
  onStartArtistRadio,
  moreLikeTracks = [],
  onPlaySimilarTrack,
  onOpenFullScreen,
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
  onStreamToast,
  playbackTrigger = 'user-tap',
  onAutoSkipNext,
  onPlayerError,
  onPlayMusicVideo,
  forceYouTubeFallback = null,
  isYouTubeFallbackActive = false,
  onYouTubeFallbackStateChange,
  resolvedSourceLabel = null,
  onResolvedAudioSourceChange,
  manualVersionOverride = null,
  onOpenVersionPicker,
}) => {
  const [activeTab, setActiveTab] = useState<DossierTabId>('queue');
  const [isOptionsOpen, setIsOptionsOpen] = useState<boolean>(false);
  const [isAudioOutputOpen, setIsAudioOutputOpen] = useState<boolean>(false);
  const [isSleepPopoverOpen, setIsSleepPopoverOpen] = useState<boolean>(false);
  const [showYtVideoDrawer, setShowYtVideoDrawer] = useState<boolean>(false);
  const [customSleepInput, setCustomSleepInput] = useState<string>('25');

  useEffect(() => {
    setShowYtVideoDrawer(false);
  }, [track?.id, isYouTubeFallbackActive]);
  const [isLyricsOpen, setIsLyricsOpen] = useState<boolean>(false);
  const [lyricsPayload, setLyricsPayload] = useState<TrackLyricsPayload | null>(null);
  const [isLyricsLoading, setIsLyricsLoading] = useState<boolean>(false);
  const [lyricsViewMode, setLyricsViewMode] = useState<'synced' | 'static'>('synced');
  const [showOriginalScript, setShowOriginalScript] = useState<boolean>(true);
  const [showPhonetics, setShowPhonetics] = useState<boolean>(true);
  const [showCustomNotes, setShowCustomNotes] = useState<boolean>(true);
  const [isEditingLyricsNotes, setIsEditingLyricsNotes] = useState<boolean>(false);
  const [draftPhoneticsText, setDraftPhoneticsText] = useState<string>('');
  const [draftMeaningText, setDraftMeaningText] = useState<string>('');
  const [dspSettings, setDspSettings] = useState<AudioDspSettings>(() =>
    readAudioDspSettings()
  );
  const [dspStatus, setDspStatus] = useState<AudioDspRuntimeStatus>(() =>
    sharedAudioDspEngine.getStatus()
  );
  // Up Next drag-to-reorder state
  const [draggingQueuePos, setDraggingQueuePos] = useState<number | null>(null);
  const [dragOverQueuePos, setDragOverQueuePos] = useState<number | null>(null);
  const queueRowRefs = useRef<Array<HTMLDivElement | null>>([]);
  // Inline Save Queue as Playlist state
  const [isSavingQueue, setIsSavingQueue] = useState<boolean>(false);
  const [saveQueueName, setSaveQueueName] = useState<string>('');
  const [queueSavedNotice, setQueueSavedNotice] = useState<boolean>(false);
  // Persisted sing-along lyrics text size
  const [lyricsTextSize, setLyricsTextSize] = useState<'sm' | 'md' | 'lg'>(() => {
    try {
      const saved = localStorage.getItem('kafal_lyrics_text_size');
      if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
    } catch {
      // ignore
    }
    return 'md';
  });
  const handleSelectLyricsTextSize = (size: 'sm' | 'md' | 'lg') => {
    setLyricsTextSize(size);
    try {
      localStorage.setItem('kafal_lyrics_text_size', size);
    } catch {
      // ignore
    }
  };
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [pendingSeekTime, setPendingSeekTime] = useState<number | null>(null);
  const pendingSeekTimerRef = useRef<number | null>(null);
  const lyricsRequestNonceRef = useRef<number>(0);
  const activeLyricLineRef = useRef<HTMLButtonElement | null>(null);
  const lyricsScrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDspSettings(readAudioDspSettings());
    const unsubSettings = subscribeAudioDspSettings((next) =>
      setDspSettings(next)
    );
    const unsubStatus = sharedAudioDspEngine.subscribeStatus((status) =>
      setDspStatus(status)
    );
    return () => {
      unsubSettings();
      unsubStatus();
    };
  }, []);

  const isAnyDspCustomized =
    eqPreset !== 'Flat' ||
    dspSettings.eqPreset !== 'Balanced' ||
    dspSettings.nightDriveLeveler ||
    dspSettings.vocalReduce ||
    dspSettings.crossfadeSeconds > 0;

  const progress = usePlaybackProgress(isFullScreenOpen);
  const isSameTrackProgress =
    !progress.trackId || (track ? progress.trackId === track.id : false);
  const currentTime =
    typeof propCurrentTime === 'number'
      ? propCurrentTime
      : isSameTrackProgress
        ? progress.currentTime
        : 0;
  const duration =
    typeof propDuration === 'number'
      ? propDuration
      : isSameTrackProgress
        ? progress.duration
        : track?.durationSeconds || 240;

  const prefersReducedMotion = useReducedMotion();
  const dynamicTheme = useDynamicTrackTheme(track, isDark);

  // Interactive vertical drag-to-dismiss state for full-screen sheet
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState<boolean>(false);
  const sheetDragStartYRef = useRef<number | null>(null);
  const sheetHeaderRef = useRef<HTMLDivElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef<boolean>(false);

  // White (Light) & Obsidian Pulse (Dark) Palette
  const palette = useMemo(
    () =>
      isDark
        ? {
            canvasBg: '#09090B',
            sheetBg: '#141417',
            sheetBorder: 'rgba(255, 255, 255, 0.06)',
            cardBg: '#141417',
            elevatedBg: '#1C1C21',
            primaryText: '#FFFFFF',
            secondaryText: '#A1A1AA',
            mutedText: '#71717A',
            glacier: '#FF3B5C',
            glacierOnSolid: '#FFFFFF',
            glacierSoftBg: 'rgba(255, 59, 92, 0.14)',
            glacierSoftBorder: 'rgba(255, 59, 92, 0.30)',
            glacierRgb: [255, 59, 92] as [number, number, number],
            copper: '#FF6B81',
            copperOnSolid: '#FFFFFF',
            copperSoftBg: 'rgba(255, 107, 129, 0.14)',
            copperRgb: [255, 107, 129] as [number, number, number],
            unplayedBar: 'rgba(255, 255, 255, 0.18)',
            controlBg: 'rgba(20, 20, 23, 0.85)',
            controlBorder: 'rgba(255, 255, 255, 0.08)',
            tabTrackBg: '#1C1C21',
            haloGradient:
              'radial-gradient(circle at 38% 36%, rgba(255, 59, 92, 0.32) 0%, rgba(225, 29, 72, 0.18) 54%, rgba(9, 9, 11, 0) 78%)',
            playShadow: '0 12px 30px -6px rgba(255, 59, 92, 0.5)',
          }
        : {
            canvasBg: '#FFFFFF',
            sheetBg: '#F7F7F8',
            sheetBorder: 'rgba(9, 9, 11, 0.08)',
            cardBg: '#F7F7F8',
            elevatedBg: '#EFEFF1',
            primaryText: '#09090B',
            secondaryText: '#52525B',
            mutedText: '#71717A',
            glacier: '#FF3B5C',
            glacierOnSolid: '#FFFFFF',
            glacierSoftBg: 'rgba(255, 59, 92, 0.10)',
            glacierSoftBorder: 'rgba(225, 29, 72, 0.26)',
            glacierRgb: [225, 29, 72] as [number, number, number],
            copper: '#E11D48',
            copperOnSolid: '#FFFFFF',
            copperSoftBg: 'rgba(225, 29, 72, 0.10)',
            copperRgb: [225, 29, 72] as [number, number, number],
            unplayedBar: 'rgba(9, 9, 11, 0.14)',
            controlBg: 'rgba(247, 247, 248, 0.92)',
            controlBorder: 'rgba(9, 9, 11, 0.08)',
            tabTrackBg: '#EFEFF1',
            haloGradient:
              'radial-gradient(circle at 38% 36%, rgba(255, 59, 92, 0.22) 0%, rgba(225, 29, 72, 0.12) 54%, rgba(255, 255, 255, 0) 78%)',
            playShadow: '0 12px 26px -6px rgba(255, 59, 92, 0.42)',
          },
    [isDark]
  );

  const effectiveRepeatMode: RepeatMode =
    propRepeatMode ?? (isLoop ? 'one' : 'off');

  const handleRepeatButtonClick = () => {
    if (onCycleRepeatMode) {
      onCycleRepeatMode();
    } else {
      onToggleLoop();
    }
  };

  // Escape key closes modals / lyrics / full-screen sheet cleanly
  useEffect(() => {
    if (!isFullScreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isOptionsOpen) return;
        if (isLyricsOpen) {
          setIsLyricsOpen(false);
          return;
        }
        if (isSleepPopoverOpen) {
          setIsSleepPopoverOpen(false);
          return;
        }
        if (isAudioOutputOpen) {
          setIsAudioOutputOpen(false);
          return;
        }
        onCloseFullScreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFullScreenOpen,
    isOptionsOpen,
    isLyricsOpen,
    isSleepPopoverOpen,
    isAudioOutputOpen,
    onCloseFullScreen,
  ]);

  useEffect(() => {
    if (requestedTab?.tab === 'queue' || requestedTab?.tab === 'biography') {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.nonce, requestedTab?.tab]);

  useEffect(() => {
    setDragTime(null);
    setPendingSeekTime(null);
    setIsLyricsOpen(false);
    setIsEditingLyricsNotes(false);
    setIsAudioOutputOpen(false);
    setIsSleepPopoverOpen(false);
    const cached = track ? getCachedTrackLyrics(track) : null;
    setLyricsPayload(cached);
    setDraftPhoneticsText((cached?.romanizedLines || []).join('\n'));
    setDraftMeaningText((cached?.meaningLines || []).join('\n'));
    setIsLyricsLoading(false);
    setLyricsViewMode(cached && cached.syncedLines.length > 0 ? 'synced' : 'static');
    if (pendingSeekTimerRef.current) {
      window.clearTimeout(pendingSeekTimerRef.current);
      pendingSeekTimerRef.current = null;
    }
  }, [track?.id]);

  // Fetch synced/static lyrics from LRCLIB when Lyrics drawer opens for the active track
  useEffect(() => {
    if (!isLyricsOpen || !track) return;
    if (
      lyricsPayload &&
      lyricsPayload.trackId === track.id &&
      (lyricsPayload.source === 'lrclib-synced' ||
        lyricsPayload.source === 'lrclib-plain' ||
        lyricsPayload.source === 'unavailable' ||
        lyricsPayload.syncedLines.length > 0)
    ) {
      return;
    }
    let cancelled = false;
    const nonce = ++lyricsRequestNonceRef.current;
    setIsLyricsLoading(true);
    void fetchTrackLyrics(track, { forceRefresh: false })
      .then((payload) => {
        if (cancelled || nonce !== lyricsRequestNonceRef.current) return;
        setLyricsPayload(payload);
        setLyricsViewMode(payload.syncedLines.length > 0 ? 'synced' : 'static');
      })
      .finally(() => {
        if (!cancelled && nonce === lyricsRequestNonceRef.current) {
          setIsLyricsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isLyricsOpen, track, lyricsPayload]);

  const hookClockTime =
    dragTime !== null
      ? dragTime
      : pendingSeekTime !== null
        ? pendingSeekTime
        : currentTime;

  const activeSyncedLyricIndex = useMemo(() => {
    if (!lyricsPayload || lyricsPayload.syncedLines.length === 0) return -1;
    return findActiveSyncedLineIndex(lyricsPayload.syncedLines, hookClockTime);
  }, [lyricsPayload, hookClockTime]);

  useEffect(() => {
    if (
      !isLyricsOpen ||
      lyricsViewMode !== 'synced' ||
      activeSyncedLyricIndex < 0
    ) {
      return;
    }
    const container = lyricsScrollContainerRef.current;
    const activeEl = activeLyricLineRef.current;
    if (!container || !activeEl) return;
    // Scroll strictly inside the lyrics container so the outer Now Playing sheet never jumps
    const targetTop = Math.max(
      0,
      activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
    );
    container.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [isLyricsOpen, lyricsViewMode, activeSyncedLyricIndex, prefersReducedMotion]);

  // Clear pending seek hold once player clock catches up to target timestamp
  useEffect(() => {
    if (pendingSeekTime === null) return;
    if (Math.abs(currentTime - pendingSeekTime) <= 1.6) {
      setPendingSeekTime(null);
      if (pendingSeekTimerRef.current) {
        window.clearTimeout(pendingSeekTimerRef.current);
        pendingSeekTimerRef.current = null;
      }
    }
  }, [currentTime, pendingSeekTime]);

  useEffect(() => {
    return () => {
      if (pendingSeekTimerRef.current) {
        window.clearTimeout(pendingSeekTimerRef.current);
      }
    };
  }, []);

  const waveformHeights = useMemo(
    () =>
      buildWaveformHeights(
        track ? `${track.id}|${track.title}|${track.artist}` : 'kafal-wave'
      ),
    [track]
  );

  // Do not mount anything when no track is selected on initial launch
  if (!track) return null;

  const trackIsPahadi = isPahadiTrack(track);
  const trackLangLabel = getTrackLanguageLabel(track);
  const isUnmappedLanguage =
    !trackLangLabel ||
    /^(independent|unknown|unmapped|global)$/i.test(trackLangLabel);
  const parsedEntities = parseTrackEntities(track);
  const displayTrackTitle = parsedEntities.cleanTitle || track.title;
  const displayArtistSubtitle = parsedEntities.displayArtistLine || track.artist;

  const displayAlbumLabel = (() => {
    const rawAlbum = (track.album || '').trim();
    const rawAlbumTitle = (track.albumTitle || '').trim();
    if (rawAlbumTitle) {
      // Prefer explicit single title (e.g. "Tension - Single") when track.album was mismatched
      const rawTitleNorm = displayTrackTitle.trim().toLowerCase();
      const albumTitleLow = rawAlbumTitle.toLowerCase();
      const albumLow = rawAlbum.toLowerCase();
      if (
        albumTitleLow.includes(rawTitleNorm) &&
        /\bsingle\b/i.test(rawAlbumTitle) &&
        rawAlbum &&
        !albumLow.includes(rawTitleNorm)
      ) {
        return rawAlbumTitle;
      }
      return rawAlbum || rawAlbumTitle;
    }
    return rawAlbum || `${displayTrackTitle} - Single`;
  })();

  const headerSubtitle = !isUnmappedLanguage
    ? `${trackLangLabel} · ${displayAlbumLabel}`
    : displayAlbumLabel;

  const activeLanguageLabel = (() => {
    if (selectedLanguages && selectedLanguages.length === 1) {
      const entry = getLanguageEntry(selectedLanguages[0]);
      const name = entry?.shortLabel || entry?.name || trackLangLabel;
      return `${name} Only`;
    }
    if (!isUnmappedLanguage) {
      return `${trackLangLabel} Only`;
    }
    return 'Strict Only';
  })();

  // Strictly resolve primary & featured artist profiles
  const artistData = (() => {
    const artistPool = artists && artists.length > 0 ? artists : ARTISTS;
    const resolvedKnownArtist = matchVerifiedCatalogArtist(
      parsedEntities.primaryArtist,
      track.artistId,
      artistPool
    );

    const primaryName =
      resolvedKnownArtist?.name || parsedEntities.primaryArtist;
    const rawFolkForm = cleanGenuineText(track.folkForm);
    const distinctPrimaryStyle =
      rawFolkForm &&
      rawFolkForm.toLowerCase() !== trackLangLabel.toLowerCase() &&
      !(
        !trackIsPahadi &&
        /^(lok geet|garhwali|kumaoni|jaunsari|pahadi)$/i.test(rawFolkForm)
      )
        ? rawFolkForm
        : '';

    const primaryRole =
      cleanGenuineText(resolvedKnownArtist?.roleTitle) ||
      distinctPrimaryStyle ||
      '';

    const primary: ArtistProfile = resolvedKnownArtist
      ? {
          ...resolvedKnownArtist,
          bio: cleanGenuineText(resolvedKnownArtist.bio),
          roleTitle: primaryRole,
        }
      : {
          id: `artist-${primaryName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: primaryName,
          devanagariName: primaryName,
          region: track.region,
          language: track.language,
          languageGroup: track.languageGroup,
          languageLabel: trackLangLabel,
          roleTitle: primaryRole,
          bio: '',
          photoVideoId: '',
          monogram: getArtistInitials(primaryName),
          searchKeywords: [primaryName],
        };

    const extendedMeta = resolvedKnownArtist
      ? ARTIST_EXTENDED_META[resolvedKnownArtist.id] ||
        MULTI_LANGUAGE_ARTIST_META[resolvedKnownArtist.id] ||
        null
      : null;

    const featuredCollaborators = parsedEntities.featuredArtists.map((featName) => {
      const matched = matchVerifiedCatalogArtist(featName, undefined, artistPool);
      const matchedMeta = matched
        ? ARTIST_EXTENDED_META[matched.id] ||
          MULTI_LANGUAGE_ARTIST_META[matched.id] ||
          null
        : null;
      return {
        name: matched?.name || featName,
        role: cleanGenuineText(matched?.roleTitle) || 'Featured Artist',
        verifiedArtist: matched,
        extendedCoverUrl: matchedMeta?.coverImageUrl,
      };
    });

    const primaryLower = primary.name.toLowerCase();
    const catalog = allTracks.filter((t) => {
      if (
        selectedLanguages &&
        selectedLanguages.length > 0 &&
        !isValidTrackForLanguages(t, selectedLanguages)
      ) {
        return false;
      }
      if (resolvedKnownArtist && t.artistId === resolvedKnownArtist.id) {
        return true;
      }
      const tParsed = parseTrackEntities(t);
      return (
        tParsed.primaryArtist.toLowerCase() === primaryLower ||
        tParsed.featuredArtists.some((f) => f.toLowerCase() === primaryLower)
      );
    });

    return {
      primaryArtistProfile: primary,
      verifiedPrimaryArtist: resolvedKnownArtist,
      primaryArtistInCatalog: Boolean(resolvedKnownArtist),
      primaryExtendedMeta: extendedMeta,
      featuredCollaborators,
      artistCatalogTracks: catalog,
      distinctPrimaryStyle,
    };
  })();

  const {
    primaryArtistProfile,
    verifiedPrimaryArtist,
    primaryArtistInCatalog,
    primaryExtendedMeta,
    featuredCollaborators,
    artistCatalogTracks,
    distinctPrimaryStyle,
  } = artistData;

  const channelLink = resolveArtistChannelUrl(track);

  const fullTrackDuration =
    typeof track.durationSeconds === 'number' && track.durationSeconds >= 45
      ? track.durationSeconds
      : 0;
  const effectiveDuration = Math.max(
    duration > 0 && !(duration <= 35 && fullTrackDuration >= 45)
      ? duration
      : fullTrackDuration || 240,
    1
  );
  const activeScrubPosition =
    dragTime !== null
      ? dragTime
      : pendingSeekTime !== null
        ? pendingSeekTime
        : currentTime;
  const displayTime = Math.min(
    effectiveDuration,
    Math.max(0, activeScrubPosition)
  );
  const progressRatio = Math.min(
    1,
    Math.max(0, displayTime / effectiveDuration)
  );

  const commitSeekPosition = (targetSec: number) => {
    const clamped = Math.min(effectiveDuration, Math.max(0, targetSec));
    setDragTime(null);
    setPendingSeekTime(clamped);
    onSeek(clamped);
    if (pendingSeekTimerRef.current) {
      window.clearTimeout(pendingSeekTimerRef.current);
    }
    pendingSeekTimerRef.current = window.setTimeout(() => {
      setPendingSeekTime(null);
    }, 900);
  };

  const computeTimeFromClientX = (clientX: number): number => {
    const el = waveformRef.current;
    if (!el) return displayTime;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return displayTime;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * effectiveDuration;
  };

  const handleWaveformPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isScrubbingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
    const nextSec = computeTimeFromClientX(e.clientX);
    setDragTime(nextSec);
  };

  const handleWaveformPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    const nextSec = computeTimeFromClientX(e.clientX);
    setDragTime(nextSec);
  };

  const handleWaveformPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const nextSec = computeTimeFromClientX(e.clientX);
    commitSeekPosition(nextSec);
  };

  const handleWaveformPointerCancel = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!isScrubbingRef.current) return;
    isScrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDragTime(null);
  };

  const handleWaveformKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 5;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitSeekPosition(displayTime + step);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitSeekPosition(displayTime - step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      commitSeekPosition(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      commitSeekPosition(effectiveDuration);
    }
  };

  // Single Source of Truth for Up Next: strictly derived from activeQueue & currentIndex
  const safeQueueIndex =
    currentIndex >= 0 && currentIndex < activeQueue.length
      ? currentIndex
      : activeQueue.findIndex((t) => t.id === track.id);

  const upcomingQueueEntries =
    safeQueueIndex >= 0
      ? activeQueue
          .slice(safeQueueIndex + 1)
          .map((qt, offset) => ({ track: qt, queueIndex: safeQueueIndex + 1 + offset }))
      : activeQueue
          .map((qt, idx) => ({ track: qt, queueIndex: idx }))
          .filter((entry) => entry.track.id !== track.id);

  const isWrappingToStart =
    upcomingQueueEntries.length === 0 && safeQueueIndex > 0 && activeQueue.length > 1;
  const displayedUpNextEntries = isWrappingToStart
    ? activeQueue.slice(0, safeQueueIndex).map((qt, idx) => ({ track: qt, queueIndex: idx }))
    : upcomingQueueEntries;

  const cleanCredits = buildStructuredCredits(track, parsedEntities);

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
    onToggleFavorite(track.id, e);
  };

  const nextQueueTrack =
    activeQueue.length > 1
      ? activeQueue[
          currentIndex >= 0 ? (currentIndex + 1) % activeQueue.length : 0
        ] || null
      : null;

  // Suppress unused-prop warnings while keeping prop signature identical to App.tsx
  void selectedRegion;
  void selectedEra;
  void activeMix;
  void onClearPahadiMix;

  const playedBarCount = Math.max(
    0,
    Math.round(progressRatio * waveformHeights.length)
  );

  const hasLyricsLines =
    (track.lyrics?.devanagari && track.lyrics.devanagari.length > 0) ||
    (track.lyrics?.romanized && track.lyrics.romanized.length > 0) ||
    (track.lyrics?.meaning && track.lyrics.meaning.length > 0);

  return (
    <>
      {/* SINGLE PERSISTENT HTML5 AUDIO ENGINE HOST:
          Mounted OUTSIDE motion.aside so CSS transform when minimized never throttles playback,
          and deferred until user initiates playback for zero cold-launch audio overhead. */}
      {shouldMountEngine && (
        <YouTubePlayerEngine
          currentTrack={track}
          nextTrack={nextQueueTrack}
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
          onAutoSkipNext={onAutoSkipNext}
          onPlayMusicVideo={onPlayMusicVideo}
          playbackTrigger={playbackTrigger}
          onPlayerError={onPlayerError}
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
          audioQuality={audioQuality}
          eqPreset={eqPreset}
          eqBands={eqBands}
          onWebAudioEqActiveChange={onWebAudioEqActiveChange}
          onPlayPauseToggle={onPlayPause}
          onSetPlaying={onSetPlaying}
          onSeek={onSeek}
          onPreviousTrack={onPrev}
          backgroundPlayEnabled={backgroundPlayEnabled}
          embeddedAudioMode={true}
          isSheetOpen={isFullScreenOpen}
          onStreamToast={onStreamToast}
          forceYouTubeFallback={forceYouTubeFallback}
          onFallbackStateChange={(active) => onYouTubeFallbackStateChange?.(active)}
          onExpandFullPlayer={onOpenFullScreen}
          onResolvedAudioSourceChange={onResolvedAudioSourceChange}
          manualVersionOverride={manualVersionOverride}
          onOpenVersionPicker={onOpenVersionPicker}
          showYouTubeVideoDrawer={showYtVideoDrawer && isYouTubeFallbackActive}
          onHideYouTubeVideoDrawer={() => setShowYtVideoDrawer(false)}
        />
      )}

      {/* Dimmed Backdrop when Full-Screen Now Playing is Open */}
      {!hideVisualOverlay && (
        <AnimatePresence>
          {isFullScreenOpen && (
            <motion.div
              key="now-playing-backdrop"
              aria-hidden="true"
              onClick={onCloseFullScreen}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="fixed inset-0 z-[52] bg-black/55 backdrop-blur-xs"
            />
          )}
        </AnimatePresence>
      )}

      {!hideVisualOverlay && (
      <motion.aside
        role={isFullScreenOpen ? 'dialog' : undefined}
        aria-modal={isFullScreenOpen ? true : undefined}
        aria-hidden={!isFullScreenOpen}
        aria-label={`Now playing: ${displayTrackTitle} by ${displayArtistSubtitle}`}
        initial={false}
        animate={
          isFullScreenOpen
            ? {
                y: sheetDragY,
                scale: sheetDragY > 0 ? Math.max(0.96, 1 - sheetDragY / 2200) : 1,
                opacity: 1,
              }
            : {
                y: '100%',
                scale: 0.985,
                opacity: 0,
              }
        }
        transition={
          isDraggingSheet
            ? { type: 'tween', duration: 0.03 }
            : {
                type: 'spring',
                stiffness: 380,
                damping: 36,
                mass: 0.85,
              }
        }
        style={{ backgroundColor: palette.canvasBg, color: palette.primaryText }}
        className={`fixed inset-0 z-[55] flex flex-col overflow-hidden will-change-transform h-[100dvh] transition-[visibility] duration-200 ${
          sheetDragY > 0 ? 'rounded-t-[28px]' : ''
        } ${
          isFullScreenOpen
            ? 'visible shadow-2xl pointer-events-auto'
            : 'invisible pointer-events-none'
        }`}
      >
        {/* Dynamic Track-Palette Ambient Glow Stage (smooth crossfade + GPU-composited drift) */}
        <AmbientBackdropGlow
          dynamicTheme={dynamicTheme}
          isDark={isDark}
          isPlaying={isPlaying}
          isVisible={isFullScreenOpen}
          bpm={track.musicology?.bpm}
        />

        {/* ================================================================= */}
        {/* MAIN SCROLLABLE EXPANDED NOW PLAYING STAGE + DOCKED QUEUE SHEET   */}
        {/* ================================================================= */}
        <div
          ref={sheetScrollRef}
          onClick={() => {
            if (isAudioOutputOpen) setIsAudioOutputOpen(false);
            if (isSleepPopoverOpen) setIsSleepPopoverOpen(false);
          }}
          className="relative z-10 flex-1 overflow-y-auto flex flex-col w-full max-w-lg mx-auto px-2.5 sm:px-4 gap-3"
          style={{
            paddingTop: 'max(calc(env(safe-area-inset-top, 0px) + 6px), 10px)',
            paddingBottom:
              'max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem))',
          }}
        >
          {/* =============================================================== */}
          {/* 1. FULL-BLEED ROUNDED HERO ARTWORK WITH FROSTED CORNER CONTROLS */}
          {/* =============================================================== */}
          <div
            ref={sheetHeaderRef}
            onTouchStart={handleHeaderTouchStart}
            onTouchMove={handleHeaderTouchMove}
            onTouchEnd={handleHeaderTouchEnd}
            onTouchCancel={handleHeaderTouchEnd}
            className="relative w-full shrink-0 rounded-[32px] overflow-hidden bg-[var(--bg-elevated)] aspect-[4/4.35] max-h-[54dvh] min-h-[290px] ring-1 ring-black/[0.08] dark:ring-white/[0.06] touch-none select-none"
            style={{
              boxShadow: isDark
                ? '0 26px 56px -18px rgba(0, 0, 0, 0.85)'
                : '0 20px 44px -16px rgba(9, 9, 11, 0.22)',
            }}
          >
            {/* Dynamic Cover Artwork */}
            <motion.div
              animate={
                prefersReducedMotion
                  ? undefined
                  : { scale: isPlaying ? 1 : 0.985 }
              }
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="w-full h-full"
            >
              <SafeCoverImage
                key={track.id}
                trackId={track.id}
                videoId={track.youtubeId}
                src={track.thumbnailUrl}
                title={displayTrackTitle}
                artist={parsedEntities.primaryArtist}
                alt={displayTrackTitle}
                variant="hero"
                loading="eager"
                isActive={true}
                isPlaying={isPlaying}
                showEqualizer={false}
                className="w-full h-full"
                imgClassName="w-full h-full object-cover object-center"
              />
            </motion.div>

            {/* Measured Top Corner Scrim so frosted controls stay legible on bright covers */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 via-black/15 to-transparent"
            />

            {/* Top Overlay Controls: Left Collapse Chevron · Right More (...) Menu */}
            <div className="absolute inset-x-0 top-0 z-20 p-3.5 sm:p-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onCloseFullScreen}
                aria-label="Minimize to Mini Player"
                title="Minimize to Mini Player"
                className="w-10 h-10 rounded-full bg-black/32 hover:bg-black/50 backdrop-blur-md text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors kafal-press"
              >
                <ChevronDown className="w-5 h-5" />
              </button>

              <div className="relative flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsAudioOutputOpen(false);
                    setIsSleepPopoverOpen(false);
                    setIsOptionsOpen(true);
                  }}
                  aria-label="Track options and menu"
                  title="Track options"
                  className="w-10 h-10 rounded-full bg-black/32 hover:bg-black/50 backdrop-blur-md text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors kafal-press"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 2. SLEEK ELEVATED ROUNDED CONTROL CARD                          */}
          {/* =============================================================== */}
          <div
            style={{
              backgroundColor: palette.sheetBg,
              borderColor: palette.sheetBorder,
            }}
            className="w-full shrink-0 rounded-[28px] border px-4 sm:px-5 pt-4 sm:pt-5 pb-4 space-y-3.5 shadow-[0_14px_38px_-14px_rgba(9,9,11,0.14)] dark:shadow-[0_18px_46px_-14px_rgba(0,0,0,0.72)]"
          >
            {/* Row 1: Like Heart · Centered Title + Clean Metadata · Add/Options Icon */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleHeartToggle}
                aria-label={
                  isFavorite
                    ? 'Remove from Liked Vault'
                    : 'Save to Liked Vault'
                }
                aria-pressed={isFavorite}
                title={isFavorite ? 'Liked' : 'Like'}
                style={{
                  color: isFavorite ? palette.glacier : palette.secondaryText,
                }}
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/[0.08] transition-colors cursor-pointer kafal-press"
              >
                <PulsingHeartIcon
                  key={track.id}
                  isLiked={isFavorite}
                  className="w-[19px] h-[19px]"
                />
              </button>

              <div className="min-w-0 flex-1 text-center">
                <h2
                  style={{ color: palette.primaryText }}
                  className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight leading-tight truncate"
                >
                  {displayTrackTitle}
                </h2>
                <div className="mt-1 flex items-center justify-center gap-1.5 text-[12.5px] font-medium min-w-0 flex-wrap">
                  {!isUnmappedLanguage && (
                    <>
                      <span
                        style={{ color: palette.secondaryText }}
                        className="truncate max-w-[90px]"
                      >
                        {trackLangLabel}
                      </span>
                      <span
                        aria-hidden="true"
                        style={{ color: palette.mutedText }}
                      >
                        ·
                      </span>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelectArtist && primaryArtistInCatalog) {
                        onSelectArtist(primaryArtistProfile.id);
                      } else {
                        setActiveTab('biography');
                      }
                    }}
                    style={{ color: palette.secondaryText }}
                    className="hover:underline cursor-pointer truncate max-w-[180px]"
                  >
                    {displayArtistSubtitle}
                  </button>
                  {isYouTubeFallbackActive && (
                    <>
                      <span
                        aria-hidden="true"
                        style={{ color: palette.mutedText }}
                      >
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowYtVideoDrawer((prev) => !prev)}
                        title={showYtVideoDrawer ? 'Hide video' : 'Watch video'}
                        aria-expanded={showYtVideoDrawer}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF3B5C] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <Video className="w-3 h-3 shrink-0" />
                        <span>{showYtVideoDrawer ? 'Hide Video' : 'YT Audio'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOptionsOpen(true)}
                aria-label="Add to playlist or options"
                title="Add to playlist & options"
                style={{ color: palette.secondaryText }}
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:bg-black/5 dark:hover:bg-white/[0.08] transition-colors cursor-pointer kafal-press"
              >
                <ListPlus className="w-[20px] h-[20px]" />
              </button>
            </div>

            {/* Row 2: Timestamps Above + Sleek Horizontal Scrubber with Glowing Thumb */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center justify-between px-0.5">
                <span
                  style={{ color: palette.secondaryText }}
                  className="text-[11.5px] font-semibold tabular-nums"
                >
                  {formatTime(displayTime)}
                </span>
                <span
                  style={{ color: palette.secondaryText }}
                  className="text-[11.5px] font-semibold tabular-nums"
                >
                  {formatTime(effectiveDuration)}
                </span>
              </div>

              <div
                ref={waveformRef}
                role="slider"
                tabIndex={0}
                aria-label="Seek track position"
                aria-valuemin={0}
                aria-valuemax={Math.round(effectiveDuration)}
                aria-valuenow={Math.round(displayTime)}
                aria-valuetext={`${formatTime(displayTime)} of ${formatTime(effectiveDuration)}`}
                onPointerDown={handleWaveformPointerDown}
                onPointerMove={handleWaveformPointerMove}
                onPointerUp={handleWaveformPointerUp}
                onPointerCancel={handleWaveformPointerCancel}
                onKeyDown={handleWaveformKeyDown}
                className="relative w-full h-7 flex items-center select-none touch-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-full group"
              >
                {/* Unplayed Track Rail */}
                <div
                  className="relative w-full h-[4px] rounded-full overflow-hidden"
                  style={{ backgroundColor: palette.unplayedBar }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-75"
                    style={{
                      width: `${Math.max(0, Math.min(100, progressRatio * 100))}%`,
                      background: `linear-gradient(90deg, ${palette.glacier} 0%, ${palette.copper} 100%)`,
                    }}
                  />
                </div>

                {/* Tactile Circular Thumb Dot */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full transition-transform duration-150 ${
                    dragTime !== null ? 'scale-125' : 'group-hover:scale-110'
                  }`}
                  style={{
                    left: `${Math.max(0, Math.min(100, progressRatio * 100))}%`,
                    backgroundColor: palette.glacier,
                    boxShadow: isDark
                      ? '0 0 12px rgba(255, 59, 92, 0.7)'
                      : '0 2px 8px rgba(225, 29, 72, 0.45)',
                  }}
                />
              </div>
            </div>

            {/* Row 3: Signature 5-Button Pill Transport Cluster */}
            <div className="flex items-center justify-between gap-2 max-w-[360px] mx-auto w-full pt-0.5">
              {/* Shuffle */}
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
                aria-pressed={isShuffle}
                title={isShuffle ? 'Shuffle: On' : 'Shuffle: Off'}
                style={{
                  color: isShuffle ? palette.glacier : palette.secondaryText,
                }}
                className="relative w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/[0.08] transition-colors cursor-pointer kafal-press"
              >
                <Shuffle className="w-[18px] h-[18px]" />
                {isShuffle && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1.5 w-1 h-1 rounded-full"
                    style={{ backgroundColor: palette.glacier }}
                  />
                )}
              </button>

              {/* Previous */}
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous Track"
                title="Previous Track"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(9, 9, 11, 0.07)',
                  color: palette.primaryText,
                }}
                className="w-12 h-12 rounded-full flex items-center justify-center hover:brightness-115 transition-all cursor-pointer kafal-press"
              >
                <SkipBack className="w-[18px] h-[18px] fill-current" />
              </button>

              {/* Signature Wide Rounded Pill Play / Pause */}
              <button
                type="button"
                onClick={onPlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause' : 'Play'}
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : '#09090B',
                  color: '#FFFFFF',
                }}
                className="w-[78px] h-12 rounded-full flex items-center justify-center hover:brightness-115 transition-all cursor-pointer kafal-press shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-[22px] h-[22px] fill-current" />
                ) : (
                  <Play className="w-[22px] h-[22px] fill-current ml-0.5" />
                )}
              </button>

              {/* Next */}
              <button
                type="button"
                onClick={onNext}
                aria-label="Next Track"
                title="Next Track"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(9, 9, 11, 0.07)',
                  color: palette.primaryText,
                }}
                className="w-12 h-12 rounded-full flex items-center justify-center hover:brightness-115 transition-all cursor-pointer kafal-press"
              >
                <SkipForward className="w-[18px] h-[18px] fill-current" />
              </button>

              {/* Repeat */}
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
                aria-pressed={effectiveRepeatMode !== 'off'}
                title={
                  effectiveRepeatMode === 'off'
                    ? 'Repeat: Off'
                    : effectiveRepeatMode === 'all'
                      ? 'Repeat: All'
                      : 'Repeat: One'
                }
                style={{
                  color:
                    effectiveRepeatMode !== 'off'
                      ? palette.glacier
                      : palette.secondaryText,
                }}
                className="relative w-11 h-11 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/[0.08] transition-colors cursor-pointer kafal-press"
              >
                {effectiveRepeatMode === 'one' ? (
                  <Repeat1 className="w-[18px] h-[18px]" />
                ) : (
                  <Repeat className="w-[18px] h-[18px]" />
                )}
                {effectiveRepeatMode !== 'off' && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1.5 w-1 h-1 rounded-full"
                    style={{ backgroundColor: palette.glacier }}
                  />
                )}
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 3. PEEKED ROUNDED LYRICS CARD (MATCHES SCREENSHOT BOTTOM CARD)  */}
          {/* =============================================================== */}
          <div
            style={{
              backgroundColor: palette.sheetBg,
              borderColor: palette.sheetBorder,
            }}
            className="w-full shrink-0 rounded-[26px] border px-5 py-3 flex items-center justify-between gap-3"
          >
            <button
              type="button"
              onClick={() => setIsLyricsOpen(true)}
              className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
            >
              <span
                style={{ color: palette.primaryText }}
                className="font-display text-[15px] font-bold tracking-tight"
              >
                Lyrics
              </span>
              {lyricsPayload && lyricsPayload.syncedLines.length > 0 && (
                <span
                  style={{ color: palette.mutedText }}
                  className="text-xs font-medium"
                >
                  · Synced
                </span>
              )}
              {!isYouTubeFallbackActive && resolvedSourceLabel && (
                <span
                  style={{ color: palette.mutedText }}
                  className="text-xs font-medium hidden sm:inline"
                >
                  · {resolvedSourceLabel}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {onOpenEqualizer && (
                <button
                  type="button"
                  onClick={onOpenEqualizer}
                  aria-label="Open Sound Studio DSP"
                  title="Sound Studio & EQ"
                  style={{
                    backgroundColor: isAnyDspCustomized
                      ? palette.glacierSoftBg
                      : isDark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(9, 9, 11, 0.07)',
                    color: isAnyDspCustomized
                      ? palette.glacier
                      : palette.primaryText,
                  }}
                  className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors kafal-press"
                >
                  <Sliders className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsLyricsOpen(true)}
                aria-label="Expand lyrics"
                title="Expand lyrics"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.08)'
                    : 'rgba(9, 9, 11, 0.07)',
                  color: palette.primaryText,
                }}
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors kafal-press"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quiet utility row when user wants to switch version or open album */}
          <div className="flex items-center justify-center gap-3 text-[11.5px] font-medium px-2 shrink-0">
            <button
              type="button"
              onClick={() => onGoToAlbum(track)}
              style={{ color: palette.secondaryText }}
              className="hover:underline cursor-pointer truncate max-w-[55%]"
            >
              {displayAlbumLabel}
            </button>
            {onOpenVersionPicker && (
              <>
                <span aria-hidden="true" style={{ color: palette.mutedText }}>
                  ·
                </span>
                <button
                  type="button"
                  onClick={() => onOpenVersionPicker(track)}
                  style={{ color: palette.secondaryText }}
                  className="hover:text-[#FF3B5C] cursor-pointer whitespace-nowrap"
                >
                  Pick version
                </button>
              </>
            )}
          </div>

          {/* =============================================================== */}
          {/* 4B. BOTTOM DOCKED TWO-TAB STRICT QUEUE SHEET                    */}
          {/*     Tabs: Up Next (Strict Queue) | Artist + [Language] Only     */}
          {/* =============================================================== */}
          <section
            aria-label="Playback queue and artist details"
            style={{
              backgroundColor: palette.sheetBg,
              borderColor: palette.sheetBorder,
              paddingBottom:
                'max(2.25rem, calc(env(safe-area-inset-bottom, 0px) + 1.75rem))',
            }}
            className="flex-1 rounded-[28px] border px-4 sm:px-5 pt-3.5 flex flex-col gap-4"
          >
            {/* Subtle Sheet Pull Indicator */}
            <div className="flex justify-center -mt-0.5" aria-hidden="true">
              <span className="w-9 h-1 rounded-full bg-[var(--text-muted)]/25" />
            </div>
            {/* Top Sheet Header: Segmented Floating Capsule Tabs + Active Language */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                role="tablist"
                aria-label="Now Playing sheet tabs"
                style={{
                  backgroundColor: palette.tabTrackBg,
                  borderColor: palette.sheetBorder,
                }}
                className="inline-flex items-center gap-1 p-1 rounded-full border"
              >
                <button
                  id="now-playing-tab-queue"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'queue'}
                  aria-controls="now-playing-panel-queue"
                  onClick={() => setActiveTab('queue')}
                  style={
                    activeTab === 'queue'
                      ? {
                          backgroundColor: palette.glacier,
                          color: palette.glacierOnSolid,
                          boxShadow: 'var(--pill-shadow)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: palette.secondaryText,
                        }
                  }
                  className="min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer kafal-press"
                >
                  Up Next
                </button>

                <button
                  id="now-playing-tab-biography"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'biography'}
                  aria-controls="now-playing-panel-biography"
                  onClick={() => setActiveTab('biography')}
                  style={
                    activeTab === 'biography'
                      ? {
                          backgroundColor: palette.glacier,
                          color: palette.glacierOnSolid,
                          boxShadow: 'var(--pill-shadow)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: palette.secondaryText,
                        }
                  }
                  className="min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer kafal-press"
                >
                  Artist
                </button>
              </div>

              <span
                style={{ color: palette.glacier }}
                className="text-xs font-bold whitespace-nowrap shrink-0"
              >
                {activeLanguageLabel}
              </span>
            </div>

            {/* TAB 1: UP NEXT (STRICT QUEUE) */}
            {activeTab === 'queue' && (
              <div
                key="queue"
                role="tabpanel"
                id="now-playing-panel-queue"
                aria-labelledby="now-playing-tab-queue"
                className="flex flex-col gap-3 animate-fade-in-up"
              >
                {/* Quick Track Actions: Play Next, Add to Queue, Start Artist Radio */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayNext(track)}
                    style={{
                      backgroundColor: palette.controlBg,
                      borderColor: palette.controlBorder,
                      color: palette.primaryText,
                    }}
                    className="min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <ListPlus className="w-3.5 h-3.5 shrink-0" style={{ color: palette.glacier }} />
                    <span className="truncate">Play Next</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToQueue(track)}
                    style={{
                      backgroundColor: palette.controlBg,
                      borderColor: palette.controlBorder,
                      color: palette.primaryText,
                    }}
                    className="min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <ListEnd className="w-3.5 h-3.5 shrink-0" style={{ color: palette.glacier }} />
                    <span className="truncate">Add Queue</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartArtistRadio
                        ? onStartArtistRadio(track)
                        : onGeneratePahadiMix(true)
                    }
                    style={{
                      backgroundColor: palette.copperSoftBg,
                      borderColor: palette.copper,
                      color: palette.copper,
                    }}
                    className="min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <Radio className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Artist Radio</span>
                  </button>
                </div>

                {/* More like {song} — horizontal carousel right inside Media Player */}
                {moreLikeTracks.length > 0 && onPlaySimilarTrack && (
                  <div className="pt-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className="text-xs font-bold tracking-tight truncate"
                        style={{ color: palette.primaryText }}
                      >
                        More like {track.title}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onStartArtistRadio
                            ? onStartArtistRadio(track)
                            : onGeneratePahadiMix(true)
                        }
                        className="text-[11px] font-semibold hover:underline whitespace-nowrap cursor-pointer"
                        style={{ color: palette.copper }}
                      >
                        Song radio
                      </button>
                    </div>
                    <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x pb-1">
                      {moreLikeTracks.slice(0, 8).map((sim) => (
                        <button
                          key={`dossier-sim-${sim.id}`}
                          type="button"
                          onClick={() =>
                            onPlaySimilarTrack(sim, [track, ...moreLikeTracks])
                          }
                          className="w-[82px] shrink-0 snap-start text-left cursor-pointer group"
                        >
                          <div className="aspect-square w-full rounded-xl overflow-hidden bg-black/15">
                            <SafeCoverImage
                              key={sim.id}
                              trackId={sim.id}
                              videoId={sim.youtubeId}
                              src={sim.thumbnailUrl}
                              title={sim.title}
                              artist={sim.artist}
                              alt={sim.title}
                              loading="lazy"
                              variant="tile"
                              className="w-full h-full"
                              imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </div>
                          <p
                            className="text-[11px] font-semibold truncate mt-1 leading-tight"
                            style={{ color: palette.primaryText }}
                          >
                            {sim.title}
                          </p>
                          <p
                            className="text-[10px] truncate leading-tight"
                            style={{ color: palette.secondaryText }}
                          >
                            {sim.artist}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Smart Shuffle Toggle Bar (weaves 1 fresh similarArtist/mood pick after every 3 tracks) */}
                {onToggleSmartShuffle && (
                  <button
                    type="button"
                    onClick={onToggleSmartShuffle}
                    aria-pressed={isSmartShuffle}
                    style={
                      isSmartShuffle
                        ? {
                            backgroundColor: palette.glacierSoftBg,
                            borderColor: palette.glacier,
                            color: palette.glacier,
                          }
                        : {
                            backgroundColor: palette.controlBg,
                            borderColor: palette.controlBorder,
                            color: palette.primaryText,
                          }
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer kafal-press"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles
                        className="w-4 h-4 shrink-0"
                        style={{
                          color: isSmartShuffle
                            ? palette.glacier
                            : palette.secondaryText,
                        }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight truncate">
                          Smart Shuffle
                        </p>
                        <p
                          style={{ color: palette.secondaryText }}
                          className="text-[10.5px] leading-tight truncate"
                        >
                          {isSmartShuffle
                            ? 'Weaving 1 fresh discovery after every 3 queued tracks'
                            : 'Weave similar-artist discoveries into Up Next'}
                        </p>
                      </div>
                    </div>
                    <span
                      style={
                        isSmartShuffle
                          ? {
                              backgroundColor: palette.glacier,
                              color: palette.glacierOnSolid,
                            }
                          : {
                              backgroundColor: palette.tabTrackBg,
                              color: palette.secondaryText,
                            }
                      }
                      className="px-2.5 py-1 rounded-full text-[10.5px] font-extrabold uppercase tracking-wider shrink-0"
                    >
                      {isSmartShuffle ? 'On' : 'Off'}
                    </span>
                  </button>
                )}

                {/* Currently Playing Track Card (Violet Tint + Circular Badge + Playing Status) */}
                <button
                  type="button"
                  onClick={onPlayPause}
                  style={{
                    backgroundColor: palette.glacierSoftBg,
                    borderColor: palette.glacierSoftBorder,
                  }}
                  className="w-full min-h-[64px] rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer kafal-press"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <SafeCoverImage
                      key={track.id}
                      trackId={track.id}
                      videoId={track.youtubeId}
                      src={track.thumbnailUrl}
                      title={displayTrackTitle}
                      artist={parsedEntities.primaryArtist}
                      alt={displayTrackTitle}
                      variant="tile"
                      isActive={true}
                      isPlaying={isPlaying}
                      showEqualizer={false}
                      className="w-11 h-11 rounded-full shrink-0 border border-white/25"
                      imgClassName="w-full h-full object-cover object-center"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p
                        style={{ color: palette.primaryText }}
                        className="font-display text-[13.5px] font-bold leading-snug truncate"
                      >
                        {displayTrackTitle}
                      </p>
                      <p
                        style={{ color: palette.secondaryText }}
                        className="text-xs leading-snug truncate"
                      >
                        {displayArtistSubtitle}
                      </p>
                    </div>
                  </div>

                  <span
                    style={{ color: palette.glacier }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {isPlaying && (
                      <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
                        <span
                          className="w-[2.5px] h-full rounded-full animate-eq-1"
                          style={{ backgroundColor: palette.glacier }}
                        />
                        <span
                          className="w-[2.5px] h-full rounded-full animate-eq-2"
                          style={{ backgroundColor: palette.glacier }}
                        />
                        <span
                          className="w-[2.5px] h-full rounded-full animate-eq-3"
                          style={{ backgroundColor: palette.glacier }}
                        />
                      </span>
                    )}
                    <span>{isPlaying ? 'Playing' : 'Paused'}</span>
                  </span>
                </button>

                {/* Upcoming Tracks in activeQueue */}
                {displayedUpNextEntries.length === 0 ? (
                  <div
                    style={{
                      backgroundColor: palette.cardBg,
                      borderColor: palette.sheetBorder,
                    }}
                    className="rounded-2xl border p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p
                        style={{ color: palette.primaryText }}
                        className="text-xs font-bold"
                      >
                        Single track in {activeLanguageLabel}
                      </p>
                      <p
                        style={{ color: palette.secondaryText }}
                        className="text-[11px]"
                      >
                        Generate a strict {trackLangLabel} mix or pick more songs from Explore.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onGeneratePahadiMix(true)}
                      style={{
                        backgroundColor: palette.glacier,
                        color: palette.glacierOnSolid,
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Play Mix</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {(displayedUpNextEntries.length > 0 || onSaveQueueAsPlaylist) && (
                      <div className="flex flex-col gap-2 px-1 pb-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          {displayedUpNextEntries.length > 1 && onReorderQueue ? (
                            <p
                              style={{ color: palette.mutedText }}
                              className="text-[11px] font-medium flex items-center gap-1.5"
                            >
                              <GripVertical className="w-3 h-3" />
                              <span>Drag or use arrows to reorder</span>
                            </p>
                          ) : (
                            <span />
                          )}
                          {onSaveQueueAsPlaylist && activeQueue.length > 0 && !isSavingQueue && (
                            <button
                              type="button"
                              onClick={() => {
                                const d = new Date().toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                });
                                setSaveQueueName(`Queue Mix · ${d}`);
                                setIsSavingQueue(true);
                                setQueueSavedNotice(false);
                              }}
                              className="min-h-[32px] px-3 rounded-full kafal-elevated border border-[var(--border-hairline)] hover:border-[#FF3B5C]/50 text-[11px] font-bold kafal-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              {queueSavedNotice ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#FF3B5C]" />
                                  <span>Saved</span>
                                </>
                              ) : (
                                <>
                                  <ListPlus className="w-3.5 h-3.5 text-[#FF3B5C]" />
                                  <span>Save Queue</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        {isSavingQueue && onSaveQueueAsPlaylist && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const clean = saveQueueName.trim();
                              if (!clean) return;
                              onSaveQueueAsPlaylist(
                                clean,
                                activeQueue.map((qt) => qt.id)
                              );
                              setIsSavingQueue(false);
                              setQueueSavedNotice(true);
                              window.setTimeout(() => setQueueSavedNotice(false), 2200);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={saveQueueName}
                              onChange={(e) => setSaveQueueName(e.target.value)}
                              placeholder="Playlist name..."
                              maxLength={60}
                              autoFocus
                              className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]/50"
                            />
                            <button
                              type="submit"
                              disabled={!saveQueueName.trim()}
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-xs font-bold disabled:opacity-45 cursor-pointer shrink-0"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setIsSavingQueue(false)}
                              aria-label="Cancel save queue"
                              className="w-9 h-9 rounded-xl kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                    {displayedUpNextEntries.map(({ track: qt, queueIndex }, listPos) => {
                      const qtParsed = parseTrackEntities(qt);
                      const qtDuration = formatTime(qt.durationSeconds || 210);
                      const isSmartPick =
                        isSmartShuffle && smartShuffleTrackIds.includes(qt.id);
                      const isDraggingRow = draggingQueuePos === listPos;
                      const isDropTarget =
                        dragOverQueuePos === listPos &&
                        draggingQueuePos !== null &&
                        draggingQueuePos !== listPos;
                      const canMoveUp = Boolean(onReorderQueue) && listPos > 0;
                      const canMoveDown =
                        Boolean(onReorderQueue) &&
                        listPos < displayedUpNextEntries.length - 1;

                      return (
                        <div
                          key={`${qt.id}-${queueIndex}`}
                          ref={(el) => {
                            queueRowRefs.current[listPos] = el;
                          }}
                          style={{
                            borderColor: isDropTarget
                              ? '#FF3B5C'
                              : isSmartPick
                                ? palette.glacierSoftBorder
                                : palette.sheetBorder,
                            backgroundColor: isDraggingRow
                              ? isDark
                                ? 'rgba(255, 59, 92, 0.14)'
                                : 'rgba(225, 29, 72, 0.08)'
                              : isSmartPick
                                ? palette.glacierSoftBg
                                : undefined,
                          }}
                          className={`w-full min-h-[58px] rounded-2xl px-2 sm:px-2.5 py-2 flex items-center justify-between gap-2 transition-all ${
                            isDraggingRow
                              ? 'scale-[1.015] shadow-lg ring-1 ring-[#FF3B5C]/50 z-10'
                              : isDropTarget
                                ? 'border-2 border-dashed'
                                : isSmartPick
                                  ? 'border'
                                  : 'hover:bg-[var(--bg-elevated)]/60'
                          }`}
                        >
                          {/* Pointer Drag Handle */}
                          {onReorderQueue && displayedUpNextEntries.length > 1 && (
                            <button
                              type="button"
                              aria-label={`Drag to reorder ${qtParsed.cleanTitle}`}
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                e.currentTarget.setPointerCapture(e.pointerId);
                                setDraggingQueuePos(listPos);
                                setDragOverQueuePos(listPos);
                              }}
                              onPointerMove={(e) => {
                                if (draggingQueuePos === null) return;
                                const y = e.clientY;
                                let targetPos = draggingQueuePos;
                                for (let i = 0; i < displayedUpNextEntries.length; i += 1) {
                                  const rowEl = queueRowRefs.current[i];
                                  if (!rowEl) continue;
                                  const rect = rowEl.getBoundingClientRect();
                                  if (y >= rect.top && y <= rect.bottom) {
                                    targetPos = i;
                                    break;
                                  }
                                }
                                if (targetPos !== dragOverQueuePos) {
                                  setDragOverQueuePos(targetPos);
                                }
                              }}
                              onPointerUp={(e) => {
                                if (
                                  draggingQueuePos !== null &&
                                  dragOverQueuePos !== null &&
                                  draggingQueuePos !== dragOverQueuePos
                                ) {
                                  const fromQ =
                                    displayedUpNextEntries[draggingQueuePos]?.queueIndex;
                                  const toQ =
                                    displayedUpNextEntries[dragOverQueuePos]?.queueIndex;
                                  if (fromQ !== undefined && toQ !== undefined) {
                                    onReorderQueue(fromQ, toQ);
                                  }
                                }
                                try {
                                  e.currentTarget.releasePointerCapture(e.pointerId);
                                } catch {
                                  // ignore
                                }
                                setDraggingQueuePos(null);
                                setDragOverQueuePos(null);
                              }}
                              onPointerCancel={() => {
                                setDraggingQueuePos(null);
                                setDragOverQueuePos(null);
                              }}
                              className="w-8 h-10 rounded-xl flex items-center justify-center kafal-text-muted hover:text-[#FF3B5C] touch-none cursor-grab active:cursor-grabbing shrink-0"
                            >
                              <GripVertical className="w-4 h-4" />
                            </button>
                          )}

                          {/* Main Track Select Button */}
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectQueueIndex) {
                                onSelectQueueIndex(queueIndex);
                              } else {
                                onSelectTrack(qt);
                              }
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <SafeCoverImage
                              key={qt.id}
                              trackId={qt.id}
                              videoId={qt.youtubeId}
                              src={qt.thumbnailUrl}
                              title={qtParsed.cleanTitle}
                              artist={qtParsed.primaryArtist}
                              alt={qtParsed.cleanTitle}
                              variant="tile"
                              className="w-10 h-10 rounded-xl shrink-0 border border-[var(--border-hairline)]"
                              imgClassName="w-full h-full object-cover object-center"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p
                                  style={{ color: palette.primaryText }}
                                  className="font-display text-[13px] font-bold leading-snug truncate"
                                >
                                  {qtParsed.cleanTitle}
                                </p>
                                {isSmartPick && (
                                  <span
                                    style={{ color: palette.glacier }}
                                    className="inline-flex items-center gap-0.5 text-[10px] font-extrabold uppercase tracking-wider shrink-0"
                                  >
                                    <Sparkles className="w-2.5 h-2.5" />
                                    <span>Smart</span>
                                  </span>
                                )}
                              </div>
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-xs leading-snug truncate"
                              >
                                {qtParsed.displayArtistLine}
                              </p>
                            </div>
                          </button>

                          {/* Duration + Accessible Up/Down Reorder Buttons */}
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              style={{ color: palette.secondaryText }}
                              className="text-[11px] font-semibold kafal-tabular pr-0.5 hidden min-[390px]:inline"
                            >
                              {qtDuration}
                            </span>
                            {onReorderQueue && displayedUpNextEntries.length > 1 && (
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  disabled={!canMoveUp}
                                  aria-label={`Move ${qtParsed.cleanTitle} up`}
                                  onClick={() => {
                                    const prevQ =
                                      displayedUpNextEntries[listPos - 1]?.queueIndex;
                                    if (prevQ !== undefined) {
                                      onReorderQueue(queueIndex, prevQ);
                                    }
                                  }}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center kafal-text-muted hover:text-[#FF3B5C] hover:bg-[var(--bg-elevated)] disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={!canMoveDown}
                                  aria-label={`Move ${qtParsed.cleanTitle} down`}
                                  onClick={() => {
                                    const nextQ =
                                      displayedUpNextEntries[listPos + 1]?.queueIndex;
                                    if (nextQ !== undefined) {
                                      onReorderQueue(queueIndex, nextQ);
                                    }
                                  }}
                                  className="w-7 h-7 rounded-lg flex items-center justify-center kafal-text-muted hover:text-[#FF3B5C] hover:bg-[var(--bg-elevated)] disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ARTIST BIOGRAPHY, CREDITS & CATALOG */}
            {activeTab === 'biography' &&
              (() => {
                const genuineStats: Array<{ label: string; value: string }> = [];
                if (primaryExtendedMeta?.monthlyListeners) {
                  genuineStats.push({
                    label: 'Monthly Listeners',
                    value: primaryExtendedMeta.monthlyListeners,
                  });
                }
                if (artistCatalogTracks.length > 0) {
                  genuineStats.push({
                    label: 'In Catalog',
                    value: `${artistCatalogTracks.length} ${
                      artistCatalogTracks.length === 1 ? 'Track' : 'Tracks'
                    }`,
                  });
                }
                if (distinctPrimaryStyle) {
                  genuineStats.push({
                    label: 'Primary Style',
                    value: distinctPrimaryStyle,
                  });
                } else if (!isUnmappedLanguage) {
                  genuineStats.push({
                    label: 'Language',
                    value: trackLangLabel,
                  });
                }

                const originLocation =
                  cleanGenuineText(primaryExtendedMeta?.originDistrict) ||
                  cleanGenuineText(verifiedPrimaryArtist?.origin);
                const genuineBio =
                  verifiedPrimaryArtist &&
                  !isBoilerplateText(primaryArtistProfile.bio)
                    ? primaryArtistProfile.bio
                    : '';

                return (
                  <div
                    key="biography"
                    role="tabpanel"
                    id="now-playing-panel-biography"
                    aria-labelledby="now-playing-tab-biography"
                    className="flex flex-col gap-3.5 sm:gap-4 animate-fade-in-up"
                  >
                    <div
                      style={{
                        backgroundColor: palette.cardBg,
                        borderColor: palette.sheetBorder,
                      }}
                      className="p-4 sm:p-5 rounded-2xl border flex flex-col gap-3.5"
                    >
                      <div className="flex items-start justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <VerifiedArtistAvatar
                            verifiedArtist={verifiedPrimaryArtist}
                            displayName={primaryArtistProfile.name}
                            extendedCoverUrl={primaryExtendedMeta?.coverImageUrl}
                            fallbackCoverUrl={
                              track.thumbnailUrl ||
                              artistCatalogTracks.find((t) => t.thumbnailUrl)?.thumbnailUrl
                            }
                            fallbackVideoId={
                              track.youtubeId ||
                              artistCatalogTracks.find((t) => t.youtubeId)?.youtubeId
                            }
                            sizeClass="w-14 h-14"
                            textClass="text-base"
                          />
                          <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                            <p
                              style={{ color: palette.glacier }}
                              className="text-[11px] font-bold uppercase tracking-[0.09em]"
                            >
                              {!isUnmappedLanguage ? `${trackLangLabel} · Artist` : 'Artist'}
                            </p>
                            <h4
                              style={{ color: palette.primaryText }}
                              className="font-display text-base font-extrabold leading-snug break-words"
                            >
                              {primaryArtistProfile.name}
                            </h4>
                            {primaryArtistProfile.roleTitle && (
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-xs font-medium leading-snug break-words"
                              >
                                {primaryArtistProfile.roleTitle}
                              </p>
                            )}
                          </div>
                        </div>

                        {onSelectArtist && primaryArtistInCatalog && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectArtist(primaryArtistProfile.id);
                              onCloseFullScreen();
                            }}
                            style={{
                              backgroundColor: palette.glacierSoftBg,
                              borderColor: palette.glacierSoftBorder,
                              color: palette.glacier,
                            }}
                            className="min-h-[40px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer kafal-press"
                          >
                            Full Profile
                          </button>
                        )}
                      </div>

                      {genuineStats.length > 0 && (
                        <div
                          className={`grid gap-2.5 ${
                            genuineStats.length === 1
                              ? 'grid-cols-1'
                              : genuineStats.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-[repeat(auto-fit,minmax(108px,1fr))]'
                          }`}
                        >
                          {genuineStats.map((stat) => (
                            <div
                              key={stat.label}
                              style={{ backgroundColor: palette.elevatedBg }}
                              className="p-3 rounded-xl text-center flex flex-col justify-center gap-1"
                            >
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-[10.5px] font-semibold uppercase tracking-[0.08em]"
                              >
                                {stat.label}
                              </p>
                              <p
                                style={{ color: palette.primaryText }}
                                className="text-xs font-bold kafal-tabular leading-snug break-words"
                              >
                                {stat.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {genuineBio && (
                        <p
                          style={{ color: palette.primaryText }}
                          className="text-xs sm:text-[13px] leading-relaxed break-words"
                        >
                          {genuineBio}
                        </p>
                      )}

                      <div
                        style={{ borderColor: palette.sheetBorder }}
                        className="pt-3 border-t flex items-center justify-between gap-3 flex-wrap text-xs"
                      >
                        {originLocation ? (
                          <span
                            style={{ color: palette.secondaryText }}
                            className="inline-flex items-center gap-1.5"
                          >
                            <MapPin
                              style={{ color: palette.glacier }}
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span className="break-words">{originLocation}</span>
                          </span>
                        ) : (track.album || track.albumTitle || parsedEntities.labelOrChannel) ? (
                          <button
                            type="button"
                            onClick={() => onGoToAlbum(track)}
                            style={{ color: palette.secondaryText }}
                            className="break-words text-left hover:underline cursor-pointer"
                          >
                            Released via{' '}
                            <span
                              style={{ color: palette.primaryText }}
                              className="font-semibold"
                            >
                              {displayAlbumLabel}
                            </span>
                          </button>
                        ) : (
                          <span />
                        )}

                        <a
                          href={channelLink.url}
                          target="_blank"
                          rel="noopener"
                          style={{ color: palette.glacier }}
                          className="inline-flex items-center gap-1 font-semibold hover:underline shrink-0"
                        >
                          <span>Original Channel</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </div>
                    </div>

                    {featuredCollaborators.length > 0 && (
                      <div
                        style={{
                          backgroundColor: palette.cardBg,
                          borderColor: palette.sheetBorder,
                        }}
                        className="p-4 sm:p-5 rounded-2xl border flex flex-col gap-3"
                      >
                        <h4
                          style={{ color: palette.glacier }}
                          className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                        >
                          Featured Artists
                        </h4>
                        <div className="flex flex-col gap-2.5">
                          {featuredCollaborators.map((coArtist) => (
                            <div
                              key={coArtist.name}
                              style={{ backgroundColor: palette.elevatedBg }}
                              className="p-3 rounded-xl flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <VerifiedArtistAvatar
                                  verifiedArtist={coArtist.verifiedArtist}
                                  displayName={coArtist.name}
                                  extendedCoverUrl={coArtist.extendedCoverUrl}
                                  fallbackCoverUrl={track.thumbnailUrl}
                                  fallbackVideoId={track.youtubeId}
                                  sizeClass="w-10 h-10"
                                  textClass="text-xs"
                                />
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p
                                    style={{ color: palette.primaryText }}
                                    className="text-xs sm:text-[13px] font-bold break-words leading-snug"
                                  >
                                    {coArtist.name}
                                  </p>
                                  <p
                                    style={{ color: palette.secondaryText }}
                                    className="text-[11px] font-medium break-words leading-snug"
                                  >
                                    {coArtist.role}
                                  </p>
                                </div>
                              </div>
                              {onSelectArtist && coArtist.verifiedArtist && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelectArtist(coArtist.verifiedArtist!.id);
                                    onCloseFullScreen();
                                  }}
                                  style={{
                                    backgroundColor: palette.sheetBg,
                                    borderColor: palette.sheetBorder,
                                    color: palette.primaryText,
                                  }}
                                  className="min-h-[36px] px-3 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 kafal-press"
                                >
                                  View
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {cleanCredits.length > 0 && (
                      <div
                        style={{
                          backgroundColor: palette.cardBg,
                          borderColor: palette.sheetBorder,
                        }}
                        className="p-4 sm:p-5 rounded-2xl border flex flex-col gap-3"
                      >
                        <h4
                          style={{ color: palette.glacier }}
                          className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                        >
                          Track Credits
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {cleanCredits.map((credit) => (
                            <div
                              key={credit.label}
                              style={{ backgroundColor: palette.elevatedBg }}
                              className="p-3.5 rounded-xl flex flex-col gap-1 min-w-0"
                            >
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-[10.5px] font-semibold uppercase tracking-[0.08em]"
                              >
                                {credit.label}
                              </p>
                              <p
                                style={{ color: palette.primaryText }}
                                className="text-xs sm:text-[13px] font-semibold break-words leading-snug"
                              >
                                {credit.value}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div
                      style={{
                        backgroundColor: palette.cardBg,
                        borderColor: palette.sheetBorder,
                      }}
                      className="p-4 sm:p-5 rounded-2xl border flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span
                          style={{ color: palette.primaryText }}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em]"
                        >
                          <User
                            style={{ color: palette.glacier }}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span className="kafal-tabular break-words">
                            Songs by {primaryArtistProfile.name} (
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
                            style={{ color: palette.glacier }}
                            className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
                          >
                            See All
                          </button>
                        )}
                      </div>

                      {artistCatalogTracks.length > 0 ? (
                        <div className="space-y-2">
                          {artistCatalogTracks.slice(0, 8).map((at) => {
                            const isCurrent = at.id === track.id;
                            const isPlayingThis = isCurrent && isPlaying;
                            const atParsed = parseTrackEntities(at);
                            return (
                              <button
                                key={at.id}
                                type="button"
                                onClick={() => {
                                  if (isCurrent) {
                                    onPlayPause();
                                  } else {
                                    onSelectTrack(at);
                                  }
                                }}
                                style={
                                  isCurrent
                                    ? {
                                        backgroundColor: palette.glacierSoftBg,
                                        borderColor: palette.glacierSoftBorder,
                                      }
                                    : {
                                        backgroundColor: palette.elevatedBg,
                                        borderColor: 'transparent',
                                      }
                                }
                                className="w-full min-h-[56px] flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left transition-colors cursor-pointer kafal-press"
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <SafeCoverImage
                                    key={at.id}
                                    trackId={at.id}
                                    videoId={at.youtubeId}
                                    src={at.thumbnailUrl}
                                    title={atParsed.cleanTitle}
                                    artist={atParsed.primaryArtist}
                                    alt={atParsed.cleanTitle}
                                    variant="tile"
                                    isActive={isCurrent}
                                    isPlaying={isPlayingThis}
                                    showEqualizer={false}
                                    className="w-10 h-10 rounded-full shrink-0"
                                    imgClassName="w-full h-full object-cover object-center"
                                  />
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p
                                      style={{ color: palette.primaryText }}
                                      className="font-display text-xs sm:text-[13px] font-bold leading-snug truncate"
                                    >
                                      {atParsed.cleanTitle}
                                    </p>
                                    <p
                                      style={{ color: palette.secondaryText }}
                                      className="text-[11px] leading-snug truncate"
                                    >
                                      {atParsed.displayArtistLine}
                                    </p>
                                  </div>
                                </div>

                                <span
                                  style={
                                    isCurrent
                                      ? { color: palette.glacier }
                                      : { color: palette.secondaryText }
                                  }
                                  className="text-xs font-bold kafal-tabular shrink-0 flex items-center gap-1.5"
                                >
                                  {isCurrent ? (
                                    isPlayingThis ? (
                                      <>
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Playing</span>
                                      </>
                                    ) : (
                                      <span>Paused</span>
                                    )
                                  ) : (
                                    formatTime(at.durationSeconds || 210)
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div
                          style={{ backgroundColor: palette.elevatedBg }}
                          className="p-3 rounded-xl flex items-center justify-between gap-3"
                        >
                          <p
                            style={{ color: palette.secondaryText }}
                            className="text-xs leading-snug break-words"
                          >
                            Discover more tracks by {primaryArtistProfile.name}.
                          </p>
                          <a
                            href={channelLink.url}
                            target="_blank"
                            rel="noopener"
                            style={{
                              backgroundColor: palette.glacier,
                              color: palette.glacierOnSolid,
                            }}
                            className="min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center shrink-0"
                          >
                            Explore
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
          </section>
        </div>
      </motion.aside>
      )}

      {/* Track Options & Queue Overflow Sheet */}
      {/* Multilingual Lyrics, Phonetics & Notes Slide-Up Sheet */}
      <AnimatePresence>
        {isLyricsOpen && track && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="kafal-lyrics-sheet-title"
            className="fixed inset-0 z-[68] flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setIsLyricsOpen(false)}
              className="absolute inset-0 bg-black/55 backdrop-blur-xs"
            />

            <motion.div
              initial={{ opacity: 0, y: 36 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 36 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full sm:max-w-lg rounded-t-[30px] sm:rounded-[28px] bg-[var(--bg-card)] border border-[var(--border-hairline)] flex flex-col max-h-[85dvh] overflow-hidden"
              style={{
                boxShadow: 'var(--capsule-shadow)',
                paddingBottom:
                  'max(1.125rem, calc(env(safe-area-inset-bottom, 0px) + 0.875rem))',
              }}
            >
              {/* Mobile Grab Handle */}
              <div
                className="flex justify-center pt-2.5 pb-1 sm:hidden shrink-0"
                aria-hidden="true"
              >
                <span className="w-10 h-1 rounded-full bg-[var(--text-muted)]/35" />
              </div>

              {/* Drawer Header */}
              <div className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2
                      id="kafal-lyrics-sheet-title"
                      className="font-display text-base sm:text-lg font-extrabold kafal-text-primary leading-tight truncate"
                    >
                      Lyrics &amp; Phonetics
                    </h2>
                    {(lyricsPayload?.source === 'lrclib-synced' ||
                      lyricsPayload?.source === 'lrclib-plain') && (
                      <span className="text-[11px] font-bold kafal-accent-text">
                        · {lyricsPayload.syncedLines.length > 0 ? 'Synced LRCLIB' : 'LRCLIB'}
                      </span>
                    )}
                    {lyricsPayload?.hasCustomNotes && (
                      <span className="text-[11px] font-bold text-[var(--accent-secondary)]">
                        · Saved Notes
                      </span>
                    )}
                  </div>
                  <p className="text-xs kafal-text-secondary truncate mt-0.5">
                    {displayTrackTitle} · {displayArtistSubtitle}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nonce = ++lyricsRequestNonceRef.current;
                      setIsLyricsLoading(true);
                      void fetchTrackLyrics(track, { forceRefresh: true })
                        .then((payload) => {
                          if (nonce !== lyricsRequestNonceRef.current) return;
                          setLyricsPayload(payload);
                          setLyricsViewMode(
                            payload.syncedLines.length > 0 ? 'synced' : 'static'
                          );
                        })
                        .finally(() => {
                          if (nonce === lyricsRequestNonceRef.current) {
                            setIsLyricsLoading(false);
                          }
                        });
                    }}
                    aria-label="Refresh lyrics"
                    title="Refresh lyrics"
                    className="w-11 h-11 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer kafal-press kafal-text-secondary hover:kafal-text-primary"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isLyricsLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsLyricsOpen(false)}
                    aria-label="Close Lyrics Sheet"
                    className="w-11 h-11 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer kafal-press kafal-text-primary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Layer Toggles & Mode Controls */}
              <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-hairline)] space-y-2.5 bg-[var(--bg-elevated)]/45 shrink-0">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showOriginalScript}
                    onClick={() => {
                      if (showOriginalScript && !showPhonetics && !showCustomNotes) {
                        return;
                      }
                      setShowOriginalScript((prev) => !prev);
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer kafal-press whitespace-nowrap shrink-0 ${
                      showOriginalScript
                        ? 'bg-[var(--accent-primary)] text-white  border-transparent shadow-xs'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] kafal-text-secondary'
                    }`}
                  >
                    Original Script
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showPhonetics}
                    onClick={() => {
                      if (showPhonetics && !showOriginalScript && !showCustomNotes) {
                        return;
                      }
                      setShowPhonetics((prev) => !prev);
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer kafal-press whitespace-nowrap shrink-0 ${
                      showPhonetics
                        ? 'bg-[var(--accent-primary)] text-white  border-transparent shadow-xs'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] kafal-text-secondary'
                    }`}
                  >
                    Roman Phonetics
                  </button>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={showCustomNotes}
                    onClick={() => {
                      if (showCustomNotes && !showOriginalScript && !showPhonetics) {
                        return;
                      }
                      setShowCustomNotes((prev) => !prev);
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer kafal-press whitespace-nowrap shrink-0 ${
                      showCustomNotes
                        ? 'bg-[var(--accent-primary)] text-white  border-transparent shadow-xs'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] kafal-text-secondary'
                    }`}
                  >
                    Custom Translation / Notes
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isEditingLyricsNotes) {
                        setDraftPhoneticsText(
                          (lyricsPayload?.romanizedLines || []).join('\n')
                        );
                        setDraftMeaningText(
                          (lyricsPayload?.meaningLines || []).join('\n')
                        );
                      }
                      setIsEditingLyricsNotes((prev) => !prev);
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer kafal-press whitespace-nowrap ${
                      isEditingLyricsNotes
                        ? 'bg-[var(--accent-secondary)] text-white  border-transparent'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] kafal-text-primary hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <Pencil className="w-3 h-3 shrink-0" />
                    <span>{isEditingLyricsNotes ? 'Close Editor' : 'Edit Notes'}</span>
                  </button>

                  {/* Sing-Along Lyrics Text Size Toggle */}
                  <div
                    role="group"
                    aria-label="Lyrics text size"
                    className="inline-flex items-center rounded-full p-0.5 bg-[var(--bg-card)] border border-[var(--border-hairline)]"
                  >
                    {(
                      [
                        { id: 'sm', label: 'A-' },
                        { id: 'md', label: 'A' },
                        { id: 'lg', label: 'A+' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={lyricsTextSize === opt.id}
                        onClick={() => handleSelectLyricsTextSize(opt.id)}
                        className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          lyricsTextSize === opt.id
                            ? 'bg-[#FF3B5C] text-white'
                            : 'kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {lyricsPayload && lyricsPayload.syncedLines.length > 0 && (
                    <div className="inline-flex items-center rounded-full p-0.5 bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                      <button
                        type="button"
                        onClick={() => setLyricsViewMode('synced')}
                        className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          lyricsViewMode === 'synced'
                            ? 'bg-[var(--accent-primary)] text-white '
                            : 'kafal-text-secondary'
                        }`}
                      >
                        Synced
                      </button>
                      <button
                        type="button"
                        onClick={() => setLyricsViewMode('static')}
                        className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          lyricsViewMode === 'static'
                            ? 'bg-[var(--accent-primary)] text-white '
                            : 'kafal-text-secondary'
                        }`}
                      >
                        Static
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Scrollable Sheet Content */}
              <div
                ref={lyricsScrollContainerRef}
                className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-3"
              >
                {/* Inline Edit Notes Form (Saved to localStorage) */}
                {isEditingLyricsNotes && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const saved = saveCustomTrackLyricsNote(track, {
                        romanizedLines: draftPhoneticsText.split(/\r?\n/),
                        meaningLines: draftMeaningText.split(/\r?\n/),
                      });
                      setLyricsPayload(saved);
                      setShowPhonetics(true);
                      setShowCustomNotes(true);
                      setIsEditingLyricsNotes(false);
                      onStreamToast?.('Saved Phonetics & Custom Notes locally');
                    }}
                    className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-4 space-y-3"
                  >
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider kafal-text-secondary">
                        Roman Phonetics (one line per lyric)
                      </label>
                      <textarea
                        rows={3}
                        value={draftPhoneticsText}
                        onChange={(e) => setDraftPhoneticsText(e.target.value)}
                        placeholder="Add or refine Romanized pronunciation lines..."
                        className="w-full rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] px-3 py-2 text-xs kafal-text-primary leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-bold uppercase tracking-wider kafal-text-secondary">
                        Custom Translation / Listening Notes
                      </label>
                      <textarea
                        rows={3}
                        value={draftMeaningText}
                        onChange={(e) => setDraftMeaningText(e.target.value)}
                        placeholder="Add English translation, line-by-line meaning, or personal notes..."
                        className="w-full rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] px-3 py-2 text-xs kafal-text-primary leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setIsEditingLyricsNotes(false)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[var(--accent-primary)] text-white  text-xs font-extrabold cursor-pointer kafal-press shadow-xs"
                      >
                        Save Notes
                      </button>
                    </div>
                  </form>
                )}

                {isLyricsLoading &&
                (!lyricsPayload ||
                  (lyricsPayload.syncedLines.length === 0 &&
                    lyricsPayload.plainLines.length === 0)) ? (
                  <div className="py-10 flex items-center justify-center gap-2.5 text-xs font-medium kafal-text-secondary">
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
                    <span>Looking up synced lyrics for {displayTrackTitle}...</span>
                  </div>
                ) : lyricsPayload &&
                  lyricsViewMode === 'synced' &&
                  lyricsPayload.syncedLines.length > 0 ? (
                  <div className="space-y-1.5">
                    {lyricsPayload.syncedLines.map((line, idx) => {
                      const isActiveLine = idx === activeSyncedLyricIndex;
                      const romanLine = lyricsPayload.romanizedLines?.[idx];
                      const noteLine = lyricsPayload.meaningLines?.[idx];
                      return (
                        <button
                          key={`${line.timeSec}-${idx}`}
                          ref={isActiveLine ? activeLyricLineRef : undefined}
                          type="button"
                          onClick={() => commitSeekPosition(line.timeSec)}
                          className={`w-full text-left px-3.5 py-3 rounded-2xl transition-all cursor-pointer flex items-baseline gap-3 ${
                            isActiveLine
                              ? 'bg-[var(--accent-primary)]/14 border border-[var(--accent-primary)]/35 kafal-text-primary font-bold shadow-xs'
                              : activeSyncedLyricIndex >= 0 &&
                                  idx < activeSyncedLyricIndex
                                ? 'kafal-text-muted font-medium hover:bg-[var(--bg-elevated)]/65'
                                : 'kafal-text-secondary font-medium hover:bg-[var(--bg-elevated)]/65'
                          }`}
                        >
                          <span
                            className={`text-[10.5px] font-mono kafal-tabular shrink-0 ${
                              isActiveLine
                                ? 'text-[var(--accent-primary)] font-bold'
                                : 'kafal-text-muted'
                            }`}
                          >
                            {formatTime(line.timeSec)}
                          </span>
                          <span
                            className={`leading-relaxed block min-w-0 flex-1 space-y-0.5 ${
                              lyricsTextSize === 'lg'
                                ? isActiveLine
                                  ? 'text-xl sm:text-2xl'
                                  : 'text-base sm:text-lg'
                                : lyricsTextSize === 'sm'
                                  ? isActiveLine
                                    ? 'text-[14px]'
                                    : 'text-xs'
                                  : isActiveLine
                                    ? 'text-[16px] sm:text-lg'
                                    : 'text-sm'
                            }`}
                          >
                            {showOriginalScript && <span className="block">{line.text}</span>}
                            {showPhonetics &&
                              romanLine &&
                              (!showOriginalScript || romanLine !== line.text) && (
                                <span className="block text-xs font-medium text-[var(--accent-primary)] leading-snug">
                                  {romanLine}
                                </span>
                              )}
                            {showCustomNotes && noteLine && (
                              <span className="block text-xs font-normal italic kafal-text-secondary leading-snug">
                                {noteLine}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : lyricsPayload && lyricsPayload.plainLines.length > 0 ? (
                  <div className="space-y-3">
                    {lyricsPayload.plainLines.map((line, idx) => {
                      const romanLine =
                        lyricsPayload.romanizedLines?.[idx] ||
                        (lyricsPayload.source === 'bundled' &&
                        track.lyrics?.devanagari?.length
                          ? track.lyrics?.romanized?.[idx]
                          : undefined);
                      const meaningLine =
                        lyricsPayload.meaningLines?.[idx] ||
                        (lyricsPayload.source === 'bundled'
                          ? track.lyrics?.meaning?.[idx]
                          : undefined);

                      return (
                        <div
                          key={`${idx}-${line.slice(0, 12)}`}
                          className="space-y-0.5 px-1"
                        >
                          {showOriginalScript && (
                            <p
                              className={`font-semibold kafal-text-primary leading-relaxed ${
                                lyricsTextSize === 'lg'
                                  ? 'text-lg sm:text-xl'
                                  : lyricsTextSize === 'sm'
                                    ? 'text-xs'
                                    : 'text-sm sm:text-[15px]'
                              }`}
                            >
                              {line}
                            </p>
                          )}
                          {showPhonetics &&
                            romanLine &&
                            (!showOriginalScript || romanLine !== line) && (
                              <p className="text-xs font-medium text-[var(--accent-primary)] leading-snug">
                                {romanLine}
                              </p>
                            )}
                          {showCustomNotes && meaningLine && (
                            <p className="text-xs italic kafal-text-secondary leading-snug">
                              {meaningLine}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : hasLyricsLines ? (
                  <div className="space-y-3">
                    {(track.lyrics?.devanagari?.length
                      ? track.lyrics.devanagari
                      : track.lyrics?.romanized || []
                    ).map((line, idx) => (
                      <div key={`${idx}-${line.slice(0, 12)}`} className="space-y-0.5 px-1">
                        {showOriginalScript && (
                          <p className="text-sm font-semibold kafal-text-primary leading-relaxed">
                            {line}
                          </p>
                        )}
                        {showPhonetics &&
                          track.lyrics?.romanized?.[idx] &&
                          (!showOriginalScript || track.lyrics.devanagari?.length > 0) && (
                            <p className="text-xs font-medium text-[var(--accent-primary)] leading-snug">
                              {track.lyrics.romanized[idx]}
                            </p>
                          )}
                        {showCustomNotes && track.lyrics?.meaning?.[idx] && (
                          <p className="text-xs italic kafal-text-secondary leading-snug">
                            {track.lyrics.meaning[idx]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3 py-2">
                    <p className="text-xs font-semibold kafal-text-secondary leading-relaxed">
                      Synced or static lyrics aren&apos;t indexed for this track yet. You can save your own Roman phonetics and translation notes locally below.
                    </p>
                    {showPhonetics &&
                      lyricsPayload?.romanizedLines &&
                      lyricsPayload.romanizedLines.length > 0 && (
                        <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-1">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                            Saved Roman Phonetics
                          </p>
                          {lyricsPayload.romanizedLines.map((l, i) => (
                            <p
                              key={`custom-ph-${i}`}
                              className="text-xs kafal-text-primary leading-relaxed"
                            >
                              {l}
                            </p>
                          ))}
                        </div>
                      )}
                    {showCustomNotes &&
                      lyricsPayload?.meaningLines &&
                      lyricsPayload.meaningLines.length > 0 && (
                        <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-1">
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                            Saved Translation / Notes
                          </p>
                          {lyricsPayload.meaningLines.map((l, i) => (
                            <p
                              key={`custom-mn-${i}`}
                              className="text-xs italic kafal-text-secondary leading-relaxed"
                            >
                              {l}
                            </p>
                          ))}
                        </div>
                      )}
                    {showCustomNotes && cleanGenuineText(track.culturalNote) && (
                      <p className="text-xs kafal-text-secondary leading-relaxed">
                        {cleanGenuineText(track.culturalNote)}
                      </p>
                    )}
                    {!isEditingLyricsNotes && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraftPhoneticsText(
                            (lyricsPayload?.romanizedLines || []).join('\n')
                          );
                          setDraftMeaningText(
                            (lyricsPayload?.meaningLines || []).join('\n')
                          );
                          setIsEditingLyricsNotes(true);
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-full bg-[var(--accent-primary)] text-white  text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Add Custom Phonetics or Notes</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Extra Saved Custom Notes Footer when notes exceed synced/plain lyric line count */}
                {showCustomNotes &&
                  lyricsPayload?.meaningLines &&
                  lyricsPayload.meaningLines.length > 0 &&
                  lyricsPayload.syncedLines.length === 0 &&
                  lyricsPayload.plainLines.length > 0 &&
                  lyricsPayload.meaningLines.length >
                    lyricsPayload.plainLines.length && (
                    <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-1">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                        Additional Translation / Notes
                      </p>
                      {lyricsPayload.meaningLines
                        .slice(lyricsPayload.plainLines.length)
                        .map((note, i) => (
                          <p
                            key={`extra-note-${i}`}
                            className="text-xs italic kafal-text-secondary leading-relaxed"
                          >
                            {note}
                          </p>
                        ))}
                    </div>
                  )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Player Options Sheet */}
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
        onStartTrackRadio={() =>
          onStartArtistRadio ? onStartArtistRadio(track) : onGeneratePahadiMix(true)
        }
        moreLikeTracks={moreLikeTracks}
        onPlaySimilarTrack={onPlaySimilarTrack}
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
        onOpenEqualizer={onOpenEqualizer}
        onShareTrack={() => onShareTrack(track)}
        backgroundPlayEnabled={backgroundPlayEnabled}
        onToggleBackgroundPlay={onToggleBackgroundPlay}
        dynamicAccentSolid={palette.glacier}
        dynamicAccentOnSolid={palette.glacierOnSolid}
        dynamicAccentText={palette.glacier}
      />
    </>
  );
};
