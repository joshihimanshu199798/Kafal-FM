import { useEffect, useMemo, useState } from 'react';
import { Track } from '../data/tracks';
import {
  buildProxiedImageUrl,
  extractCleanYouTubeId,
  sanitizeImageUrl,
} from './artworkFallback';
import {
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from './offlineCache';

export interface AmbientPalette {
  primary: string;   // "r, g, b"
  secondary: string; // "r, g, b"
  accent: string;    // "r, g, b"
}

export interface DynamicTrackTheme {
  /** High-contrast solid fill for Play/Pause, progress bar fill, and primary buttons */
  accentSolid: string;
  /** WCAG AA+ foreground icon/text color on top of accentSolid (#FFFFFF or #09090B) */
  accentOnSolid: string;
  /** WCAG AA+ text/icon accent color readable on cards & canvas in the active mode */
  accentText: string;
  /** Soft translucent pill background derived from the clamped accent */
  accentSoftBg: string;
  /** Crisp border tint for highlighted pills */
  accentSoftBorder: string;
  /** Soft drop shadow tint for primary Play/Pause button */
  accentShadow: string;
  /** Soft radial glow color behind square artwork */
  artworkGlow: string;
  /** Subtle ambient wash layered on top of the Obsidian Pulse canvas */
  ambientWash: string;
  /** Top atmospheric radial halo color */
  ambientHalo: string;
  /** Segmented tab bar track background */
  tabTrackBg: string;
  /** Segmented tab bar track border */
  tabTrackBorder: string;
  /** Active tab pill surface */
  tabActiveBg: string;
  /** Active tab pill ring/border */
  tabActiveBorder: string;
  /** Progress bar unfilled track background */
  progressTrackBg: string;
  /** Guaranteed high-contrast primary text color */
  primaryText: string;
  /** Guaranteed high-contrast secondary text color */
  secondaryText: string;
  /** Ambient primary orb RGB triplet ("r, g, b") calibrated for full-screen glow */
  glowPrimaryRgb: string;
  /** Ambient secondary orb RGB triplet ("r, g, b") calibrated for full-screen glow */
  glowSecondaryRgb: string;
  /** Ambient tertiary harmonic orb RGB triplet ("r, g, b") calibrated for depth */
  glowTertiaryRgb: string;
  /** Multi-stop radial halo behind the vinyl disc / cover artwork */
  haloGradient: string;
  /** Luminous disc / artwork border rim gradient derived from track palette */
  glowRimGradient: string;
  /** Whether Dynamic Cover Accent is currently active in user settings */
  dynamicAccentEnabled: boolean;
  /** Whether the base hue came from live pixel sampling or deterministic fallback */
  source: 'extracted' | 'fallback';
}

type RgbTuple = [number, number, number];

interface ExtractedSwatch {
  dominant: RgbTuple;
  secondary: RgbTuple;
  tertiary: RgbTuple;
  source: 'extracted' | 'fallback';
}

// Curated Obsidian Pulse (Coral-Crimson, Ember & Deep Slate) deterministic fallbacks
const DETERMINISTIC_PALETTES: Array<{
  dominant: RgbTuple;
  secondary: RgbTuple;
  tertiary: RgbTuple;
}> = [
  // Obsidian Pulse Coral-Crimson, Warm Rose & Deep Charcoal
  { dominant: [255, 59, 92], secondary: [225, 29, 72], tertiary: [255, 107, 129] },
  // Crimson Ember, Coral Sunset & Velvet Wine
  { dominant: [239, 68, 68], secondary: [255, 59, 92], tertiary: [190, 24, 93] },
  // Ruby Pulse, Burnt Amber & Obsidian Rose
  { dominant: [225, 29, 72], secondary: [249, 115, 22], tertiary: [255, 92, 117] },
  // Signal Rose, Deep Garnet & Soft Peach
  { dominant: [244, 63, 94], secondary: [159, 18, 57], tertiary: [251, 113, 133] },
  // Scarlet Flare, Copper Dusk & Crimson
  { dominant: [255, 77, 94], secondary: [234, 88, 12], tertiary: [225, 29, 72] },
  // Velvet Berry, Coral Glow & Wine
  { dominant: [190, 24, 93], secondary: [255, 59, 92], tertiary: [244, 63, 94] },
];

const REGION_PALETTES: Record<string, AmbientPalette[]> = {
  Garhwali: [
    { primary: '255, 59, 92', secondary: '225, 29, 72', accent: '255, 107, 129' },
    { primary: '244, 63, 94', secondary: '249, 115, 22', accent: '190, 24, 93' },
  ],
  Kumaoni: [
    { primary: '225, 29, 72', secondary: '255, 59, 92', accent: '251, 113, 133' },
    { primary: '239, 68, 68', secondary: '190, 24, 93', accent: '255, 107, 129' },
  ],
  Jaunsari: [
    { primary: '255, 77, 94', secondary: '225, 29, 72', accent: '249, 115, 22' },
    { primary: '190, 24, 93', secondary: '255, 59, 92', accent: '251, 113, 133' },
  ],
};

const swatchCache = new Map<string, ExtractedSwatch>();
const paletteCache = new Map<string, AmbientPalette>();

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex([r, g, b]: RgbTuple): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl([rRaw, gRaw, bRaw]: RgbTuple): [number, number, number] {
  const r = clamp(rRaw, 0, 255) / 255;
  const g = clamp(gRaw, 0, 255) / 255;
  const b = clamp(bRaw, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return [h, s * 100, l * 100];
}

function hslToRgb(hRaw: number, sRaw: number, lRaw: number): RgbTuple {
  const h = ((hRaw % 360) + 360) % 360;
  const s = clamp(sRaw, 0, 100) / 100;
  const l = clamp(lRaw, 0, 100) / 100;

  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hueToChannel = (tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const hk = h / 360;
  return [
    clampByte(hueToChannel(hk + 1 / 3) * 255),
    clampByte(hueToChannel(hk) * 255),
    clampByte(hueToChannel(hk - 1 / 3) * 255),
  ];
}

/** WCAG 2.1 relative luminance */
function getRelativeLuminance([r, g, b]: RgbTuple): number {
  const toLinear = (c: number) => {
    const s = clamp(c, 0, 255) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** WCAG 2.1 contrast ratio between two RGB colors (1.0 - 21.0) */
function getContrastRatio(a: RgbTuple, b: RgbTuple): number {
  const la = getRelativeLuminance(a);
  const lb = getRelativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

const WHITE_RGB: RgbTuple = [255, 255, 255];
const DARK_INK_RGB: RgbTuple = [9, 9, 11]; // #09090B (Obsidian Pulse)
const DARK_CARD_RGB: RgbTuple = [20, 20, 23]; // #141417 (Obsidian Pulse surface)
const DARK_CANVAS_RGB: RgbTuple = [9, 9, 11]; // #09090B (Obsidian Pulse canvas)

/**
 * Adjusts lightness for a given hue/saturation until the target WCAG contrast
 * ratio against the reference background(s) is strictly satisfied.
 */
function ensureContrastAgainst(
  hue: number,
  saturation: number,
  initialLightness: number,
  direction: 'darken' | 'lighten',
  referenceBgs: RgbTuple[],
  minRatio: number
): RgbTuple {
  let l = clamp(initialLightness, 10, 92);
  let candidate = hslToRgb(hue, saturation, l);

  const passes = (rgb: RgbTuple) =>
    referenceBgs.every((bg) => getContrastRatio(rgb, bg) >= minRatio);

  let guard = 0;
  while (!passes(candidate) && guard < 45) {
    l = direction === 'darken' ? l - 1.5 : l + 1.5;
    if (l < 8 || l > 94) break;
    candidate = hslToRgb(hue, saturation, l);
    guard += 1;
  }

  return candidate;
}

export function getDeterministicTrackSwatch(track: Track): ExtractedSwatch {
  const key = `${track.id}|${track.title}|${track.artist}|${track.language || track.region || ''}`;
  const idx = hashString(key) % DETERMINISTIC_PALETTES.length;
  const pick = DETERMINISTIC_PALETTES[idx];
  return {
    dominant: pick.dominant,
    secondary: pick.secondary,
    tertiary: pick.tertiary,
    source: 'fallback',
  };
}

export function getSeededFallbackPalette(track: Track): AmbientPalette {
  const pool = REGION_PALETTES[track.region] || REGION_PALETTES.Garhwali;
  const seed = hashString(`${track.id}|${track.youtubeId}|${track.thumbnailUrl || ''}`);
  return pool[seed % pool.length];
}

/**
 * Derives a high-contrast, WCAG-compliant Now Playing dynamic palette from an
 * extracted or deterministic RGB swatch while clamping saturation and luminance
 * so surfaces, pills, and text always remain crisp in both Light and Dark modes.
 */
export function buildDynamicTrackTheme(
  swatch: ExtractedSwatch,
  isDark: boolean,
  dynamicAccentEnabled = true
): DynamicTrackTheme {
  const [rawHue, rawSat] = rgbToHsl(swatch.dominant);
  const [secHue, secSat] = rgbToHsl(swatch.secondary);
  const [terHue, terSat] = rgbToHsl(swatch.tertiary || swatch.secondary);

  // If the sampled image is near-greyscale, softly steer toward Coral-Crimson (350°), Ruby (344°), and Deep Rose (338°)
  const effectiveHue = rawSat < 10 ? 350 : rawHue;
  const effectiveSecondaryHue =
    rawSat < 10
      ? 344
      : secSat < 10
        ? (effectiveHue + 28) % 360
        : secHue;
  const effectiveTertiaryHue =
    rawSat < 10
      ? 338
      : terSat < 10
        ? (effectiveHue + 332) % 360
        : terHue;

  if (!isDark) {
    const solidSat = clamp(rawSat < 10 ? 84 : rawSat * 0.90, 48, 86);
    const solidRgb: RgbTuple =
      dynamicAccentEnabled && swatch.source === 'extracted'
        ? ensureContrastAgainst(effectiveHue, solidSat, 44, 'darken', [WHITE_RGB], 4.6)
        : [255, 59, 92]; // #FF3B5C

    const textRgb: RgbTuple =
      dynamicAccentEnabled && swatch.source === 'extracted'
        ? ensureContrastAgainst(effectiveHue, clamp(solidSat, 50, 82), 38, 'darken', [WHITE_RGB, [247, 247, 248]], 4.9)
        : [225, 29, 72]; // #E11D48 AA+ on white

    const tintRgb = hslToRgb(effectiveHue, clamp(solidSat, 46, 76), 56);
    const secondaryTintRgb = hslToRgb(effectiveSecondaryHue, clamp(solidSat * 0.85, 40, 68), 58);
    const tertiaryTintRgb = hslToRgb(effectiveTertiaryHue, clamp(solidSat * 0.78, 36, 62), 60);
    const [tr, tg, tb] = tintRgb;
    const [sr, sg, sb] = secondaryTintRgb;
    const [hr, hg, hb] = tertiaryTintRgb;
    const [ar, ag, ab] = solidRgb;

    return {
      accentSolid: rgbToHex(solidRgb),
      accentOnSolid: '#FFFFFF',
      accentText: rgbToHex(textRgb),
      accentSoftBg: `rgba(${ar}, ${ag}, ${ab}, 0.10)`,
      accentSoftBorder: `rgba(${ar}, ${ag}, ${ab}, 0.28)`,
      accentShadow: `0 10px 24px -8px rgba(${ar}, ${ag}, ${ab}, 0.36)`,
      artworkGlow: `rgba(${tr}, ${tg}, ${tb}, 0.24)`,
      ambientWash: `radial-gradient(115% 65% at 50% 0%, rgba(${tr}, ${tg}, ${tb}, 0.15) 0%, rgba(${sr}, ${sg}, ${sb}, 0.08) 45%, rgba(255, 255, 255, 0) 82%)`,
      ambientHalo: `rgba(${tr}, ${tg}, ${tb}, 0.20)`,
      tabTrackBg: 'rgba(247, 247, 248, 0.92)',
      tabTrackBorder: 'rgba(9, 9, 11, 0.08)',
      tabActiveBg: '#FFFFFF',
      tabActiveBorder: `rgba(${ar}, ${ag}, ${ab}, 0.26)`,
      progressTrackBg: 'rgba(9, 9, 11, 0.12)',
      primaryText: '#09090B',
      secondaryText: '#52525B',
      glowPrimaryRgb: `${tr}, ${tg}, ${tb}`,
      glowSecondaryRgb: `${sr}, ${sg}, ${sb}`,
      glowTertiaryRgb: `${hr}, ${hg}, ${hb}`,
      haloGradient: `radial-gradient(circle at 38% 36%, rgba(${tr}, ${tg}, ${tb}, 0.26) 0%, rgba(${sr}, ${sg}, ${sb}, 0.16) 52%, rgba(255, 255, 255, 0) 78%)`,
      glowRimGradient: `linear-gradient(135deg, rgba(${tr}, ${tg}, ${tb}, 0.44) 0%, rgba(${sr}, ${sg}, ${sb}, 0.36) 55%, rgba(${hr}, ${hg}, ${hb}, 0.30) 100%)`,
      dynamicAccentEnabled,
      source: swatch.source,
    };
  }

  // OBSIDIAN PULSE DARK MODE: artwork-derived ambient glow with crisp #FFFFFF/#A1A1AA text
  const solidSat = clamp(rawSat < 10 ? 85 : rawSat * 0.94, 52, 92);
  const candidateBright = hslToRgb(effectiveHue, solidSat, 60);
  const contrastWithDarkInk = getContrastRatio(candidateBright, DARK_INK_RGB);
  const contrastWithWhite = getContrastRatio(candidateBright, WHITE_RGB);

  let solidRgb: RgbTuple;
  let accentOnSolid: string;

  if (dynamicAccentEnabled && swatch.source === 'extracted') {
    if (contrastWithWhite >= 4.2 || contrastWithWhite >= contrastWithDarkInk) {
      solidRgb = ensureContrastAgainst(effectiveHue, solidSat, 48, 'darken', [WHITE_RGB], 4.5);
      accentOnSolid = '#FFFFFF';
    } else {
      solidRgb = ensureContrastAgainst(effectiveHue, solidSat, 62, 'lighten', [DARK_INK_RGB], 5.0);
      accentOnSolid = '#09090B';
    }
  } else {
    solidRgb = [255, 59, 92]; // #FF3B5C Obsidian Pulse signature accent
    accentOnSolid = '#FFFFFF';
  }

  const textRgb =
    dynamicAccentEnabled && swatch.source === 'extracted'
      ? ensureContrastAgainst(effectiveHue, clamp(solidSat, 54, 88), 68, 'lighten', [DARK_CARD_RGB, DARK_CANVAS_RGB], 5.2)
      : [255, 59, 92] as RgbTuple;

  const tintRgb = hslToRgb(effectiveHue, clamp(solidSat, 52, 82), 52);
  const secondaryTintRgb = hslToRgb(effectiveSecondaryHue, clamp(solidSat * 0.9, 44, 72), 48);
  const tertiaryTintRgb = hslToRgb(effectiveTertiaryHue, clamp(solidSat * 0.8, 40, 64), 46);
  const [tr, tg, tb] = tintRgb;
  const [sr, sg, sb] = secondaryTintRgb;
  const [hr, hg, hb] = tertiaryTintRgb;
  const [ar, ag, ab] = textRgb;

  return {
    accentSolid: rgbToHex(solidRgb),
    accentOnSolid,
    accentText: rgbToHex(textRgb),
    accentSoftBg: `rgba(${ar}, ${ag}, ${ab}, 0.14)`,
    accentSoftBorder: `rgba(${ar}, ${ag}, ${ab}, 0.30)`,
    accentShadow: `0 10px 26px -8px rgba(${tr}, ${tg}, ${tb}, 0.44)`,
    artworkGlow: `rgba(${tr}, ${tg}, ${tb}, 0.34)`,
    ambientWash: `radial-gradient(115% 65% at 50% 0%, rgba(${tr}, ${tg}, ${tb}, 0.24) 0%, rgba(${sr}, ${sg}, ${sb}, 0.12) 45%, rgba(9, 9, 11, 0) 82%)`,
    ambientHalo: `rgba(${tr}, ${tg}, ${tb}, 0.28)`,
    tabTrackBg: 'rgba(20, 20, 23, 0.88)',
    tabTrackBorder: 'rgba(255, 255, 255, 0.08)',
    tabActiveBg: '#1C1C21',
    tabActiveBorder: `rgba(${ar}, ${ag}, ${ab}, 0.34)`,
    progressTrackBg: 'rgba(255, 255, 255, 0.14)',
    primaryText: '#FFFFFF',
    secondaryText: '#A1A1AA',
    glowPrimaryRgb: `${tr}, ${tg}, ${tb}`,
    glowSecondaryRgb: `${sr}, ${sg}, ${sb}`,
    glowTertiaryRgb: `${hr}, ${hg}, ${hb}`,
    haloGradient: `radial-gradient(circle at 38% 36%, rgba(${tr}, ${tg}, ${tb}, 0.38) 0%, rgba(${sr}, ${sg}, ${sb}, 0.24) 52%, rgba(9, 9, 11, 0) 78%)`,
    glowRimGradient: `linear-gradient(135deg, rgba(${tr}, ${tg}, ${tb}, 0.56) 0%, rgba(${sr}, ${sg}, ${sb}, 0.48) 55%, rgba(${hr}, ${hg}, ${hb}, 0.40) 100%)`,
    dynamicAccentEnabled,
    source: swatch.source,
  };
}

/**
 * CORS-safe pixel sampler: sets crossOrigin = "anonymous", samples the central
 * 70% of the image (skipping black letterbox bars & YouTube placeholders), and
 * wraps all canvas reads in try/catch so CORS restrictions never throw or log errors.
 */
async function sampleImageSwatch(src: string): Promise<ExtractedSwatch | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !src) {
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: ExtractedSwatch | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      resolve(result);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    const timeout = window.setTimeout(() => finish(null), 2600);

    img.onload = () => {
      try {
        const nw = img.naturalWidth;
        const nh = img.naturalHeight;
        // Skip empty frames or YouTube's 120x90 grey unavailable placeholder
        if (!nw || !nh || (nw <= 120 && nh <= 90)) {
          finish(null);
          return;
        }

        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(null);
          return;
        }

        // Crop into central 70% to ignore top/bottom/side letterbox bars on 16:9 / 4:3 thumbnails
        const sx = Math.floor(nw * 0.15);
        const sy = Math.floor(nh * 0.15);
        const sw = Math.max(1, Math.floor(nw * 0.7));
        const sh = Math.max(1, Math.floor(nh * 0.7));
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);

        // May throw SecurityError if remote host omitted CORS headers — caught cleanly below
        const { data } = ctx.getImageData(0, 0, size, size);

        // Bucket colors by 12 hue slices (30° each) to find the true dominant vibrant color
        const buckets: Array<{
          weight: number;
          r: number;
          g: number;
          b: number;
        }> = Array.from({ length: 12 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }));

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let validCount = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a < 140) continue;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          // Skip near-black letterbox remnants and blown-out white pixels
          if (max < 28 || min > 238) continue;

          sumR += r;
          sumG += g;
          sumB += b;
          validCount += 1;

          const [h, s, l] = rgbToHsl([r, g, b]);
          if (s < 14 || l < 12 || l > 88) continue;

          // Favor moderately vibrant, mid-lightness pixels for clean musical identity
          const lWeight = 1 - Math.abs(l - 50) / 50;
          const weight = (s / 100) * (0.45 + 0.55 * lWeight);
          const bucketIdx = Math.floor(((h % 360) + 360) % 360 / 30) % 12;
          const bucket = buckets[bucketIdx];
          bucket.weight += weight;
          bucket.r += r * weight;
          bucket.g += g * weight;
          bucket.b += b * weight;
        }

        if (validCount === 0) {
          finish(null);
          return;
        }

        const ranked = buckets
          .filter((b) => b.weight > 0.05)
          .sort((a, b) => b.weight - a.weight);

        let dominant: RgbTuple;
        let secondary: RgbTuple;
        let tertiary: RgbTuple;

        if (ranked.length > 0) {
          const top = ranked[0];
          dominant = [
            clampByte(top.r / top.weight),
            clampByte(top.g / top.weight),
            clampByte(top.b / top.weight),
          ];
          const second = ranked[1] || top;
          secondary = [
            clampByte(second.r / second.weight),
            clampByte(second.g / second.weight),
            clampByte(second.b / second.weight),
          ];
          if (ranked.length >= 3) {
            const third = ranked[2];
            tertiary = [
              clampByte(third.r / third.weight),
              clampByte(third.g / third.weight),
              clampByte(third.b / third.weight),
            ];
          } else {
            const [dh, ds, dl] = rgbToHsl(dominant);
            tertiary = hslToRgb(
              (dh + 38) % 360,
              clamp(ds, 38, 72),
              clamp(dl, 38, 60)
            );
          }
        } else {
          // Neutral / monochrome artwork: fall back to average tone + gentle harmonic shift
          dominant = [
            clampByte(sumR / validCount),
            clampByte(sumG / validCount),
            clampByte(sumB / validCount),
          ];
          secondary = dominant;
          const [dh, ds, dl] = rgbToHsl(dominant);
          tertiary = hslToRgb((dh + 35) % 360, clamp(ds + 18, 28, 60), clamp(dl, 40, 58));
        }

        finish({ dominant, secondary, tertiary, source: 'extracted' });
      } catch {
        // Canvas tainted by CORS or image decode unavailable — silently fall back
        finish(null);
      }
    };

    img.onerror = () => {
      finish(null);
    };

    try {
      img.src = src;
    } catch {
      finish(null);
    }
  });
}

