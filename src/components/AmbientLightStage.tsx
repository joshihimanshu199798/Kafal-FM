import React, { memo, useEffect, useState } from 'react';
import { Track } from '../data/tracks';
import {
  extractCleanYouTubeId,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import {
  getCachedAmbientPairByKey,
  subscribePaletteCacheUpdates,
} from '../utils/artworkAmbientGlow';
import { getCanonicalTrackKey } from '../playback/trackKey';
import { cacheTrackGlowColors } from '../db/libraryDb';

interface AmbientLightStageProps {
  currentTrack: Track | null;
  isPlaying: boolean;
  isDark: boolean;
}

type RgbPair = [string, string];

// Neutral calm fallbacks (no green background tint)
const FALLBACK_PAIR_LIGHT: RgbPair = ['203, 213, 225', '148, 163, 184'];
const FALLBACK_PAIR_DARK: RgbPair = ['71, 85, 105', '51, 65, 85'];

const sampledPairCache = new Map<string, RgbPair>();

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function getSaturation(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0) return 0;
  return (max - min) / max;
}

function getCoverCandidateUrl(track: Track | null): string {
  if (!track) return '';
  const explicitCover = (track as Track & { coverUrl?: string }).coverUrl;
  const raw =
    sanitizeImageUrl(explicitCover) ||
    sanitizeImageUrl(track.thumbnailUrl) ||
    '';
  if (raw) return raw;
  const vid = extractCleanYouTubeId(track.youtubeId);
  return vid ? `https://i.ytimg.com/vi/${vid}/mqdefault.jpg` : '';
}

/**
 * Tiny client-side offscreen canvas sampler.
 * Reads top/left and bottom/right color tendencies from the active cover image,
 * silently returning null if CORS, missing artwork, or decode errors block reading.
 */
function sampleTwoColors(url: string): Promise<RgbPair | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !url) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: RgbPair | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    const timer = window.setTimeout(() => finish(null), 2200);

    img.onload = () => {
      try {
        if (!img.naturalWidth || !img.naturalHeight) {
          finish(null);
          return;
        }
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }

        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Accumulate two distinct halves so the two orbs feel naturally balanced
        let r1 = 0, g1 = 0, b1 = 0, w1 = 0;
        let r2 = 0, g2 = 0, b2 = 0, w2 = 0;

        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a < 160) continue;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            if (max < 24 || min > 240) continue;

            const weight = 0.35 + getSaturation(r, g, b);
            if (x + y < size) {
              r1 += r * weight;
              g1 += g * weight;
              b1 += b * weight;
              w1 += weight;
            } else {
              r2 += r * weight;
              g2 += g * weight;
              b2 += b * weight;
              w2 += weight;
            }
          }
        }

        if (w1 === 0 && w2 === 0) {
          finish(null);
          return;
        }

        const primaryRgb =
          w1 > 0
            ? `${clampByte(r1 / w1)}, ${clampByte(g1 / w1)}, ${clampByte(b1 / w1)}`
            : `${clampByte(r2 / w2)}, ${clampByte(g2 / w2)}, ${clampByte(b2 / w2)}`;
        const secondaryRgb =
          w2 > 0
            ? `${clampByte(r2 / w2)}, ${clampByte(g2 / w2)}, ${clampByte(b2 / w2)}`
            : primaryRgb;

        finish([primaryRgb, secondaryRgb]);
      } catch {
        // Silent fallback on CORS-tainted canvas or unsupported image
        finish(null);
      }
    };

    img.onerror = () => finish(null);

    try {
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

/**
 * Single fixed ambient glow layer behind the existing UI (pointer-events-none, z-0).
 * Renders exactly two soft blurred gradient orbs derived from the active track's
 * cover artwork with a smooth 1000ms crossfade transition and low opacity so
 * existing light/dark theme surfaces and contrast stay completely crisp.
 */
export const AmbientLightStage: React.FC<AmbientLightStageProps> = memo(
  ({ currentTrack, isDark }) => {
    const fallbackPair = isDark ? FALLBACK_PAIR_DARK : FALLBACK_PAIR_LIGHT;
    const trackKey = currentTrack ? getCanonicalTrackKey(currentTrack) : '';
    const coverUrl = getCoverCandidateUrl(currentTrack);
    const [paletteTick, setPaletteTick] = useState(0);

    const [activeColors, setActiveColors] = useState<RgbPair>(() => {
      if (trackKey) {
        const persisted = getCachedAmbientPairByKey(trackKey);
        if (persisted) return persisted;
      }
      if (coverUrl && sampledPairCache.has(coverUrl)) {
        return sampledPairCache.get(coverUrl)!;
      }
      return fallbackPair;
    });
    const activeColorsRef = React.useRef<RgbPair>(activeColors);

    useEffect(() => {
      activeColorsRef.current = activeColors;
    }, [activeColors]);

    useEffect(() => {
      return subscribePaletteCacheUpdates((updatedKey) => {
        if (!updatedKey || (trackKey && updatedKey === trackKey)) {
          setPaletteTick((n) => n + 1);
        }
      });
    }, [trackKey]);

    useEffect(() => {
      const targetFallback = isDark ? FALLBACK_PAIR_DARK : FALLBACK_PAIR_LIGHT;

      const applyNextPair = (next: RgbPair) => {
        const curr = activeColorsRef.current;
        if (curr[0] === next[0] && curr[1] === next[1]) return;
        activeColorsRef.current = next;
        setActiveColors(next);
      };

      // Instant 0ms lookup from persisted IndexedDB palette cache keyed by trackKey
      if (trackKey) {
        const persisted = getCachedAmbientPairByKey(trackKey);
        if (persisted) {
          applyNextPair(persisted);
          return;
        }
      }

      if (!coverUrl) {
        applyNextPair(targetFallback);
        return;
      }

      const cached = sampledPairCache.get(coverUrl);
      if (cached) {
        applyNextPair(cached);
        return;
      }

      let cancelled = false;
      void sampleTwoColors(coverUrl).then((sampled) => {
        if (cancelled) return;
        const resolved = sampled || targetFallback;
        sampledPairCache.set(coverUrl, resolved);
        if (sampled && trackKey) {
          cacheTrackGlowColors(trackKey, sampled[0], sampled[1]);
        }
        applyNextPair(resolved);
      });

      return () => {
        cancelled = true;
      };
    }, [trackKey, coverUrl, isDark, paletteTick]);

    // Sync canonical RGB triplets to :root so optional subtle accents stay aligned
    useEffect(() => {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      root.style.setProperty('--glow-primary', activeColors[0]);
      root.style.setProperty('--glow-secondary', activeColors[1]);
    }, [activeColors]);

    // Keep main screens clean and tint-free; no background color wash.
    return null;
  }
);

AmbientLightStage.displayName = 'AmbientLightStage';
