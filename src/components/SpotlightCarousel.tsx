import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import {
  MotionValue,
  animate,
  motion,
  useMotionValue,
  useTransform,
} from 'motion/react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { isVerified2026Track } from '../utils/freshnessEngine';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';

interface SpotlightCarouselProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  isDark?: boolean;
  badgePrefix?: string;
  sectionAriaLabel?: string;
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onPlayPause: () => void;
}

function sanitizeSpotlightTitle(rawTitle: string, artistName?: string): string {
  if (!rawTitle) return 'Untitled Track';

  let clean = rawTitle
    .split('|')[0]
    .replace(
      /\([^)]*(official|video|audio|song|garhwali|kumaoni|jaunsari|uttarakhand|pahadi|full|hd|4k|lyrics|new|20\d{2})[^)]*\)/gi,
      ''
    )
    .replace(/\[[^\]]*\]/g, '')
    .replace(
      /\b(official\s*(music\s*)?(video|audio)|full\s*(hd\s*)?song|new\s*(garhwali|kumaoni|jaunsari|pahadi|uttarakhandi?)\s*song(\s*20\d{2})?|lyrical\s*video|hd\s*video|4k)\b/gi,
      ''
    )
    .replace(/\s*[-–—:]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (artistName) {
    const escapedArtist = artistName
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escapedArtist) {
      clean = clean
        .replace(new RegExp(`\\s*[-–—]\\s*${escapedArtist}$`, 'i'), '')
        .replace(new RegExp(`^${escapedArtist}\\s*[-–—:]\\s*`, 'i'), '')
        .trim();
    }
  }

  const dashParts = clean.split(/\s*[-–—]\s*/).filter(Boolean);
  if (
    dashParts.length >= 2 &&
    dashParts[0].toLowerCase() === dashParts[1].toLowerCase()
  ) {
    clean = dashParts[0];
  }

  return clean || rawTitle.split('|')[0].trim() || rawTitle;
}

/** Smooth circular offset wrapped cleanly into [-total/2, +total/2] */
function wrapCircularOffset(rawDiff: number, total: number): number {
  if (total <= 1) return 0;
  let d = ((rawDiff % total) + total) % total;
  if (d > total / 2) d -= total;
  return d;
}

interface CoverFlowCardProps {
  track: Track;
  index: number;
  total: number;
  pos: MotionValue<number>;
  isCenter: boolean;
  isCurrent: boolean;
  isPlayingThis: boolean;
  isDark: boolean;
  onFocusIndex: (idx: number) => void;
  onPlayCenter: () => void;
  didDragRef: React.MutableRefObject<boolean>;
}

/**
 * Isolated GPU-composited Cover-Flow card subscribing directly to the shared
 * continuous `pos` MotionValue so dragging produces 60-120fps fluid motion
 * across every stacked left & right card with zero React re-renders.
 */
