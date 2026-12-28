import React, { memo } from 'react';
import { Track } from '../data/tracks';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';

interface AmbientLightStageProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isDark: boolean;
}

/**
 * Isolated full-viewport reactive Ambient Light System.
 * Smoothly blends the active song's extracted artwork palette into a multi-layer
 * GPU-composited aurora of drifting light orbs, a slow conic beam, and top/bottom
 * horizon washes — with zero re-renders of the main app shell.
 */
export const AmbientLightStage: React.FC<AmbientLightStageProps> = memo(
  ({ currentTrack, isPlaying, isDark }) => {
    const theme = useDynamicTrackTheme(currentTrack, isDark);

    // Blend track-reactive RGB triplets with curated chromatic accents so the
    // whole viewport always feels alive, luminous, and balanced in both themes.
    const primaryRgb = theme.glowPrimaryRgb || '255, 59, 92';
    const secondaryRgb = theme.glowSecondaryRgb || '168, 85, 247';
    const tertiaryRgb = theme.glowTertiaryRgb || '56, 189, 248';

    const alphaOrb1 = isDark ? 0.34 : 0.28;
    const alphaOrb2 = isDark ? 0.28 : 0.23;
    const alphaOrb3 = isDark ? 0.24 : 0.21;
    const alphaOrb4 = isDark ? 0.22 : 0.19;
    const alphaOrb5 = isDark ? 0.20 : 0.17;
    const alphaAurora = isDark ? 0.14 : 0.11;
    const alphaHorizon = isDark ? 0.18 : 0.14;

    return (
      <div
        aria-hidden="true"
        className={`kafal-ambient-stage ${isPlaying ? '' : 'kafal-ambient-paused'}`}
      >
        {/* Slow rotating conic aurora wash behind everything */}
        <div
          className="kafal-ambient-aurora"
          style={{
            background: `conic-gradient(from 40deg at 50% 42%, rgba(${primaryRgb}, ${alphaAurora}) 0deg, rgba(168, 85, 247, ${alphaAurora * 0.9}) 95deg, rgba(56, 189, 248, ${alphaAurora * 0.8}) 195deg, rgba(${secondaryRgb}, ${alphaAurora * 0.95}) 285deg, rgba(${primaryRgb}, ${alphaAurora}) 360deg)`,
          }}
        />

        {/* Orb A — Primary track-reactive glow (upper left) */}
        <div
          className="kafal-ambient-blob kafal-ambient-orb-a -top-28 -left-24 w-[380px] h-[380px] sm:w-[560px] sm:h-[560px]"
          style={{
            background: `radial-gradient(circle, rgba(${primaryRgb}, ${alphaOrb1}) 0%, rgba(${primaryRgb}, ${alphaOrb1 * 0.32}) 45%, transparent 72%)`,
          }}
        />

        {/* Orb B — Secondary violet/rose aura (upper right) */}
        <div
          className="kafal-ambient-blob kafal-ambient-orb-b top-[14%] -right-28 w-[360px] h-[360px] sm:w-[540px] sm:h-[540px]"
          style={{
            background: `radial-gradient(circle, rgba(168, 85, 247, ${alphaOrb2}) 0%, rgba(${secondaryRgb}, ${alphaOrb2 * 0.38}) 48%, transparent 74%)`,
          }}
        />

        {/* Orb C — Cool sky/cyan counterbalance (lower left) */}
        <div
          className="kafal-ambient-blob kafal-ambient-orb-c -bottom-24 left-[8%] w-[360px] h-[360px] sm:w-[520px] sm:h-[520px]"
          style={{
            background: `radial-gradient(circle, rgba(56, 189, 248, ${alphaOrb3}) 0%, rgba(14, 165, 233, ${alphaOrb3 * 0.3}) 48%, transparent 74%)`,
          }}
        />

        {/* Orb D — Warm harmonic coral/amber accent (mid-center breathing glow) */}
        <div
          className="kafal-ambient-blob kafal-ambient-orb-d top-[42%] left-[32%] w-[320px] h-[320px] sm:w-[460px] sm:h-[460px]"
          style={{
            background: `radial-gradient(circle, rgba(${tertiaryRgb}, ${alphaOrb4}) 0%, rgba(${primaryRgb}, ${alphaOrb4 * 0.25}) 52%, transparent 75%)`,
          }}
        />

        {/* Orb E — Deep magenta/rose rim glow (bottom right near mini player & dock) */}
        <div
          className="kafal-ambient-blob kafal-ambient-orb-e -bottom-20 -right-16 w-[340px] h-[340px] sm:w-[500px] sm:h-[500px]"
          style={{
            background: `radial-gradient(circle, rgba(${secondaryRgb}, ${alphaOrb5}) 0%, rgba(255, 59, 92, ${alphaOrb5 * 0.35}) 48%, transparent 72%)`,
          }}
        />

        {/* Top atmospheric halo wash behind the frosted glass header */}
        <div
          className="kafal-ambient-horizon-top"
          style={{
            background: `radial-gradient(ellipse 85% 55% at 50% 0%, rgba(${primaryRgb}, ${alphaHorizon}) 0%, rgba(168, 85, 247, ${alphaHorizon * 0.45}) 45%, transparent 76%)`,
          }}
        />

        {/* Bottom ambient horizon glow lifting the glass Mini Player & Dock */}
        <div
          className="kafal-ambient-horizon-bottom"
          style={{
            background: `radial-gradient(ellipse 90% 60% at 50% 100%, rgba(${primaryRgb}, ${alphaHorizon * 1.05}) 0%, rgba(56, 189, 248, ${alphaHorizon * 0.42}) 48%, transparent 78%)`,
          }}
        />
      </div>
    );
  }
);

AmbientLightStage.displayName = 'AmbientLightStage';
