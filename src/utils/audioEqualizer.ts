export type EqualizerPreset =
  | 'Flat'
  | 'Bass Boost'
  | 'Vocal Clarity'
  | 'Acoustic'
  | 'Midnight Chill'
  | 'Custom';

export interface EqualizerBandSpec {
  id: string;
  frequencyHz: number;
  label: string;
  filterType: BiquadFilterType;
  q: number;
}

export const EQ_BANDS: EqualizerBandSpec[] = [
  { id: '60hz', frequencyHz: 60, label: '60Hz', filterType: 'lowshelf', q: 0.7 },
  { id: '230hz', frequencyHz: 230, label: '230Hz', filterType: 'peaking', q: 1.0 },
  { id: '910hz', frequencyHz: 910, label: '910Hz', filterType: 'peaking', q: 1.0 },
  { id: '3.6khz', frequencyHz: 3600, label: '3.6kHz', filterType: 'peaking', q: 1.0 },
  { id: '14khz', frequencyHz: 14000, label: '14kHz', filterType: 'highshelf', q: 0.7 },
];

export const EQ_PRESET_OPTIONS: Exclude<EqualizerPreset, 'Custom'>[] = [
  'Flat',
  'Bass Boost',
  'Vocal Clarity',
  'Acoustic',
  'Midnight Chill',
];

export const EQ_PRESET_CURVES: Record<
  Exclude<EqualizerPreset, 'Custom'>,
  [number, number, number, number, number]
> = {
  Flat: [0, 0, 0, 0, 0],
  'Bass Boost': [6, 3.5, 0, 1.5, 2],
  'Vocal Clarity': [-2, 0.5, 4.5, 4, 2],
  Acoustic: [2.5, 1.5, 2, 3, 3.5],
  'Midnight Chill': [4, 2, -1, -2.5, -3],
};

export const EQ_PRESET_STORAGE_KEY = 'kafal_fm_eq_preset_v1';
export const EQ_BANDS_STORAGE_KEY = 'kafal_fm_eq_bands_v1';

export function normalizeEqPreset(raw?: string | null): EqualizerPreset {
  if (!raw) return 'Flat';
  if (raw === 'Balanced') return 'Flat';
  if (raw === 'Warm Bass') return 'Bass Boost';
  if (
    raw === 'Flat' ||
    raw === 'Bass Boost' ||
    raw === 'Vocal Clarity' ||
    raw === 'Acoustic' ||
    raw === 'Midnight Chill' ||
    raw === 'Custom'
  ) {
    return raw;
  }
  return 'Flat';
}

export function getPresetBands(preset: EqualizerPreset): number[] {
  if (preset === 'Custom') {
    return [...EQ_PRESET_CURVES.Flat];
  }
  return [...(EQ_PRESET_CURVES[preset] || EQ_PRESET_CURVES.Flat)];
}

export function readStoredEqPreset(): EqualizerPreset {
  if (typeof window === 'undefined') return 'Flat';
  try {
    return normalizeEqPreset(localStorage.getItem(EQ_PRESET_STORAGE_KEY));
  } catch {
    return 'Flat';
  }
}

export function saveStoredEqPreset(preset: EqualizerPreset): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(EQ_PRESET_STORAGE_KEY, preset);
  } catch {
    // ignore
  }
}

export function readStoredEqBands(fallbackPreset: EqualizerPreset): number[] {
  if (typeof window === 'undefined') return getPresetBands(fallbackPreset);
  try {
    const raw = localStorage.getItem(EQ_BANDS_STORAGE_KEY);
    if (!raw) return getPresetBands(fallbackPreset);
    const parsed = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.length === EQ_BANDS.length &&
      parsed.every((v) => typeof v === 'number' && Number.isFinite(v))
    ) {
      return parsed.map((v) => Math.max(-12, Math.min(12, v)));
    }
  } catch {
    // ignore
  }
  return getPresetBands(fallbackPreset);
}

export function saveStoredEqBands(bands: number[]): void {
  if (typeof window === 'undefined') return;
  try {
    const clamped = bands
      .slice(0, EQ_BANDS.length)
      .map((v) => Math.max(-12, Math.min(12, Math.round(v * 10) / 10)));
    localStorage.setItem(EQ_BANDS_STORAGE_KEY, JSON.stringify(clamped));
  } catch {
    // ignore
  }
}
