import { Capacitor } from '@capacitor/core';
import {
  MediaSession as NativeMediaSession,
  type ActionHandler as NativeActionHandler,
  type MediaImage as NativeMediaImage,
  type MediaSessionAction as NativeMediaSessionAction,
  type MediaSessionPlaybackState,
} from '@capgo/capacitor-media-session';

export interface UnifiedMediaMetadata {
  title: string;
  artist: string;
  album?: string;
  artwork?: NativeMediaImage[];
}

export interface UnifiedPositionState {
  duration: number;
  playbackRate: number;
  position: number;
}

export interface UnifiedMediaActionHandlers {
  play?: () => void;
  pause?: () => void;
  stop?: () => void;
  previoustrack?: () => void;
  nexttrack?: () => void;
  seekbackward?: (seekOffset?: number) => void;
  seekforward?: (seekOffset?: number) => void;
  seekto?: (seekTime: number) => void;
}

declare global {
  interface Window {
    KafalAndroidAudio?: {
      setBackgroundPlaybackActive?: (active: boolean) => void;
    };
  }
}

export function isNativeCapacitorPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function isNativeCapacitor(): boolean {
  return isNativeCapacitorPlatform();
}

function hasWebMediaSession(): boolean {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator;
}

/**
 * Filters artwork URLs for native Android MediaSessionPlugin.java:
 * Native urlToBitmap() fetches the first entry synchronously and aborts if it
 * hits a 404 (such as `/api/proxy-image` inside a static APK). Prioritize direct
 * public `https://` artwork URLs so lock-screen cover art renders reliably.
 */
function selectNativeArtwork(artwork: NativeMediaImage[]): NativeMediaImage[] {
  const valid = artwork.filter((item) => Boolean(item?.src));
  const directPublic = valid.filter(
    (item) =>
      /^https?:\/\//i.test(item.src) &&
      !item.src.includes('/api/proxy-image') &&
      !item.src.startsWith('https://localhost') &&
      !item.src.startsWith('http://localhost')
  );
  return directPublic.length > 0 ? directPublic : valid;
}

/**
 * Unified MediaSession service for Kafal FM.
 * - On Capacitor Android/iOS (`Capacitor.isNativePlatform()`), delegates to
 *   `@capgo/capacitor-media-session` so Android's `mediaPlayback` foreground
 *   service keeps playback alive on minimize/screen-lock with native notification controls,
 *   and coordinates with `MainActivity`'s `KafalAndroidAudio` WakeLock & WebView bridge.
 * - On web browsers, falls back cleanly to `navigator.mediaSession`.
 */
