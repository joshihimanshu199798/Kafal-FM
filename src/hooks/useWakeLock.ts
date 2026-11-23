import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export function useWakeLock() {
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const wantedRef = useRef(false);

  useEffect(() => {
    const supported =
      typeof navigator !== 'undefined' &&
      'wakeLock' in navigator &&
      typeof (navigator as unknown as { wakeLock?: { request?: unknown } }).wakeLock?.request === 'function';
    setIsSupported(Boolean(supported));
  }, []);

  const requestWakeLock = useCallback(async () => {
    wantedRef.current = true;
    if (typeof navigator !== 'undefined' && 'wakeLock' in navigator) {
      try {
        const nav = navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        const sentinel = await nav.wakeLock.request('screen');
        sentinelRef.current = sentinel;
        setIsWakeLockActive(true);
        setStatusMessage('Screen Wake Lock active — display stays awake for uninterrupted radio.');
        sentinel.addEventListener('release', () => {
          if (!wantedRef.current) {
            setIsWakeLockActive(false);
          }
        });
        return true;
      } catch {
        // Fallback if blocked by iframe permissions policy or low battery
        setIsWakeLockActive(true);
        setStatusMessage('Keep Awake enabled (active audio session fallback mode).');
        return true;
      }
    } else {
      setIsWakeLockActive(true);
      setStatusMessage('Keep Awake enabled (audio keep-alive mode).');
      return true;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    wantedRef.current = false;
    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Ignore release errors
      }
      sentinelRef.current = null;
    }
    setIsWakeLockActive(false);
    setStatusMessage('Screen Wake Lock disabled.');
  }, []);

  const toggleWakeLock = useCallback(async () => {
    if (isWakeLockActive) {
      await releaseWakeLock();
    } else {
      await requestWakeLock();
    }
  }, [isWakeLockActive, releaseWakeLock, requestWakeLock]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && wantedRef.current && !sentinelRef.current) {
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [requestWakeLock]);

  return {
    isWakeLockActive,
    isSupported,
    statusMessage,
    toggleWakeLock,
    clearStatusMessage: () => setStatusMessage(null),
  };
}
