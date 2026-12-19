import {
  CUSTOM_LANGUAGES_STORAGE_KEY,
  LANGUAGE_MODE_STORAGE_KEY,
  MULTI_LANGUAGE_STORAGE_KEY,
  ONBOARDING_COMPLETED_STORAGE_KEY,
  SELECTED_ARTISTS_STORAGE_KEY,
  SELECTED_LANGUAGES_STORAGE_KEY,
  USER_LANGUAGES_STORAGE_KEY,
  clearOnboardingAndLanguages,
  clearSelectedArtists,
  saveCustomLanguages,
} from '../data/multiLanguageCatalog';

export type ThemeMode = 'light' | 'dark';
export type ThemePreference = ThemeMode;
export type StreamQualityMode = 'auto' | 'data-saver' | 'high-clarity';
export type LegacyAudioBitrate = '96kbps' | '192kbps' | '320kbps';
export type AudioSourceFilterMode =
  | 'all'
  | 'copyright-free'
  | 'regional-mainstream';
export type BottomNavStyle = 'full-docked' | 'floating-pill';
export type CornerRadiusScale = 'compact' | 'rounded' | 'soft-pill';

export const THEME_MODE_STORAGE_KEY = 'kafal_theme_mode';
export const THEME_PREFERENCE_STORAGE_KEY = THEME_MODE_STORAGE_KEY;
export const REGION_ACCENT_TINT_STORAGE_KEY = 'kafal_region_accent_tint';
export const STREAM_QUALITY_STORAGE_KEY = 'kafal_stream_quality';
export const CROSSFADE_ENABLED_STORAGE_KEY = 'kafal_crossfade_enabled';
export const SHOW_CULTURAL_NOTES_STORAGE_KEY = 'kafal_show_cultural_notes';
export const AUDIO_SOURCE_FILTER_STORAGE_KEY = 'kafal_audio_source_filter';
export const BOTTOM_NAV_STYLE_STORAGE_KEY = 'kafal_bottom_nav_style';
export const CORNER_RADIUS_STORAGE_KEY = 'kafal_corner_radius';

const FAVORITES_AND_LIBRARY_KEYS = new Set([
  'kafal_fm_favorites_v2',
  'kafal_fm_followed_artists_v2',
  'kafal_fm_custom_playlists_v2',
  'kafal_fm_custom_tracks_v2',
  'kafal_fm_custom_artists_v2',
  'kafal_fm_custom_albums_v2',
]);

const LANGUAGE_AND_PREFERENCE_KEYS = new Set([
  USER_LANGUAGES_STORAGE_KEY,
  ONBOARDING_COMPLETED_STORAGE_KEY,
  SELECTED_LANGUAGES_STORAGE_KEY,
  SELECTED_ARTISTS_STORAGE_KEY,
  CUSTOM_LANGUAGES_STORAGE_KEY,
  LANGUAGE_MODE_STORAGE_KEY,
  MULTI_LANGUAGE_STORAGE_KEY,
  THEME_MODE_STORAGE_KEY,
  'kafal_theme_preference',
  REGION_ACCENT_TINT_STORAGE_KEY,
  STREAM_QUALITY_STORAGE_KEY,
  CROSSFADE_ENABLED_STORAGE_KEY,
  SHOW_CULTURAL_NOTES_STORAGE_KEY,
  AUDIO_SOURCE_FILTER_STORAGE_KEY,
  BOTTOM_NAV_STYLE_STORAGE_KEY,
  CORNER_RADIUS_STORAGE_KEY,
  'kafal_fm_theme_v2',
  'kafal_fm_visual_style_v1',
  'kafal_fm_audio_quality_v1',
  'kafal_fm_eq_preset_v1',
  'kafal_fm_eq_bands_v1',
  'kafal_fm_background_play_v1',
  'kafal_fm_user_profile_v1',
  'kafal_fm_offline_auto_cache_v1',
  'kafal_dynamic_thumbnail_accent_v1',
]);