function buildSamplingCandidateUrls(track: Track): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (u?: string | null) => {
    if (!u || seen.has(u)) return;
    seen.add(u);
    urls.push(u);
  };

  // 1. Local IndexedDB blob URL (instant, same-origin, zero CORS issues)
  add(getCachedThumbnailBlobUrl(track.id));

  // 2. Clean thumbnailUrl (prefer same-origin proxy first for remote hosts, or direct with crossOrigin)
  const cleanThumb = sanitizeImageUrl(track.thumbnailUrl);
  const cleanVideoId =
    extractCleanYouTubeId(track.youtubeId) ||
    extractCleanYouTubeId(track.thumbnailUrl);

  if (cleanThumb) {
    if (cleanThumb.startsWith('/') || cleanThumb.startsWith('blob:') || cleanThumb.startsWith('data:')) {
      add(cleanThumb);
    } else {
      add(buildProxiedImageUrl(cleanThumb));
      add(cleanThumb);
    }
  }

  // 3. YouTube thumbnail (same-origin CORS-safe proxy first, then direct with crossOrigin="anonymous")
  if (cleanVideoId) {
    const ytMq = `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`;
    add(buildProxiedImageUrl(ytMq));
    add(ytMq);
  }

  return urls;
}

export const DYNAMIC_THUMBNAIL_ACCENT_KEY =
  'kafal_fm_dynamic_thumbnail_accent_v1';

