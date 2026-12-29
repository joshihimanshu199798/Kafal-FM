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
import {
  buildCanonicalKeyForInput,
  getCachedResolvedArtwork,
  resolveTrackArtwork,
  subscribeResolvedArtwork,
} from './trackArtworkPipeline';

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

// Curated Graphite Studio & Acid Mint deterministic fallbacks
const DETERMINISTIC_PALETTES: Array<{
  dominant: RgbTuple;
  secondary: RgbTuple;
  tertiary: RgbTuple;
}> = [
  { dominant: [16, 185, 129], secondary: [5, 150, 105], tertiary: [52, 211, 153] },
  { dominant: [52, 211, 153], secondary: [16, 185, 129], tertiary: [15, 118, 110] },
  { dominant: [5, 150, 105], secondary: [20, 184, 166], tertiary: [52, 211, 153] },
  { dominant: [16, 185, 129], secondary: [13, 148, 136], tertiary: [110, 231, 183] },
  { dominant: [4, 120, 87], secondary: [16, 185, 129], tertiary: [52, 211, 153] },
  { dominant: [20, 184, 166], secondary: [16, 185, 129], tertiary: [45, 212, 191] },
];

const REGION_PALETTES: Record<string, AmbientPalette[]> = {
  Garhwali: [
    { primary: '16, 185, 129', secondary: '5, 150, 105', accent: '52, 211, 153' },
    { primary: '52, 211, 153', secondary: '13, 148, 136', accent: '16, 185, 129' },
  ],
  Kumaoni: [
    { primary: '5, 150, 105', secondary: '16, 185, 129', accent: '110, 231, 183' },
    { primary: '20, 184, 166', secondary: '4, 120, 87', accent: '52, 211, 153' },
  ],
  Jaunsari: [
    { primary: '16, 185, 129', secondary: '15, 118, 110', accent: '52, 211, 153' },
    { primary: '5, 150, 105', secondary: '52, 211, 153', accent: '110, 231, 183' },
  ],
};

const swatchCache = new Map<string, ExtractedSwatch>();
const paletteCache = new Map<string, AmbientPalette>();

// Persistent IndexedDB palette cache keyed strictly by canonical `trackKey`
const PALETTE_DB_NAME = 'kafal_track_palette_v1';
const PALETTE_DB_VERSION = 1;
const PALETTE_DB_STORE = 'palettes';
const PALETTE_LS_MIRROR_KEY = 'kafal_track_palette_mirror_v1';
const PALETTE_MAX_MIRROR = 180;
const PALETTE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

interface StoredPaletteRecord {
  trackKey: string;
  dominant: RgbTuple;
  secondary: RgbTuple;
  tertiary: RgbTuple;
  coverUrl: string;
  title?: string;
  artist?: string;
  updatedAt: number;
  expiresAt: number;
}

const persistedPaletteByKey = new Map<string, StoredPaletteRecord>();
let paletteDbPromise: Promise<IDBDatabase | null> | null = null;
let paletteHydrated = false;
let paletteMirrorTimer: number | null = null;
const paletteUpdateListeners = new Set<(trackKey?: string) => void>();

function openPaletteDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (paletteDbPromise) return paletteDbPromise;
  paletteDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(PALETTE_DB_NAME, PALETTE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PALETTE_DB_STORE)) {
          db.createObjectStore(PALETTE_DB_STORE, { keyPath: 'trackKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return paletteDbPromise;
}

function hydratePaletteMirrorSync(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(PALETTE_LS_MIRROR_KEY);
    if (!raw) return;
    const rows = JSON.parse(raw) as StoredPaletteRecord[];
    if (!Array.isArray(rows)) return;
    const now = Date.now();
    for (const row of rows) {
      if (row && row.trackKey && row.expiresAt > now && Array.isArray(row.dominant)) {
        persistedPaletteByKey.set(row.trackKey, row);
        const swatch: ExtractedSwatch = {
          dominant: row.dominant,
          secondary: row.secondary || row.dominant,
          tertiary: row.tertiary || row.secondary || row.dominant,
          source: 'extracted',
        };
        swatchCache.set(`${row.trackKey}|${row.coverUrl || ''}`, swatch);
        swatchCache.set(row.trackKey, swatch);
      }
    }
  } catch {
    // ignore storage parse errors
  }
}

function schedulePaletteMirrorPersist(): void {
  if (typeof window === 'undefined' || paletteMirrorTimer !== null) return;
  paletteMirrorTimer = window.setTimeout(() => {
    paletteMirrorTimer = null;
    try {
      const now = Date.now();
      const sorted = Array.from(persistedPaletteByKey.values())
        .filter((r) => r.expiresAt > now)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, PALETTE_MAX_MIRROR);
      window.localStorage.setItem(PALETTE_LS_MIRROR_KEY, JSON.stringify(sorted));
    } catch {
      // ignore quota errors
    }
  }, 400);
}

function persistPaletteRecord(record: StoredPaletteRecord): void {
  persistedPaletteByKey.set(record.trackKey, record);
  const swatch: ExtractedSwatch = {
    dominant: record.dominant,
    secondary: record.secondary,
    tertiary: record.tertiary,
    source: 'extracted',
  };
  swatchCache.set(`${record.trackKey}|${record.coverUrl || ''}`, swatch);
  swatchCache.set(record.trackKey, swatch);
  schedulePaletteMirrorPersist();
  paletteUpdateListeners.forEach((cb) => {
    try {
      cb(record.trackKey);
    } catch {
      // ignore listener errors
    }
  });
  void openPaletteDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(PALETTE_DB_STORE, 'readwrite');
      tx.objectStore(PALETTE_DB_STORE).put(record);
    } catch {
      // ignore DB errors
    }
  });
}

hydratePaletteMirrorSync();

export async function hydrateTrackPaletteCache(): Promise<number> {
  if (paletteHydrated) return persistedPaletteByKey.size;
  paletteHydrated = true;
  hydratePaletteMirrorSync();
  const db = await openPaletteDb();
  if (!db) return persistedPaletteByKey.size;
  return new Promise<number>((resolve) => {
    try {
      const tx = db.transaction(PALETTE_DB_STORE, 'readonly');
      const req = tx.objectStore(PALETTE_DB_STORE).getAll();
      req.onsuccess = () => {
        const now = Date.now();
        const rows = (req.result as StoredPaletteRecord[]) || [];
        let loaded = 0;
        for (const row of rows) {
          if (row && row.trackKey && row.expiresAt > now && Array.isArray(row.dominant)) {
            persistedPaletteByKey.set(row.trackKey, row);
            const swatch: ExtractedSwatch = {
              dominant: row.dominant,
              secondary: row.secondary || row.dominant,
              tertiary: row.tertiary || row.secondary || row.dominant,
              source: 'extracted',
            };
            swatchCache.set(`${row.trackKey}|${row.coverUrl || ''}`, swatch);
            swatchCache.set(row.trackKey, swatch);
            loaded += 1;
          }
        }
        if (loaded > 0) {
          paletteUpdateListeners.forEach((cb) => {
            try {
              cb();
            } catch {
              // ignore
            }
          });
        }
        resolve(loaded);
      };
      req.onerror = () => resolve(persistedPaletteByKey.size);
    } catch {
      resolve(persistedPaletteByKey.size);
    }
  });
}

export function getCachedSwatchByTrackKey(trackKey: string): ExtractedSwatch | null {
  if (!trackKey) return null;
  const rec = persistedPaletteByKey.get(trackKey);
  if (!rec || rec.expiresAt <= Date.now()) return null;
  return {
    dominant: rec.dominant,
    secondary: rec.secondary,
    tertiary: rec.tertiary,
    source: 'extracted',
  };
}

