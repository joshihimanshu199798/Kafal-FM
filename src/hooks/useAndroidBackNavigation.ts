import { useEffect, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { isCapacitorNative } from '../utils/capacitorRuntime';

interface UseAndroidBackNavigationOptions {
  /**
   * Called when the Android hardware Back button (or gesture back) is triggered.
   * Return `true` if a modal, full-screen player, sheet, sub-panel, or non-root tab
   * was closed/navigated; return `false` when already at the root screen.
   */
  onBackPress: () => boolean;
  /**
   * Called when the app transitions to background (`appStateChange` inactive,
   * `pagehide`, or `beforeunload`) so critical `localStorage` state is flushed safely.
   */
  onFlushPersistState?: () => void;
  /**
   * Optional user toast prompt shown on the first back press at the root screen
   * before exiting on a second tap within 2 seconds.
   */
  onRootBackHint?: (message: string) => void;
}

const EXIT_CONFIRM_WINDOW_MS = 2000;

/**
 * Integrates Capacitor's `@capacitor/app` hardware `backButton` listener and
 * `appStateChange` lifecycle hook so Android APK users get native modal/player
 * dismissal, safe state persistence across backgrounding/restarts, and double-tap
 * exit confirmation at the root Explore screen.
 */
export function useAndroidBackNavigation({
  onBackPress,
  onFlushPersistState,
  onRootBackHint,
}: UseAndroidBackNavigationOptions): void {
  const onBackPressRef = useRef(onBackPress);
  const onFlushRef = useRef(onFlushPersistState);
  const onHintRef = useRef(onRootBackHint);
  const lastRootBackAtRef = useRef<number>(0);

  useEffect(() => {
    onBackPressRef.current = onBackPress;
    onFlushRef.current = onFlushPersistState;
    onHintRef.current = onRootBackHint;
  }, [onBackPress, onFlushPersistState, onRootBackHint]);

  // 1. Reliable persistence flush on browser/WebView pagehide & beforeunload
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFlush = () => {
      try {
        onFlushRef.current?.();
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('beforeunload', handleFlush);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('beforeunload', handleFlush);
    };
  }, []);

  // 2. Capacitor Android hardware backButton & appStateChange listeners
  useEffect(() => {
    if (!isCapacitorNative()) return;

    let isDisposed = false;
    let backListenerHandle: { remove: () => Promise<void> } | null = null;
    let stateListenerHandle: { remove: () => Promise<void> } | null = null;

    CapacitorApp.addListener('backButton', () => {
      // First let the app close any open modal, Now Playing sheet, artist view, or return to Explore
      const handled = onBackPressRef.current();
      if (handled) {
        lastRootBackAtRef.current = 0;
        return;
      }

      // Already at root Explore: require double-tap within 2 seconds to exit cleanly
      const now = Date.now();
      if (now - lastRootBackAtRef.current <= EXIT_CONFIRM_WINDOW_MS) {
        try {
          onFlushRef.current?.();
        } catch {
          // ignore
        }
        void CapacitorApp.exitApp();
      } else {
        lastRootBackAtRef.current = now;
        onHintRef.current?.('Press back again to exit Kafal FM');
      }
    })
      .then((handle) => {
        if (isDisposed) {
          void handle.remove();
        } else {
          backListenerHandle = handle;
        }
      })
      .catch(() => {
        // Running outside native Capacitor bridge
      });

    CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (!isActive) {
        // Flush localStorage state whenever Android moves the app to background
        // without pausing active audio playback.
        try {
          onFlushRef.current?.();
        } catch {
          // ignore
        }
      }
    })
      .then((handle) => {
        if (isDisposed) {
          void handle.remove();
        } else {
          stateListenerHandle = handle;
        }
      })
      .catch(() => {
        // Running outside native Capacitor bridge
      });

    return () => {
      isDisposed = true;
      if (backListenerHandle) {
        void backListenerHandle.remove();
      }
      if (stateListenerHandle) {
        void stateListenerHandle.remove();
      }
    };
  }, []);
}
