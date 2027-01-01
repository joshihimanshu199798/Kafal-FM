import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import { SafeCoverImage } from '../SafeCoverImage';
import { parseTrackEntities } from '../../utils/trackMetadataParser';
import { getCanonicalTrackKey } from '../../playback/trackKey';

interface FullBleedHeroArtworkProps {
  track: Track;
  queueLength: number;
  isDark: boolean;
  accentGlowRgb: string;
  hasVideo?: boolean;
  mediaMode?: 'audio' | 'video';
  onChangeMediaMode?: (mode: 'audio' | 'video') => void;
  videoSlot?: React.ReactNode;
  onCollapse: () => void;
  onOpenOptions: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeekBy: (deltaSeconds: number) => void;
  onTogglePlay: () => void;
}

/**
 * Crisp FULL Cover Art Stage:
 * - Renders the COMPLETE uncropped album cover in an exact `aspect-square` rounded frame
 *   below the floating Collapse (v) & More (...) buttons — ZERO cropped text, faces, or black void!
 * - Subtle ambient song-color glow behind the frame blends smoothly into the Graphite canvas.
 * - Zero GPU blur lag; strict horizontal swipe threshold preserves effortless vertical scrolling.
 */
export const FullBleedHeroArtwork: React.FC<FullBleedHeroArtworkProps> = memo(
  ({
    track,
    queueLength,
    isDark,
    accentGlowRgb,
    hasVideo = false,
    mediaMode = 'audio',
    onChangeMediaMode,
    videoSlot,
    onCollapse,
    onOpenOptions,
    onPrevTrack,
    onNextTrack,
    onSeekBy,
    onTogglePlay,
  }) => {
    const parsed = useMemo(() => parseTrackEntities(track), [track]);
    const title = parsed.cleanTitle || track.title;
    const trackKey = useMemo(() => getCanonicalTrackKey(track), [track]);

    const [seekRipple, setSeekRipple] = useState<{
      side: 'left' | 'right';
      nonce: number;
    } | null>(null);
    const [playBurst, setPlayBurst] = useState<{
      playing: boolean;
      nonce: number;
    } | null>(null);

    const prevKeyRef = useRef(trackKey);
    const [slideDir, setSlideDir] = useState<number>(0);
    const slideDirRef = useRef(0);
    const [swipeHint, setSwipeHint] = useState<'next' | 'prev' | null>(null);
    const swipeHintRef = useRef<'next' | 'prev' | null>(null);

    useEffect(() => {
      if (prevKeyRef.current !== trackKey) {
        prevKeyRef.current = trackKey;
        setSlideDir(slideDirRef.current);
        slideDirRef.current = 0;
      }
    }, [trackKey]);

    const artSlideRef = useRef<HTMLDivElement | null>(null);
    const rafRef = useRef<number | null>(null);
    const dragXRef = useRef(0);
    const gestureRef = useRef<{
      active: boolean;
      startX: number;
      startY: number;
      axis: 'none' | 'x' | 'y';
      pointerId: number | null;
      didSwipe: boolean;
    }>({
      active: false,
      startX: 0,
      startY: 0,
      axis: 'none',
      pointerId: null,
      didSwipe: false,
    });
    const lastTapRef = useRef<{ time: number; zone: 'left' | 'center' | 'right' }>({
      time: 0,
      zone: 'center',
    });
    const burstTimerRef = useRef<number | null>(null);
    const rippleTimerRef = useRef<number | null>(null);

    const onPrevRef = useRef(onPrevTrack);
    const onNextRef = useRef(onNextTrack);
    const onSeekByRef = useRef(onSeekBy);
    const onTogglePlayRef = useRef(onTogglePlay);
    onPrevRef.current = onPrevTrack;
    onNextRef.current = onNextTrack;
    onSeekByRef.current = onSeekBy;
    onTogglePlayRef.current = onTogglePlay;

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
        if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
        if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current);
      };
    }, []);

    const applySlideTransform = useCallback((dx: number, snap: boolean) => {
      const el = artSlideRef.current;
      if (!el) return;
      el.style.transition = snap
        ? 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease'
        : 'none';
      const opacity = Math.max(0.58, 1 - Math.abs(dx) / 260);
      const tilt = Math.max(-5.5, Math.min(5.5, dx * 0.045));
      const scale = Math.max(0.95, 1 - Math.abs(dx) / 1400);
      el.style.transform = `translate3d(${dx}px, 0, 0) rotate(${tilt}deg) scale(${scale})`;
      el.style.opacity = String(opacity);
    }, []);

    const resetGesture = useCallback(
      (target?: HTMLElement | null, pointerId?: number | null) => {
        try {
          if (
            target &&
            typeof pointerId === 'number' &&
            target.hasPointerCapture?.(pointerId)
          ) {
            target.releasePointerCapture(pointerId);
          }
        } catch {
          // ignore
        } finally {
          gestureRef.current.active = false;
          gestureRef.current.axis = 'none';
          gestureRef.current.pointerId = null;
          dragXRef.current = 0;
          if (swipeHintRef.current !== null) {
            swipeHintRef.current = null;
            setSwipeHint(null);
          }
          if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            applySlideTransform(0, true);
          });
          window.setTimeout(() => {
            gestureRef.current.didSwipe = false;
          }, 0);
        }
      },
      [applySlideTransform]
    );

    const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement | null)?.closest('button, [data-art-action="true"]')) {
        return;
      }
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      gestureRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        axis: 'none',
        pointerId: e.pointerId,
        didSwipe: false,
      };
    }, []);

    const handlePointerMove = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const g = gestureRef.current;
        if (!g.active || g.pointerId !== e.pointerId) return;
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        if (g.axis === 'none') {
          if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            g.axis = 'x';
            g.didSwipe = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          } else if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
            g.axis = 'y';
            g.active = false;
            return;
          }
        }
        if (g.axis === 'x') {
          dragXRef.current = Math.max(-130, Math.min(130, dx * 0.62));
          const nextHint: 'next' | 'prev' | null =
            queueLength > 1
              ? dx < -36
                ? 'next'
                : dx > 36
                  ? 'prev'
                  : null
              : null;
          if (swipeHintRef.current !== nextHint) {
            swipeHintRef.current = nextHint;
            setSwipeHint(nextHint);
          }
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              applySlideTransform(dragXRef.current, false);
            });
          }
        }
      },
      [applySlideTransform, queueLength]
    );

    const handlePointerEnd = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const g = gestureRef.current;
        if (!g.active || (g.pointerId !== null && g.pointerId !== e.pointerId)) return;
        const dx = e.clientX - g.startX;
        const axis = g.axis;
        try {
          if (axis === 'x' && queueLength > 1) {
            if (dx < -48) {
              slideDirRef.current = 1;
              onNextRef.current();
            } else if (dx > 48) {
              slideDirRef.current = -1;
              onPrevRef.current();
            }
          }
        } catch {
          // never lock gestures
        } finally {
          resetGesture(e.currentTarget, e.pointerId);
        }
      },
      [queueLength, resetGesture]
    );

    const triggerSeekRipple = useCallback((side: 'left' | 'right') => {
      try {
        onSeekByRef.current(side === 'left' ? -10 : 10);
      } catch {
        // ignore
      }
      setSeekRipple({ side, nonce: Date.now() });
      if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current);
      rippleTimerRef.current = window.setTimeout(() => setSeekRipple(null), 460);
    }, []);

    const triggerPlayBurst = useCallback(() => {
      try {
        onTogglePlayRef.current();
      } catch {
        // ignore
      }
      setPlayBurst((prev) => ({ playing: !(prev?.playing ?? false), nonce: Date.now() }));
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = window.setTimeout(() => setPlayBurst(null), 420);
    }, []);

    const handleArtClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (gestureRef.current.didSwipe) return;
        if ((e.target as HTMLElement | null)?.closest('button, [data-art-action="true"]')) {
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
        const zone: 'left' | 'center' | 'right' =
          relX < 0.34 ? 'left' : relX > 0.66 ? 'right' : 'center';
        const now = Date.now();

        if (
          (zone === 'left' || zone === 'right') &&
          now - lastTapRef.current.time < 290 &&
          lastTapRef.current.zone === zone
        ) {
          lastTapRef.current = { time: 0, zone: 'center' };
          triggerSeekRipple(zone);
          return;
        }

        lastTapRef.current = { time: now, zone };
        if (zone === 'center') {
          triggerPlayBurst();
        }
      },
      [triggerPlayBurst, triggerSeekRipple]
    );

    return (
      <div
        className="w-full max-w-xl mx-auto px-2.5 sm:px-4 flex-1 min-h-0 flex flex-col gap-2.5"
        style={{ paddingTop: 'max(10px, env(safe-area-inset-top, 0px))' }}
      >
        {/* Clean Header Row ABOVE the artwork so album text/faces are NEVER covered */}
        <header className="flex items-center justify-between gap-2 px-1 shrink-0">
          <button
            type="button"
            data-art-action="true"
            data-testid="hero-collapse-btn"
            onClick={(e) => {
              e.stopPropagation();
              onCollapse();
            }}
            aria-label="Collapse player"
            className="w-10 h-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform shrink-0"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <button
            type="button"
            data-art-action="true"
            onClick={(e) => {
              e.stopPropagation();
              onCollapse();
            }}
            aria-label="Drag down or tap to close player"
            className="flex flex-col items-center gap-1.5 min-w-0 cursor-pointer py-0.5"
          >
            <span
              aria-hidden="true"
              className="w-9 h-1 rounded-full bg-[var(--text-secondary)]/35"
            />
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] truncate select-none">
              Now Playing
            </span>
          </button>

          <button
            type="button"
            data-art-action="true"
            data-testid="hero-options-btn"
            onClick={(e) => {
              e.stopPropagation();
              onOpenOptions();
            }}
            aria-label="Player options"
            className="w-10 h-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92 transition-transform shrink-0"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </header>

        {/* Optional Audio / Video Switch — shown strictly when track.youtubeVideoId exists, outside the video frame */}
        {hasVideo && onChangeMediaMode && (
          <div className="flex justify-center shrink-0">
            <div
              role="tablist"
              aria-label="Playback media mode"
              data-art-action="true"
              className="inline-flex items-center p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-sm"
            >
              <button
                type="button"
                role="tab"
                data-art-action="true"
                data-testid="hero-mode-audio-btn"
                aria-selected={mediaMode === 'audio'}
                onClick={(e) => {
                  e.stopPropagation();
                  if (mediaMode !== 'audio') onChangeMediaMode('audio');
                }}
                className={`min-h-[28px] px-3.5 rounded-full text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mediaMode === 'audio'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Audio
              </button>
              <button
                type="button"
                role="tab"
                data-art-action="true"
                data-testid="hero-mode-video-btn"
                aria-selected={mediaMode === 'video'}
                onClick={(e) => {
                  e.stopPropagation();
                  if (mediaMode !== 'video') onChangeMediaMode('video');
                }}
                className={`min-h-[28px] px-3.5 rounded-full text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mediaMode === 'video'
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Video
              </button>
            </div>
          </div>
        )}

        {/* Crisp HUGE Full Square Artwork / Video Container Filling Available Space */}
        <div className="relative flex-1 min-h-[200px] w-full flex items-center justify-center">
          {/* Soft radial song-color aura merging artwork into canvas */}
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, rgba(${accentGlowRgb}, ${isDark ? 0.36 : 0.24}) 0%, rgba(${accentGlowRgb}, ${isDark ? 0.14 : 0.08}) 50%, transparent 76%)`,
            }}
            className="pointer-events-none absolute -inset-4 rounded-full"
          />

          {mediaMode === 'video' && videoSlot ? (
            <div
              data-testid="hero-video-stage"
              style={{ transform: 'translateZ(0)' }}
              className="relative w-full max-w-[min(520px,58dvh)] max-h-full aspect-square min-w-[200px] min-h-[200px] rounded-[22px] overflow-hidden border border-[var(--border-hairline)] bg-black shadow-[0_20px_54px_rgba(0,0,0,0.32)]"
            >
              {videoSlot}
            </div>
          ) : (
          <div
            data-testid="hero-fullbleed-artwork"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onLostPointerCapture={handlePointerEnd}
            onClick={handleArtClick}
            style={{
              touchAction: 'pan-y',
              transform: 'translateZ(0)',
            }}
            className="relative w-full max-w-[min(520px,58dvh)] max-h-full aspect-square rounded-[22px] overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] select-none touch-pan-y shadow-[0_20px_54px_rgba(0,0,0,0.32)]"
          >
            <div
              ref={artSlideRef}
              style={{ transform: 'translate3d(0, 0, 0)', willChange: 'transform, opacity' }}
              className="w-full h-full"
            >
              <div
                key={trackKey}
                style={{
                  transform: 'translate3d(0, 0, 0)',
                  animation:
                    slideDir !== 0
                      ? 'kafal-hero-art-fade 240ms cubic-bezier(0.22, 1, 0.36, 1)'
                      : undefined,
                }}
                className="w-full h-full"
              >
                <SafeCoverImage
                  trackId={track.id}
                  trackKey={trackKey}
                  videoId={track.youtubeId}
                  src={track.thumbnailUrl}
                  title={title}
                  artist={parsed.primaryArtist}
                  durationSeconds={track.durationSeconds}
                  alt={title}
                  variant="hero"
                  loading="eager"
                  fetchPriority="high"
                  className="w-full h-full pointer-events-none bg-[var(--bg-surface)]"
                  imgClassName="w-full h-full object-contain object-center pointer-events-none"
                />
              </div>
            </div>

            {/* Double-tap ±10s Seek Floating Ripple Indicator */}
            {seekRipple && (
              <div
                key={seekRipple.nonce}
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 z-10 ${
                  seekRipple.side === 'left'
                    ? 'left-0 w-1/2 rounded-r-full'
                    : 'right-0 w-1/2 rounded-l-full'
                } bg-black/42 flex flex-col items-center justify-center text-white animate-fade-in-up`}
              >
                {seekRipple.side === 'left' ? (
                  <>
                    <RotateCcw className="w-6 h-6 mb-1" />
                    <span className="font-mono text-xs font-bold tabular-nums">-10s</span>
                  </>
                ) : (
                  <>
                    <RotateCw className="w-6 h-6 mb-1" />
                    <span className="font-mono text-xs font-bold tabular-nums">+10s</span>
                  </>
                )}
              </div>
            )}

            {/* Single-tap Center Play/Pause Icon Burst */}
            {playBurst && (
              <div
                key={playBurst.nonce}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
              >
                <span className="w-14 h-14 rounded-full bg-black/55 border border-white/20 flex items-center justify-center text-white animate-fade-in-up">
                  {playBurst.playing ? (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  ) : (
                    <Pause className="w-6 h-6 fill-current" />
                  )}
                </span>
              </div>
            )}
            {/* Horizontal Swipe Next/Prev Hint Badge */}
            {swipeHint && (
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 ${
                  swipeHint === 'next' ? 'right-3' : 'left-3'
                } h-10 px-3 rounded-full bg-black/62 border border-white/20 flex items-center gap-1.5 text-white text-xs font-semibold shadow-lg`}
              >
                {swipeHint === 'prev' ? (
                  <>
                    <SkipBack className="w-3.5 h-3.5 fill-current" />
                    <span>Prev</span>
                  </>
                ) : (
                  <>
                    <span>Next</span>
                    <SkipForward className="w-3.5 h-3.5 fill-current" />
                  </>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      </div>
    );
  }
);

FullBleedHeroArtwork.displayName = 'FullBleedHeroArtwork';