const CoverFlowCard: React.FC<CoverFlowCardProps> = React.memo(
  ({
    track,
    index,
    total,
    pos,
    isCenter,
    isPlayingThis,
    isDark,
    onFocusIndex,
    onPlayCenter,
    didDragRef,
  }) => {
    const parsed = useMemo(() => parseTrackEntities(track), [track]);
    const cleanTitle = useMemo(
      () => parsed.cleanTitle || sanitizeSpotlightTitle(track.title, track.artist),
      [parsed.cleanTitle, track.artist, track.title]
    );

    // Continuous signed circular distance from current drag position
    const offset = useTransform(pos, (p) => wrapCircularOffset(index - p, total));

    // Fan up to ±4 cards seamlessly across both left and right edges
    const x = useTransform(
      offset,
      [-4.6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 4.6],
      [-310, -268, -216, -158, -92, 0, 92, 158, 216, 268, 310]
    );
    const scale = useTransform(
      offset,
      [-4.5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 4.5],
      [0.48, 0.56, 0.65, 0.75, 0.87, 1, 0.87, 0.75, 0.65, 0.56, 0.48]
    );
    const rotateY = useTransform(
      offset,
      [-4, -3, -2, -1, 0, 1, 2, 3, 4],
      [34, 29, 24, 17, 0, -17, -24, -29, -34]
    );
    const opacity = useTransform(
      offset,
      [-4.6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 4.6],
      [0, 0.34, 0.54, 0.76, 0.94, 1, 0.94, 0.76, 0.54, 0.34, 0]
    );
    const zIndex = useTransform(offset, (d) => Math.round(50 - Math.abs(d) * 10));
    const pointerEvents = useTransform(offset, (d) =>
      Math.abs(d) <= 4.15 ? 'auto' : 'none'
    );

    return (
      <motion.div
        data-spotlight-card="true"
        role="button"
        tabIndex={isCenter ? 0 : -1}
        aria-label={
          isCenter
            ? `${isPlayingThis ? 'Pause' : 'Play'} ${cleanTitle} by ${parsed.primaryArtist}`
            : `Focus ${cleanTitle} by ${parsed.primaryArtist}`
        }
        style={{
          x,
          scale,
          rotateY,
          opacity,
          zIndex,
          pointerEvents,
          transformStyle: 'preserve-3d',
          boxShadow: isCenter
            ? isDark
              ? '0 22px 44px -14px rgba(0, 0, 0, 0.88)'
              : '0 18px 36px -14px rgba(9, 9, 11, 0.28)'
            : isDark
              ? '0 14px 26px -12px rgba(0, 0, 0, 0.78)'
              : '0 12px 22px -12px rgba(9, 9, 11, 0.18)',
        }}
        onClick={() => {
          if (didDragRef.current) return;
          if (!isCenter) {
            onFocusIndex(index);
          } else {
            onPlayCenter();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!isCenter) {
              onFocusIndex(index);
            } else {
              onPlayCenter();
            }
          }
        }}
        className={`absolute w-[160px] sm:w-[180px] rounded-[24px] p-1.5 pb-2.5 cursor-pointer backdrop-blur-2xl border will-change-transform ${
          isCenter
            ? 'bg-white/54 dark:bg-[#1E1E2A]/48 border-white/80 dark:border-white/[0.28] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.9)] dark:shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.28)]'
            : 'bg-white/36 dark:bg-[#181822]/40 border-white/55 dark:border-white/[0.15] shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.14)]'
        }`}
      >
        <div className="relative w-full aspect-square rounded-[16px] overflow-hidden bg-[#141417]">
          <SafeCoverImage
            trackId={track.id}
            videoId={track.youtubeId}
            src={track.thumbnailUrl}
            title={cleanTitle}
            artist={parsed.primaryArtist}
            alt={cleanTitle}
            variant="tile"
            loading="eager"
            enableRecovery={false}
            className="w-full h-full pointer-events-none"
            imgClassName="w-full h-full object-cover object-center select-none"
          />

          {isCenter && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (didDragRef.current) return;
                onPlayCenter();
              }}
              aria-label={isPlayingThis ? 'Pause track' : 'Play track'}
              className={`absolute bottom-2 right-2 w-8.5 h-8.5 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform backdrop-blur-md shadow-lg ${
                isPlayingThis
                  ? 'bg-[#10B981] text-white'
                  : 'bg-black/60 hover:bg-black/80 text-white border border-white/20'
              }`}
            >
              {isPlayingThis ? (
                <Pause className="w-3.5 h-3.5 fill-current" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              )}
            </button>
          )}
        </div>

        <div className="pt-2 px-1 text-center min-w-0">
          <p className="font-display font-bold text-[12px] sm:text-[12.5px] text-[#09090B] dark:text-white leading-tight truncate">
            {parsed.primaryArtist || 'Kafal FM'}
          </p>
          <p className="text-[10.5px] font-medium text-[#52525B] dark:text-white/70 leading-tight truncate mt-0.5">
            {cleanTitle}
          </p>
        </div>
      </motion.div>
    );
  }
);

CoverFlowCard.displayName = 'CoverFlowCard';