export function readThemePreference(): ThemeMode {
  if (typeof window === 'undefined') return 'dark';
  try {
    const primary = localStorage.getItem(THEME_MODE_STORAGE_KEY);
    if (primary === 'light' || primary === 'dark') return primary;
    const legacyPref = localStorage.getItem('kafal_theme_preference');
    if (legacyPref === 'light' || legacyPref === 'dark') return legacyPref;
    const legacy = localStorage.getItem('kafal_fm_theme_v2');
    if (legacy === 'nanda-devi-light') return 'light';
    if (legacy === 'nanda-devi-dark') return 'dark';
    return 'dark';
  } catch {
    return 'dark';
  }
}

export function saveThemePreference(mode: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
    localStorage.setItem('kafal_theme_preference', mode);
  } catch {
    // ignore
  }
}

export function readRegionAccentTint(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(REGION_ACCENT_TINT_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveRegionAccentTint(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      REGION_ACCENT_TINT_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // ignore
  }
}

export function streamQualityToAudioBitrate(
  mode: StreamQualityMode
): LegacyAudioBitrate {
  if (mode === 'data-saver') return '96kbps';
  if (mode === 'high-clarity') return '320kbps';
  return '192kbps';
}

export function audioBitrateToStreamQuality(
  bitrate: LegacyAudioBitrate
): StreamQualityMode {
  if (bitrate === '96kbps') return 'data-saver';
  if (bitrate === '320kbps') return 'high-clarity';
  return 'auto';
}

export function readStreamQuality(): StreamQualityMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = localStorage.getItem(STREAM_QUALITY_STORAGE_KEY);
    if (raw === 'auto' || raw === 'data-saver' || raw === 'high-clarity') {
      return raw;
    }
    const legacy = localStorage.getItem('kafal_fm_audio_quality_v1');
    if (legacy === '96kbps' || legacy === '192kbps' || legacy === '320kbps') {
      return audioBitrateToStreamQuality(legacy);
    }
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function saveStreamQuality(mode: StreamQualityMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STREAM_QUALITY_STORAGE_KEY, mode);
    localStorage.setItem(
      'kafal_fm_audio_quality_v1',
      streamQualityToAudioBitrate(mode)
    );
  } catch {
    // ignore
  }
}

export function readCrossfadeEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(CROSSFADE_ENABLED_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveCrossfadeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      CROSSFADE_ENABLED_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // ignore
  }
}

export function readShowCulturalNotes(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(SHOW_CULTURAL_NOTES_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveShowCulturalNotes(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      SHOW_CULTURAL_NOTES_STORAGE_KEY,
      enabled ? 'true' : 'false'
    );
  } catch {
    // ignore
  }
}

export function readAudioSourceFilter(): AudioSourceFilterMode {
  if (typeof window === 'undefined') return 'all';
  try {
    const raw = localStorage.getItem(AUDIO_SOURCE_FILTER_STORAGE_KEY);
    if (
      raw === 'all' ||
      raw === 'copyright-free' ||
      raw === 'regional-mainstream'
    ) {
      return raw;
    }
    return 'all';
  } catch {
    return 'all';
  }
}

export function saveAudioSourceFilter(mode: AudioSourceFilterMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(AUDIO_SOURCE_FILTER_STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function readBottomNavStyle(): BottomNavStyle {
  if (typeof window === 'undefined') return 'full-docked';
  try {
    const raw = localStorage.getItem(BOTTOM_NAV_STYLE_STORAGE_KEY);
    if (raw === 'floating-pill' || raw === 'full-docked') return raw;
    return 'full-docked';
  } catch {
    return 'full-docked';
  }
}

export function saveBottomNavStyle(style: BottomNavStyle): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(BOTTOM_NAV_STYLE_STORAGE_KEY, style);
  } catch {
    // ignore
  }
}

export function readCornerRadiusScale(): CornerRadiusScale {
  if (typeof window === 'undefined') return 'rounded';
  try {
    const raw = localStorage.getItem(CORNER_RADIUS_STORAGE_KEY);
    if (raw === 'compact' || raw === 'rounded' || raw === 'soft-pill') {
      return raw;
    }
    return 'rounded';
  } catch {
    return 'rounded';
  }
}

export function saveCornerRadiusScale(scale: CornerRadiusScale): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CORNER_RADIUS_STORAGE_KEY, scale);
  } catch {
    // ignore
  }
}

