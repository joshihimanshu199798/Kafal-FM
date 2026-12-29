import { useSyncExternalStore } from 'react';

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
  glow: string;
}

export const ACCENT_STORAGE_KEY = 'kafal_accent_color_v1';

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'acid-mint', label: 'Acid Mint', hex: '#10B981', glow: '#34D399' },
  { id: 'crimson', label: 'Crimson', hex: '#FF3B5C', glow: '#FF6B81' },
  { id: 'electric-blue', label: 'Electric Blue', hex: '#3B82F6', glow: '#60A5FA' },
  { id: 'solar-amber', label: 'Amber', hex: '#F59E0B', glow: '#FBBF24' },
  { id: 'violet', label: 'Violet', hex: '#8B5CF6', glow: '#A78BFA' },
  { id: 'coral', label: 'Coral', hex: '#F97316', glow: '#FB923C' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4', glow: '#22D3EE' },
  { id: 'rose', label: 'Rose', hex: '#EC4899', glow: '#F472B6' },
];

const DEFAULT_ACCENT = ACCENT_PRESETS[0].hex;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function normalizeHex(raw: string): string {
  const s = (raw || '').trim();
  if (!HEX_RE.test(s)) return DEFAULT_ACCENT;
  if (s.length === 4) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  return s.toUpperCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function mixHex(hex: string, target: number, ratio: number): string {
  const { r, g, b } = hexToRgb(hex);
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0');
  return `#${toHex(r + (target - r) * ratio)}${toHex(g + (target - g) * ratio)}${toHex(
    b + (target - b) * ratio
  )}`.toUpperCase();
}

function getReadableOnSolid(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  // Relative luminance approximation
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#080A09' : '#FFFFFF';
}

function readStoredAccent(): string {
  if (typeof window === 'undefined') return DEFAULT_ACCENT;
  try {
    const saved = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    if (saved && HEX_RE.test(saved.trim())) {
      return normalizeHex(saved);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_ACCENT;
}

let currentAccentHex: string = readStoredAccent();
const listeners = new Set<() => void>();

export function applyAccentCssVariables(hex: string): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeHex(hex);
  const preset = ACCENT_PRESETS.find((p) => p.hex.toUpperCase() === normalized);
  const glow = preset ? preset.glow : mixHex(normalized, 255, 0.28);
  const deepText = mixHex(normalized, 0, 0.22);
  const { r, g, b } = hexToRgb(normalized);
  const onSolid = getReadableOnSolid(normalized);

  const root = document.documentElement;
  root.style.setProperty('--accent', normalized);
  root.style.setProperty('--accent-glow', glow);
  root.style.setProperty('--accent-primary', normalized);
  root.style.setProperty('--accent-secondary', glow);
  root.style.setProperty('--accent-text', root.classList.contains('dark') ? glow : deepText);
  root.style.setProperty('--accent-warm', glow);
  root.style.setProperty('--accent-highlight', normalized);
  root.style.setProperty('--accent-sync-fg', root.classList.contains('dark') ? glow : deepText);
  root.style.setProperty('--bg-active-card', `rgba(${r}, ${g}, ${b}, 0.12)`);
  root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
  root.style.setProperty('--accent-on-solid', onSolid);
}

export function setAccentColor(hex: string): void {
  const normalized = normalizeHex(hex);
  currentAccentHex = normalized;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, normalized);
    } catch {
      // ignore storage errors
    }
  }
  applyAccentCssVariables(normalized);
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });
}

export function getAccentColor(): string {
  return currentAccentHex;
}

export function initAccentTheme(): void {
  currentAccentHex = readStoredAccent();
  applyAccentCssVariables(currentAccentHex);
}

function subscribeAccent(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useAccentTheme(): {
  accentHex: string;
  accentOnSolid: string;
  setAccent: (hex: string) => void;
  presets: AccentPreset[];
} {
  const accentHex = useSyncExternalStore(
    subscribeAccent,
    getAccentColor,
    () => DEFAULT_ACCENT
  );
  return {
    accentHex,
    accentOnSolid: getReadableOnSolid(accentHex),
    setAccent: setAccentColor,
    presets: ACCENT_PRESETS,
  };
}
