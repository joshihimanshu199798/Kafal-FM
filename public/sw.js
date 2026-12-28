const CACHE_NAME = 'kafal-fm-cache-v32';
const MEDIA_ART_CACHE = 'kafal-fm-media-art-v2';
const PLAYBACK_CHANNEL_NAME = 'kafal-fm-playback-sw';

const ASSETS_TO_CACHE = [
  './manifest.json',
  './icon.svg',
  './pwa-192x192.png',
  './pwa-512x512.png',
];

/**
 * Authoritative active playback session tracked inside the Service Worker.
 * Allows cross-tab audio exclusivity, background heartbeat liveness wakes,
 * lock-screen notification transport routing, and instant state recovery.
 */
let activePlaybackState = {
  clientId: null,
  trackId: null,
  title: '',
  artist: '',
  album: 'Kafal FM',
  artworkUrl: '',
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  playbackRate: 1,
  backgroundPlayEnabled: true,
  updatedAt: 0,
};

let cachedKeepAliveWavBytes = null;

/**
 * Lazily builds a 4-second 8kHz mono 16-bit PCM WAV containing a 20Hz sub-audible
 * sine wave. Serving this from a real same-origin HTTP endpoint (/sw-keepalive.wav)
 * with HTTP Range (206) support keeps browser audio sessions and OS MediaSession
 * controls alive across tab switches, minimized windows, and mobile screen lock.
 */
function getKeepAliveWavBytes() {
  if (cachedKeepAliveWavBytes) return cachedKeepAliveWavBytes;
  const sampleRate = 8000;
  const durationSec = 4;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const freqHz = 32;
  const peakAmplitude = 1800;
  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.round(
      Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * peakAmplitude
    );
    view.setInt16(44 + i * 2, sample, true);
  }

  cachedKeepAliveWavBytes = new Uint8Array(buffer);
  return cachedKeepAliveWavBytes;
}

function buildKeepAliveAudioResponse(request) {
  const bytes = getKeepAliveWavBytes();
  const total = bytes.byteLength;
  const rangeHeader = request.headers.get('range');

  if (rangeHeader) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Math.min(parseInt(match[1], 10), total - 1) : 0;
      const end = match[2]
        ? Math.min(parseInt(match[2], 10), total - 1)
        : total - 1;
      const safeStart = Number.isFinite(start) && start >= 0 ? start : 0;
      const safeEnd =
        Number.isFinite(end) && end >= safeStart ? end : total - 1;
      const slice = bytes.slice(safeStart, safeEnd + 1);
      return new Response(slice, {
        status: 206,
        statusText: 'Partial Content',
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(slice.byteLength),
          'Content-Range': `bytes ${safeStart}-${safeEnd}/${total}`,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
        },
      });
    }
  }

  return new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'audio/wav',
      'Content-Length': String(total),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
    },
  });
}

function broadcastPlaybackMessage(payload) {
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(PLAYBACK_CHANNEL_NAME);
      bc.postMessage(payload);
      bc.close();
    } catch {
      // Ignore BroadcastChannel unavailability
    }
  }
}

async function warmMediaArtCache(artworkUrl) {
  if (!artworkUrl || typeof artworkUrl !== 'string') return;
  try {
    const parsed = new URL(artworkUrl, self.location.origin);
    if (parsed.origin !== self.location.origin) return;
    const cache = await caches.open(MEDIA_ART_CACHE);
    const existing = await cache.match(parsed.href);
    if (existing) return;
    const res = await fetch(parsed.href, { credentials: 'same-origin' });
    if (res && res.ok) {
      await cache.put(parsed.href, res.clone());
    }
  } catch {
    // Non-critical artwork warm-up
  }
}

