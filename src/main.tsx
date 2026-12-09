import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerPlaybackServiceWorker } from './utils/serviceWorkerPlaybackBridge';

const CATALOG_CACHE_SCHEMA_KEY = 'kafal_catalog_cache_version';
const CATALOG_CACHE_SCHEMA_VERSION = 'v9';

// Synchronously clear stale/mismatched catalog, explore, and thumbnail caches from earlier builds
// while preserving all user preferences (selectedLanguages, selectedArtists, favorites, playlists, theme).
function purgeStaleCatalogCachesOnStartup(): void {
  try {
    if (localStorage.getItem(CATALOG_CACHE_SCHEMA_KEY) === CATALOG_CACHE_SCHEMA_VERSION) {
      return;
    }

    const legacyCacheKeys = [
      'kafal_latest_releases_cache_v1',
      'kafal_latest_releases_cache_v2',
      'kafal_latest_releases_cache_v3',
      'kafal_latest_releases_cache_v4',
      'kafal_latest_releases_cache_v5',
      'recentExploreImpressions',
      'kafal_fm_offline_cached_tracks_v1',
      'kafal_fm_explore_cache_v1',
      'kafal_fm_explore_cache_v2',
    ];
    for (const key of legacyCacheKeys) {
      localStorage.removeItem(key);
    }

    // Clear any legacy dossier or search metadata cache entries without touching user preferences
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('kafal_dossier_') ||
          key.startsWith('kafal_search_cache_') ||
          key.startsWith('kafal_latest_releases_cache_v1') ||
          key.startsWith('kafal_latest_releases_cache_v2') ||
          key.startsWith('kafal_latest_releases_cache_v3') ||
          key.startsWith('kafal_latest_releases_cache_v4') ||
          key.startsWith('kafal_latest_releases_cache_v5'))
      ) {
        localStorage.removeItem(key);
      }
    }

    localStorage.setItem(CATALOG_CACHE_SCHEMA_KEY, CATALOG_CACHE_SCHEMA_VERSION);

    // Clear stale IndexedDB thumbnail blobs so updated exact videoId thumbnails load fresh
    if (typeof indexedDB !== 'undefined') {
      try {
        const req = indexedDB.open('kafal_fm_media_blobs_v1', 1);
        req.onsuccess = () => {
          const db = req.result;
          try {
            if (db.objectStoreNames.contains('thumbnail_blobs')) {
              const tx = db.transaction('thumbnail_blobs', 'readwrite');
              tx.objectStore('thumbnail_blobs').clear();
            }
          } catch {
            // ignore IndexedDB clear errors
          } finally {
            db.close();
          }
        };
      } catch {
        // ignore IndexedDB errors in restricted environments
      }
    }
  } catch {
    // ignore storage errors in private browsing
  }
}

purgeStaleCatalogCachesOnStartup();

// Evict all older PWA caches dynamically so live updates activate immediately
if ('caches' in window) {
  caches
    .keys()
    .then((keys) =>
      Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith('kafal-fm-cache-') && key !== 'kafal-fm-cache-v24'
          )
          .map((key) => caches.delete(key))
      )
    )
    .catch(() => {});
}

// Register the Service Worker immediately so background playback keep-alive & MediaSession
// transport routing are ready as early as possible without waiting for a full page reload.
if ('serviceWorker' in navigator) {
  if (document.readyState === 'complete') {
    void registerPlaybackServiceWorker();
  } else {
    window.addEventListener(
      'load',
      () => {
        void registerPlaybackServiceWorker();
      },
      { once: true }
    );
  }
}

createRoot(document.getElementById('root')!).render(<App />);