export function getCachedAmbientPairByKey(trackKey: string): [string, string] | null {
  const sw = getCachedSwatchByTrackKey(trackKey);
  if (!sw) return null;
  return [
    `${sw.dominant[0]}, ${sw.dominant[1]}, ${sw.dominant[2]}`,
    `${sw.secondary[0]}, ${sw.secondary[1]}, ${sw.secondary[2]}`,
  ];
}

export function subscribePaletteCacheUpdates(cb: (trackKey?: string) => void): () => void {
  paletteUpdateListeners.add(cb);
  return () => {
    paletteUpdateListeners.delete(cb);
  };
}

export async function prefetchTrackAmbientPalette(track: Track): Promise<void> {
  const key = buildCanonicalKeyForInput(track);
  if (!key || getCachedSwatchByTrackKey(key)) return;
  try {
    await resolveTrackArtwork(track);
  } catch {
    // ignore artwork fetch error
  }
  const candidates = buildSamplingCandidateUrls(track);
  for (const src of candidates) {
    const extracted = await sampleImageSwatch(src);
    if (extracted) {
      const resolvedUrl = getCachedResolvedArtwork(track)?.url || track.thumbnailUrl || '';
      const now = Date.now();
      persistPaletteRecord({
        trackKey: key,
        dominant: extracted.dominant,
        secondary: extracted.secondary,
        tertiary: extracted.tertiary,
        coverUrl: resolvedUrl,
        title: track.title,
        artist: track.artist,
        updatedAt: now,
        expiresAt: now + PALETTE_TTL_MS,
      });
      return;
    }
  }
}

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

