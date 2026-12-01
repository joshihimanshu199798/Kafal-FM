import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerPlaybackServiceWorker } from './utils/serviceWorkerPlaybackBridge';

// Evict older PWA caches so live updates and the playback service worker activate immediately
if ('caches' in window) {
  for (let v = 1; v <= 16; v += 1) {
    caches.delete(`kafal-fm-cache-v${v}`).catch(() => {});
  }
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
