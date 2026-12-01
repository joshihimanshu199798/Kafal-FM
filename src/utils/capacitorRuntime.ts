import { Capacitor } from '@capacitor/core';

/**
 * Returns true when running inside a native Capacitor wrapper (Android / iOS).
 */
export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    if (typeof window === 'undefined') return false;
    const protocol = window.location.protocol;
    return protocol === 'capacitor:' || protocol === 'file:';
  }
}

/**
 * Returns true specifically on Capacitor Android WebView.
 */
export function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Returns true when the app is served by an HTTP(S) web server with same-origin
 * `/api/*` routes available (false inside a static Capacitor APK / `file://` bundle).
 */
export function canUseSameOriginApi(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNative()) return false;
  const protocol = window.location.protocol;
  return protocol === 'http:' || protocol === 'https:';
}

/**
 * Resolves a relative asset path (e.g. `./pwa-512x512.png`) against the current
 * document URL so it works cleanly across Vite dev, subpaths, and Capacitor WebView.
 */
export function resolveRelativeAssetUrl(relativePath: string): string {
  if (!relativePath) return '';
  if (/^(?:https?:|data:|blob:)/i.test(relativePath)) {
    return relativePath;
  }
  const normalized = relativePath.startsWith('./')
    ? relativePath
    : relativePath.startsWith('/')
      ? `.${relativePath}`
      : `./${relativePath}`;

  if (typeof window === 'undefined') return normalized;
  try {
    return new URL(normalized, window.location.href).toString();
  } catch {
    return normalized;
  }
}
