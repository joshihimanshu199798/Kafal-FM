import React, { useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DynamicTrackTheme } from '../utils/artworkAmbientGlow';

interface AmbientBackdropGlowProps {
  dynamicTheme: DynamicTrackTheme;
  isDark: boolean;
  isPlaying: boolean;
  isVisible?: boolean;
  bpm?: number;
}

interface ArtworkReactiveHaloProps {
  dynamicTheme: DynamicTrackTheme;
  isDark: boolean;
  isPlaying: boolean;
  isVisible?: boolean;
  shape?: 'circle' | 'rounded';
  bpm?: number;
}

function computeAmbientTempoScale(bpm?: number): number {
  if (!bpm || !Number.isFinite(bpm) || bpm <= 0) return 1;
  // Gently map musical BPM (70–150) to a calm tempo multiplier (1.18 -> 0.84)
  const clampedBpm = Math.max(70, Math.min(150, bpm));
  const normalized = (clampedBpm - 70) / 80;
  return Number((1.18 - normalized * 0.34).toFixed(3));
}

/**
 * Full-screen atmospheric dynamic glow layer reflecting the active track's
 * extracted primary, secondary, and tertiary cover art palette.
 *
 * - Smoothly crossfades palettes when switching tracks via AnimatePresence.
 * - Uses GPU-composited transform/opacity keyframes only (zero layout reflow).
 * - Pauses smoothly in place and dims gently when playback pauses or sheet hides.
 * - Respects prefers-reduced-motion and preserves WCAG AA text contrast in both
 *   Obsidian Pulse.
 */
