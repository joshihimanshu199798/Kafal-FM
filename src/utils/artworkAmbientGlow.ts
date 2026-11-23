import { useEffect, useState } from 'react';
import { Track } from '../data/tracks';
import {
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from './offlineCache';

export interface AmbientPalette {
  primary: string;   // "r, g, b"
  secondary: string; // "r, g, b"
  accent: string;    // "r, g, b"
}

const REGION_PALETTES: Record<string, AmbientPalette[]> = {
  Garhwali: [
    { primary: '225, 29, 72', secondary: '245, 158, 11', accent: '124, 58, 237' },
    { primary: '234, 88, 12', secondary: '225, 29, 72', accent: '16, 185, 129' },
    { primary: '190, 18, 60', secondary: '59, 130, 246', accent: '251, 191, 36' },
  ],
  Kumaoni: [
    { primary: '217, 119, 6', secondary: '225, 29, 72', accent: '14, 165, 233' },
    { primary: '16, 185, 129', secondary: '245, 158, 11', accent: '225, 29, 72' },
    { primary: '244, 63, 94', secondary: '139, 92, 246', accent: '251, 191, 36' },
  ],
  Jaunsari: [
    { primary: '139, 92, 246', secondary: '225, 29, 72', accent: '245, 158, 11' },
    { primary: '14, 165, 233', secondary: '225, 29, 72', accent: '16, 185, 129' },
    { primary: '225, 29, 72', secondary: '20, 184, 166', accent: '251, 191, 36' },
  ],
};

const paletteCache = new Map<string, AmbientPalette>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getSeededFallbackPalette(track: Track): AmbientPalette {
  const pool = REGION_PALETTES[track.region] || REGION_PALETTES.Garhwali;
  const seed = hashString(`${track.id}|${track.youtubeId}|${track.thumbnailUrl || ''}`);
  return pool[seed % pool.length];
}

function clampByte(n: number): number {
  return Math.max(24, Math.min(245, Math.round(n)));
}

function boostVibrance(r: number, g: number, b: number): [number, number, number] {
  const avg = (r + g + b) / 3;
  const satBoost = 1.45;
  let nr = avg + (r - avg) * satBoost;
  let ng = avg + (g - avg) * satBoost;
  let nb = avg + (b - avg) * satBoost;

  // Lift very dark frames so the glow stays visible
  const lum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
  if (lum < 85) {
    const lift = 85 - lum;
    nr += lift * 0.7;
    ng += lift * 0.55;
    nb += lift * 0.65;
  }
  return [clampByte(nr), clampByte(ng), clampByte(nb)];
}

async function sampleImageColors(src: string): Promise<AmbientPalette | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    const timeout = window.setTimeout(() => resolve(null), 2200);

    img.onload = () => {
      window.clearTimeout(timeout);
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Compute top half, bottom half, and most saturated pixel clusters
        let r1 = 0, g1 = 0, b1 = 0, c1 = 0;
        let r2 = 0, g2 = 0, b2 = 0, c2 = 0;
        let bestSat = -1;
        let bestRgb: [number, number, number] = [225, 29, 72];

        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];
            if (a < 120) continue;

            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const sat = max - min;

            // Ignore near-black letterbox edges
            if (max < 25) continue;

            if (sat > bestSat && max > 50) {
              bestSat = sat;
              bestRgb = [r, g, b];
            }

            if (y < size / 2) {
              r1 += r; g1 += g; b1 += b; c1 += 1;
            } else {
              r2 += r; g2 += g; b2 += b; c2 += 1;
            }
          }
        }

        if (c1 === 0 && c2 === 0) {
          resolve(null);
          return;
        }

        const top = c1 > 0
          ? boostVibrance(r1 / c1, g1 / c1, b1 / c1)
          : boostVibrance(bestRgb[0], bestRgb[1], bestRgb[2]);
        const bottom = c2 > 0
          ? boostVibrance(r2 / c2, g2 / c2, b2 / c2)
          : top;
        const vibrant = boostVibrance(bestRgb[0], bestRgb[1], bestRgb[2]);

        resolve({
          primary: `${vibrant[0]}, ${vibrant[1]}, ${vibrant[2]}`,
          secondary: `${top[0]}, ${top[1]}, ${top[2]}`,
          accent: `${bottom[0]}, ${bottom[1]}, ${bottom[2]}`,
        });
      } catch {
        // Canvas tainted by CORS or readback unavailable
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };

    img.src = src;
  });
}

/**
 * React hook that extracts a vibrant CSS color palette from the active track's artwork
 * (preferring local offline Blob URLs first, then artwork URL / YouTube thumbnail),
 * falling back seamlessly to a deterministic track-seeded palette when CORS blocks pixel readback.
 */
export function useArtworkAmbientGlow(track: Track): AmbientPalette {
  const [blobTick, setBlobTick] = useState(0);
  const [palette, setPalette] = useState<AmbientPalette>(() => {
    return paletteCache.get(track.id) || getSeededFallbackPalette(track);
  });

  useEffect(() => {
    return subscribeThumbnailBlobUpdates(() => setBlobTick((n) => n + 1));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fallback = getSeededFallbackPalette(track);
    const cached = paletteCache.get(track.id);
    setPalette(cached || fallback);

    const blobUrl = getCachedThumbnailBlobUrl(track.id);
    const candidates = [
      blobUrl,
      track.thumbnailUrl,
      track.youtubeId && track.youtubeId.length === 11
        ? `https://i.ytimg.com/vi/${track.youtubeId}/mqdefault.jpg`
        : null,
    ].filter((u): u is string => Boolean(u));

    (async () => {
      for (const src of candidates) {
        const extracted = await sampleImageColors(src);
        if (cancelled) return;
        if (extracted) {
          paletteCache.set(track.id, extracted);
          setPalette(extracted);
          return;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [track, blobTick]);

  return palette;
}
