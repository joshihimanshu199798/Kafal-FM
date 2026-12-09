import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ExternalLink,
  Headphones,
  ListMusic,
  MapPin,
  Music,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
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
import { getDynamicDisplayYear } from '../utils/freshnessEngine';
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

export type DossierTabId = 'queue' | 'biography';
export type RepeatMode = 'off' | 'all' | 'one';

interface Dossier360SheetProps {
  track: Track | null;
  activeQueue: Track[];
  currentIndex: number;
  onSelectQueueIndex?: (index: number) => void;
  allTracks: Track[];
  selectedLanguages?: string[];
  albums: Album[];
  isPlaying: boolean;
  isShuffle: boolean;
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

const WAVEFORM_BAR_COUNT = 40;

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
  fallbackVideoId?: string;
  sizeClass?: string;
  textClass?: string;
}

const VerifiedArtistAvatar: React.FC<VerifiedArtistAvatarProps> = ({
  verifiedArtist,
  displayName,
  extendedCoverUrl,
  fallbackVideoId,
  sizeClass = 'w-14 h-14',
  textClass = 'text-base',
}) => {
  return (
    <ArtistPortraitAvatar
      artist={verifiedArtist}
      name={displayName}
      coverImageUrl={verifiedArtist ? extendedCoverUrl : undefined}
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
  allTracks,
  selectedLanguages,
  isPlaying,
  isShuffle,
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
  const [isOptionsOpen, setIsOptionsOpen] = useState<boolean>(false);
  const [isAudioOutputOpen, setIsAudioOutputOpen] = useState<boolean>(false);
  const [isLyricsOpen, setIsLyricsOpen] = useState<boolean>(false);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [pendingSeekTime, setPendingSeekTime] = useState<number | null>(null);
  const pendingSeekTimerRef = useRef<number | null>(null);

  const progress = usePlaybackProgress();
  const currentTime =
    typeof propCurrentTime === 'number' ? propCurrentTime : progress.currentTime;
  const duration =
    typeof propDuration === 'number' ? propDuration : progress.duration;

  const prefersReducedMotion = useReducedMotion();

  // Interactive vertical drag-to-dismiss state for full-screen sheet
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState<boolean>(false);
  const sheetDragStartYRef = useRef<number | null>(null);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const sheetHeaderRef = useRef<HTMLElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const isScrubbingRef = useRef<boolean>(false);
  const [videoSlotRect, setVideoSlotRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    clipTop?: number;
  } | null>(null);

  // Nanda Devi Glacier & Copper Palette (Alpine Snow Light / Midnight Ridge Dark)
  const palette = useMemo(
    () =>
      isDark
        ? {
            canvasBg: '#0D1318',
            sheetBg: '#131C24',
            sheetBorder: 'rgba(242, 247, 250, 0.09)',
            cardBg: '#19242E',
            elevatedBg: '#1D2833',
            primaryText: '#F2F7FA',
            secondaryText: '#94A3B8',
            mutedText: '#64748B',
            glacier: '#2DD4BF',
            glacierOnSolid: '#0D1318',
            glacierSoftBg: '#132A2E',
            glacierSoftBorder: 'rgba(45, 212, 191, 0.30)',
            glacierRgb: [45, 212, 191] as [number, number, number],
            copper: '#EA580C',
            copperOnSolid: '#FFFFFF',
            copperSoftBg: 'rgba(234, 88, 12, 0.16)',
            copperRgb: [234, 88, 12] as [number, number, number],
            unplayedBar: '#334155',
            controlBg: 'rgba(255, 255, 255, 0.06)',
            controlBorder: 'rgba(242, 247, 250, 0.10)',
            tabTrackBg: '#0D1318',
            haloGradient:
              'radial-gradient(circle at 38% 36%, rgba(45, 212, 191, 0.28) 0%, rgba(234, 88, 12, 0.24) 56%, rgba(13, 19, 24, 0) 78%)',
            playShadow: '0 14px 30px -8px rgba(234, 88, 12, 0.50)',
          }
        : {
            canvasBg: '#F8FAFC',
            sheetBg: '#FFFFFF',
            sheetBorder: 'rgba(15, 23, 42, 0.08)',
            cardBg: '#F8FAFC',
            elevatedBg: '#EFF4F8',
            primaryText: '#0F172A',
            secondaryText: '#475569',
            mutedText: '#64748B',
            glacier: '#0F766E',
            glacierOnSolid: '#FFFFFF',
            glacierSoftBg: '#E6F4F1',
            glacierSoftBorder: 'rgba(15, 118, 110, 0.26)',
            glacierRgb: [15, 118, 110] as [number, number, number],
            copper: '#C2410C',
            copperOnSolid: '#FFFFFF',
            copperSoftBg: 'rgba(194, 65, 12, 0.11)',
            copperRgb: [194, 65, 12] as [number, number, number],
            unplayedBar: '#CBD5E1',
            controlBg: 'rgba(15, 23, 42, 0.04)',
            controlBorder: 'rgba(15, 23, 42, 0.08)',
            tabTrackBg: '#F1F5F9',
            haloGradient:
              'radial-gradient(circle at 38% 36%, rgba(15, 118, 110, 0.28) 0%, rgba(194, 65, 12, 0.22) 56%, rgba(248, 250, 252, 0) 78%)',
            playShadow: '0 14px 28px -8px rgba(194, 65, 12, 0.44)',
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
    setIsAudioOutputOpen(false);
    if (pendingSeekTimerRef.current) {
      window.clearTimeout(pendingSeekTimerRef.current);
      pendingSeekTimerRef.current = null;
    }
  }, [track?.id]);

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

  // Track the 16:9 Video stage slot rect so the single persistent YouTubePlayerEngine
  // (mounted OUTSIDE motion.aside) aligns seamlessly when clean-embed Video mode is selected.
  useEffect(() => {
    if (!track || !isFullScreenOpen || playbackMode !== 'clean-embed') {
      setVideoSlotRect(null);
      return;
    }

    let rafId: number | null = null;
    const startTime = performance.now();

    const measureSlot = () => {
      const slotEl = videoSlotRef.current;
      if (!slotEl) return;
      const rect = slotEl.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) return;
      const headerBottom =
        sheetHeaderRef.current?.getBoundingClientRect().bottom ?? 72;
      const clipTop = Math.max(0, headerBottom - rect.top);
      setVideoSlotRect((prev) => {
        if (
          prev &&
          Math.abs(prev.top - rect.top) < 0.5 &&
          Math.abs(prev.left - rect.left) < 0.5 &&
          Math.abs(prev.width - rect.width) < 0.5 &&
          Math.abs(prev.height - rect.height) < 0.5 &&
          Math.abs((prev.clipTop ?? 0) - clipTop) < 0.5
        ) {
          return prev;
        }
        return {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          clipTop,
        };
      });
    };

    const tickSpringSync = () => {
      measureSlot();
      if (performance.now() - startTime < 460) {
        rafId = window.requestAnimationFrame(tickSpringSync);
      }
    };

    tickSpringSync();

    const scrollEl = sheetScrollRef.current;
    const handleScrollOrResize = () => measureSlot();
    scrollEl?.addEventListener('scroll', handleScrollOrResize, { passive: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && videoSlotRef.current) {
      ro = new ResizeObserver(handleScrollOrResize);
      ro.observe(videoSlotRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scrollEl?.removeEventListener('scroll', handleScrollOrResize);
      window.removeEventListener('resize', handleScrollOrResize);
      ro?.disconnect();
    };
  }, [track, isFullScreenOpen, playbackMode, sheetDragY]);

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
  const displayYear =
    cleanMeta(track.releaseYear) || getDynamicDisplayYear(track);

  const headerSubtitle = !isUnmappedLanguage
    ? `${trackLangLabel} · ${displayTrackTitle} - Single`
    : `${displayTrackTitle} - Single`;

  const vinylTopLabel = [
    (!isUnmappedLanguage ? trackLangLabel : 'AUDIO').toUpperCase(),
    displayYear,
  ]
    .filter(Boolean)
    .join(' · ');
  const vinylBottomLabel = (parsedEntities.primaryArtist || track.artist).toUpperCase();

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
      (!isUnmappedLanguage
        ? distinctPrimaryStyle
          ? `${trackLangLabel} · ${distinctPrimaryStyle}`
          : `${trackLangLabel} Artist`
        : distinctPrimaryStyle || 'Recording Artist');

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

  const effectiveDuration = Math.max(
    duration > 0 ? duration : track.durationSeconds || 240,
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

  const isVideoMode = playbackMode === 'clean-embed';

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
      {/* SINGLE PERSISTENT MEDIA ENGINE HOST:
          Mounted OUTSIDE motion.aside so CSS transform when minimized never throttles playback,
          and deferred until user initiates playback for zero cold-launch iframe/audio overhead. */}
      {shouldMountEngine && (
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
          isSheetOpen={isFullScreenOpen}
          videoSlotRect={videoSlotRect}
        />
      )}

      {/* Dimmed Backdrop when Full-Screen Now Playing is Open */}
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
                scale: sheetDragY > 0 ? Math.max(0.95, 1 - sheetDragY / 1800) : 1,
                borderRadius: sheetDragY > 0 ? 28 : 0,
              }
            : {
                y: '104%',
                scale: 0.98,
                borderRadius: 28,
              }
        }
        transition={
          isDraggingSheet
            ? { type: 'tween', duration: 0.03 }
            : {
                type: 'spring',
                stiffness: 360,
                damping: 34,
                mass: 0.9,
              }
        }
        style={{ backgroundColor: palette.canvasBg, color: palette.primaryText }}
        className={`fixed inset-0 z-[55] flex flex-col overflow-hidden will-change-transform h-[100dvh] ${
          isFullScreenOpen
            ? 'shadow-2xl pointer-events-auto'
            : 'pointer-events-none'
        }`}
      >
        {/* Subtle Nanda Devi Glacier-to-Copper Atmospheric Ambient Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: isDark
              ? 'radial-gradient(95% 52% at 50% 18%, rgba(45, 212, 191, 0.10) 0%, rgba(234, 88, 12, 0.07) 48%, rgba(13, 19, 24, 0) 80%)'
              : 'radial-gradient(95% 52% at 50% 18%, rgba(15, 118, 110, 0.08) 0%, rgba(194, 65, 12, 0.05) 48%, rgba(248, 250, 252, 0) 80%)',
          }}
        />

        {/* ================================================================= */}
        {/* 1. TOP PLAYER HEADER (safe-area top >= 24px)                      */}
        {/*    Left: Collapse (v) | Center: Eyebrow + Subtitle | Right: Audio + Queue */}
        {/* ================================================================= */}
        <header
          ref={sheetHeaderRef}
          onTouchStart={handleHeaderTouchStart}
          onTouchMove={handleHeaderTouchMove}
          onTouchEnd={handleHeaderTouchEnd}
          onTouchCancel={handleHeaderTouchEnd}
          style={{
            paddingTop: 'max(env(safe-area-inset-top, 0px), 24px)',
          }}
          className="relative z-30 w-full max-w-2xl mx-auto px-4 pb-2 shrink-0 touch-none select-none"
        >
          <div className="flex items-center justify-between gap-2">
            {/* Left: Collapse ChevronDown Button */}
            <button
              type="button"
              onClick={onCloseFullScreen}
              aria-label="Minimize to Mini Player"
              title="Minimize to Mini Player"
              style={{
                backgroundColor: palette.controlBg,
                borderColor: palette.controlBorder,
                color: palette.primaryText,
              }}
              className="w-11 h-11 rounded-full border flex items-center justify-center shrink-0 cursor-pointer kafal-press"
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            {/* Center: Uppercase Glacier Eyebrow + Track Language & Single Subtitle */}
            <div className="min-w-0 flex-1 text-center px-1">
              <p
                style={{ color: palette.glacier }}
                className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.14em] leading-tight truncate"
              >
                KAFAL FM · STRICT LOCK
              </p>
              <p
                style={{ color: palette.secondaryText }}
                className="text-xs font-medium leading-snug truncate mt-0.5"
              >
                {headerSubtitle}
              </p>
            </div>

            {/* Right: Audio Output / Speaker Icon & Queue / Menu Icon */}
            <div className="relative flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsAudioOutputOpen((prev) => !prev)}
                aria-label="Audio output and playback mode"
                aria-expanded={isAudioOutputOpen}
                title="Audio output & quality"
                style={{
                  backgroundColor:
                    isAudioOutputOpen || isVideoMode
                      ? palette.glacierSoftBg
                      : palette.controlBg,
                  borderColor:
                    isAudioOutputOpen || isVideoMode
                      ? palette.glacierSoftBorder
                      : palette.controlBorder,
                  color:
                    isAudioOutputOpen || isVideoMode
                      ? palette.glacier
                      : palette.primaryText,
                }}
                className="w-11 h-11 rounded-full border flex items-center justify-center shrink-0 cursor-pointer kafal-press"
              >
                <Volume2 className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsAudioOutputOpen(false);
                  setIsOptionsOpen(true);
                }}
                aria-label="Queue and track menu"
                title="Queue & track options"
                style={{
                  backgroundColor: palette.controlBg,
                  borderColor: palette.controlBorder,
                  color: palette.primaryText,
                }}
                className="w-11 h-11 rounded-full border flex items-center justify-center shrink-0 cursor-pointer kafal-press"
              >
                <ListMusic className="w-[18px] h-[18px]" />
              </button>

              {/* Quick Audio Output Popover (Audio Disc / Video Mode / Lossless Quality) */}
              <AnimatePresence>
                {isAudioOutputOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                      backgroundColor: palette.sheetBg,
                      borderColor: palette.sheetBorder,
                      color: palette.primaryText,
                    }}
                    className="absolute right-0 top-13 w-64 rounded-2xl border p-3 shadow-2xl space-y-2.5 z-40"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        style={{ color: palette.glacier }}
                        className="text-[11px] font-bold uppercase tracking-wider"
                      >
                        Audio Output
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsAudioOutputOpen(false)}
                        aria-label="Close audio output menu"
                        className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                        style={{ color: palette.secondaryText }}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          {
                            mode: 'direct-audio' as const,
                            label: 'Vinyl Audio',
                            icon: Headphones,
                          },
                          {
                            mode: 'clean-embed' as const,
                            label: 'Video',
                            icon: Video,
                          },
                        ] as const
                      ).map(({ mode, label, icon: ModeIcon }) => {
                        const active = playbackMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => {
                              onPlaybackModeChange(mode);
                              setIsAudioOutputOpen(false);
                            }}
                            style={
                              active
                                ? {
                                    backgroundColor: palette.glacier,
                                    color: palette.glacierOnSolid,
                                  }
                                : {
                                    backgroundColor: palette.controlBg,
                                    color: palette.secondaryText,
                                  }
                            }
                            className="min-h-[38px] px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <ModeIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: palette.controlBorder }}
                    >
                      <span
                        style={{ color: palette.secondaryText }}
                        className="text-[11px] font-semibold"
                      >
                        Quality
                      </span>
                      <div className="flex items-center gap-1">
                        {(['192kbps', '320kbps'] as const).map((q) => {
                          const active = audioQuality === q;
                          return (
                            <button
                              key={q}
                              type="button"
                              onClick={() => onSelectAudioQuality(q)}
                              style={
                                active
                                  ? {
                                      backgroundColor: palette.glacierSoftBg,
                                      color: palette.glacier,
                                      borderColor: palette.glacierSoftBorder,
                                    }
                                  : {
                                      backgroundColor: palette.controlBg,
                                      color: palette.secondaryText,
                                      borderColor: 'transparent',
                                    }
                              }
                              className="px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                            >
                              {q === '320kbps' ? 'Lossless' : 'Standard'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* ================================================================= */}
        {/* MAIN SCROLLABLE EXPANDED NOW PLAYING STAGE + DOCKED QUEUE SHEET   */}
        {/* ================================================================= */}
        <div
          ref={sheetScrollRef}
          onClick={() => {
            if (isAudioOutputOpen) setIsAudioOutputOpen(false);
          }}
          className="relative z-10 flex-1 overflow-y-auto flex flex-col w-full max-w-2xl mx-auto"
        >
          {/* UPPER PLAYER HERO & CONTROLS */}
          <div className="px-5 pt-2 pb-5 space-y-5 shrink-0">
            {/* ============================================================= */}
            {/* 2. SPINNING VINYL DISC ARTWORK (<SafeCoverImage>)              */}
            {/* ============================================================= */}
            <div className="w-full flex flex-col items-center justify-center py-1">
              {isVideoMode ? (
                <div
                  ref={videoSlotRef}
                  aria-hidden="true"
                  className="w-full aspect-video rounded-[20px] bg-black/95 shadow-2xl overflow-hidden"
                />
              ) : (
                <div className="relative flex items-center justify-center">
                  {/* Soft Radial Glacier-to-Copper Glow Halo */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-7 rounded-full blur-2xl transition-opacity duration-500 ${
                      isPlaying ? 'opacity-100 scale-100' : 'opacity-65 scale-95'
                    }`}
                    style={{ backgroundImage: palette.haloGradient }}
                  />

                  {/* Circular Spinning Vinyl Disc (228px-240px) */}
                  <div
                    className="relative w-[228px] h-[228px] sm:w-[240px] sm:h-[240px] rounded-full p-[3px] shadow-[0_20px_48px_-14px_rgba(13,27,36,0.5)]"
                    style={{
                      background:
                        'linear-gradient(135deg, rgba(15,118,110,0.45) 0%, rgba(194,65,12,0.42) 100%)',
                    }}
                  >
                    <div
                      className="relative w-full h-full rounded-full overflow-hidden animate-[spin_18s_linear_infinite] will-change-transform"
                      style={{
                        animationPlayState:
                          isFullScreenOpen && isPlaying && !prefersReducedMotion
                            ? 'running'
                            : 'paused',
                      }}
                    >
                      <SafeCoverImage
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
                        className="w-full h-full rounded-full"
                        imgClassName="w-full h-full object-cover object-center"
                      />

                      {/* Subtle Concentric Vinyl Grooves & Record Edge Ring */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-inset ring-black/40"
                        style={{
                          backgroundImage:
                            'repeating-radial-gradient(circle at center, rgba(13, 19, 24, 0) 0px, rgba(13, 19, 24, 0) 4px, rgba(13, 19, 24, 0.24) 5px, rgba(255, 255, 255, 0.07) 6px)',
                        }}
                      />

                      {/* Subtle Diagonal Vinyl Sheen */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full"
                        style={{
                          backgroundImage:
                            'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 36%, rgba(255,255,255,0.08) 68%, rgba(255,255,255,0) 100%)',
                        }}
                      />

                      {/* Crisp White Center Label Ring with Copper Spindle Dot */}
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="w-[86px] h-[86px] sm:w-[92px] sm:h-[92px] rounded-full bg-white/95 shadow-[0_4px_16px_rgba(0,0,0,0.38)] border-[3px] border-[#F8FAFC] flex flex-col items-center justify-center px-2 text-center select-none">
                          <span className="text-[7px] font-extrabold uppercase tracking-[0.08em] text-[#0F172A]/80 truncate max-w-[70px] leading-tight">
                            {vinylTopLabel}
                          </span>

                          {/* Copper Center Spindle Dot */}
                          <span
                            className="w-3.5 h-3.5 rounded-full my-1 shrink-0 flex items-center justify-center shadow-inner"
                            style={{ backgroundColor: palette.copper }}
                          >
                            <span className="w-1 h-1 rounded-full bg-[#0D1318]" />
                          </span>

                          <span className="text-[7.5px] font-extrabold uppercase tracking-[0.04em] text-[#0F172A] truncate max-w-[70px] leading-tight">
                            {vinylBottomLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ============================================================= */}
            {/* 3. CENTERED TRACK INFO, 4-ICON ACTION ROW & WAVEFORM SCRUBBER */}
            {/* ============================================================= */}
            <div className="space-y-4">
              {/* Centered Bold Track Title & Secondary Artist Name */}
              <div className="text-center space-y-1 px-2">
                <h2
                  style={{ color: palette.primaryText }}
                  className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-snug break-words"
                >
                  {displayTrackTitle}
                </h2>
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
                  className="text-sm font-semibold hover:underline cursor-pointer leading-snug break-words"
                >
                  {displayArtistSubtitle}
                </button>
                <div className="pt-1 flex items-center justify-center">
                  <SourceBadge track={track} />
                </div>
              </div>

              {/* 4-Icon Secondary Control Row: Copper Heart, Shuffle, Repeat, Music/Lyrics */}
              <div className="flex items-center justify-center gap-5 sm:gap-7">
                {/* 1. Solid Copper Liked Heart */}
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
                    color: isFavorite ? palette.copper : palette.secondaryText,
                    backgroundColor: isFavorite
                      ? palette.copperSoftBg
                      : 'transparent',
                  }}
                  className="w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press"
                >
                  <PulsingHeartIcon
                    key={track.id}
                    isLiked={isFavorite}
                    className="w-5 h-5"
                  />
                </button>

                {/* 2. Shuffle */}
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
                  aria-pressed={isShuffle}
                  title={isShuffle ? 'Shuffle: On' : 'Shuffle: Off'}
                  style={{
                    color: isShuffle ? palette.glacier : palette.secondaryText,
                    backgroundColor: isShuffle
                      ? palette.glacierSoftBg
                      : 'transparent',
                  }}
                  className="relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press"
                >
                  <Shuffle className="w-[19px] h-[19px]" />
                </button>

                {/* 3. Repeat */}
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
                    backgroundColor:
                      effectiveRepeatMode !== 'off'
                        ? palette.glacierSoftBg
                        : 'transparent',
                  }}
                  className="relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press"
                >
                  {effectiveRepeatMode === 'one' ? (
                    <Repeat1 className="w-[19px] h-[19px]" />
                  ) : (
                    <Repeat className="w-[19px] h-[19px]" />
                  )}
                </button>

                {/* 4. Music-Note / Lyrics Icon */}
                <button
                  type="button"
                  onClick={() => setIsLyricsOpen((prev) => !prev)}
                  aria-label={isLyricsOpen ? 'Hide lyrics and notes' : 'Show lyrics and notes'}
                  aria-pressed={isLyricsOpen}
                  title="Lyrics & Cultural Notes"
                  style={{
                    color: isLyricsOpen ? palette.glacier : palette.secondaryText,
                    backgroundColor: isLyricsOpen
                      ? palette.glacierSoftBg
                      : 'transparent',
                  }}
                  className="w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press"
                >
                  <Music className="w-[19px] h-[19px]" />
                </button>
              </div>

              {/* Expandable Lyrics & Cultural Story Drawer when Music-Note Icon is Active */}
              <AnimatePresence>
                {isLyricsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    style={{
                      backgroundColor: palette.sheetBg,
                      borderColor: palette.glacierSoftBorder,
                    }}
                    className="rounded-2xl border p-4 space-y-2.5 text-left shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        style={{ color: palette.glacier }}
                        className="text-[11px] font-bold uppercase tracking-[0.1em]"
                      >
                        Lyrics &amp; Notes
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsLyricsOpen(false)}
                        aria-label="Close lyrics"
                        style={{ color: palette.secondaryText }}
                        className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {hasLyricsLines ? (
                      <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                        {(track.lyrics?.devanagari?.length
                          ? track.lyrics.devanagari
                          : track.lyrics?.romanized || []
                        ).map((line, idx) => (
                          <div key={`${idx}-${line.slice(0, 12)}`} className="space-y-0.5">
                            <p
                              style={{ color: palette.primaryText }}
                              className="text-xs font-semibold leading-relaxed"
                            >
                              {line}
                            </p>
                            {track.lyrics?.romanized?.[idx] &&
                              track.lyrics.devanagari?.length > 0 && (
                                <p
                                  style={{ color: palette.secondaryText }}
                                  className="text-[11px] leading-snug"
                                >
                                  {track.lyrics.romanized[idx]}
                                </p>
                              )}
                            {track.lyrics?.meaning?.[idx] && (
                              <p
                                style={{ color: palette.mutedText }}
                                className="text-[11px] italic leading-snug"
                              >
                                {track.lyrics.meaning[idx]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p
                        style={{ color: palette.secondaryText }}
                        className="text-xs leading-relaxed"
                      >
                        {cleanGenuineText(track.culturalNote) ||
                          `${displayTrackTitle} by ${displayArtistSubtitle}${
                            !isUnmappedLanguage ? ` (${trackLangLabel})` : ''
                          }.`}
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Interactive Vertical-Bar Waveform Scrubber (40 Bars + Flanking Times) */}
              <div className="flex items-center gap-3 pt-1">
                <span
                  style={{ color: palette.secondaryText }}
                  className="text-xs font-semibold kafal-tabular w-10 text-left shrink-0"
                >
                  {formatTime(displayTime)}
                </span>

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
                  onPointerCancel={handleWaveformPointerUp}
                  onKeyDown={handleWaveformKeyDown}
                  className="flex-1 min-h-[44px] flex items-center justify-between gap-[3px] select-none touch-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded-lg px-0.5"
                >
                  {waveformHeights.map((heightPct, idx) => {
                    const isPlayed = idx < playedBarCount;
                    const playedGradientPosition =
                      playedBarCount <= 1
                        ? 0
                        : idx / Math.max(1, playedBarCount - 1);
                    const barColor = isPlayed
                      ? lerpRgb(
                          palette.glacierRgb,
                          palette.copperRgb,
                          playedGradientPosition
                        )
                      : palette.unplayedBar;

                    return (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className="flex-1 max-w-[4px] rounded-full transition-colors duration-150"
                        style={{
                          height: `${Math.round((heightPct / 100) * 34)}px`,
                          backgroundColor: barColor,
                        }}
                      />
                    );
                  })}
                </div>

                <span
                  style={{ color: palette.secondaryText }}
                  className="text-xs font-semibold kafal-tabular w-10 text-right shrink-0"
                >
                  {formatTime(effectiveDuration)}
                </span>
              </div>
            </div>

            {/* ============================================================= */}
            {/* 4A. CENTERED PRIMARY TRANSPORT CONTROLS (Prev | 64px Copper Play | Next) */}
            {/* ============================================================= */}
            <div className="flex items-center justify-center gap-7 pt-1">
              <button
                type="button"
                onClick={onPrev}
                aria-label="Previous Track"
                title="Previous Track"
                style={{
                  backgroundColor: palette.controlBg,
                  borderColor: palette.controlBorder,
                  color: palette.primaryText,
                }}
                className="w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer kafal-press"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>

              <button
                type="button"
                onClick={onPlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause' : 'Play'}
                style={{
                  backgroundColor: palette.copper,
                  color: palette.copperOnSolid,
                  boxShadow: palette.playShadow,
                }}
                className="w-16 h-16 rounded-full flex items-center justify-center transition-transform cursor-pointer kafal-press"
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label="Next Track"
                title="Next Track"
                style={{
                  backgroundColor: palette.controlBg,
                  borderColor: palette.controlBorder,
                  color: palette.primaryText,
                }}
                className="w-12 h-12 rounded-full border flex items-center justify-center cursor-pointer kafal-press"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>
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
                'max(1.25rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem))',
            }}
            className="flex-1 rounded-t-[28px] border-t px-4 pt-4 space-y-3.5 shadow-[0_-10px_32px_-14px_rgba(13,27,36,0.14)]"
          >
            {/* Top Sheet Header: Pill Tabs + Right-Aligned [Active Language] Only */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                role="tablist"
                aria-label="Now Playing sheet tabs"
                className="flex items-center gap-1.5"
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
                        }
                      : {
                          backgroundColor: palette.tabTrackBg,
                          color: palette.secondaryText,
                        }
                  }
                  className="min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer kafal-press"
                >
                  Up Next (Strict Queue)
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
                        }
                      : {
                          backgroundColor: palette.tabTrackBg,
                          color: palette.secondaryText,
                        }
                  }
                  className="min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer kafal-press"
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
                className="space-y-2.5 animate-fade-in-up"
              >
                {/* Currently Playing Track Card (Glacier Tint + Circular Badge + Playing Status) */}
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
                  <div className="space-y-1.5">
                    {displayedUpNextEntries.map(({ track: qt, queueIndex }) => {
                      const qtParsed = parseTrackEntities(qt);
                      const qtDuration = formatTime(qt.durationSeconds || 210);
                      return (
                        <button
                          key={`${qt.id}-${queueIndex}`}
                          type="button"
                          onClick={() => {
                            if (onSelectQueueIndex) {
                              onSelectQueueIndex(queueIndex);
                            } else {
                              onSelectTrack(qt);
                            }
                          }}
                          style={{
                            borderColor: palette.sheetBorder,
                          }}
                          className="w-full min-h-[58px] rounded-2xl px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-elevated)]/60 transition-colors cursor-pointer kafal-press"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <SafeCoverImage
                              trackId={qt.id}
                              videoId={qt.youtubeId}
                              src={qt.thumbnailUrl}
                              title={qtParsed.cleanTitle}
                              artist={qtParsed.primaryArtist}
                              alt={qtParsed.cleanTitle}
                              variant="tile"
                              className="w-10 h-10 rounded-full shrink-0 border border-[var(--border-hairline)]"
                              imgClassName="w-full h-full object-cover object-center"
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <p
                                style={{ color: palette.primaryText }}
                                className="font-display text-[13px] font-bold leading-snug truncate"
                              >
                                {qtParsed.cleanTitle}
                              </p>
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-xs leading-snug truncate"
                              >
                                {qtParsed.displayArtistLine}
                              </p>
                            </div>
                          </div>

                          <span
                            style={{ color: palette.secondaryText }}
                            className="text-xs font-semibold kafal-tabular shrink-0"
                          >
                            {qtDuration}
                          </span>
                        </button>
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
                    className="space-y-3.5 animate-fade-in-up"
                  >
                    <div
                      style={{
                        backgroundColor: palette.cardBg,
                        borderColor: palette.sheetBorder,
                      }}
                      className="p-4 rounded-2xl border space-y-3.5"
                    >
                      <div className="flex items-start justify-between flex-wrap gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <VerifiedArtistAvatar
                            verifiedArtist={verifiedPrimaryArtist}
                            displayName={primaryArtistProfile.name}
                            extendedCoverUrl={primaryExtendedMeta?.coverImageUrl}
                            fallbackVideoId={track.youtubeId}
                            sizeClass="w-14 h-14"
                            textClass="text-base"
                          />
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p
                              style={{ color: palette.glacier }}
                              className="text-[11px] font-bold uppercase tracking-[0.09em]"
                            >
                              {!isUnmappedLanguage
                                ? `${trackLangLabel} Artist`
                                : 'Artist'}
                            </p>
                            <h4
                              style={{ color: palette.primaryText }}
                              className="font-display text-base font-extrabold leading-snug break-words"
                            >
                              {primaryArtistProfile.name}
                            </h4>
                            {primaryArtistProfile.roleTitle &&
                              primaryArtistProfile.roleTitle.toLowerCase() !==
                                `${trackLangLabel} artist`.toLowerCase() && (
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
                          className={`grid gap-2 ${
                            genuineStats.length === 1
                              ? 'grid-cols-1'
                              : genuineStats.length === 2
                                ? 'grid-cols-2'
                                : 'grid-cols-3'
                          }`}
                        >
                          {genuineStats.map((stat) => (
                            <div
                              key={stat.label}
                              style={{ backgroundColor: palette.elevatedBg }}
                              className="p-3 rounded-xl text-center"
                            >
                              <p
                                style={{ color: palette.secondaryText }}
                                className="text-[10.5px] font-semibold uppercase tracking-[0.08em]"
                              >
                                {stat.label}
                              </p>
                              <p
                                style={{ color: palette.primaryText }}
                                className="text-xs font-bold mt-1 kafal-tabular leading-snug break-words"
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
                        className="pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap text-xs"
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
                        ) : parsedEntities.labelOrChannel ? (
                          <span
                            style={{ color: palette.secondaryText }}
                            className="break-words"
                          >
                            Released via{' '}
                            <span
                              style={{ color: palette.primaryText }}
                              className="font-semibold"
                            >
                              {parsedEntities.labelOrChannel}
                            </span>
                          </span>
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
                        className="p-4 rounded-2xl border space-y-2.5"
                      >
                        <h4
                          style={{ color: palette.glacier }}
                          className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                        >
                          Featured Artists
                        </h4>
                        <div className="space-y-2">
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
                        className="p-4 rounded-2xl border space-y-2.5"
                      >
                        <h4
                          style={{ color: palette.glacier }}
                          className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                        >
                          Track Credits
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {cleanCredits.map((credit) => (
                            <div
                              key={credit.label}
                              style={{ backgroundColor: palette.elevatedBg }}
                              className="p-3 rounded-xl space-y-1 min-w-0"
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
                      className="p-4 rounded-2xl border space-y-3"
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

      {/* Track Options & Queue Overflow Sheet */}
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
        dynamicAccentSolid={palette.copper}
        dynamicAccentOnSolid={palette.copperOnSolid}
        dynamicAccentText={palette.glacier}
      />
    </>
  );
};
