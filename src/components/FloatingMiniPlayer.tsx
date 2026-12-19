import React, { memo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { SourceBadge } from './SourceBadge';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { usePlaybackProgress } from '../utils/playbackProgressStore';
import { BottomNavStyle } from '../utils/settingsStorage';

interface MiniPlayerProgressBarProps {
  trackDurationSeconds?: number;
  propCurrentTime?: number;
  propDuration?: number;
  trackBg: string;
  accentSolid: string;
  heightClass: string;
  onSeek?: (newTimeSeconds: number) => void;
}

const MiniPlayerProgressBar: React.FC<MiniPlayerProgressBarProps> = memo(
  ({
    trackDurationSeconds,
    propCurrentTime,
    propDuration,
    trackBg,
    accentSolid,
    heightClass,
    onSeek,
  }) => {
    const progress = usePlaybackProgress(true);
    const currentTime =
      typeof propCurrentTime === 'number' ? propCurrentTime : progress.currentTime;
    const duration =
      typeof propDuration === 'number' ? propDuration : progress.duration;

    const fullTrackDuration =
      typeof trackDurationSeconds === 'number' && trackDurationSeconds >= 45
        ? trackDurationSeconds
        : 0;
    const effectiveDuration =
      duration > 0 && !(duration <= 35 && fullTrackDuration >= 45)
        ? duration
        : fullTrackDuration || 240;
    const progressRatio = Math.min(
      1,
      Math.max(0, effectiveDuration > 0 ? currentTime / effectiveDuration : 0)
    );
    const progressPct = progressRatio * 100;

    const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!onSeek || effectiveDuration <= 0) return;
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      onSeek(ratio * effectiveDuration);
    };

    return (
      <div
        onClick={handleClick}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(effectiveDuration)}
        aria-valuenow={Math.round(currentTime)}
        aria-label="Track playback progress"
        style={{ backgroundColor: trackBg }}
        className={`w-full ${heightClass} cursor-pointer`}
      >
        <div
          className="h-full transition-[width,background-color] duration-200 ease-linear"
          style={{
            width: `${progressPct}%`,
            backgroundColor: accentSolid,
          }}
        />
      </div>
    );
  }
);

MiniPlayerProgressBar.displayName = 'MiniPlayerProgressBar';

interface FloatingMiniPlayerProps {
  isDark?: boolean;
  bottomNavStyle?: BottomNavStyle;
  isNowPlayingOpen?: boolean;
  isMiniPlayerCollapsed?: boolean;
  onToggleCollapse?: (collapsed: boolean) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  isFavorite: boolean;
  currentTime?: number;
  duration?: number;
  onOpenFullPlayer: () => void;
  onPlayPause: () => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onDismissPlayer?: () => void;
  onSeek?: (newTimeSeconds: number) => void;
}

const CAPSULE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