const WHITE_RGB: RgbTuple = [243, 247, 245];
const DARK_INK_RGB: RgbTuple = [11, 18, 16]; // #0B1210 (Graphite Light ink)
const DARK_CARD_RGB: RgbTuple = [19, 23, 21]; // #131715 (Graphite Obsidian surface)
const DARK_CANVAS_RGB: RgbTuple = [8, 10, 9]; // #080A09 (Graphite Obsidian canvas)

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

  // If the sampled image is near-greyscale, softly steer toward Acid Mint (160°) & Emerald (155°–168°)
  const effectiveHue = rawSat < 10 ? 160 : rawHue;
  const effectiveSecondaryHue =
    rawSat < 10
      ? 155
      : secSat < 10
        ? (effectiveHue + 22) % 360
        : secHue;
  const effectiveTertiaryHue =
    rawSat < 10
      ? 168
      : terSat < 10
        ? (effectiveHue + 336) % 360
        : terHue;

  if (!isDark) {
    const solidSat = clamp(rawSat < 10 ? 84 : rawSat * 0.90, 48, 86);
    const solidRgb: RgbTuple =
      dynamicAccentEnabled && swatch.source === 'extracted'
        ? ensureContrastAgainst(effectiveHue, solidSat, 40, 'darken', [WHITE_RGB], 4.6)
        : [16, 185, 129]; // #10B981 Acid Mint

    const textRgb: RgbTuple =
      dynamicAccentEnabled && swatch.source === 'extracted'
        ? ensureContrastAgainst(effectiveHue, clamp(solidSat, 50, 82), 34, 'darken', [WHITE_RGB, [240, 244, 242]], 4.9)
        : [4, 120, 87]; // #047857 AA+ on #F0F4F2

    const tintRgb = hslToRgb(effectiveHue, clamp(solidSat, 46, 76), 54);
    const secondaryTintRgb = hslToRgb(effectiveSecondaryHue, clamp(solidSat * 0.85, 40, 68), 56);
    const tertiaryTintRgb = hslToRgb(effectiveTertiaryHue, clamp(solidSat * 0.78, 36, 62), 58);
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
      accentShadow: 'none',
      artworkGlow: `rgba(${tr}, ${tg}, ${tb}, 0.18)`,
      ambientWash: `radial-gradient(115% 65% at 50% 0%, rgba(${tr}, ${tg}, ${tb}, 0.12) 0%, rgba(${sr}, ${sg}, ${sb}, 0.06) 45%, rgba(240, 244, 242, 0) 82%)`,
      ambientHalo: `rgba(${tr}, ${tg}, ${tb}, 0.16)`,
      tabTrackBg: 'rgba(255, 255, 255, 0.92)',
      tabTrackBorder: 'rgba(15, 23, 20, 0.09)',
      tabActiveBg: '#FFFFFF',
      tabActiveBorder: `rgba(${ar}, ${ag}, ${ab}, 0.28)`,
      progressTrackBg: 'rgba(15, 23, 20, 0.12)',
      primaryText: '#0B1210',
      secondaryText: '#51605A',
      glowPrimaryRgb: `${tr}, ${tg}, ${tb}`,
      glowSecondaryRgb: `${sr}, ${sg}, ${sb}`,
      glowTertiaryRgb: `${hr}, ${hg}, ${hb}`,
      haloGradient: `radial-gradient(circle at 38% 36%, rgba(${tr}, ${tg}, ${tb}, 0.20) 0%, rgba(${sr}, ${sg}, ${sb}, 0.12) 52%, rgba(240, 244, 242, 0) 78%)`,
      glowRimGradient: `linear-gradient(135deg, rgba(${tr}, ${tg}, ${tb}, 0.36) 0%, rgba(${sr}, ${sg}, ${sb}, 0.28) 55%, rgba(${hr}, ${hg}, ${hb}, 0.24) 100%)`,
      dynamicAccentEnabled,
      source: swatch.source,
    };
  }

  // GRAPHITE OBSIDIAN DARK MODE: subtle artwork-derived ambient tint with Acid Mint defaults
  const solidSat = clamp(rawSat < 10 ? 84 : rawSat * 0.94, 52, 92);
  const candidateBright = hslToRgb(effectiveHue, solidSat, 58);
  const contrastWithDarkInk = getContrastRatio(candidateBright, DARK_INK_RGB);
  const contrastWithWhite = getContrastRatio(candidateBright, WHITE_RGB);

  let solidRgb: RgbTuple;
  let accentOnSolid: string;

  if (dynamicAccentEnabled && swatch.source === 'extracted') {
    if (contrastWithDarkInk >= 5.2) {
      solidRgb = ensureContrastAgainst(effectiveHue, solidSat, 56, 'lighten', [DARK_INK_RGB], 5.2);
      accentOnSolid = '#080A09';
    } else if (contrastWithWhite >= 4.2 || contrastWithWhite >= contrastWithDarkInk) {
      solidRgb = ensureContrastAgainst(effectiveHue, solidSat, 44, 'darken', [WHITE_RGB], 4.5);
      accentOnSolid = '#FFFFFF';
    } else {
      solidRgb = ensureContrastAgainst(effectiveHue, solidSat, 58, 'lighten', [DARK_INK_RGB], 5.2);
      accentOnSolid = '#080A09';
    }
  } else {
    solidRgb = [16, 185, 129]; // #10B981 Acid Mint
    accentOnSolid = '#080A09';
  }

  const textRgb =
    dynamicAccentEnabled && swatch.source === 'extracted'
      ? ensureContrastAgainst(effectiveHue, clamp(solidSat, 54, 88), 68, 'lighten', [DARK_CARD_RGB, DARK_CANVAS_RGB], 5.2)
      : [52, 211, 153] as RgbTuple; // #34D399 Acid Mint Glow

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
    accentSoftBg: `rgba(${ar}, ${ag}, ${ab}, 0.12)`,
    accentSoftBorder: `rgba(${ar}, ${ag}, ${ab}, 0.28)`,
    accentShadow: 'none',
    artworkGlow: `rgba(${tr}, ${tg}, ${tb}, 0.24)`,
    ambientWash: `radial-gradient(115% 65% at 50% 0%, rgba(${tr}, ${tg}, ${tb}, 0.18) 0%, rgba(${sr}, ${sg}, ${sb}, 0.08) 45%, rgba(8, 10, 9, 0) 82%)`,
    ambientHalo: `rgba(${tr}, ${tg}, ${tb}, 0.20)`,
    tabTrackBg: 'rgba(19, 23, 21, 0.90)',
    tabTrackBorder: 'rgba(255, 255, 255, 0.09)',
    tabActiveBg: '#131715',
    tabActiveBorder: `rgba(${ar}, ${ag}, ${ab}, 0.34)`,
    progressTrackBg: 'rgba(255, 255, 255, 0.14)',
    primaryText: '#F3F7F5',
    secondaryText: '#8A9992',
    glowPrimaryRgb: `${tr}, ${tg}, ${tb}`,
    glowSecondaryRgb: `${sr}, ${sg}, ${sb}`,
    glowTertiaryRgb: `${hr}, ${hg}, ${hb}`,
    haloGradient: `radial-gradient(circle at 38% 36%, rgba(${tr}, ${tg}, ${tb}, 0.28) 0%, rgba(${sr}, ${sg}, ${sb}, 0.18) 52%, rgba(8, 10, 9, 0) 78%)`,
    glowRimGradient: `linear-gradient(135deg, rgba(${tr}, ${tg}, ${tb}, 0.44) 0%, rgba(${sr}, ${sg}, ${sb}, 0.36) 55%, rgba(${hr}, ${hg}, ${hb}, 0.30) 100%)`,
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

  // 2. Resolved high-res square artwork from BitChord-inspired pipeline (keyed by canonical trackKey)
  const resolved = getCachedResolvedArtwork(track);
  const addRemote = (rawUrl?: string | null) => {
    const clean = sanitizeImageUrl(rawUrl);
    if (!clean) return;
    if (clean.startsWith('/') || clean.startsWith('blob:') || clean.startsWith('data:')) {
      add(clean);
    } else {
      add(buildProxiedImageUrl(clean));
      add(clean);
    }
  };
  if (resolved?.url) {
    addRemote(resolved.url);
    if (resolved.fallbackUrls?.[0]) {
      addRemote(resolved.fallbackUrls[0]);
    }
  }

  // 3. Clean thumbnailUrl (prefer same-origin proxy first for remote hosts, or direct with crossOrigin)
  const cleanThumb = sanitizeImageUrl(track.thumbnailUrl);
  const cleanVideoId =
    extractCleanYouTubeId(track.youtubeId) ||
    extractCleanYouTubeId(track.thumbnailUrl);

  if (cleanThumb) {
    addRemote(cleanThumb);
  }

  // 4. YouTube thumbnail (same-origin CORS-safe proxy first, then direct with crossOrigin="anonymous")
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
  const [resolvedTick, setResolvedTick] = useState(0);
  const [dynamicAccentEnabled, setDynamicAccentEnabled] = useState<boolean>(() =>
    readDynamicThumbnailAccent()
  );

  const canonicalKey = useMemo(
    () => (track ? buildCanonicalKeyForInput(track) : ''),
    [track?.id, track?.youtubeId, track?.title, track?.artist]
  );

  const resolvedCoverUrl = useMemo(() => {
    if (!track) return '';
    return getCachedResolvedArtwork(track)?.url || '';
  }, [track, canonicalKey, resolvedTick]);

  const swatchCacheKey = track
    ? `${canonicalKey || track.id}|${resolvedCoverUrl}`
    : '';

  const [swatch, setSwatch] = useState<ExtractedSwatch>(() => {
    if (!track || !readDynamicThumbnailAccent()) {
      return DEFAULT_FALLBACK_SWATCH;
    }
    return (
      swatchCache.get(swatchCacheKey) ||
      (canonicalKey ? getCachedSwatchByTrackKey(canonicalKey) : null) ||
      swatchCache.get(track.id) ||
      getDeterministicTrackSwatch(track)
    );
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
    return subscribeResolvedArtwork((updatedKey) => {
      if (!updatedKey || (canonicalKey && updatedKey === canonicalKey)) {
        setResolvedTick((n) => n + 1);
      }
    });
  }, [canonicalKey]);

  useEffect(() => {
    return subscribePaletteCacheUpdates((updatedKey) => {
      if (!updatedKey || (canonicalKey && updatedKey === canonicalKey)) {
        setResolvedTick((n) => n + 1);
      }
    });
  }, [canonicalKey]);

  useEffect(() => {
    if (!track || !dynamicAccentEnabled) {
      setSwatch(DEFAULT_FALLBACK_SWATCH);
      return;
    }
    let cancelled = false;

    const persisted = canonicalKey ? getCachedSwatchByTrackKey(canonicalKey) : null;
    const cached = swatchCache.get(swatchCacheKey);
    const fallback =
      persisted || swatchCache.get(track.id) || getDeterministicTrackSwatch(track);
    setSwatch(cached || fallback);

    // Skip network sampling if already extracted & cached for this exact cover URL
    if (cached && cached.source === 'extracted') {
      return;
    }
    // If persisted palette exists and matches no newer resolved cover, skip re-sampling
    if (persisted && !resolvedCoverUrl) {
      swatchCache.set(swatchCacheKey, persisted);
      return;
    }

    const candidates = buildSamplingCandidateUrls(track);
    if (candidates.length === 0) return;

    (async () => {
      for (const src of candidates) {
        const extracted = await sampleImageSwatch(src);
        if (cancelled) return;
        if (extracted) {
          swatchCache.set(swatchCacheKey, extracted);
          swatchCache.set(track.id, extracted);
          if (canonicalKey) {
            const now = Date.now();
            persistPaletteRecord({
              trackKey: canonicalKey,
              dominant: extracted.dominant,
              secondary: extracted.secondary,
              tertiary: extracted.tertiary,
              coverUrl: resolvedCoverUrl || track.thumbnailUrl || '',
              title: track.title,
              artist: track.artist,
              updatedAt: now,
              expiresAt: now + PALETTE_TTL_MS,
            });
          }
          setSwatch(extracted);
          return;
        }
      }
      if (!cancelled) {
        swatchCache.set(swatchCacheKey, fallback);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    track?.id,
    track?.thumbnailUrl,
    track?.youtubeId,
    canonicalKey,
    resolvedCoverUrl,
    swatchCacheKey,
    blobTick,
    dynamicAccentEnabled,
  ]);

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
  const [resolvedTick, setResolvedTick] = useState(0);
  const canonicalKey = useMemo(
    () => buildCanonicalKeyForInput(track),
    [track.id, track.youtubeId, track.title, track.artist]
  );
  const resolvedUrl = useMemo(
    () => getCachedResolvedArtwork(track)?.url || '',
    [track, canonicalKey, resolvedTick]
  );
  const cacheKey = `${canonicalKey || track.id}|${resolvedUrl}`;

  const [palette, setPalette] = useState<AmbientPalette>(() => {
    return (
      paletteCache.get(cacheKey) ||
      paletteCache.get(track.id) ||
      getSeededFallbackPalette(track)
    );
  });

  useEffect(() => {
    return subscribeThumbnailBlobUpdates(() => setBlobTick((n) => n + 1));
  }, []);

  useEffect(() => {
    return subscribeResolvedArtwork((updatedKey) => {
      if (!updatedKey || (canonicalKey && updatedKey === canonicalKey)) {
        setResolvedTick((n) => n + 1);
      }
    });
  }, [canonicalKey]);

  useEffect(() => {
    let cancelled = false;
    const fallback = paletteCache.get(track.id) || getSeededFallbackPalette(track);
    const cached = paletteCache.get(cacheKey);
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
          paletteCache.set(cacheKey, next);
          paletteCache.set(track.id, next);
          setPalette(next);
          return;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [track, cacheKey, blobTick]);

  return palette;
}