const dynamicAccentListeners = new Set<() => void>();

export function readDynamicThumbnailAccent(): boolean {
  try {
    const raw = localStorage.getItem(DYNAMIC_THUMBNAIL_ACCENT_KEY);
    if (raw === 'false' || raw === '0' || raw === 'off') return false;
    return true;
  } catch {
    return true;
  }
}

let accentNotifyScheduled = false;

export function saveDynamicThumbnailAccent(enabled: boolean): void {
  try {
    localStorage.setItem(DYNAMIC_THUMBNAIL_ACCENT_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  if (accentNotifyScheduled) return;
  accentNotifyScheduled = true;
  queueMicrotask(() => {
    accentNotifyScheduled = false;
    dynamicAccentListeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore subscriber errors
      }
    });
  });
}

export function subscribeDynamicThumbnailAccent(
  listener: () => void
): () => void {
  dynamicAccentListeners.add(listener);
  return () => {
    dynamicAccentListeners.delete(listener);
  };
}

const DEFAULT_FALLBACK_SWATCH: ExtractedSwatch = {
  dominant: DETERMINISTIC_PALETTES[0].dominant,
  secondary: DETERMINISTIC_PALETTES[0].secondary,
  tertiary: DETERMINISTIC_PALETTES[0].tertiary,
  source: 'fallback',
};