export const mediaSessionService = {
  isMediaSessionAvailable(): boolean {
    return isNativeCapacitor() || hasWebMediaSession();
  },

  syncNativeBackgroundKeepAlive(active: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      window.KafalAndroidAudio?.setBackgroundPlaybackActive?.(Boolean(active));
    } catch {
      // Running in a browser or before native bridge attached
    }
  },

  async setMetadata(metadata: UnifiedMediaMetadata): Promise<void> {
    const title = (metadata.title || 'Kafal FM').trim();
    const artist = (metadata.artist || 'Kafal FM').trim();
    const album = (metadata.album || 'Kafal FM').trim() || 'Kafal FM';
    const artwork = (metadata.artwork || []).filter((item) => Boolean(item?.src));

    if (isNativeCapacitor()) {
      try {
        await NativeMediaSession.setMetadata({
          title,
          artist,
          album,
          artwork: selectNativeArtwork(artwork),
        });
      } catch {
        // Native plugin unavailable or not yet bound; fall through safely
      }
    }

    if (hasWebMediaSession()) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album,
          artwork: artwork.map((img) => ({
            src: img.src,
            sizes: img.sizes || '512x512',
            type: img.type || 'image/jpeg',
          })),
        });
      } catch {
        // Ignore browser MediaMetadata errors
      }
    }
  },

  async setPlaybackState(options: {
    playbackState: MediaSessionPlaybackState;
  }): Promise<void> {
    const state = options.playbackState;

    if (isNativeCapacitor()) {
      try {
        await NativeMediaSession.setPlaybackState({ playbackState: state });
      } catch {
        // Ignore native bridge errors
      }
    }

    if (hasWebMediaSession()) {
      try {
        navigator.mediaSession.playbackState = state;
      } catch {
        // Ignore browser MediaSession errors
      }
    }
  },

  async setPositionState(options: UnifiedPositionState): Promise<void> {
    const duration = Number.isFinite(options.duration)
      ? Math.max(1, options.duration)
      : 0;
    if (duration <= 0) return;

    const playbackRate = Number.isFinite(options.playbackRate)
      ? Math.max(0.25, options.playbackRate)
      : 1;
    const position = Number.isFinite(options.position)
      ? Math.max(0, Math.min(options.position, duration))
      : 0;

    if (isNativeCapacitor()) {
      try {
        await NativeMediaSession.setPositionState({
          duration,
          playbackRate,
          position,
        });
      } catch {
        // Ignore native position state errors
      }
    }

    if (
      hasWebMediaSession() &&
      typeof navigator.mediaSession.setPositionState === 'function'
    ) {
      try {
        navigator.mediaSession.setPositionState({
          duration,
          playbackRate,
          position,
        });
      } catch {
        // Ignore browser position validation errors
      }
    }
  },

  /**
   * Registers transport control handlers (`play`, `pause`, `stop`, `previoustrack`,
   * `nexttrack`, `seekbackward`, `seekforward`, `seekto`) on both Capacitor's native
   * media foreground service and Web MediaSession. Returns a cleanup function.
   */
  setActionHandlers(handlers: UnifiedMediaActionHandlers): () => void {
    const nativeActions: NativeMediaSessionAction[] = [
      'play',
      'pause',
      'stop',
      'previoustrack',
      'nexttrack',
      'seekbackward',
      'seekforward',
      'seekto',
    ];

    const bindNative = (
      action: NativeMediaSessionAction,
      cb: NativeActionHandler | null
    ) => {
      if (!isNativeCapacitor()) return;
      NativeMediaSession.setActionHandler({ action }, cb).catch(() => {
        // Ignore unsupported native actions
      });
    };

    const bindWeb = (
      action: MediaSessionAction,
      cb: MediaSessionActionHandler | null
    ) => {
      if (!hasWebMediaSession()) return;
      try {
        navigator.mediaSession.setActionHandler(action, cb);
      } catch {
        // Some browsers do not support every MediaSession action
      }
    };

    // Native Capacitor MediaSession handlers
    bindNative('play', handlers.play ? () => handlers.play?.() : null);
    bindNative('pause', handlers.pause ? () => handlers.pause?.() : null);
    bindNative('stop', handlers.stop ? () => handlers.stop?.() : null);
    bindNative(
      'previoustrack',
      handlers.previoustrack ? () => handlers.previoustrack?.() : null
    );
    bindNative(
      'nexttrack',
      handlers.nexttrack ? () => handlers.nexttrack?.() : null
    );
    bindNative(
      'seekbackward',
      handlers.seekbackward ? () => handlers.seekbackward?.(10) : null
    );
    bindNative(
      'seekforward',
      handlers.seekforward ? () => handlers.seekforward?.(10) : null
    );
    bindNative(
      'seekto',
      handlers.seekto
        ? (details) => {
            if (
              typeof details.seekTime === 'number' &&
              Number.isFinite(details.seekTime)
            ) {
              handlers.seekto?.(Math.max(0, details.seekTime));
            }
          }
        : null
    );

    // Web MediaSession fallback handlers
    bindWeb('play', handlers.play ? () => handlers.play?.() : null);
    bindWeb('pause', handlers.pause ? () => handlers.pause?.() : null);
    bindWeb('stop', handlers.stop ? () => handlers.stop?.() : null);
    bindWeb(
      'previoustrack',
      handlers.previoustrack ? () => handlers.previoustrack?.() : null
    );
    bindWeb(
      'nexttrack',
      handlers.nexttrack ? () => handlers.nexttrack?.() : null
    );
    bindWeb(
      'seekbackward',
      handlers.seekbackward
        ? (details) => handlers.seekbackward?.(details.seekOffset || 10)
        : null
    );
    bindWeb(
      'seekforward',
      handlers.seekforward
        ? (details) => handlers.seekforward?.(details.seekOffset || 10)
        : null
    );
    bindWeb(
      'seekto',
      handlers.seekto
        ? (details) => {
            if (
              typeof details.seekTime === 'number' &&
              Number.isFinite(details.seekTime)
            ) {
              handlers.seekto?.(Math.max(0, details.seekTime));
            }
          }
        : null
    );

    return () => {
      nativeActions.forEach((action) => {
        bindNative(action, null);
        bindWeb(action, null);
      });
    };
  },
};
