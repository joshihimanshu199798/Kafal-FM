import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { hydrateThumbnailBlobsFromIdb } from './utils/offlineCache';
import { ensureLibraryMigratedToIdb } from './utils/libraryDb';
import { hydrateYouTubeVideoCacheFromIdb } from './services/youtubeFallback';
import { hydrateImportedPlaylistsFromIdb } from './services/spotifyImport';
import { hydrateSpotifySyncStateFromIdb } from './services/spotifySyncService';
import { initAccentTheme } from './utils/accentTheme';
import './index.css';

initAccentTheme();

// Warm in-memory Blob URL cache, playlists, and resolved videoId cache from IndexedDB
// immediately at startup without blocking first paint or hitting localStorage limits.
void hydrateThumbnailBlobsFromIdb();
void ensureLibraryMigratedToIdb().then(() => {
  void hydrateYouTubeVideoCacheFromIdb();
  void hydrateImportedPlaylistsFromIdb();
  void hydrateSpotifySyncStateFromIdb();
});

// ============================================================================
// STARTUP CATALOG V9 MIGRATION & STALE CACHE PURGE
// Runs synchronously before React mounts so older kafal_catalog_* keys, stale
// cached shelves, and legacy 4-track album stubs are wiped immediately while
// preserving user preferences, likes, saved/custom albums, and taste signals.
// ============================================================================
const KAFAL_CATALOG_V9_KEY = 'kafal_catalog_v9';
const KAFAL_CATALOG_V9_TOKEN = 'ready_2026_full_albums_v9';

const PRESERVED_USER_KEYS = new Set<string>([
  KAFAL_CATALOG_V9_KEY,
  'kafal_selected_languages',
  'kafal_user_languages',
  'kafal_custom_languages_v1',
  'kafal_selected_artists_v1',
  'kafal_onboarding_completed',
  'kafal_fm_favorites',
  'kafal_fm_favorites_v2',
  'kafal_fm_playlists',
  'kafal_fm_playlists_v2',
  'kafal_fm_custom_tracks_v2',
  'kafal_fm_theme',
  'kafal_theme_mode',
  'kafal_theme_preference',
  'kafal_accent_color_v1',
  'kafal_ui_settings_v1',
  'kafal_audio_settings_v1',
  'kafal_eq_settings_v1',
  'kafal_listening_profile_v1',
  'kafal_taste_profile_v1',
  'kafal_smart_shuffle_v1',
  'kafal_saved_album_ids_v1',
  'kafal_custom_albums_v1',
  'kafal_itunes_album_meta_v1',
  'kafal_itunes_album_tracks_v9',
  'kafal_taste_dna_v1',
  'kafal_itunes_peer_releases_v1',
  'recentPlayedIds',
]);

const LEGACY_BANNED_TITLE_RE =
  /\b(old\s+money|brown\s+munde|jo\s+tum\s+mere\s+ho|wildfire\s*\(dadhelo\))\b/i;

function isLegacyCustomTrackInvalid(item: unknown): boolean {
  if (!item || typeof item !== 'object') return true;
  const rec = item as Record<string, unknown>;
  const id = typeof rec.id === 'string' ? rec.id : '';
  const title = typeof rec.title === 'string' ? rec.title : '';
  const artist = typeof rec.artist === 'string' ? rec.artist : '';
  if (/^dyn-/i.test(id)) return true;
  if (
    id === 'ml-punjabi-2026-ap-dhillon-old-money' ||
    id === 'ml-hindi-jo-tum-mere-ho' ||
    id === 'ml-nepali-wildfire-dadheli'
  ) {
    return true;
  }
  if (/\bbipul\s+chettri\b/i.test(artist)) return true;
  if (LEGACY_BANNED_TITLE_RE.test(title)) return true;
  return false;
}

function purgeStaleCatalogCachesOnStartup(): void {
  if (typeof window === 'undefined') return;
  try {
    const currentMarker = window.localStorage.getItem(KAFAL_CATALOG_V9_KEY);
    if (currentMarker !== KAFAL_CATALOG_V9_TOKEN) {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        if (PRESERVED_USER_KEYS.has(key)) continue;

        // Purge all older kafal_catalog_* and feed/cache keys
        const isStaleFeedOrCatalogKey =
          key.startsWith('kafal_latest_releases') ||
          key.startsWith('kafal_catalog_') ||
          key.startsWith('kafal_fm_explore_cache') ||
          key.startsWith('kafal_explore_') ||
          key.startsWith('kafal_artist_songs_') ||
          key.startsWith('kafal_dossier_') ||
          key.startsWith('kafal_360_') ||
          key.startsWith('kafal_search_cache') ||
          key.startsWith('kafal_cc_audio_catalog') ||
          key.startsWith('kafal_archive_mp3_map') ||
          key.startsWith('kafal_feed_') ||
          key.startsWith('kafal_cache_') ||
          key.startsWith('kafal_recent_explore') ||
          key === 'recentExploreImpressions';

        if (isStaleFeedOrCatalogKey) {
          keysToRemove.push(key);
        }
      }

      for (const key of keysToRemove) {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // ignore
        }
      }

      // Scrub legacy banned/synthetic entries from saved custom tracks while keeping user's own tracks
      const rawCustom = window.localStorage.getItem('kafal_fm_custom_tracks_v2');
      if (rawCustom) {
        try {
          const parsed = JSON.parse(rawCustom);
          if (Array.isArray(parsed)) {
            const cleaned = parsed.filter((t) => !isLegacyCustomTrackInvalid(t));
            window.localStorage.setItem(
              'kafal_fm_custom_tracks_v2',
              JSON.stringify(cleaned)
            );
          }
        } catch {
          // ignore malformed custom tracks
        }
      }

      // Also scrub Bipul Chettri from selectedArtists if Nepali is not selected
      try {
        const rawLangs = window.localStorage.getItem('kafal_selected_languages');
        const rawArtists = window.localStorage.getItem('kafal_selected_artists_v1');
        if (rawArtists) {
          const langs: string[] = rawLangs ? JSON.parse(rawLangs) : [];
          const hasNepali =
            Array.isArray(langs) &&
            langs.some((l) => String(l).toLowerCase() === 'nepali');
          if (!hasNepali) {
            const artists: string[] = JSON.parse(rawArtists);
            if (Array.isArray(artists) && artists.includes('bipul-chettri')) {
              window.localStorage.setItem(
                'kafal_selected_artists_v1',
                JSON.stringify(artists.filter((id) => id !== 'bipul-chettri'))
              );
            }
          }
        }
      } catch {
        // ignore
      }

      window.localStorage.setItem(KAFAL_CATALOG_V9_KEY, KAFAL_CATALOG_V9_TOKEN);
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

purgeStaleCatalogCachesOnStartup();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// ============================================================================
// SERVICE WORKER REGISTRATION (Progressive Web App + Offline Support)
// ============================================================================
const isLocalPreview =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.endsWith('.run.app') ||
    window.location.hostname.includes('aistudio'));

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (isLocalPreview) {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const reg of registrations) {
            void reg.unregister();
          }
        })
        .catch(() => {
          // ignore
        });
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
          .catch(() => {
            // ignore
          });
      }
      return;
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (
              newWorker.state === 'installed' &&
              navigator.serviceWorker.controller
            ) {
              window.dispatchEvent(
                new CustomEvent('kafal-sw-update-available', {
                  detail: { registration },
                })
              );
            }
          });
        });
      })
      .catch(() => {
        // Silent fallback in non-HTTPS or sandboxed preview contexts
      });
  });
}
