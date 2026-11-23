import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register PWA Service Worker & evict older caches so live updates render immediately
if ('caches' in window) {
  caches.delete('kafal-fm-cache-v1').catch(() => {});
  caches.delete('kafal-fm-cache-v2').catch(() => {});
  caches.delete('kafal-fm-cache-v3').catch(() => {});
  caches.delete('kafal-fm-cache-v4').catch(() => {});
  caches.delete('kafal-fm-cache-v5').catch(() => {});
  caches.delete('kafal-fm-cache-v6').catch(() => {});
  caches.delete('kafal-fm-cache-v7').catch(() => {});
  caches.delete('kafal-fm-cache-v8').catch(() => {});
  caches.delete('kafal-fm-cache-v9').catch(() => {});
  caches.delete('kafal-fm-cache-v10').catch(() => {});
  caches.delete('kafal-fm-cache-v11').catch(() => {});
  caches.delete('kafal-fm-cache-v12').catch(() => {});
  caches.delete('kafal-fm-cache-v13').catch(() => {});
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // Service worker registration optional in restricted iframe previews
      });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
