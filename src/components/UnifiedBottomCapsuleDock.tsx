import React, { memo, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
} from 'motion/react';
import {
  Home,
  Pause,
  Play,
  PlaySquare,
  Search,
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
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';
import { useAudioEngine } from '../playback/useAudioEngine';
import { getCanonicalTrackKey } from '../playback/trackKey';

export type CapsuleNavTabId = 'explore' | 'artists' | 'media-player' | 'profile';

interface MarqueeTextProps {
  text: string;
  className?: string;
}

const MarqueeText: React.FC<MarqueeTextProps> = memo(({ text, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState(0);

  useEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const span = textRef.current;
      if (!container || !span) return;
      const diff = Math.ceil(span.scrollWidth - container.clientWidth);
      setOverflowPx(diff > 3 ? diff + 12 : 0);
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.cancelAnimationFrame(rafId);
    }
    const observer = new ResizeObserver(measure);
    if (containerRef.current) observer.observe(containerRef.current);
    if (textRef.current) observer.observe(textRef.current);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [text]);

  const durationSec = Math.max(5.5, Math.min(15, overflowPx / 20 + 3.5));

  return (
    <div ref={containerRef} className="w-full overflow-hidden whitespace-nowrap">
      <span
        ref={textRef}
        className={`${className} inline-block whitespace-nowrap ${
          overflowPx > 0 ? 'kafal-marquee-animate' : ''
        }`}
        style={
          overflowPx > 0
            ? ({
                '--marquee-offset': `-${overflowPx}px`,
                '--marquee-duration': `${durationSec.toFixed(1)}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </div>
  );
});

MarqueeText.displayName = 'MarqueeText';

interface PulseProgressHairlineProps {
  trackId: string;
  trackDurationSeconds?: number;
  onSeek?: (newTimeSeconds: number) => void;
}

/**
 * Isolated 60fps coral-crimson (#FF3B5C) progress hairline subscribing directly
 * to playbackProgressStore using GPU-composited `transform: scaleX(...)`.
 */
const PulseProgressHairline: React.FC<PulseProgressHairlineProps> = memo(
  ({ trackId, trackDurationSeconds, onSeek }) => {
    const progress = usePlaybackProgress(true);
    const isCurrentTrackSnapshot =
      !progress.trackId || progress.trackId === trackId;

    const fullTrackDuration =
      typeof trackDurationSeconds === 'number' && trackDurationSeconds >= 45
        ? trackDurationSeconds
        : 0;
    const rawDuration = isCurrentTrackSnapshot
      ? progress.duration
      : fullTrackDuration || 240;
    const effectiveDuration =
      rawDuration > 0 && !(rawDuration <= 35 && fullTrackDuration >= 45)
        ? rawDuration
        : fullTrackDuration || 240;
    const safeCurrentTime = isCurrentTrackSnapshot
      ? Math.max(0, progress.currentTime)
      : 0;
    const progressRatio = Math.min(
      1,
      Math.max(
        0,
        effectiveDuration > 0 ? safeCurrentTime / effectiveDuration : 0
      )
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
        aria-valuenow={Math.round(safeCurrentTime)}
        aria-label="Track playback progress"
        className="w-full h-[2px] bg-black/10 dark:bg-white/10 overflow-hidden cursor-pointer"
      >
        <div
          key={trackId}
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
  onOpenSearch?: () => void;
  isYouTubeFallbackActive?: boolean;
  isDark?: boolean;
}

const LEFT_NAV_TABS: ReadonlyArray<{
  id: CapsuleNavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'explore', label: 'Explore', icon: Home },
  { id: 'artists', label: 'Artists', icon: Users },
];

const RIGHT_NAV_TABS: ReadonlyArray<{
  id: CapsuleNavTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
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
  onOpenSearch,
  isYouTubeFallbackActive = false,
  isDark,
}) => {
  const resolvedIsDark =
    typeof isDark === 'boolean'
      ? isDark
      : typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : true;
  const miniTheme = useDynamicTrackTheme(currentTrack, resolvedIsDark);
  const playbackEngine = useAudioEngine();
  const currentTrackKey = currentTrack ? getCanonicalTrackKey(currentTrack) : '';
  const showEngineError = Boolean(
    playbackEngine.errorMessage &&
      (!playbackEngine.trackKey || playbackEngine.trackKey === currentTrackKey)
  );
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
            className="relative pointer-events-auto mx-2.5 sm:mx-auto sm:w-full sm:max-w-lg mb-3 rounded-[26px] overflow-hidden kafal-glass-mini select-none touch-none"
          >
            {/* Reactive Track-Colored Ambient Light Bleeding Inside Liquid-Glass Mini Player */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-6 opacity-80 blur-2xl transition-all duration-700"
              style={{
                background: `radial-gradient(circle at 16% 50%, rgba(${miniTheme.glowPrimaryRgb || '255,59,92'}, ${resolvedIsDark ? 0.36 : 0.28}) 0%, transparent 56%), radial-gradient(circle at 86% 42%, rgba(${miniTheme.glowSecondaryRgb || '168,85,247'}, ${resolvedIsDark ? 0.28 : 0.22}) 0%, transparent 58%)`,
              }}
            />
            {/* Top Specular Glass Rim Sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/75 dark:via-white/45 to-transparent"
            />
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
              className="px-3 py-2.5 flex items-center gap-2.5 will-change-transform"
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
                  key={currentTrack.id}
                  trackId={currentTrack.id}
                  videoId={currentTrack.youtubeId}
                  src={currentTrack.thumbnailUrl}
                  title={displayTitle}
                  artist={parsedCurrent?.primaryArtist}
                  alt={displayTitle}
                  variant="tile"
                  loading="eager"
                  className="w-11 h-11 rounded-[14px] overflow-hidden shrink-0 bg-[#EFEFF1] dark:bg-[#1C1C21]"
                  imgClassName="w-full h-full object-cover object-center"
                />

                <div className="min-w-0 flex-1 overflow-hidden">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MarqueeText
                      key={`title:${currentTrack.id}`}
                      text={displayTitle}
                      className="font-display text-[13.5px] font-bold text-[#09090B] dark:text-white leading-tight"
                    />
                    {isYouTubeFallbackActive && (
                      <span className="text-[10px] font-bold text-[#FF3B5C] whitespace-nowrap shrink-0">
                        · YT
                      </span>
                    )}
                  </div>
                  <MarqueeText
                    key={`artist:${currentTrack.id}`}
                    text={displayArtist}
                    className="text-[12px] text-[#52525B] dark:text-[#A1A1AA] leading-tight mt-0.5"
                  />
                </div>
              </button>

              {/* Sleek Frosted Glass Play/Pause + Circular Next */}
              <div className="relative z-10 flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPause();
                  }}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-12 h-9 rounded-full bg-[#09090B]/88 dark:bg-white/[0.20] backdrop-blur-xl border border-white/25 dark:border-white/30 text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.35),0_6px_18px_-4px_rgba(0,0,0,0.32)] hover:brightness-115 flex items-center justify-center transition-all cursor-pointer active:scale-95"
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
                  aria-label="Next track"
                  className="w-9 h-9 rounded-full bg-white/55 dark:bg-white/[0.12] backdrop-blur-xl border border-white/60 dark:border-white/20 text-[#09090B] dark:text-white shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.7)] dark:shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.2)] hover:brightness-110 flex items-center justify-center transition-all cursor-pointer active:scale-95"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>
              </div>
            </motion.div>

            {showEngineError && (
              <div className="px-3 pb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#FF3B5C]">
                <span className="truncate">{playbackEngine.errorMessage}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void playbackEngine.retryCurrent();
                  }}
                  className="shrink-0 px-2 py-0.5 rounded-full bg-[#FF3B5C]/15 hover:bg-[#FF3B5C]/25 text-[#FF3B5C] cursor-pointer active:scale-95"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Razor-Thin Coral-Crimson (#FF3B5C) Progress Hairline */}
            <PulseProgressHairline
              trackId={currentTrack.id}
              trackDurationSeconds={currentTrack.durationSeconds}
              onSeek={onSeek}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Curved-Notch Bottom Navigation Bar with Floating Center Search Button */}
      <nav
        aria-label="Primary Navigation"
        className="pointer-events-auto relative w-full sm:max-w-[520px] sm:mx-auto h-[72px] select-none"
      >
        {/* Translucent Frosted Glass Backdrop Underlay matching the Notch */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 top-[16px] backdrop-blur-2xl backdrop-saturate-200 -z-10"
          style={{
            maskImage:
              'radial-gradient(circle 34px at 50% 0px, transparent 98%, black 100%)',
            WebkitMaskImage:
              'radial-gradient(circle 34px at 50% 0px, transparent 98%, black 100%)',
          }}
        />
        {/* Sculpted Organic Center-Notch SVG Surface (Translucent Frosted Glass Light + Dark) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 390 72"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full drop-shadow-[0_-10px_28px_rgba(9,9,11,0.12)] dark:drop-shadow-[0_-12px_32px_rgba(0,0,0,0.75)]"
        >
          {/* Translucent Glass Fill + Specular Hairline */}
          <path
            d="M 0 22 C 0 18 3 16 8 16 L 130 16 C 148 16 156 17 164 31 C 172 45 180 56 195 56 C 210 56 218 45 226 31 C 234 17 242 16 260 16 L 382 16 C 387 16 390 18 390 22 L 390 72 L 0 72 Z"
            className="fill-white/56 dark:fill-[#14141C]/58"
          />
          <path
            d="M 0 22 C 0 18 3 16 8 16 L 130 16 C 148 16 156 17 164 31 C 172 45 180 56 195 56 C 210 56 218 45 226 31 C 234 17 242 16 260 16 L 382 16 C 387 16 390 18 390 22"
            fill="none"
            strokeWidth="1.25"
            className="stroke-white/85 dark:stroke-white/[0.22]"
          />
        </svg>

        {/* Translucent safe-area extension directly below the curve so notched phones never show gaps */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 bg-white/56 dark:bg-[#14141C]/58 backdrop-blur-2xl"
          style={{ height: 'env(safe-area-inset-bottom, 0px)' }}
        />

        {/* Floating Glass-Haloed Center Search Button nestled inside the curved cradle */}
        <button
          type="button"
          onClick={() => {
            if (onOpenSearch) {
              onOpenSearch();
            } else {
              onSelectTab('explore');
            }
          }}
          aria-label="Search songs, albums, and artists"
          title="Search"
          style={{
            boxShadow: `0 10px 28px -4px rgba(${miniTheme.glowPrimaryRgb || '255,59,92'}, 0.42), inset 0 1px 0.5px rgba(255,255,255,0.4)`,
          }}
          className="absolute left-1/2 -translate-x-1/2 -top-[4px] z-20 w-[52px] h-[52px] rounded-full bg-[#111116]/90 dark:bg-white/90 backdrop-blur-xl border border-white/25 dark:border-white text-white dark:text-[#09090B] hover:scale-105 active:scale-95 transition-transform duration-150 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
        >
          <Search className="w-[22px] h-[22px] stroke-[2.2]" />
        </button>

        {/* 4 Minimalist Tab Icons Flanking the Center Notch */}
        <div className="relative z-10 h-full pt-4 px-2 grid grid-cols-5 items-center">
          {LEFT_NAV_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                title={label}
                className={`min-h-[44px] flex items-center justify-center cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] rounded-full ${
                  active
                    ? 'text-[#DC2626] dark:text-[#FF3B5C]'
                    : 'text-[#27272A] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-[24px] h-[24px] transition-transform duration-150 ${
                    active
                      ? id === 'explore'
                        ? 'fill-current scale-105'
                        : 'stroke-[2.4] scale-105'
                      : 'stroke-[1.9]'
                  }`}
                />
              </button>
            );
          })}

          {/* Center Cradle Spacer for Floating Search Button */}
          <div aria-hidden="true" />

          {RIGHT_NAV_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-label={label}
                aria-current={active ? 'page' : undefined}
                title={label}
                className={`min-h-[44px] flex items-center justify-center cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] rounded-full ${
                  active
                    ? 'text-[#DC2626] dark:text-[#FF3B5C]'
                    : 'text-[#27272A] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-[24px] h-[24px] transition-transform duration-150 ${
                    active ? 'stroke-[2.4] scale-105' : 'stroke-[1.9]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
