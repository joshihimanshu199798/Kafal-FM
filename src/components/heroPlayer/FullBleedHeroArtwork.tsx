import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  MoreHorizontal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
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
  onCollapse: () => void;
  onOpenOptions: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeekBy: (deltaSeconds: number) => void;
  onTogglePlay: () => void;
}

/**
 * Seamless edge-to-edge hero artwork stage:
 * - Zero hard rounded-bottom border cutoff — melts naturally into the tinted canvas below
 *   via a multi-stop vertical gradient + gentle edge vignette so any album cover blends into UI.
 * - Zero backdrop-filter blur on buttons or moving layers for locked 60fps Android WebView.
 * - Strict horizontal swipe threshold so vertical scrolling inside the player feels effortless.
 */
export const FullBleedHeroArtwork: React.FC<FullBleedHeroArtworkProps> = memo(
  ({
    track,
    queueLength,
    isDark,
    accentGlowRgb,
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

    const onCollapseRef = useRef(onCollapse);
    const onPrevRef = useRef(onPrevTrack);
    const onNextRef = useRef(onNextTrack);
    const onSeekByRef = useRef(onSeekBy);
    const onTogglePlayRef = useRef(onTogglePlay);
    onCollapseRef.current = onCollapse;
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
      const opacity = Math.max(0.62, 1 - Math.abs(dx) / 280);
      el.style.transform = `translate3d(${dx}px, 0, 0)`;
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
            // Release immediately so native vertical scrolling takes over at 60fps
            g.active = false;
            return;
          }
        }
        if (g.axis === 'x') {
          dragXRef.current = Math.max(-130, Math.min(130, dx * 0.6));
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              applySlideTransform(dragXRef.current, false);
            });
          }
        }
      },
      [applySlideTransform]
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
        className="relative w-full h-full overflow-hidden select-none touch-pan-y"
      >
        {/* Full-Bleed Sliding Cover Artwork (zero border cutoff, zero GPU blur) */}
        <div
          ref={artSlideRef}
          style={{ transform: 'translate3d(0, 0, 0)', willChange: 'transform, opacity' }}
          className="absolute inset-0 w-full h-full"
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
              className="w-full h-full pointer-events-none bg-transparent"
              imgClassName="w-full h-full object-cover object-center pointer-events-none"
            />
          </div>
        </div>

        {/* Seamless Top Scrim for Floating Controls */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/48 via-black/18 to-transparent"
        />

        {/* Subtle Left/Right Vignette so Square Covers Blend Organically */}
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(90deg, color-mix(in srgb, var(--bg-canvas) ${isDark ? 34 : 18}%, transparent) 0%, transparent 12%, transparent 88%, color-mix(in srgb, var(--bg-canvas) ${isDark ? 34 : 18}%, transparent) 100%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Multi-Stop Seamless Bottom Melt into Tinted --bg-canvas (Zero Hard Line) */}
        <div
          aria-hidden="true"
          style={{
            background: `linear-gradient(180deg, rgba(${accentGlowRgb}, 0) 0%, rgba(${accentGlowRgb}, ${isDark ? 0.08 : 0.06}) 46%, color-mix(in srgb, var(--bg-canvas) 22%, rgba(${accentGlowRgb}, ${isDark ? 0.18 : 0.12})) 64%, color-mix(in srgb, var(--bg-canvas) 62%, transparent) 80%, color-mix(in srgb, var(--bg-canvas) 90%, transparent) 92%, var(--bg-canvas) 100%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Floating Circular Collapse (left) & More Options (right) Buttons (no blur for 60fps) */}
        <header
          style={{ paddingTop: 'max(14px, env(safe-area-inset-top, 0px))' }}
          className="absolute inset-x-0 top-0 z-20 px-4 flex items-center justify-between gap-2 pointer-events-none"
        >
          <button
            type="button"
            data-art-action="true"
            data-testid="hero-collapse-btn"
            onClick={(e) => {
              e.stopPropagation();
              onCollapse();
            }}
            aria-label="Collapse player"
            className="pointer-events-auto w-10 h-10 rounded-full bg-black/48 hover:bg-black/68 border border-white/15 flex items-center justify-center text-white cursor-pointer active:scale-92 transition-transform shrink-0"
          >
            <ChevronDown className="w-5 h-5" />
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
            className="pointer-events-auto w-10 h-10 rounded-full bg-black/48 hover:bg-black/68 border border-white/15 flex items-center justify-center text-white cursor-pointer active:scale-92 transition-transform shrink-0"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </header>

        {/* Double-tap ±10s Seek Floating Ripple Indicator */}
        {seekRipple && (
          <div
            key={seekRipple.nonce}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 z-10 ${
              seekRipple.side === 'left'
                ? 'left-0 w-1/2 rounded-r-full'
                : 'right-0 w-1/2 rounded-l-full'
            } bg-black/40 flex flex-col items-center justify-center text-white animate-fade-in-up`}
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
            <span className="w-14 h-14 rounded-full bg-black/52 border border-white/20 flex items-center justify-center text-white animate-fade-in-up">
              {playBurst.playing ? (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              ) : (
                <Pause className="w-6 h-6 fill-current" />
              )}
            </span>
          </div>
        )}
      </div>
    );
  }
);

FullBleedHeroArtwork.displayName = 'FullBleedHeroArtwork';
