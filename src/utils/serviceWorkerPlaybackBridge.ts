import { isCapacitorNative } from './capacitorRuntime';

export interface SwPlaybackSnapshot {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  backgroundPlayEnabled: boolean;
  updatedAt?: number;
}

export type SwPlaybackAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'seek'
  | 'reconnect'
  | 'focus';

export type SwIncomingEvent =
  | {
      type: 'PLAYBACK_HEARTBEAT_ACK';
      trackId: string | null;
      isPlaying: boolean;
      currentTime: number;
      duration: number;
      backgroundPlayEnabled: boolean;
      serverTime: number;
    }
  | {
      type: 'PLAYBACK_COMMAND';
      action: SwPlaybackAction;
      seekTime?: number;
      timestamp: number;
    }
  | {
      type: 'PLAYBACK_REMOTE_PAUSE';
      reason?: string;
      timestamp: number;
    }
  | {
      type: 'PLAYBACK_STATE_SNAPSHOT';
      state: SwPlaybackSnapshot;
    };

const PLAYBACK_CHANNEL_NAME = 'kafal-fm-playback-sw';
const RECOVERY_STORAGE_KEY = 'kafal_fm_playback_recovery_v1';
export const SW_KEEPALIVE_AUDIO_URL = './sw-keepalive.wav';

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

/**
 * Registers ./sw.js immediately on web/PWA (with updateViaCache: 'none') and triggers
 * skipWaiting if a newer playback worker is installed. Skipped cleanly inside native
 * Capacitor Android/iOS WebViews where static assets are already bundled locally.
 */
export function registerPlaybackServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  const isPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.endsWith('.run.app') ||
      window.location.hostname.includes('aistudio'));

  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    isCapacitorNative() ||
    isPreviewHost ||
    window.location.protocol === 'file:'
  ) {
    return Promise.resolve(null);
  }
  if (registrationPromise) return registrationPromise;

  const hadExistingController = Boolean(navigator.serviceWorker.controller);
  if (hadExistingController) {
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        try {
          const reloadKey = 'kafal_sw_reloaded_v27';
          if (window.sessionStorage.getItem(reloadKey)) return;
          window.sessionStorage.setItem(reloadKey, '1');
        } catch {
          // ignore storage restrictions
        }
        window.location.reload();
      },
      { once: true }
    );
  }

  registrationPromise = navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      if (reg.waiting) {
        try {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // ignore
        }
      }
      reg.addEventListener('updatefound', () => {
        const nextWorker = reg.installing;
        if (!nextWorker) return;
        nextWorker.addEventListener('statechange', () => {
          if (
            nextWorker.state === 'installed' &&
            navigator.serviceWorker.controller
          ) {
            try {
              nextWorker.postMessage({ type: 'SKIP_WAITING' });
            } catch {
              // ignore
            }
          }
        });
      });
      reg.update().catch(() => {});
      return reg;
    })
    .catch(() => null);

  return registrationPromise;
}

export function isServiceWorkerControlling(): boolean {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  return Boolean(navigator.serviceWorker.controller);
}

/**
 * Returns the SW-served Range-capable /sw-keepalive.wav URL when the Service Worker
 * controls the page, falling back seamlessly to a local Blob WAV URL otherwise.
 */
export function getKeepAliveAudioSourceUrl(fallbackBlobUrl: string): string {
  return isServiceWorkerControlling() ? SW_KEEPALIVE_AUDIO_URL : fallbackBlobUrl;
}

function postToActiveServiceWorker(message: Record<string, unknown>): boolean {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const controller = navigator.serviceWorker.controller;
    if (controller) {
      controller.postMessage(message);
      return true;
    }
    navigator.serviceWorker.ready
      .then((reg) => {
        reg.active?.postMessage(message);
      })
      .catch(() => {});
    return false;
  } catch {
    return false;
  }
}

export function savePlaybackRecoverySnapshot(snapshot: SwPlaybackSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      RECOVERY_STORAGE_KEY,
      JSON.stringify({
        ...snapshot,
        updatedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readPlaybackRecoverySnapshot(): SwPlaybackSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SwPlaybackSnapshot;
    if (!parsed || typeof parsed.trackId !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function syncPlaybackStateToSW(snapshot: SwPlaybackSnapshot): void {
  savePlaybackRecoverySnapshot(snapshot);
  postToActiveServiceWorker({
    type: 'PLAYBACK_STATE_SYNC',
    ...snapshot,
  });
}

export function sendPlaybackHeartbeatToSW(payload: {
  trackId: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
}): void {
  postToActiveServiceWorker({
    type: 'PLAYBACK_HEARTBEAT',
    ...payload,
  });
}

export function subscribeToSWPlaybackEvents(
  handler: (event: SwIncomingEvent) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleSwMessage = (ev: MessageEvent) => {
    const data = ev.data as SwIncomingEvent | undefined;
    if (!data || typeof data !== 'object' || !('type' in data)) return;
    handler(data);
  };

  let swAttached = false;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    swAttached = true;
  }

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(PLAYBACK_CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent) => {
        const data = ev.data as SwIncomingEvent | undefined;
        if (!data || typeof data !== 'object' || !('type' in data)) return;
        // Avoid double-handling HEARTBEAT_ACK if SW already posted directly via event.source
        if (data.type === 'PLAYBACK_HEARTBEAT_ACK' && swAttached) return;
        handler(data);
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    if (swAttached && 'serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
    if (channel) {
      try {
        channel.close();
      } catch {
        // ignore
      }
    }
  };
}