export interface LocalStorageBreakdown {
  totalBytes: number;
  quotaBytes: number;
  keyCount: number;
  favoritesAndLibraryBytes: number;
  preferencesBytes: number;
  cachedMetadataBytes: number;
  otherBytes: number;
  cachedKeyCount: number;
}

function measureStringBytes(str: string): number {
  if (typeof Blob !== 'undefined') {
    return new Blob([str]).size;
  }
  return str.length * 2;
}

export function isCachedMetadataKey(key: string): boolean {
  if (FAVORITES_AND_LIBRARY_KEYS.has(key)) return false;
  if (LANGUAGE_AND_PREFERENCE_KEYS.has(key)) return false;
  const lower = key.toLowerCase();
  return (
    lower.startsWith('kafal_artist_songs_') ||
    lower.includes('dossier') ||
    lower.includes('offline') ||
    lower.includes('cache') ||
    lower.includes('recent_tracks') ||
    lower.includes('play_counts') ||
    lower.includes('podcast_progress') ||
    lower.includes('fresh_')
  );
}

export function inspectLocalStorageUsage(): LocalStorageBreakdown {
  const quotaBytes = 5 * 1024 * 1024; // Typical 5 MB browser quota
  if (typeof window === 'undefined') {
    return {
      totalBytes: 0,
      quotaBytes,
      keyCount: 0,
      favoritesAndLibraryBytes: 0,
      preferencesBytes: 0,
      cachedMetadataBytes: 0,
      otherBytes: 0,
      cachedKeyCount: 0,
    };
  }

  let favoritesAndLibraryBytes = 0;
  let preferencesBytes = 0;
  let cachedMetadataBytes = 0;
  let otherBytes = 0;
  let cachedKeyCount = 0;
  let keyCount = 0;

  try {
    keyCount = localStorage.length;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = measureStringBytes(key) + measureStringBytes(val);

      if (FAVORITES_AND_LIBRARY_KEYS.has(key)) {
        favoritesAndLibraryBytes += bytes;
      } else if (LANGUAGE_AND_PREFERENCE_KEYS.has(key)) {
        preferencesBytes += bytes;
      } else if (isCachedMetadataKey(key)) {
        cachedMetadataBytes += bytes;
        cachedKeyCount += 1;
      } else {
        otherBytes += bytes;
      }
    }
  } catch {
    // ignore storage read error
  }

  const totalBytes =
    favoritesAndLibraryBytes +
    preferencesBytes +
    cachedMetadataBytes +
    otherBytes;

  return {
    totalBytes,
    quotaBytes,
    keyCount,
    favoritesAndLibraryBytes,
    preferencesBytes,
    cachedMetadataBytes,
    otherBytes,
    cachedKeyCount,
  };
}

/**
 * Clears cached metadata, artist fetch caches, dossier caches, offline cache,
 * and recent listening history while strictly preserving favorites, followed artists,
 * custom playlists, and language choices.
 */
export function clearCachedMetadataStorage(): number {
  if (typeof window === 'undefined') return 0;
  const keysToRemove: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && isCachedMetadataKey(key)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  return keysToRemove.length;
}

/**
 * Resets all Kafal FM preferences (theme, region tint, stream quality, crossfade,
 * selected & custom languages, EQ, background play) back to clean defaults and clears
 * cached metadata.
 */
export function resetAllPreferencesStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    saveThemePreference('light');
    localStorage.setItem('kafal_fm_theme_v2', 'nanda-devi-light');
    localStorage.setItem('kafal_fm_visual_style_v1', 'glacier-copper');
    saveRegionAccentTint(true);
    saveStreamQuality('auto');
    saveAudioSourceFilter('all');
    saveCrossfadeEnabled(true);
    saveShowCulturalNotes(true);
    saveBottomNavStyle('full-docked');
    saveCornerRadiusScale('rounded');
    localStorage.setItem('kafal_fm_eq_preset_v1', 'Flat');
    localStorage.setItem('kafal_fm_eq_bands_v1', JSON.stringify([0, 0, 0, 0, 0]));
    localStorage.setItem('kafal_fm_background_play_v1', 'true');
    saveCustomLanguages([]);
    clearSelectedArtists();
    clearOnboardingAndLanguages();
    clearCachedMetadataStorage();
  } catch {
    // ignore
  }
}

export function formatStorageBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
