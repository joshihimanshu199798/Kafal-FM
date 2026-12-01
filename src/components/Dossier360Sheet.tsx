import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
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
  Shuffle,
  BookmarkPlus,
  BookmarkCheck,
  Wand2,
  MoreVertical,
  Video,
  Headphones,
  User,
  Music,
  MapPin,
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
  getTrackLanguageLabel,
  isPahadiTrack,
} from '../data/multiLanguageCatalog';
import { PlaybackMode, YouTubePlayerEngine } from './YouTubePlayerEngine';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';
import { PahadiMixResult, generatePahadiMix } from '../utils/pahadiMix';
import { TrackArtwork } from './TrackArtwork';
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
  currentTime: number;
  duration: number;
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

interface VerifiedArtistAvatarProps {
  verifiedArtist: ArtistProfile | null;
  displayName: string;
  extendedCoverUrl?: string;
  sizeClass?: string;
  textClass?: string;
}

const VerifiedArtistAvatar: React.FC<VerifiedArtistAvatarProps> = ({
  verifiedArtist,
  displayName,
  extendedCoverUrl,
  sizeClass = 'w-14 h-14',
  textClass = 'text-base',
}) => {
  return (
    <ArtistPortraitAvatar
      artist={verifiedArtist}
      name={displayName}
      coverImageUrl={verifiedArtist ? extendedCoverUrl : undefined}
      photoVideoId={verifiedArtist?.photoVideoId}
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
  currentTime,
  duration,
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
  onSaveToPermanentLibrary,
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
  const [savedToVaultIds, setSavedToVaultIds] = useState<Record<string, boolean>>({});
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [pendingSeekTime, setPendingSeekTime] = useState<number | null>(null);
  const pendingSeekTimerRef = useRef<number | null>(null);

  // Dynamic CORS-safe cover thumbnail color theme with strict WCAG contrast clamping
  const dynamicTheme = useDynamicTrackTheme(track, isDark);
  const prefersReducedMotion = useReducedMotion();

  // Interactive vertical drag-to-dismiss state for full-screen sheet
  const [sheetDragY, setSheetDragY] = useState<number>(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState<boolean>(false);
  const sheetDragStartYRef = useRef<number | null>(null);
  const tabsAnchorRef = useRef<HTMLDivElement | null>(null);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const sheetHeaderRef = useRef<HTMLElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const [videoSlotRect, setVideoSlotRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    clipTop?: number;
  } | null>(null);

  const effectiveRepeatMode: RepeatMode =
    propRepeatMode ?? (isLoop ? 'one' : 'off');

  const handleRepeatButtonClick = () => {
    if (onCycleRepeatMode) {
      onCycleRepeatMode();
    } else {
      onToggleLoop();
    }
  };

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

  useEffect(() => {
    if (requestedTab?.tab === 'queue' || requestedTab?.tab === 'biography') {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.nonce, requestedTab?.tab]);

  useEffect(() => {
    setDragTime(null);
    setPendingSeekTime(null);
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
  // (mounted OUTSIDE motion.aside so it is never trapped offscreen by transform: translateY(104%))
  // aligns seamlessly over the Video stage when expanded and stays viewport-anchored when minimized.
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

  // Clean subtitle line: Language · Year (never forces "Garhwali" on unmapped/other-language tracks)
  const languageYearLine = [
    !isUnmappedLanguage ? trackLangLabel : '',
    displayYear,
  ]
    .filter(Boolean)
    .join(' · ');

  // Strictly resolve primary & featured artist profiles (never loose substring matching or unrelated portraits)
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
    // Avoid showing "Lok Geet" or repeating the language name as primary style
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

    // Resolve featured collaborators cleanly from parsedEntities.featuredArtists
    const featuredCollaborators = parsedEntities.featuredArtists.map((featName) => {
      const matched = matchVerifiedCatalogArtist(featName, undefined, artistPool);
      const matchedMeta = matched
        ? ARTIST_EXTENDED_META[matched.id] ||
          MULTI_LANGUAGE_ARTIST_META[matched.id] ||
          null
        : null;
      return {
        name: matched?.name || featName,
        role:
          cleanGenuineText(matched?.roleTitle) || 'Featured Artist',
        verifiedArtist: matched,
        extendedCoverUrl: matchedMeta?.coverImageUrl,
      };
    });

    const primaryLower = primary.name.toLowerCase();
    const catalog = allTracks.filter((t) => {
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
  const progressPct = Math.min(
    100,
    Math.max(0, (displayTime / effectiveDuration) * 100)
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

  // Only honor activeMix if it belongs to the same language group as the current track
  const matchingActiveMix =
    activeMix && activeMix.isPahadiMix === trackIsPahadi ? activeMix : null;

  const suggestedMixPreview =
    matchingActiveMix ||
    generatePahadiMix({
      allTracks: activeQueue.length > 0 ? activeQueue : allTracks,
      selectedLanguages,
      selectedRegion,
      selectedEra,
      seedTrack: track,
      maxItems: 15,
    });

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

  // When on the last track in activeQueue, show the wrapped start of activeQueue
  // so Up Next matches exact `(currentIndex + 1) % activeQueue.length` behavior
  const isWrappingToStart =
    upcomingQueueEntries.length === 0 && safeQueueIndex > 0 && activeQueue.length > 1;
  const displayedUpNextEntries = isWrappingToStart
    ? activeQueue.slice(0, safeQueueIndex).map((qt, idx) => ({ track: qt, queueIndex: idx }))
    : upcomingQueueEntries;

  const cleanCredits = buildStructuredCredits(track, parsedEntities);

  const isSavedInVault = Boolean(
    isCurrentTrackCached || savedToVaultIds[track.id]
  );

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

  const handleVaultSaveClick = () => {
    setSavedToVaultIds((prev) => ({ ...prev, [track.id]: true }));
    onSaveToPermanentLibrary(track);
  };

  const handleSelectTab = (nextTab: DossierTabId) => {
    setActiveTab(nextTab);
  };

  const TAB_ITEMS: Array<{
    id: DossierTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'queue', label: 'Up Next', icon: ListMusic },
    { id: 'biography', label: 'Artist', icon: User },
  ];

  const activeTabIndex = Math.max(
    0,
    TAB_ITEMS.findIndex((t) => t.id === activeTab)
  );

  const isVideoMode = playbackMode === 'clean-embed';

  return (
    <>
      {/* SINGLE PERSISTENT MEDIA ENGINE HOST:
          Mounted OUTSIDE motion.aside so CSS transform: translateY(104%) / aria-hidden when minimized
          NEVER shoves the YouTube iframe off-screen or causes browsers to throttle background playback. */}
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
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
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
        className={`fixed inset-0 z-[55] kafal-canvas flex flex-col overflow-hidden will-change-transform h-[100dvh] ${
          isFullScreenOpen
            ? 'shadow-2xl pointer-events-auto'
            : 'pointer-events-none'
        }`}
      >
        {/* Soft Dynamic Cover-Derived Atmospheric Color Wash (Clamped for High Legibility) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-all duration-700"
          style={{ backgroundImage: dynamicTheme.ambientWash }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full blur-3xl transition-colors duration-700"
          style={{ backgroundColor: dynamicTheme.ambientHalo }}
        />

        {/* ================================================================= */}
        {/* 1. CLEAN TOP HEADER: ChevronDown | Audio/Video Pill | MoreVertical */}
        {/* ================================================================= */}
        <header
          ref={sheetHeaderRef}
          onTouchStart={handleHeaderTouchStart}
          onTouchMove={handleHeaderTouchMove}
          onTouchEnd={handleHeaderTouchEnd}
          onTouchCancel={handleHeaderTouchEnd}
          style={{
            paddingTop:
              'max(0.75rem, calc(env(safe-area-inset-top, 0px) + 0.5rem))',
          }}
          className="relative z-20 w-full max-w-xl mx-auto px-4 pb-2 shrink-0 touch-none select-none"
        >
          {/* Subtle Drag Handle */}
          <div className="flex justify-center pb-2">
            <span className="w-9 h-1 rounded-full bg-[var(--text-muted)]/30" />
          </div>

          <div className="flex items-center justify-between gap-3">
            {/* Left: Downward Collapse Button (ChevronDown) */}
            <button
              type="button"
              onClick={onCloseFullScreen}
              aria-label="Minimize to Mini Player"
              title="Minimize to Mini Player"
              className="w-11 h-11 rounded-full kafal-elevated border border-[var(--border-hairline)] flex items-center justify-center shrink-0 cursor-pointer kafal-press"
              style={{ color: dynamicTheme.primaryText }}
            >
              <ChevronDown className="w-5 h-5" />
            </button>

            {/* Center: Segmented Pill Toggle switching cleanly between Audio (Default) and Video */}
            <div
              role="tablist"
              aria-label="Audio or Video mode"
              className="relative grid grid-cols-2 p-1 rounded-full border w-48 shrink-0 transition-colors duration-500"
              style={{
                backgroundColor: dynamicTheme.tabTrackBg,
                borderColor: dynamicTheme.tabTrackBorder,
              }}
            >
              <div
                aria-hidden="true"
                className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  !isVideoMode ? 'translate-x-0' : 'translate-x-full'
                }`}
                style={{
                  backgroundColor: dynamicTheme.tabActiveBg,
                  border: `1px solid ${dynamicTheme.tabActiveBorder}`,
                }}
              />
              {(
                [
                  {
                    mode: 'direct-audio' as const,
                    label: 'Audio',
                    icon: Headphones,
                  },
                  { mode: 'clean-embed' as const, label: 'Video', icon: Video },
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
                    style={{
                      color: active
                        ? dynamicTheme.accentText
                        : dynamicTheme.secondaryText,
                    }}
                    className="relative z-10 h-8 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer kafal-press"
                  >
                    <ModeIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: Overflow Menu (MoreVertical) */}
            <button
              type="button"
              onClick={() => setIsOptionsOpen(true)}
              aria-label="More track options"
              title="Sleep Timer, Share, Credits & Source"
              style={{ color: dynamicTheme.primaryText }}
              className="w-11 h-11 rounded-full kafal-elevated border border-[var(--border-hairline)] flex items-center justify-center shrink-0 cursor-pointer kafal-press"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* ================================================================= */}
        {/* SCROLLABLE BORDERLESS NOW PLAYING CANVAS                          */}
        {/* ================================================================= */}
        <div
          ref={sheetScrollRef}
          className="relative z-10 flex-1 overflow-y-auto w-full max-w-xl mx-auto px-5 pt-2 space-y-6"
          style={{
            paddingBottom:
              'max(8.5rem, calc(env(safe-area-inset-bottom, 0px) + 6.5rem))',
          }}
        >
          {/* =============================================================== */}
          {/* 2. BORDERLESS HERO ARTWORK / VIDEO STAGE (No Boxy Outer Card)   */}
          {/* =============================================================== */}
          <div className="w-full flex flex-col items-center justify-center pt-1">
            {/* In Video Mode: reserve the exact 16:9 slot aligned with the lifted single YouTube iframe */}
            {isVideoMode && (
              <div
                ref={videoSlotRef}
                aria-hidden="true"
                className="w-full aspect-video rounded-[20px] bg-black/95 shadow-2xl overflow-hidden"
              />
            )}

            {/* In Audio Mode (Default): Large, Crisp, Borderless 1:1 Rounded-Square (24px radius) Album Cover Artwork with Subtle Ken Burns Motion */}
            {!isVideoMode && (
              <div className="relative w-full max-w-[320px] sm:max-w-[350px] aspect-square mx-auto">
                {/* Ambient Colored Glow Behind Artwork */}
                <motion.div
                  aria-hidden="true"
                  animate={
                    isFullScreenOpen && isPlaying && !prefersReducedMotion
                      ? {
                          scale: [1, 1.07, 1],
                          opacity: [0.82, 1, 0.82],
                        }
                      : { scale: 0.96, opacity: 0.65 }
                  }
                  transition={
                    isFullScreenOpen && isPlaying && !prefersReducedMotion
                      ? {
                          duration: 14,
                          ease: 'easeInOut',
                          repeat: Infinity,
                          repeatType: 'mirror',
                        }
                      : { duration: 0.7, ease: 'easeOut' }
                  }
                  className="pointer-events-none absolute -inset-3 rounded-[32px] blur-2xl transition-colors duration-700 will-change-transform"
                  style={{ backgroundColor: dynamicTheme.artworkGlow }}
                />
                <motion.div
                  animate={{
                    scale: isPlaying ? 1 : 0.965,
                  }}
                  transition={{
                    type: 'spring',
                    stiffness: 240,
                    damping: 26,
                  }}
                  className="relative w-full h-full rounded-[24px] overflow-hidden shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] will-change-transform"
                >
                  <motion.div
                    key={track.id}
                    initial={{ scale: 1, x: '0%', y: '0%' }}
                    animate={
                      isFullScreenOpen && isPlaying && !prefersReducedMotion
                        ? {
                            scale: [1, 1.09, 1.045, 1.11, 1],
                            x: ['0%', '-1.6%', '1.3%', '-0.9%', '0%'],
                            y: ['0%', '-1.1%', '1.1%', '-1.4%', '0%'],
                          }
                        : {
                            scale: 1,
                            x: '0%',
                            y: '0%',
                          }
                    }
                    transition={
                      isFullScreenOpen && isPlaying && !prefersReducedMotion
                        ? {
                            duration: 28,
                            ease: 'easeInOut',
                            repeat: Infinity,
                            repeatType: 'mirror',
                          }
                        : {
                            duration: 0.9,
                            ease: [0.22, 1, 0.36, 1],
                          }
                    }
                    className="w-full h-full will-change-transform"
                  >
                    <TrackArtwork
                      trackId={track.id}
                      videoId={track.youtubeId}
                      thumbnailUrl={track.thumbnailUrl}
                      region={track.region}
                      alt={track.title}
                      artist={track.artist}
                      isActive={true}
                      isPlaying={isPlaying}
                      showEqualizer={false}
                      className="w-full h-full rounded-[24px]"
                      imgClassName="w-full h-full object-cover object-center"
                    />
                  </motion.div>
                </motion.div>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* 3. TRACK HEADER, SECONDARY ACTION ROW & INTERACTIVE SCRUBBER    */}
          {/* =============================================================== */}
          <div className="space-y-4">
            {/* Full-Width Track Metadata Column: Zero crowding from action buttons */}
            <div className="min-w-0 w-full space-y-1.5">
              <h2
                style={{ color: dynamicTheme.primaryText }}
                className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-snug break-words"
              >
                {displayTrackTitle}
              </h2>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectArtist && primaryArtistInCatalog) {
                      onSelectArtist(primaryArtistProfile.id);
                    } else {
                      handleSelectTab('biography');
                    }
                  }}
                  style={{ color: dynamicTheme.accentText }}
                  className="font-display text-sm sm:text-[15px] font-semibold hover:underline text-left leading-snug break-words block max-w-full cursor-pointer transition-colors duration-300"
                >
                  {displayArtistSubtitle}
                </button>

                {languageYearLine && (
                  <p
                    style={{ color: dynamicTheme.secondaryText }}
                    className="text-xs font-medium kafal-tabular leading-snug break-words"
                  >
                    {languageYearLine}
                  </p>
                )}
              </div>
            </div>

            {/* Dedicated Secondary Action Row: Spacious >=44px mobile touch targets (Like + Vault/Save) */}
            <div className="flex items-center flex-wrap gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={handleHeartToggle}
                aria-label={
                  isFavorite
                    ? 'Remove from Liked Vault'
                    : 'Save to Liked Vault'
                }
                aria-pressed={isFavorite}
                title={isFavorite ? 'Liked in Vault' : 'Save to Vault'}
                style={
                  isFavorite
                    ? {
                        backgroundColor: dynamicTheme.accentSoftBg,
                        borderColor: dynamicTheme.accentSoftBorder,
                        color: dynamicTheme.accentText,
                      }
                    : {
                        color: dynamicTheme.primaryText,
                      }
                }
                className={`min-h-[44px] px-4 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors duration-300 cursor-pointer kafal-press ${
                  isFavorite
                    ? 'shadow-xs'
                    : 'kafal-elevated border-[var(--border-hairline)] hover:border-[var(--border-ink)]'
                }`}
              >
                <PulsingHeartIcon
                  key={track.id}
                  isLiked={isFavorite}
                  className="w-[17px] h-[17px]"
                />
                <span>{isFavorite ? 'Liked' : 'Like'}</span>
              </button>

              <button
                type="button"
                onClick={handleVaultSaveClick}
                aria-label={
                  isSavedInVault ? 'Saved in Vault' : 'Save track to Vault'
                }
                aria-pressed={isSavedInVault}
                title={isSavedInVault ? 'Saved in Vault' : 'Save to Vault'}
                style={
                  isSavedInVault
                    ? {
                        backgroundColor: dynamicTheme.accentSoftBg,
                        borderColor: dynamicTheme.accentSoftBorder,
                        color: dynamicTheme.accentText,
                      }
                    : {
                        color: dynamicTheme.primaryText,
                      }
                }
                className={`min-h-[44px] px-4 rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors duration-300 cursor-pointer kafal-press ${
                  isSavedInVault
                    ? 'shadow-xs'
                    : 'kafal-elevated border-[var(--border-hairline)] hover:border-[var(--border-ink)]'
                }`}
              >
                {isSavedInVault ? (
                  <BookmarkCheck className="w-[17px] h-[17px] shrink-0" />
                ) : (
                  <BookmarkPlus className="w-[17px] h-[17px] shrink-0" />
                )}
                <span>{isSavedInVault ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            {/* Full-Width Interactive Seek Slider (>=44px touch target & high contrast) */}
            <div className="space-y-1">
              <div className="relative h-11 flex items-center select-none touch-none">
                <div
                  className="w-full h-2 rounded-full ring-1 ring-inset ring-[var(--border-hairline)] overflow-hidden pointer-events-none"
                  style={{ backgroundColor: dynamicTheme.progressTrackBg }}
                >
                  <div
                    className="h-full rounded-full transition-[width,background-color] duration-150 ease-linear"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: dynamicTheme.accentSolid,
                    }}
                  />
                </div>
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[18px] h-[18px] rounded-full bg-[var(--bg-card)] shadow-[0_2px_8px_rgba(0,0,0,0.28)] transition-transform ${
                    dragTime !== null ? 'scale-125' : ''
                  }`}
                  style={{
                    left: `${progressPct}%`,
                    border: `3px solid ${dynamicTheme.accentSolid}`,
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
                  }}
                  onPointerUp={(e) => {
                    const next = Number(e.currentTarget.value);
                    commitSeekPosition(next);
                  }}
                  onKeyUp={(e) => {
                    if (
                      e.key === 'ArrowLeft' ||
                      e.key === 'ArrowRight' ||
                      e.key === 'Home' ||
                      e.key === 'End'
                    ) {
                      commitSeekPosition(Number(e.currentTarget.value));
                    }
                  }}
                  onBlur={() => {
                    if (dragTime !== null) {
                      commitSeekPosition(dragTime);
                    }
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                />
              </div>

              <div
                style={{ color: dynamicTheme.secondaryText }}
                className="flex items-center justify-between text-xs font-semibold kafal-tabular -mt-1.5"
              >
                <span>{formatTime(displayTime)}</span>
                <span>{formatTime(effectiveDuration)}</span>
              </div>
            </div>
          </div>

          {/* =============================================================== */}
          {/* 4. BALANCED 5-BUTTON TRANSPORT ROW                              */}
          {/*    (Shuffle | Previous | Play/Pause | Next | Repeat)            */}
          {/* =============================================================== */}
          <div className="flex items-center justify-between px-2">
            {/* 1. Shuffle Toggle (with active indicator dot) */}
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={isShuffle}
              title={isShuffle ? 'Shuffle: On' : 'Shuffle: Off'}
              style={
                isShuffle
                  ? {
                      color: dynamicTheme.accentText,
                      backgroundColor: dynamicTheme.accentSoftBg,
                    }
                  : {
                      color: dynamicTheme.secondaryText,
                    }
              }
              className="relative w-11 h-11 rounded-full flex items-center justify-center transition-colors duration-300 cursor-pointer kafal-press"
            >
              <Shuffle className="w-5 h-5" />
              {isShuffle && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: dynamicTheme.accentSolid }}
                />
              )}
            </button>

            {/* 2. Previous Track */}
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous Track"
              title="Previous Track"
              style={{ color: dynamicTheme.primaryText }}
              className="w-12 h-12 rounded-full kafal-elevated border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer kafal-press"
            >
              <SkipBack className="w-5 h-5 fill-current" />
            </button>

            {/* 3. Primary Play / Pause (Prominent Circular Dynamic Accent Button) */}
            <button
              type="button"
              onClick={onPlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause' : 'Play'}
              style={{
                backgroundColor: dynamicTheme.accentSolid,
                color: dynamicTheme.accentOnSolid,
                boxShadow: dynamicTheme.accentShadow,
              }}
              className="w-16 h-16 rounded-full flex items-center justify-center transition-colors duration-500 cursor-pointer kafal-press"
            >
              {isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-0.5" />
              )}
            </button>

            {/* 4. Next Track */}
            <button
              type="button"
              onClick={onNext}
              aria-label="Next Track"
              title="Next Track"
              style={{ color: dynamicTheme.primaryText }}
              className="w-12 h-12 rounded-full kafal-elevated border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer kafal-press"
            >
              <SkipForward className="w-5 h-5 fill-current" />
            </button>

            {/* 5. Repeat Toggle (Off -> Repeat All -> Repeat One) */}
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
              title={
                effectiveRepeatMode === 'off'
                  ? 'Repeat: Off (tap for Repeat All)'
                  : effectiveRepeatMode === 'all'
                    ? 'Repeat: All (tap for Repeat One)'
                    : 'Repeat: One (tap to turn off)'
              }
              style={
                effectiveRepeatMode !== 'off'
                  ? {
                      color: dynamicTheme.accentText,
                      backgroundColor: dynamicTheme.accentSoftBg,
                    }
                  : {
                      color: dynamicTheme.secondaryText,
                    }
              }
              className="relative w-11 h-11 rounded-full flex items-center justify-center transition-colors duration-300 cursor-pointer kafal-press"
            >
              {effectiveRepeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
              {effectiveRepeatMode !== 'off' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1.5 w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: dynamicTheme.accentSolid }}
                />
              )}
            </button>
          </div>

          {/* =============================================================== */}
          {/* 5. EQUAL-WIDTH 2-TAB PILL BAR (Up Next | Artist)                */}
          {/* =============================================================== */}
          <div ref={tabsAnchorRef} className="pt-1 space-y-4">
            <div
              role="tablist"
              aria-label="Now Playing sections"
              style={{
                backgroundColor: dynamicTheme.tabTrackBg,
                borderColor: dynamicTheme.tabTrackBorder,
              }}
              className="relative grid grid-cols-2 p-1 rounded-full border transition-colors duration-500"
            >
              {/* Single uniform elevated active pill across Light & Dark themes */}
              <div
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/2)] rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  transform: `translateX(${activeTabIndex * 100}%)`,
                  backgroundColor: dynamicTheme.tabActiveBg,
                  border: `1px solid ${dynamicTheme.tabActiveBorder}`,
                  boxShadow: isDark
                    ? '0 2px 10px rgba(0, 0, 0, 0.38)'
                    : '0 2px 8px rgba(12, 27, 36, 0.10)',
                }}
              />

              {TAB_ITEMS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`now-playing-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`now-playing-panel-${tab.id}`}
                    onClick={() => handleSelectTab(tab.id)}
                    style={{
                      color: active
                        ? dynamicTheme.primaryText
                        : dynamicTheme.secondaryText,
                    }}
                    className="relative z-10 min-h-[44px] w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-full text-xs sm:text-[13px] font-bold whitespace-nowrap transition-colors cursor-pointer kafal-press"
                  >
                    <span
                      style={active ? { color: dynamicTheme.accentText } : undefined}
                      className="inline-flex items-center justify-center shrink-0 transition-colors duration-300"
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                    </span>
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* ============================================================= */}
            {/* TAB 1: UP NEXT QUEUE & MIX                                    */}
            {/* ============================================================= */}
            {activeTab === 'queue' && (
              <div
                key="queue"
                role="tabpanel"
                id="now-playing-panel-queue"
                aria-labelledby="now-playing-tab-queue"
                className="space-y-3.5 animate-fade-in-up pb-6"
              >
                {/* Track Radio / Mix Card */}
                <div className="p-4 rounded-2xl kafal-card space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div
                        style={{ color: dynamicTheme.accentText }}
                        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em] transition-colors duration-300"
                      >
                        <Wand2 className="w-3.5 h-3.5 shrink-0" />
                        <span className="break-words">
                          {matchingActiveMix
                            ? suggestedMixPreview.isPahadiMix
                              ? 'Active Pahadi Mix'
                              : 'Active Track Radio Mix'
                            : suggestedMixPreview.badgeLabel}
                        </span>
                      </div>
                      <p className="font-display text-sm font-extrabold kafal-text-primary leading-snug break-words">
                        {suggestedMixPreview.title}
                      </p>
                      <p className="text-xs kafal-text-secondary leading-snug break-words">
                        {suggestedMixPreview.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onGeneratePahadiMix(true)}
                        style={{
                          backgroundColor: dynamicTheme.accentSolid,
                          color: dynamicTheme.accentOnSolid,
                        }}
                        className="min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press whitespace-nowrap transition-colors duration-300 shadow-xs"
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
                          className="min-h-[40px] px-3 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer kafal-press"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between px-1">
                  <h4 className="font-display text-[11px] font-bold uppercase tracking-[0.09em] kafal-text-secondary kafal-tabular">
                    {isWrappingToStart
                      ? `Up Next · Wraps to Start (${displayedUpNextEntries.length})`
                      : `Up Next · ${trackLangLabel} Queue (${displayedUpNextEntries.length})`}
                  </h4>
                  {activeQueue.length > 0 && safeQueueIndex >= 0 && (
                    <span className="text-[11px] font-semibold kafal-text-secondary kafal-tabular">
                      {safeQueueIndex + 1} / {activeQueue.length}
                    </span>
                  )}
                </div>

                {displayedUpNextEntries.length === 0 ? (
                  <div className="kafal-card rounded-2xl p-5 text-center space-y-1.5">
                    <p className="text-xs font-bold kafal-text-primary">
                      Playing in {trackLangLabel} queue
                    </p>
                    <p className="text-xs kafal-text-secondary">
                      Tap Play Mix above or browse Explore to add more {trackLangLabel} tracks.
                    </p>
                  </div>
                ) : (
                  <div className="kafal-card rounded-2xl overflow-hidden divide-y divide-[var(--border-hairline)]">
                    {displayedUpNextEntries.map(({ track: qt, queueIndex }, i) => {
                      const qtParsed = parseTrackEntities(qt);
                      const qtLang = getTrackLanguageLabel(qt);
                      const qtYear = cleanMeta(qt.releaseYear);
                      const showLang =
                        qtLang &&
                        !/^(independent|unknown|unmapped|global)$/i.test(qtLang);
                      const qtMetaLine = [
                        qtParsed.displayArtistLine,
                        showLang ? qtLang : '',
                        qtYear,
                      ]
                        .filter(Boolean)
                        .join(' · ');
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
                          className="w-full min-h-[60px] flex items-center gap-3 p-3 text-left hover:bg-[var(--bg-elevated)]/70 transition-colors cursor-pointer kafal-press"
                        >
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="w-5 text-[11px] font-semibold kafal-text-secondary text-right kafal-tabular">
                              {i + 1}
                            </span>
                            <TrackArtwork
                              trackId={qt.id}
                              videoId={qt.youtubeId}
                              thumbnailUrl={qt.thumbnailUrl}
                              region={qt.region}
                              alt={qtParsed.cleanTitle}
                              artist={qtParsed.primaryArtist}
                              className="w-11 h-11 rounded-xl shrink-0 border border-[var(--border-hairline)]"
                            />
                          </div>

                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="font-display text-[13px] font-bold kafal-text-primary leading-snug truncate">
                              {qtParsed.cleanTitle}
                            </p>
                            {qtMetaLine && (
                              <p className="text-xs kafal-text-secondary leading-snug truncate kafal-tabular">
                                {qtMetaLine}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ============================================================= */}
            {/* TAB 3: ARTIST BIO, HIGHLIGHTS & QUICK-PLAY TOP TRACKS         */}
            {/* ============================================================= */}
            {activeTab === 'biography' && (() => {
              // Build strictly genuine, non-duplicated artist stat items (omit empty/placeholder metrics)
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
                verifiedPrimaryArtist && !isBoilerplateText(primaryArtistProfile.bio)
                  ? primaryArtistProfile.bio
                  : '';

              return (
                <div
                  key="biography"
                  role="tabpanel"
                  id="now-playing-panel-biography"
                  aria-labelledby="now-playing-tab-biography"
                  className="space-y-3.5 animate-fade-in-up pb-6"
                >
                  <div className="p-4 rounded-2xl kafal-card space-y-3.5">
                    <div className="flex items-start justify-between flex-wrap gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <VerifiedArtistAvatar
                          verifiedArtist={verifiedPrimaryArtist}
                          displayName={primaryArtistProfile.name}
                          extendedCoverUrl={primaryExtendedMeta?.coverImageUrl}
                          sizeClass="w-14 h-14"
                          textClass="text-base"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p
                            style={{ color: dynamicTheme.accentText }}
                            className="text-[11px] font-bold uppercase tracking-[0.09em] transition-colors duration-300"
                          >
                            {!isUnmappedLanguage
                              ? `${trackLangLabel} Artist`
                              : 'Artist'}
                          </p>
                          <h4 className="font-display text-base font-extrabold kafal-text-primary leading-snug break-words">
                            {primaryArtistProfile.name}
                          </h4>
                          {primaryArtistProfile.roleTitle &&
                            primaryArtistProfile.roleTitle.toLowerCase() !==
                              `${trackLangLabel} artist`.toLowerCase() && (
                              <p className="text-xs font-medium kafal-text-secondary leading-snug break-words">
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
                            backgroundColor: dynamicTheme.accentSoftBg,
                            borderColor: dynamicTheme.accentSoftBorder,
                            color: dynamicTheme.accentText,
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-300 kafal-press"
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
                            className="p-3 rounded-xl kafal-elevated text-center"
                          >
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] kafal-text-secondary">
                              {stat.label}
                            </p>
                            <p className="text-xs font-bold kafal-text-primary mt-1 kafal-tabular leading-snug break-words">
                              {stat.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {genuineBio && (
                      <p className="text-xs sm:text-[13px] kafal-text-primary leading-relaxed break-words">
                        {genuineBio}
                      </p>
                    )}

                    <div className="pt-2.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 flex-wrap text-xs">
                      {originLocation ? (
                        <span className="inline-flex items-center gap-1.5 kafal-text-secondary">
                          <MapPin
                            style={{ color: dynamicTheme.accentText }}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                          <span className="break-words">{originLocation}</span>
                        </span>
                      ) : parsedEntities.labelOrChannel ? (
                        <span className="kafal-text-secondary break-words">
                          Released via{' '}
                          <span className="font-semibold kafal-text-primary">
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
                        style={{ color: dynamicTheme.accentText }}
                        className="inline-flex items-center gap-1 font-semibold hover:underline shrink-0"
                      >
                        <span>Original Channel</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>

                  {featuredCollaborators.length > 0 && (
                    <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                      <h4
                        style={{ color: dynamicTheme.accentText }}
                        className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                      >
                        Featured Artists
                      </h4>
                      <div className="space-y-2">
                        {featuredCollaborators.map((coArtist) => (
                          <div
                            key={coArtist.name}
                            className="p-3 rounded-xl kafal-elevated flex items-center justify-between gap-3"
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
                                <p className="text-xs sm:text-[13px] font-bold kafal-text-primary break-words leading-snug">
                                  {coArtist.name}
                                </p>
                                <p className="text-[11px] font-medium kafal-text-secondary break-words leading-snug">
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
                                className="min-h-[36px] px-3 rounded-lg kafal-card border border-[var(--border-hairline)] text-xs font-semibold kafal-text-primary cursor-pointer shrink-0 kafal-press"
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
                    <div className="p-4 rounded-2xl kafal-card space-y-2.5">
                      <h4
                        style={{ color: dynamicTheme.accentText }}
                        className="font-display text-[11px] font-bold uppercase tracking-[0.09em]"
                      >
                        Track Credits
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {cleanCredits.map((credit) => (
                          <div
                            key={credit.label}
                            className="p-3 rounded-xl kafal-elevated space-y-1 min-w-0"
                          >
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] kafal-text-secondary">
                              {credit.label}
                            </p>
                            <p className="text-xs sm:text-[13px] font-semibold kafal-text-primary break-words leading-snug">
                              {credit.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-4 rounded-2xl kafal-card space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.09em] kafal-text-primary">
                        <Music
                          style={{ color: dynamicTheme.accentText }}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span className="kafal-tabular break-words">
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
                          style={{ color: dynamicTheme.accentText }}
                          className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
                        >
                          See All
                        </button>
                      )}
                    </div>

                    {artistCatalogTracks.length > 0 ? (
                      <div className="space-y-2">
                        {artistCatalogTracks.slice(0, 8).map((at, idx) => {
                          const isCurrent = at.id === track.id;
                          const isPlayingThis = isCurrent && isPlaying;
                          const atParsed = parseTrackEntities(at);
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
                              style={
                                isCurrent
                                  ? {
                                      backgroundColor: dynamicTheme.accentSoftBg,
                                      borderColor: dynamicTheme.accentSoftBorder,
                                    }
                                  : undefined
                              }
                              className={`w-full min-h-[56px] flex items-center gap-2.5 p-2.5 rounded-xl text-left transition-colors cursor-pointer kafal-press border ${
                                isCurrent
                                  ? 'shadow-xs'
                                  : 'kafal-elevated border-transparent hover:opacity-95'
                              }`}
                            >
                              <span className="w-5 text-[11px] font-semibold kafal-text-secondary text-right kafal-tabular shrink-0">
                                {idx + 1}
                              </span>
                              <TrackArtwork
                                trackId={at.id}
                                videoId={at.youtubeId}
                                thumbnailUrl={at.thumbnailUrl}
                                region={at.region}
                                alt={atParsed.cleanTitle}
                                artist={atParsed.primaryArtist}
                                isActive={isCurrent}
                                isPlaying={isPlayingThis}
                                showEqualizer={true}
                                className="w-10 h-10 rounded-lg shrink-0"
                              />
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="font-display text-xs sm:text-[13px] font-bold kafal-text-primary leading-snug truncate">
                                  {atParsed.cleanTitle}
                                </p>
                                {metaLine && (
                                  <p className="text-[11px] kafal-text-secondary leading-snug truncate">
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
                                    ? `Pause ${atParsed.cleanTitle}`
                                    : `Play ${atParsed.cleanTitle}`
                                }
                                style={
                                  isCurrent
                                    ? {
                                        backgroundColor: dynamicTheme.accentSolid,
                                        color: dynamicTheme.accentOnSolid,
                                      }
                                    : {
                                        color: dynamicTheme.accentText,
                                      }
                                }
                                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-300 kafal-press ${
                                  isCurrent ? 'shadow-xs' : 'kafal-card'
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
                      <div className="p-3 rounded-xl kafal-elevated flex items-center justify-between gap-3">
                        <p className="text-xs kafal-text-secondary leading-snug break-words">
                          Discover more live tracks by {primaryArtistProfile.name}.
                        </p>
                        <a
                          href={channelLink.url}
                          target="_blank"
                          rel="noopener"
                          style={{
                            backgroundColor: dynamicTheme.accentSolid,
                            color: dynamicTheme.accentOnSolid,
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
          </div>
        </div>
      </motion.aside>

      {/* Overflow Menu (MoreVertical) Bottom Sheet */}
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
        dynamicAccentSolid={dynamicTheme.accentSolid}
        dynamicAccentOnSolid={dynamicTheme.accentOnSolid}
        dynamicAccentText={dynamicTheme.accentText}
      />
    </>
  );
};
