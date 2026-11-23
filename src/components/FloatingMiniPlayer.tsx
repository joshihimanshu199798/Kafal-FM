import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';

interface FloatingMiniPlayerProps {
  isDark?: boolean;
  isFullScreenOpen?: boolean;
  currentTrack: Track;
  isPlaying: boolean;
  isFavorite: boolean;
  currentTime: number;
  duration: number;
  onOpenFullPlayer: () => void;
  onPlayPause: () => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
}

const CAPSULE_SPRING = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 32,
  mass: 0.85,
};

export const FloatingMiniPlayer: React.FC<FloatingMiniPlayerProps> = ({
  isFullScreenOpen = false,
  currentTrack,
  isPlaying,
  isFavorite,
  currentTime,
  duration,
  onOpenFullPlayer,
  onPlayPause,
  onNextTrack,
  onPreviousTrack,
  onToggleFavorite,
}) => {
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    active: boolean;
    didSwipe: boolean;
  }>({ startX: 0, startY: 0, active: false, didSwipe: false });

  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [isCollapsedPill, setIsCollapsedPill] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);

  const effectiveDuration =
    duration > 0 ? duration : currentTrack.durationSeconds || 240;
  const progressRatio = Math.min(
    1,
    Math.max(0, effectiveDuration > 0 ? currentTime / effectiveDuration : 0)
  );
  const progressPct = progressRatio * 100;

  // SVG circular progress ring geometry for collapsed corner pill
  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressRatio);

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
      setDragOffsetY(Math.max(-36, Math.min(28, dy * 0.42)));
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
      if (dy > 38) {
        setIsCollapsedPill(true);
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
    setHeartBurst(true);
    window.setTimeout(() => setHeartBurst(false), 360);
    onToggleFavorite(e);
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!isFullScreenOpen && (
        isCollapsedPill ? (
          <motion.div
            key="mini-corner-pill"
            initial={{ opacity: 0, scale: 0.76, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.82, y: -16 }}
            transition={CAPSULE_SPRING}
            className="fixed right-3 z-[45] pointer-events-auto"
            style={{
              bottom: 'calc(84px + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="kafal-card rounded-full p-1.5 pr-2.5 flex items-center gap-2 shadow-xl">
              <button
                type="button"
                onClick={onPlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer kafal-press"
              >
                <svg
                  aria-hidden="true"
                  className="absolute inset-0 w-10 h-10 -rotate-90"
                  viewBox="0 0 40 40"
                >
                  <circle
                    cx="20"
                    cy="20"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--border-hairline)"
                    strokeOpacity="0.3"
                    strokeWidth="2.5"
                  />
                  <circle
                    cx="20"
                    cy="20"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-150 ease-linear"
                  />
                </svg>
                <div className="w-8 h-8 rounded-full overflow-hidden relative">
                  <TrackArtwork
                    trackId={currentTrack.id}
                    videoId={currentTrack.youtubeId}
                    thumbnailUrl={currentTrack.thumbnailUrl}
                    region={currentTrack.region}
                    alt={currentTrack.title}
                    artist={currentTrack.artist}
                    className="w-full h-full rounded-full"
                    imgClassName="w-full h-full object-cover object-center"
                  />
                  <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                    {isPlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenFullPlayer}
                className="text-left max-w-[110px] min-w-0 cursor-pointer"
                aria-label={`Open full player for ${currentTrack.title}`}
              >
                <p className="text-[11px] font-bold kafal-text-primary truncate leading-tight">
                  {currentTrack.title}
                </p>
                <p className="text-[10px] kafal-text-secondary truncate leading-tight mt-0.5">
                  {currentTrack.artist}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setIsCollapsedPill(false)}
                aria-label="Expand mini player"
                className="w-7 h-7 rounded-full kafal-elevated kafal-text-secondary hover:kafal-text-primary flex items-center justify-center cursor-pointer kafal-press"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="mini-capsule"
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{
              opacity: 1,
              y: dragOffsetY,
              x: dragOffsetX,
              scale: dragOffsetY < -14 ? 1.02 : 1,
            }}
            exit={{ opacity: 0, y: -24, scale: 0.95 }}
            transition={
              isSwiping
                ? { type: 'tween', duration: 0.04 }
                : CAPSULE_SPRING
            }
            className="fixed inset-x-0 z-[45] pointer-events-none"
            style={{
              bottom: 'calc(80px + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="w-full max-w-2xl mx-auto pointer-events-auto">
              <div
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={handleTouchEnd}
                className="relative kafal-card rounded-xl mx-3 mb-1.5 overflow-hidden select-none will-change-transform"
                style={{
                  backgroundImage:
                    'linear-gradient(120deg, color-mix(in srgb, var(--accent-primary) 10%, var(--bg-card)) 0%, var(--bg-card) 58%, color-mix(in srgb, var(--accent-highlight) 8%, var(--bg-card)) 100%)',
                }}
              >
                <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                  {/* Subtle Collapse-to-Pill Handle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsCollapsedPill(true);
                    }}
                    aria-label="Collapse mini player to corner pill"
                    title="Collapse mini player"
                    className="w-7 h-9 rounded-lg flex items-center justify-center kafal-text-muted hover:kafal-text-primary shrink-0 cursor-pointer kafal-press"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  {/* Left Tappable Zone: Crisp Artwork Thumbnail + Title & Artist (No Hindi translation line) */}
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
                    aria-label={`Open full player for ${currentTrack.title} by ${currentTrack.artist}`}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <TrackArtwork
                      trackId={currentTrack.id}
                      videoId={currentTrack.youtubeId}
                      thumbnailUrl={currentTrack.thumbnailUrl}
                      region={currentTrack.region}
                      alt={currentTrack.title}
                      artist={currentTrack.artist}
                      isActive={true}
                      isPlaying={isPlaying}
                      showEqualizer={false}
                      className="w-11 h-11 rounded-xl shrink-0 border border-[var(--border-hairline)] shadow-xs"
                      imgClassName="w-full h-full object-cover object-center"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="font-display text-[13.5px] font-bold kafal-text-primary truncate leading-snug">
                        {currentTrack.title}
                      </p>
                      <p className="text-[11.5px] kafal-text-secondary truncate leading-snug mt-0.5">
                        {currentTrack.artist}
                      </p>
                    </div>
                  </motion.button>

                  {/* Right Action Cluster: Heart Toggle, Circular Play/Pause, Next Track */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleFavoriteClick}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer kafal-press ${
                        isFavorite
                          ? 'kafal-highlight-text'
                          : 'kafal-text-secondary hover:kafal-text-primary'
                      }`}
                      aria-label={
                        isFavorite ? 'Remove from favorites' : 'Save to favorites'
                      }
                    >
                      <Heart
                        className={`w-[18px] h-[18px] ${
                          isFavorite ? 'fill-current' : ''
                        } ${heartBurst ? 'animate-heart-pop' : ''}`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayPause();
                      }}
                      className="w-9 h-9 rounded-full kafal-btn-primary flex items-center justify-center cursor-pointer kafal-press"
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

                {/* Bottom Edge: Thin Live Progress Track */}
                <div className="w-full h-[2.5px] bg-[var(--border-hairline)]">
                  <div
                    className="h-full transition-[width] duration-150 ease-linear"
                    style={{
                      width: `${progressPct}%`,
                      background:
                        'linear-gradient(90deg, var(--accent-primary) 0%, var(--accent-highlight) 100%)',
                    }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        )
      )}
    </AnimatePresence>
  );
};