/**
 * React hook that derives a CORS-safe, WCAG contrast-verified Now Playing theme
 * dynamically from the active track's cover thumbnail, falling back cleanly and
 * deterministically to Kafal FM's Obsidian Pulse coral-crimson/rose palette.
 */
export function useDynamicTrackTheme(
  track: Track | null,
  isDark: boolean
): DynamicTrackTheme {
  const [blobTick, setBlobTick] = useState(0);
  const [dynamicAccentEnabled, setDynamicAccentEnabled] = useState<boolean>(() =>
    readDynamicThumbnailAccent()
  );
  const [swatch, setSwatch] = useState<ExtractedSwatch>(() => {
    if (!track || !readDynamicThumbnailAccent()) {
      return DEFAULT_FALLBACK_SWATCH;
    }
    return swatchCache.get(track.id) || getDeterministicTrackSwatch(track);
  });

  useEffect(() => {
    return subscribeDynamicThumbnailAccent(() => {
      setDynamicAccentEnabled(readDynamicThumbnailAccent());
    });
  }, []);

  useEffect(() => {
    return subscribeThumbnailBlobUpdates(() => setBlobTick((n) => n + 1));
  }, []);

  useEffect(() => {
    if (!track || !dynamicAccentEnabled) {
      setSwatch(DEFAULT_FALLBACK_SWATCH);
      return;
    }
    let cancelled = false;

    const cached = swatchCache.get(track.id);
    const fallback = getDeterministicTrackSwatch(track);
    setSwatch(cached || fallback);

    // Skip network sampling if already extracted & cached for this track
    if (cached && cached.source === 'extracted') {
      return;
    }

    const candidates = buildSamplingCandidateUrls(track);
    if (candidates.length === 0) return;

    (async () => {
      for (const src of candidates) {
        const extracted = await sampleImageSwatch(src);
        if (cancelled) return;
        if (extracted) {
          swatchCache.set(track.id, extracted);
          setSwatch(extracted);
          return;
        }
      }
      if (!cancelled) {
        swatchCache.set(track.id, fallback);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [track?.id, track?.thumbnailUrl, track?.youtubeId, blobTick, dynamicAccentEnabled]);

  const effectiveSwatch = dynamicAccentEnabled ? swatch : DEFAULT_FALLBACK_SWATCH;
  return useMemo(
    () => buildDynamicTrackTheme(effectiveSwatch, isDark, dynamicAccentEnabled),
    [effectiveSwatch, isDark, dynamicAccentEnabled]
  );
}

/**
 * Backwards-compatible ambient glow hook returning raw RGB triplet strings.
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

    const candidates = buildSamplingCandidateUrls(track);
    (async () => {
      for (const src of candidates) {
        const extracted = await sampleImageSwatch(src);
        if (cancelled) return;
        if (extracted) {
          const next: AmbientPalette = {
            primary: `${extracted.dominant[0]}, ${extracted.dominant[1]}, ${extracted.dominant[2]}`,
            secondary: `${extracted.secondary[0]}, ${extracted.secondary[1]}, ${extracted.secondary[2]}`,
            accent: `${extracted.dominant[0]}, ${extracted.dominant[1]}, ${extracted.dominant[2]}`,
          };
          paletteCache.set(track.id, next);
          setPalette(next);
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
