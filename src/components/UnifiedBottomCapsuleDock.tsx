import React, { memo, useRef } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
} from 'motion/react';
import {
  Compass,
  Pause,
  Play,
  PlaySquare,
  SkipBack,
  SkipForward,
  User,
  Users,
  X,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { usePlaybackProgress } from '../utils/playbackProgressStore';

export type CapsuleNavTabId = 'explore' | 'artists' | 'media-player' | 'profile';

interface PulseProgressHairlineProps {
  trackDurationSeconds?: number;
  onSeek?: (newTimeSeconds: number) => void;
}

/**
 * Isolated 60fps coral-crimson (#FF3B5C) progress hairline subscribing directly
 * to playbackProgressStore using GPU-composited `transform: scaleX(...)`.
 */
const PulseProgressHairline: React.FC<PulseProgressHairlineProps> = memo(
  ({ trackDurationSeconds, onSeek }) => {
    const { currentTime, duration } = usePlaybackProgress(true);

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

    const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!onSeek || effectiveDuration <= 0) return;
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0) return;
      const ratio = Math.min(
        1,
        Math.max(0, (e.clientX - rect.left) / rect.width)
      );
      onSeek(ratio * effectiveDuration);
    };

    return (
      <div
        onClick={handleSeekClick}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={Math.round(effectiveDuration)}
        aria-valuenow={Math.round(currentTime)}
        aria-label="Track playback progress"
        className="w-full h-[2px] bg-black/10 dark:bg-white/10 overflow-hidden cursor-pointer"
      >
        <div
          className="w-full h-full bg-[#FF3B5C] origin-left will-change-transform transition-transform duration-150 ease-linear"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>
    );
  }
);

PulseProgressHairline.displayName = 'PulseProgressHairline';

interface UnifiedBottomCapsuleDockProps {
  activeTab: CapsuleNavTabId;
  onSelectTab: (tab: CapsuleNavTabId) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  isNowPlayingOpen: boolean;
  onOpenFullPlayer: () => void;
  onPlayPause: () => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onDismissPlayer?: () => void;
  onSeek?: (newTimeSeconds: number) => void;
}

const NAV_TABS: ReadonlyArray<{
  id: CapsuleNavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'explore', label: 'Explore', icon: Compass },
  { id: 'artists', label: 'Artists', icon: Users },
  { id: 'media-player', label: 'Media Player', icon: PlaySquare },
  { id: 'profile', label: 'Profile', icon: User },
];

export const UnifiedBottomCapsuleDock: React.FC<
  UnifiedBottomCapsuleDockProps