export const FloatingMiniPlayer: React.FC<FloatingMiniPlayerProps> = ({
  isDark = false,
  bottomNavStyle = 'full-docked',
  isNowPlayingOpen = false,
  isMiniPlayerCollapsed: controlledCollapsed,
  onToggleCollapse,
  currentTrack,
  isPlaying,
  isFavorite,
  currentTime: propCurrentTime,
  duration: propDuration,
  onOpenFullPlayer,
  onPlayPause,
  onNextTrack,
  onPreviousTrack,
  onToggleFavorite,
  onSeek,
}) => {
  const dynamicTheme = useDynamicTrackTheme(currentTrack, isDark);
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed =
    controlledCollapsed !== undefined ? controlledCollapsed : internalCollapsed;

  const setCollapsed = (next: boolean) => {
    setInternalCollapsed(next);
    onToggleCollapse?.(next);
  };

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    active: boolean;
    didSwipe: boolean;
  }>({ startX: 0, startY: 0, active: false, didSwipe: false });

  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);

  if (!currentTrack) return null;

  const parsedCurrent = parseTrackEntities(currentTrack);
  const displayTitle = parsedCurrent.cleanTitle || currentTrack.title;
  const displayArtist = parsedCurrent.displayArtistLine || currentTrack.artist;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    gestureRef.current = {
      startX: t.clientX,
      startY: t.clientY,
      active: true,
      didSwipe: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - gestureRef.current.startX;
    const dy = t.clientY - gestureRef.current.startY;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
      gestureRef.current.didSwipe = true;
      setIsSwiping(true);
      setDragOffsetX(Math.max(-56, Math.min(56, dx * 0.45)));
      setDragOffsetY(0);
    } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      gestureRef.current.didSwipe = true;
      setIsSwiping(true);
      setDragOffsetY(Math.max(-36, Math.min(36, dy * 0.45)));
      setDragOffsetX(0);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const changed = e.changedTouches[0];
    const dx = changed ? changed.clientX - gestureRef.current.startX : 0;
    const dy = changed ? changed.clientY - gestureRef.current.startY : 0;
    gestureRef.current.active = false;
    setIsSwiping(false);
    setDragOffsetX(0);
    setDragOffsetY(0);

    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy > 42) {
        setCollapsed(true);
        return;
      }
      if (dy < -32) {
        onOpenFullPlayer();
        return;
      }
    } else if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < -48) {
        onNextTrack();
      } else if (dx > 48) {
        onPreviousTrack();
      }
    }
  };

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleFavorite(e);
  };

  const isFloatingNav = bottomNavStyle === 'floating-pill';
  const bottomDockOffset = isFloatingNav
    ? 'calc(84px + env(safe-area-inset-bottom, 0px))'
    : 'calc(66px + env(safe-area-inset-bottom, 0px))';

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!isNowPlayingOpen &&
        (isCollapsed ? (
          /* =============================================================== */
          /* 2. COMPACT DOCKED BAR (Flush or Floating Above Bottom Nav Bar)  */
          /* =============================================================== */
          <motion.div
            key="mini-collapsed-dock"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 14 }}
            transition={CAPSULE_SPRING}
            className={`fixed z-[45] bg-[var(--bg-surface)] pointer-events-auto overflow-hidden ${
              isFloatingNav
                ? 'inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-[min(92vw,34rem)] rounded-2xl border kafal-hairline shadow-[0_8px_24px_rgba(0,0,0,0.12)] dark:shadow-[0_12px_28px_rgba(0,0,0,0.48)]'
                : 'inset-x-0 border-t kafal-hairline shadow-[0_-4px_16px_rgba(0,0,0,0.06)] dark:shadow-[0_-6px_20px_rgba(0,0,0,0.34)]'
            }`}
            style={{
              bottom: bottomDockOffset,
            }}
          >
            {/* Subtle full-width playback progress hairline along top edge */}
            <MiniPlayerProgressBar
              trackDurationSeconds={currentTrack.durationSeconds}
              propCurrentTime={propCurrentTime}
              propDuration={propDuration}
              trackBg={dynamicTheme.progressTrackBg}
              accentSolid={dynamicTheme.accentSolid}
              heightClass="h-[2.5px]"
              onSeek={onSeek}
            />

            <div className="w-full max-w-5xl mx-auto px-3 sm:px-5 py-1.5 flex items-center justify-between gap-2.5">
              {/* Expand button to restore taller player bar */}
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label={`Expand mini player for ${displayTitle}`}
                title="Expand mini player"
                className="w-8 h-8 rounded-full kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 cursor-pointer kafal-press"
              >
                <ChevronUp className="w-4 h-4" />
              </button>

              {/* Tappable track identity opens Now Playing */}
              <button
                type="button"
                onClick={onOpenFullPlayer}
                aria-label={`Open full screen player for ${displayTitle} by ${displayArtist}`}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                <SafeCoverImage
                  trackId={currentTrack.id}
                  videoId={currentTrack.youtubeId}
                  src={currentTrack.thumbnailUrl}
                  title={displayTitle}
                  artist={parsedCurrent.primaryArtist}
                  alt={displayTitle}
                  variant="tile"
                  loading="eager"
                  className="w-9 h-9 rounded-lg shrink-0 border border-[var(--border-hairline)] shadow-xs"
                  imgClassName="w-full h-full object-cover object-center"
                />

                <div className="min-w-0 flex-1">
                  <p className="font-display text-[12.5px] font-bold kafal-text-primary truncate leading-tight">
                    {displayTitle}
                  </p>
                  <p className="text-[11px] kafal-text-secondary truncate leading-tight mt-0.5">
                    {displayArtist}
                  </p>
                </div>
              </button>

              {/* Right Play/Pause + Next controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPause();
                  }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  style={{
                    backgroundColor: dynamicTheme.accentSolid,
                    color: dynamicTheme.accentOnSolid,
                  }}
                  className="w-9 h-9 rounded-full shadow-xs flex items-center justify-center cursor-pointer transition-colors duration-300 kafal-press"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNextTrack();
                  }}
                  aria-label="Next track"
                  className="w-9 h-9 rounded-full flex items-center justify-center kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          /* =============================================================== */
          /* 1. EXPANDED MINI PLAYER BAR (Opaque Surface Dock Flush Above Nav) */
          /* =============================================================== */
          <motion.div
            key="mini-expanded-bar"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={CAPSULE_SPRING}
            className={`fixed inset-x-0 z-[45] ${
              isFloatingNav
                ? 'pointer-events-none pb-0.5'
                : 'bg-[var(--bg-surface)] border-t kafal-hairline shadow-[0_-4px_18px_rgba(0,0,0,0.05)] dark:shadow-[0_-6px_22px_rgba(0,0,0,0.32)] pt-2 pb-1.5 pointer-events-auto'
            }`}
            style={{
              bottom: bottomDockOffset,
            }}
          >
            <motion.div
              animate={{
                y: dragOffsetY,
                x: dragOffsetX,
                scale: dragOffsetY < -14 ? 1.015 : 1,
              }}
              transition={
                isSwiping
                  ? { type: 'tween', duration: 0.04 }
                  : CAPSULE_SPRING
              }
              className="w-full max-w-2xl mx-auto px-3 pointer-events-auto"
            >
              <div
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchEnd}
                style={{
                  borderColor: dynamicTheme.accentSoftBorder,
                  backgroundImage: `linear-gradient(120deg, ${dynamicTheme.accentSoftBg} 0%, transparent 74%)`,
                }}
                className="relative bg-[var(--bg-card)] rounded-2xl overflow-hidden select-none shadow-[0_8px_24px_-8px_rgba(10,18,26,0.2)] dark:shadow-[0_12px_30px_-8px_rgba(0,0,0,0.65)] border will-change-transform transition-colors duration-300"
              >
                {/* Thin Interactive Progress Bar Along Top Edge */}
                <MiniPlayerProgressBar
                  trackDurationSeconds={currentTrack.durationSeconds}
                  propCurrentTime={propCurrentTime}
                  propDuration={propDuration}
                  trackBg={dynamicTheme.progressTrackBg}
                  accentSolid={dynamicTheme.accentSolid}
                  heightClass="h-[3px]"
                  onSeek={onSeek}
                />

                <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                  {/* Left Collapse Button (ChevronDown) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCollapsed(true);
                    }}
                    aria-label="Collapse mini player to compact docked bar"
                    title="Minimize to compact bar"
                    className="w-9 h-10 rounded-xl flex items-center justify-center kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] shrink-0 cursor-pointer kafal-press"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  {/* Center-Left Tappable Zone: 42px Rounded Square Album Art + Track Title & Artist */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.985 }}
                    onClick={() => {
                      if (gestureRef.current.didSwipe) {
                        gestureRef.current.didSwipe = false;
                        return;
                      }
                      onOpenFullPlayer();
                    }}
                    aria-label={`Open full screen player for ${displayTitle} by ${displayArtist}`}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <SafeCoverImage
                      trackId={currentTrack.id}
                      videoId={currentTrack.youtubeId}
                      src={currentTrack.thumbnailUrl}
                      title={displayTitle}
                      artist={parsedCurrent.primaryArtist}
                      alt={displayTitle}
                      variant="tile"
                      loading="eager"
                      isActive={true}
                      isPlaying={isPlaying}
                      showEqualizer={false}
                      className="w-[42px] h-[42px] rounded-xl shrink-0 border border-[var(--border-hairline)] shadow-xs"
                      imgClassName="w-full h-full object-cover object-center"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[13.5px] font-bold kafal-text-primary truncate leading-snug">
                        {displayTitle}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                        <p className="text-[11.5px] kafal-text-secondary truncate leading-snug">
                          {displayArtist}
                        </p>
                        <SourceBadge track={currentTrack} compact />
                      </div>
                    </div>
                  </motion.button>

                  {/* Right Controls: Heart/Vault Toggle, Circular Play/Pause, Next Track, and Paused Dismiss (×) */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={handleFavoriteClick}
                      style={
                        isFavorite
                          ? { color: dynamicTheme.accentText }
                          : undefined
                      }
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press ${
                        isFavorite
                          ? ''
                          : 'kafal-text-secondary hover:kafal-text-primary'
                      }`}
                      aria-label={
                        isFavorite ? 'Remove from Liked Vault' : 'Save to Liked Vault'
                      }
                    >
                      <PulsingHeartIcon
                        key={currentTrack.id}
                        isLiked={isFavorite}
                        className="w-[18px] h-[18px]"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayPause();
                      }}
                      style={{
                        backgroundColor: dynamicTheme.accentSolid,
                        color: dynamicTheme.accentOnSolid,
                      }}
                      className="w-10 h-10 rounded-full flex items-center justify-center shadow-sm transition-colors duration-300 cursor-pointer kafal-press"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNextTrack();
                      }}
                      className="w-10 h-10 rounded-full flex items-center justify-center kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
                      aria-label="Next track"
                    >
                      <SkipForward className="w-[18px] h-[18px] fill-current" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        ))}
    </AnimatePresence>
  );
};