export const AmbientBackdropGlow: React.FC<AmbientBackdropGlowProps> = React.memo(
  ({ dynamicTheme, isDark, isPlaying, isVisible = true, bpm }) => {
    const prefersReducedMotion = useReducedMotion();
    const shouldAnimate = isVisible && isPlaying && !prefersReducedMotion;
    const tempoScale = useMemo(() => computeAmbientTempoScale(bpm), [bpm]);

    const paletteKey = `${isDark ? 'd' : 'l'}:${dynamicTheme.glowPrimaryRgb}|${dynamicTheme.glowSecondaryRgb}|${dynamicTheme.glowTertiaryRgb}`;
    const p = dynamicTheme.glowPrimaryRgb;
    const s = dynamicTheme.glowSecondaryRgb;
    const t = dynamicTheme.glowTertiaryRgb;

    const containerStyle = useMemo(
      () =>
        ({
          '--ambient-tempo': String(tempoScale),
        }) as React.CSSProperties,
      [tempoScale]
    );

    const scrimGradient = isDark
      ? 'linear-gradient(180deg, rgba(13, 19, 24, 0.24) 0%, rgba(13, 19, 24, 0.08) 28%, rgba(13, 19, 24, 0.56) 66%, rgba(13, 19, 24, 0.94) 92%, #0D1318 100%)'
      : 'linear-gradient(180deg, rgba(248, 250, 252, 0.26) 0%, rgba(248, 250, 252, 0.10) 28%, rgba(248, 250, 252, 0.62) 66%, rgba(248, 250, 252, 0.94) 92%, #F8FAFC 100%)';

    return (
      <div
        aria-hidden="true"
        style={containerStyle}
        className={`pointer-events-none absolute inset-0 overflow-hidden select-none transition-opacity duration-700 ease-out ${
          shouldAnimate ? 'opacity-100' : 'kafal-ambient-paused opacity-70'
        }`}
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={paletteKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.2 : 0.9,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="absolute inset-0"
          >
            {/* Soft top-center atmospheric base wash */}
            <div
              className="absolute inset-0"
              style={{
                backgroundImage: isDark
                  ? `radial-gradient(105% 58% at 50% 14%, rgba(${p}, 0.24) 0%, rgba(${s}, 0.14) 44%, rgba(13, 19, 24, 0) 80%)`
                  : `radial-gradient(105% 58% at 50% 14%, rgba(${p}, 0.18) 0%, rgba(${s}, 0.10) 44%, rgba(248, 250, 252, 0) 80%)`,
              }}
            />

            {/* Orb A — Primary Track Color (upper-left to center hero sweep) */}
            <div
              className="kafal-ambient-orb-a absolute -top-[14%] left-[4%] h-[56vh] w-[78vw] max-w-[540px] rounded-full blur-3xl"
              style={{
                backgroundImage: isDark
                  ? `radial-gradient(circle at 46% 44%, rgba(${p}, 0.42) 0%, rgba(${p}, 0.18) 46%, rgba(${p}, 0) 74%)`
                  : `radial-gradient(circle at 46% 44%, rgba(${p}, 0.28) 0%, rgba(${p}, 0.12) 48%, rgba(${p}, 0) 76%)`,
              }}
            />

            {/* Orb B — Secondary Track Color (upper-right to mid counterbalance) */}
            <div
              className="kafal-ambient-orb-b absolute top-[6%] -right-[14%] h-[52vh] w-[74vw] max-w-[500px] rounded-full blur-3xl"
              style={{
                backgroundImage: isDark
                  ? `radial-gradient(circle at 54% 48%, rgba(${s}, 0.34) 0%, rgba(${s}, 0.14) 48%, rgba(${s}, 0) 75%)`
                  : `radial-gradient(circle at 54% 48%, rgba(${s}, 0.22) 0%, rgba(${s}, 0.09) 48%, rgba(${s}, 0) 76%)`,
              }}
            />

            {/* Orb C — Tertiary Harmonic Accent (soft underglow behind controls) */}
            <div
              className="kafal-ambient-orb-c absolute top-[32%] left-[12%] h-[42vh] w-[76vw] max-w-[520px] rounded-full blur-3xl"
              style={{
                backgroundImage: isDark
                  ? `radial-gradient(circle at 50% 50%, rgba(${t}, 0.24) 0%, rgba(${p}, 0.10) 50%, rgba(${t}, 0) 76%)`
                  : `radial-gradient(circle at 50% 50%, rgba(${t}, 0.17) 0%, rgba(${p}, 0.07) 50%, rgba(${t}, 0) 76%)`,
              }}
            />
          </motion.div>
        </AnimatePresence>

        {/* Contrast-preserving adaptive scrim ensuring >= 4.5:1 WCAG AA legibility */}
        <div
          className="absolute inset-0"
          style={{ backgroundImage: scrimGradient }}
        />
      </div>
    );
  }
);

AmbientBackdropGlow.displayName = 'AmbientBackdropGlow';

/**
 * Breathing luminous halo seated directly behind the active vinyl disc or hero
 * cover art frame. Reflects the track's primary, secondary, and tertiary colors
 * with a gentle breathing pulse + slow rotating color sheen while playing.
 */
export const ArtworkReactiveHalo: React.FC<ArtworkReactiveHaloProps> = React.memo(
  ({
    dynamicTheme,
    isDark,
    isPlaying,
    isVisible = true,
    shape = 'circle',
    bpm,
  }) => {
    const prefersReducedMotion = useReducedMotion();
    const shouldAnimate = isVisible && isPlaying && !prefersReducedMotion;
    const tempoScale = useMemo(() => computeAmbientTempoScale(bpm), [bpm]);

    const paletteKey = `halo:${isDark ? 'd' : 'l'}:${dynamicTheme.glowPrimaryRgb}|${dynamicTheme.glowSecondaryRgb}|${dynamicTheme.glowTertiaryRgb}`;
    const p = dynamicTheme.glowPrimaryRgb;
    const s = dynamicTheme.glowSecondaryRgb;
    const t = dynamicTheme.glowTertiaryRgb;
    const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-[36px]';

    const containerStyle = useMemo(
      () =>
        ({
          '--ambient-tempo': String(tempoScale),
        }) as React.CSSProperties,
      [tempoScale]
    );

    return (
      <div
        aria-hidden="true"
        style={containerStyle}
        className={`pointer-events-none absolute -inset-8 sm:-inset-10 select-none transition-all duration-700 ease-out ${
          shouldAnimate
            ? 'opacity-100 scale-100'
            : 'kafal-ambient-paused opacity-60 scale-[0.94]'
        }`}
      >
        <AnimatePresence mode="sync" initial={false}>
          <motion.div
            key={paletteKey}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.2 : 0.85,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="absolute inset-0"
          >
            {/* Outer Breathing Primary + Secondary Radial Halo */}
            <div
              className={`kafal-cover-halo-pulse absolute inset-0 ${radiusClass} blur-2xl`}
              style={{
                backgroundImage: dynamicTheme.haloGradient,
              }}
            />

            {/* Inner Slow-Rotating Multi-Hue Luminous Rim Bloom */}
            <div
              className={`kafal-ambient-ring-spin absolute inset-4 ${radiusClass} blur-xl`}
              style={{
                backgroundImage: isDark
                  ? `conic-gradient(from 0deg at 50% 50%, rgba(${p}, 0.42), rgba(${s}, 0.26), rgba(${t}, 0.34), rgba(${p}, 0.42))`
                  : `conic-gradient(from 0deg at 50% 50%, rgba(${p}, 0.28), rgba(${s}, 0.20), rgba(${t}, 0.22), rgba(${p}, 0.28))`,
              }}
            />
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }
);

ArtworkReactiveHalo.displayName = 'ArtworkReactiveHalo';