> = ({
  activeTab,
  onSelectTab,
  currentTrack,
  isPlaying,
  isNowPlayingOpen,
  onOpenFullPlayer,
  onPlayPause,
  onNextTrack,
  onPreviousTrack,
  onDismissPlayer,
  onSeek,
}) => {
  const swipeX = useMotionValue(0);
  const swipeY = useMotionValue(0);
  const [swipeHint, setSwipeHint] = React.useState<'prev' | 'next' | 'dismiss' | null>(null);
  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    active: boolean;
    didSwipe: boolean;
    axis: 'none' | 'x' | 'y';
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    active: false,
    didSwipe: false,
    axis: 'none',
  });

  const showPlayerStrip = Boolean(currentTrack && !isNowPlayingOpen);
  const parsedCurrent = currentTrack ? parseTrackEntities(currentTrack) : null;
  const displayTitle =
    parsedCurrent?.cleanTitle || currentTrack?.title || 'Now Playing';
  const displayArtist =
    parsedCurrent?.displayArtistLine || currentTrack?.artist || '';

  const resetSwipeSpring = () => {
    setSwipeHint(null);
    animate(swipeX, 0, {
      type: 'spring',
      stiffness: 460,
      damping: 32,
      mass: 0.7,
    });
    animate(swipeY, 0, {
      type: 'spring',
      stiffness: 460,
      damping: 32,
      mass: 0.7,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      active: true,
      didSwipe: false,
      axis: 'none',
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const dx = e.clientX - gestureRef.current.startX;
    const dy = e.clientY - gestureRef.current.startY;
    if (gestureRef.current.axis === 'none') {
      if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) {
        gestureRef.current.axis = 'x';
      } else if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        gestureRef.current.axis = 'y';
      }
    }
    if (gestureRef.current.axis === 'x') {
      gestureRef.current.didSwipe = true;
      swipeX.set(Math.max(-68, Math.min(68, dx * 0.55)));
      setSwipeHint(dx < -26 ? 'next' : dx > 26 ? 'prev' : null);
    } else if (gestureRef.current.axis === 'y' && dy > 0 && onDismissPlayer) {
      gestureRef.current.didSwipe = true;
      swipeY.set(Math.min(54, dy * 0.6));
      setSwipeHint(dy > 32 ? 'dismiss' : null);
    }
  };

  const scheduleSwipeReset = () => {
    window.setTimeout(() => {
      gestureRef.current.didSwipe = false;
    }, 0);
  };

  const finalizeGesture = (clientX: number, clientY: number) => {
    if (!gestureRef.current.active) return;
    const dx = clientX - gestureRef.current.startX;
    const dy = clientY - gestureRef.current.startY;
    gestureRef.current.active = false;
    gestureRef.current.pointerId = null;
    gestureRef.current.axis = 'none';
    resetSwipeSpring();

    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy < -30) {
        gestureRef.current.didSwipe = true;
        onOpenFullPlayer();
        scheduleSwipeReset();
        return;
      }
      if (dy > 44 && onDismissPlayer) {
        gestureRef.current.didSwipe = true;
        onDismissPlayer();
        scheduleSwipeReset();
        return;
      }
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < -44) {
        gestureRef.current.didSwipe = true;
        onNextTrack();
      } else if (dx > 44) {
        gestureRef.current.didSwipe = true;
        onPreviousTrack();
      }
    }
    scheduleSwipeReset();
  };

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 pointer-events-none flex flex-col"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {/* Docked Frosted Mini-Player directly above bottom nav bar */}
      <AnimatePresence initial={false}>
        {showPlayerStrip && currentTrack && (
          <motion.div
            key="obsidian-mini-player"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finalizeGesture(e.clientX, e.clientY)}
            onPointerCancel={() => {
              gestureRef.current.active = false;
              gestureRef.current.pointerId = null;
              gestureRef.current.didSwipe = false;
              gestureRef.current.axis = 'none';
              resetSwipeSpring();
            }}
            style={{ y: swipeY }}
            className="relative pointer-events-auto mx-2.5 sm:mx-auto sm:w-full sm:max-w-2xl mb-1.5 rounded-2xl overflow-hidden backdrop-blur-2xl bg-white/92 dark:bg-[#141417]/90 border border-black/[0.08] dark:border-white/[0.08] shadow-[0_12px_32px_rgba(9,9,11,0.12)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.65)] select-none touch-none"
          >
            {/* Subtle Swipe Action Cue */}
            {swipeHint && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#FF3B5C]/12 backdrop-blur-[2px]"
              >
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#09090B]/85 text-white text-[11px] font-bold shadow-md">
                  {swipeHint === 'next' && (
                    <>
                      <SkipForward className="w-3.5 h-3.5 fill-current text-[#FF3B5C]" />
                      <span>Next</span>
                    </>
                  )}
                  {swipeHint === 'prev' && (
                    <>
                      <SkipBack className="w-3.5 h-3.5 fill-current text-[#FF3B5C]" />
                      <span>Previous</span>
                    </>
                  )}
                  {swipeHint === 'dismiss' && (
                    <>
                      <X className="w-3.5 h-3.5 text-[#FF3B5C]" />
                      <span>Dismiss</span>
                    </>
                  )}
                </span>
              </div>
            )}

            <motion.div
              style={{ x: swipeX }}
              className="px-2.5 py-2 flex items-center gap-2.5 will-change-transform"
            >
              {/* Tappable Track Identity -> Full-Screen Player */}
              <button
                type="button"
                onClick={() => {
                  if (gestureRef.current.didSwipe) {
                    gestureRef.current.didSwipe = false;
                    return;
                  }
                  onOpenFullPlayer();
                }}
                aria-label={`Open Now Playing for ${displayTitle} by ${displayArtist}`}
                className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] rounded-xl"
              >
                <SafeCoverImage
                  trackId={currentTrack.id}
                  videoId={currentTrack.youtubeId}
                  src={currentTrack.thumbnailUrl}
                  title={displayTitle}
                  artist={parsedCurrent?.primaryArtist}
                  alt={displayTitle}
                  variant="tile"
                  loading="eager"
                  className="w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-[#EFEFF1] dark:bg-[#1C1C21]"
                  imgClassName="w-full h-full object-cover object-center"
                />

                <div className="min-w-0 flex-1">
                  <p className="font-display text-[13.5px] font-bold text-[#09090B] dark:text-white truncate leading-tight">
                    {displayTitle}
                  </p>
                  <p className="text-[12px] text-[#52525B] dark:text-[#A1A1AA] truncate leading-tight mt-0.5">
                    {displayArtist}
                  </p>
                </div>
              </button>

              {/* Clean Play/Pause + Next Icons */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPause();
                  }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-11 h-11 rounded-full text-[#09090B] dark:text-white hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNextTrack();
                  }}
                  aria-label="Next track"
                  className="w-11 h-11 rounded-full text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
              </div>
            </motion.div>

            {/* Razor-Thin Coral-Crimson (#FF3B5C) Progress Hairline */}
            <PulseProgressHairline
              trackDurationSeconds={currentTrack.durationSeconds}
              onSeek={onSeek}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Frosted Glass Bottom Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="pointer-events-auto w-full backdrop-blur-2xl bg-white/85 dark:bg-[#09090B]/80 border-t border-black/[0.08] dark:border-white/10"
      >
        <div className="max-w-2xl mx-auto px-2 h-16 grid grid-cols-4 items-center">
          {NAV_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] rounded-xl ${
                  active
                    ? 'text-[#E11D48] dark:text-[#FF3B5C]'
                    : 'text-[#71717A] hover:text-[#09090B] dark:hover:text-[#A1A1AA]'
                }`}
              >
                <Icon
                  className={`w-[22px] h-[22px] transition-transform duration-150 ${
                    active ? 'stroke-[2.25] scale-105' : 'stroke-[1.75]'
                  }`}
                />
                <span className="text-[10.5px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
