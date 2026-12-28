/**
 * Native Android Media Bridge Contract for Capacitor builds.
 *
 * On web / preview environments this module cleanly reports that native
 * Android MediaStore / SAF / Media3 ExoPlayer APIs are unavailable and
 * exposes browser-safe fallbacks (audio output routing detection, etc.).
 * When packaged inside a Capacitor Android project with a matching
 * `KafalLocalMedia` plugin registered, these calls delegate to Android directly.
 */

export interface NativeMediaPermissions {
  audioGranted: boolean;
  videoGranted: boolean;
  storageGranted: boolean;
  permanentlyDenied?: boolean;
  platform: 'android-native' | 'web';
}

export interface AudioOutputDeviceInfo {
  deviceId: string;
  label: string;
  kind: MediaDeviceKind;
  isDefault: boolean;
}

export interface NativeMediaStoreFile {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  durationMs?: number;
  width?: number;
  height?: number;
  artist?: string;
  album?: string;
  folder?: string;
  dateAddedMs?: number;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      KafalLocalMedia?: {
        checkPermissions?: () => Promise<NativeMediaPermissions>;
        requestPermissions?: () => Promise<NativeMediaPermissions>;
        openAppSettings?: () => Promise<void>;
        scanMediaStore?: (options?: {
          sinceTimestamp?: number;
        }) => Promise<{ files: NativeMediaStoreFile[] }>;
      };
    };
  };
}

export function isNativeAndroidMediaAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  if (!cap?.isNativePlatform?.()) return false;
  return cap.getPlatform?.() === 'android' && Boolean(cap.Plugins?.KafalLocalMedia);
}

export function getMediaPlatformLabel(): string {
  if (isNativeAndroidMediaAvailable()) {
    return 'Android Native (MediaStore / SAF)';
  }
  return 'Web / Browser Media Engine';
}

export async function checkLocalMediaPermissions(): Promise<NativeMediaPermissions> {
  if (isNativeAndroidMediaAvailable()) {
    try {
      const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.KafalLocalMedia;
      if (plugin?.checkPermissions) {
        return await plugin.checkPermissions();
      }
    } catch {
      // Fall through to web report
    }
  }
  return {
    audioGranted: true,
    videoGranted: true,
    storageGranted: true,
    permanentlyDenied: false,
    platform: 'web',
  };
}

export async function requestLocalMediaPermissions(): Promise<NativeMediaPermissions> {
  if (isNativeAndroidMediaAvailable()) {
    try {
      const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.KafalLocalMedia;
      if (plugin?.requestPermissions) {
        return await plugin.requestPermissions();
      }
    } catch {
      // Fall through to web report
    }
  }
  return {
    audioGranted: true,
    videoGranted: true,
    storageGranted: true,
    permanentlyDenied: false,
    platform: 'web',
  };
}

export async function openNativeAppSettings(): Promise<boolean> {
  if (isNativeAndroidMediaAvailable()) {
    try {
      const plugin = (window as CapacitorWindow).Capacitor?.Plugins?.KafalLocalMedia;
      if (plugin?.openAppSettings) {
        await plugin.openAppSettings();
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Checks whether the browser supports explicit audio output routing via HTMLMediaElement.setSinkId.
 */
export function supportsAudioOutputRouting(): boolean {
  if (typeof document === 'undefined') return false;
  const audio = document.createElement('audio') as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  return typeof audio.setSinkId === 'function';
}

/**
 * Lists available audio output devices when supported by the browser.
 * Note: browsers only expose full labels after media permission has been granted.
 */
export async function listAudioOutputDevices(): Promise<AudioOutputDeviceInfo[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audiooutput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || (idx === 0 ? 'System Default Output' : `Audio Output ${idx + 1}`),
        kind: d.kind,
        isDefault: d.deviceId === 'default' || idx === 0,
      }));
  } catch {
    return [];
  }
}

export async function routeElementToOutput(
  el: HTMLMediaElement | null,
  sinkId: string
): Promise<boolean> {
  if (!el) return false;
  const sinkEl = el as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof sinkEl.setSinkId !== 'function') return false;
  try {
    await sinkEl.setSinkId(sinkId);
    return true;
  } catch {
    return false;
  }
}