export const SpotlightCarousel: React.FC<SpotlightCarouselProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  isDark = true,
  sectionAriaLabel = 'Spotlight',
  onSelectTrack,
  onPlayPause,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const pos = useMotionValue(0);
  const animRef = useRef<ReturnType<typeof animate> | null>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startPos: number;
    lastX: number;
    lastTs: number;
    velocityPxMs: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTs: 0,
    velocityPxMs: 0,
  });
  const didDragRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const wheelTimerRef = useRef<number | null>(null);

  // Pull up to 18 unique tracks so both left and right stacks stay richly populated
  const spotlightTracks = useMemo(() => {
    const unique: Track[] = [];
    const seen = new Set<string>();
    for (const t of tracks) {
      if (!isVerified2026Track(t)) continue;
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
      if (unique.length >= 18) break;
    }
    if (unique.length < 15) {
      for (const t of tracks) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          unique.push(t);
        }
        if (unique.length >= 18) break;
      }
    }
    return unique;
  }, [tracks]);

  const total = spotlightTracks.length;
  const safeActiveIndex = total > 0 ? ((activeIndex % total) + total) % total : 0;
  const activeSlideTrack = spotlightTracks[safeActiveIndex] || spotlightTracks[0] || null;
  const ambientTheme = useDynamicTrackTheme(activeSlideTrack, isDark);

  const settleToPosition = useCallback(
    (targetPos: number) => {
      if (total === 0) return;
      animRef.current?.stop();
      const snappedTarget = Math.round(targetPos);
      const nextIdx = ((snappedTarget % total) + total) % total;
      setActiveIndex(nextIdx);
      animRef.current = animate(pos, snappedTarget, {
        type: 'spring',
        stiffness: 220,
        damping: 26,
        mass: 0.78,
      });
    },
    [pos, total]
  );

  const focusIndexShortest = useCallback(
    (targetIdx: number) => {
      if (total === 0) return;
      const currentPos = pos.get();
      const diff = wrapCircularOffset(targetIdx - currentPos, total);
      settleToPosition(currentPos + diff);
    },
    [pos, settleToPosition, total]
  );

  const stepCarousel = useCallback(
    (delta: number) => {
      if (total <= 1) return;
      const currentPos = pos.get();
      settleToPosition(Math.round(currentPos) + delta);
    },
    [pos, settleToPosition, total]
  );

  useEffect(() => {
    if (activeIndex >= total && total > 0) {
      setActiveIndex(0);
      pos.set(0);
    }
  }, [activeIndex, pos, total]);

  useEffect(() => {
    return () => {
      animRef.current?.stop();
      if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (total <= 1) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    animRef.current?.stop();
    const now = performance.now();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPos: pos.get(),
      lastX: e.clientX,
      lastTs: now,
      velocityPxMs: 0,
    };
    didDragRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) > 6) {
      didDragRef.current = true;
    }
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTs);
    drag.velocityPxMs = (e.clientX - drag.lastX) / dt;
    drag.lastX = e.clientX;
    drag.lastTs = now;

    // 1:1 continuous fluid tracking directly under pointer/finger
    const dragStepPx = 112;
    pos.set(drag.startPos - dx / dragStepPx);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    drag.active = false;
    drag.pointerId = null;

    // Add gentle momentum carry based on horizontal flick velocity
    const momentumCards = Math.max(
      -2.2,
      Math.min(2.2, -drag.velocityPxMs * 1.45)
    );
    settleToPosition(pos.get() + momentumCards);

    window.setTimeout(() => {
      didDragRef.current = false;
    }, 0);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (total <= 1) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    animRef.current?.stop();
    wheelAccumRef.current += e.deltaX;
    pos.set(pos.get() + e.deltaX / 150);
    if (wheelTimerRef.current) window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = window.setTimeout(() => {
      wheelAccumRef.current = 0;
      settleToPosition(pos.get());
    }, 95);
  };

  if (total === 0 || !activeSlideTrack) return null;

  return (
    <section
      aria-label={sectionAriaLabel}
      className="relative w-full max-w-full space-y-2.5"
    >
      {/* Header Row: Section Title + Compact Prev/Next Arrows */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="font-display font-bold text-[17px] sm:text-lg tracking-tight text-[#09090B] dark:text-white leading-none">
            {sectionAriaLabel}
          </h2>
          <span className="text-[11.5px] font-medium text-[#71717A] dark:text-[#A1A1AA] tabular-nums">
            {safeActiveIndex + 1}/{total}
          </span>
        </div>

        {total > 1 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => stepCarousel(-1)}
              aria-label="Previous featured song"
              className="w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.18] text-[#09090B] dark:text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepCarousel(1)}
              aria-label="Next featured song"
              className="w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/[0.1] hover:bg-black/[0.1] dark:hover:bg-white/[0.18] text-[#09090B] dark:text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Compact Ultra-Fluid 3D Fanned Cover-Flow Stage (±4 Stacked Left & Right) */}
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={`${sectionAriaLabel} songs`}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepCarousel(-1);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            stepCarousel(1);
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onWheel={handleWheel}
        className="relative w-full h-[246px] sm:h-[268px] flex items-center justify-center overflow-hidden rounded-[28px] select-none touch-pan-y cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        style={{ perspective: '920px' }}
      >
        {/* Soft Dynamic Ambient Color Wash Behind Active Cover */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-all duration-700"
          style={{
            background: isDark
              ? `radial-gradient(62% 78% at 50% 48%, rgba(${ambientTheme.glowPrimaryRgb}, 0.44) 0%, rgba(${ambientTheme.glowSecondaryRgb}, 0.2) 52%, rgba(9, 9, 11, 0) 88%)`
              : `radial-gradient(62% 78% at 50% 48%, rgba(${ambientTheme.glowPrimaryRgb}, 0.24) 0%, rgba(${ambientTheme.glowSecondaryRgb}, 0.1) 54%, rgba(255, 255, 255, 0) 88%)`,
          }}
        />

        {spotlightTracks.map((track, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          return (
            <CoverFlowCard
              key={track.id}
              track={track}
              index={idx}
              total={total}
              pos={pos}
              isCenter={idx === safeActiveIndex}
              isCurrent={isCurrent}
              isPlayingThis={isCurrent && isPlaying}
              isDark={isDark}
              didDragRef={didDragRef}
              onFocusIndex={focusIndexShortest}
              onPlayCenter={() => {
                if (isCurrent) {
                  onPlayPause();
                } else {
                  onSelectTrack(track, spotlightTracks);
                }
              }}
            />
          );
        })}
      </div>
    </section>
  );
};