async function routeCommandToActiveClient(commandPayload, focusClient = false) {
  const windowClients = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true,
  });

  if (!windowClients || windowClients.length === 0) {
    if (focusClient && self.clients.openWindow) {
      await self.clients.openWindow('/');
    }
    return;
  }

  const target =
    windowClients.find((c) => c.id === activePlaybackState.clientId) ||
    windowClients.find((c) => c.focused) ||
    windowClients[0];

  if (target) {
    target.postMessage({
      type: 'PLAYBACK_COMMAND',
      ...commandPayload,
      timestamp: Date.now(),
    });
    if (focusClient && typeof target.focus === 'function') {
      try {
        await target.focus();
      } catch {
        // Ignore focus restriction
      }
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== MEDIA_ART_CACHE) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  const senderId = event.source && 'id' in event.source ? event.source.id : null;

  if (data.type === 'PLAYBACK_STATE_SYNC') {
    const prevClientId = activePlaybackState.clientId;
    const prevWasPlaying = activePlaybackState.isPlaying;
    const nextIsPlaying = Boolean(data.isPlaying);

    activePlaybackState = {
      clientId: senderId || activePlaybackState.clientId,
      trackId: data.trackId || null,
      title: data.title || '',
      artist: data.artist || '',
      album: data.album || 'Kafal FM',
      artworkUrl: data.artworkUrl || '',
      isPlaying: nextIsPlaying,
      currentTime: Number.isFinite(data.currentTime) ? data.currentTime : 0,
      duration: Number.isFinite(data.duration) ? data.duration : 0,
      playbackRate: Number.isFinite(data.playbackRate) ? data.playbackRate : 1,
      backgroundPlayEnabled:
        data.backgroundPlayEnabled !== undefined
          ? Boolean(data.backgroundPlayEnabled)
          : true,
      updatedAt: Date.now(),
    };

    if (activePlaybackState.artworkUrl) {
      event.waitUntil(warmMediaArtCache(activePlaybackState.artworkUrl));
    }

    // Enforce single-tab playback exclusivity: pause any other Kafal FM tab
    if (
      nextIsPlaying &&
      senderId &&
      prevClientId &&
      prevClientId !== senderId &&
      prevWasPlaying
    ) {
      event.waitUntil(
        self.clients
          .matchAll({ type: 'window', includeUncontrolled: true })
          .then((clientsList) => {
            clientsList.forEach((client) => {
              if (client.id !== senderId) {
                client.postMessage({
                  type: 'PLAYBACK_REMOTE_PAUSE',
                  reason: 'another_tab_started',
                  timestamp: Date.now(),
                });
              }
            });
          })
      );
    }
    return;
  }

  if (data.type === 'PLAYBACK_HEARTBEAT') {
    const now = Date.now();
    if (senderId) {
      activePlaybackState.clientId = senderId;
    }
    if (typeof data.currentTime === 'number' && Number.isFinite(data.currentTime)) {
      activePlaybackState.currentTime = data.currentTime;
    }
    if (typeof data.duration === 'number' && Number.isFinite(data.duration)) {
      activePlaybackState.duration = data.duration;
    }
    if (typeof data.isPlaying === 'boolean') {
      activePlaybackState.isPlaying = data.isPlaying;
    }
    if (typeof data.trackId === 'string') {
      activePlaybackState.trackId = data.trackId;
    }
    activePlaybackState.updatedAt = now;

    const ackPayload = {
      type: 'PLAYBACK_HEARTBEAT_ACK',
      trackId: activePlaybackState.trackId,
      isPlaying: activePlaybackState.isPlaying,
      currentTime: activePlaybackState.currentTime,
      duration: activePlaybackState.duration,
      backgroundPlayEnabled: activePlaybackState.backgroundPlayEnabled,
      serverTime: now,
    };

    if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage(ackPayload);
    }
    broadcastPlaybackMessage(ackPayload);
    return;
  }

  if (data.type === 'PLAYBACK_REQUEST_STATE') {
    if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage({
        type: 'PLAYBACK_STATE_SNAPSHOT',
        state: activePlaybackState,
      });
    }
    return;
  }

  if (data.type === 'PLAYBACK_COMMAND' && data.action) {
    event.waitUntil(
      routeCommandToActiveClient(
        { action: data.action, seekTime: data.seekTime },
        Boolean(data.focus)
      )
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action;

  if (
    action === 'play' ||
    action === 'pause' ||
    action === 'toggle' ||
    action === 'next' ||
    action === 'prev' ||
    action === 'reconnect'
  ) {
    event.waitUntil(routeCommandToActiveClient({ action }, false));
    return;
  }

  event.waitUntil(routeCommandToActiveClient({ action: 'focus' }, true));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Serve synthetic 20Hz sub-audible WAV directly from SW memory for reliable
  // background audio session focus & OS lock-screen MediaSession continuity.
  if (url.origin === self.location.origin && url.pathname === '/sw-keepalive.wav') {
    event.respondWith(buildKeepAliveAudioResponse(event.request));
    return;
  }

  // Stale-while-revalidate caching for cover artwork (both /api/proxy-image and trusted artwork CDNs)
  const isArtworkCdn =
    /(?:^|\.)(?:ytimg\.com|img\.youtube\.com|dzcdn\.net|mzstatic\.com|saavncdn\.com|archive\.org)$/i.test(
      url.hostname
    );
  const isProxiedArtwork =
    url.origin === self.location.origin && url.pathname === '/api/proxy-image';

  if (isProxiedArtwork || (isArtworkCdn && event.request.destination === 'image')) {
    event.respondWith(
      caches.open(MEDIA_ART_CACHE).then((cache) =>
        cache.match(event.request).then((cached) => {
          const networkPromise = fetch(event.request)
            .then((networkRes) => {
              if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
                cache.put(event.request, networkRes.clone()).catch(() => {});
              }
              return networkRes;
            })
            .catch(() => cached || new Response('', { status: 503, statusText: 'Artwork unavailable offline' }));

          // Return cached cover instantly and revalidate in the background
          if (cached) {
            event.waitUntil(networkPromise.catch(() => {}));
            return cached;
          }
          return networkPromise;
        })
      )
    );
    return;
  }

  // Never intercept cross-origin requests, API routes, Vite dev modules, HTML navigations, or JS/CSS bundles
  // so fresh app updates always render immediately without stale Service Worker caches.
  if (
    url.origin !== self.location.origin ||
    event.request.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.mjs') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.jsx') ||
    url.pathname.endsWith('.css') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Static icon/manifest network-first with cache fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        return new Response('Offline', {
          status: 503,
          headers: { 'Content-Type': 'text/plain' },
        });
      })
  );
});
