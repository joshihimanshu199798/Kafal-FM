import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { sharedAudioDspEngine } from '../services/audioDspEngine';

export type AudioResamplingStatus =
  | 'Passthrough'
  | 'Resampling Likely'
  | 'Browser Managed'
  | 'Unknown';

export type AudioRouteType =
  | 'bluetooth_a2dp'
  | 'bluetooth_sco'
  | 'wired_headset'
  | 'usb_audio'
  | 'speaker'
  | 'web'
  | 'unknown';

export type AudioFocusState =
  | 'granted'
  | 'ducked'
  | 'lost'
  | 'lost_transient'
  | 'web_fallback';

export interface AudioFocusChangedEvent {
  state?: AudioFocusState;
  rawFocusChange?: number;
  reason?: string;
  timestamp?: string;
}

export function formatAudioFocusLabel(state: AudioFocusState): string {
  switch (state) {
    case 'granted':
      return 'Granted';
    case 'ducked':
      return 'Ducked';
    case 'lost':
      return 'Lost — Paused';
    case 'lost_transient':
      return 'Lost (Transient) — Paused';
    case 'web_fallback':
    default:
      return 'Granted (Web Fallback)';
  }
}

export interface AudioPipelineSnapshot {
  platform: 'android' | 'ios' | 'web';
  isNativePlugin: boolean;
  timestamp: string;
  outputRoute: string;
  routeType: AudioRouteType;
  deviceName: string;
  sampleRate: number | null;
  baseLatency: number | null;
  framesPerBuffer: number | null;
  trackSampleRate: number | null;
  supportedSampleRates: number[];
  resamplingLikely: boolean;
  resamplingStatus: AudioResamplingStatus;
  isBluetooth: boolean;
  codecNote: string | null;
  audioContextState?: AudioContextState | null;
}

export interface AudioRouteChangedEvent {
  outputRoute?: string;
  routeType?: AudioRouteType;
  deviceName?: string;
  sampleRate?: number | null;
  framesPerBuffer?: number | null;
  supportedSampleRates?: number[];
  resamplingLikely?: boolean;
  resamplingStatus?: string;
  isBluetooth?: boolean;
  codecNote?: string | null;
  timestamp?: string;
}

interface NativeAudioDiagnosticsSnapshot {
  outputRoute?: string;
  routeType?: string;
  deviceName?: string;
  sampleRate?: number;
  baseLatency?: number;
  framesPerBuffer?: number;
  supportedSampleRates?: number[];
  resamplingLikely?: boolean;
  resamplingStatus?: string;
  isBluetooth?: boolean;
  codecNote?: string;
}

interface AudioDiagnosticsPlugin {
  getSnapshot(options?: {
    trackSampleRate?: number;
  }): Promise<NativeAudioDiagnosticsSnapshot>;
  setFocusMonitoringActive(options: { active: boolean }): Promise<void>;
  addListener(
    eventName: 'audioRouteChanged',
    listenerFunc: (event: AudioRouteChangedEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'audioFocusChanged',
    listenerFunc: (event: AudioFocusChangedEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AudioDiagnosticsNative = registerPlugin<AudioDiagnosticsPlugin>('AudioDiagnostics');

export interface DiagnosticsListenerHandle {
  remove: () => Promise<void>;
}

let cachedWebAudioInfo: {
  sampleRate: number | null;
  baseLatency: number | null;
} | null = null;

function isNativeAudioDiagnosticsAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.isPluginAvailable('AudioDiagnostics')
    );
  } catch {
    return false;
  }
}

function getPlatformTag(): 'android' | 'ios' | 'web' {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android') return 'android';
    if (p === 'ios') return 'ios';
  } catch {
    // ignore
  }
  return 'web';
}

function normalizeRouteType(raw?: string, routeLabel?: string): AudioRouteType {
  const combined = `${raw || ''} ${routeLabel || ''}`.toLowerCase();
  if (combined.includes('a2dp') || (combined.includes('bluetooth') && !combined.includes('sco'))) {
    return 'bluetooth_a2dp';
  }
  if (combined.includes('sco') || combined.includes('hfp')) {
    return 'bluetooth_sco';
  }
  if (combined.includes('wired') || combined.includes('headphone') || combined.includes('headset')) {
    return 'wired_headset';
  }
  if (combined.includes('usb')) {
    return 'usb_audio';
  }
  if (combined.includes('speaker') || combined.includes('built-in')) {
    return 'speaker';
  }
  if (combined.includes('web') || combined.includes('browser')) {
    return 'web';
  }
  return 'unknown';
}

export function isBluetoothRoute(snapshot: {
  isBluetooth?: boolean;
  routeType?: string;
  outputRoute?: string;
  deviceName?: string;
}): boolean {
  if (typeof snapshot.isBluetooth === 'boolean') return snapshot.isBluetooth;
  const rt = normalizeRouteType(snapshot.routeType, snapshot.outputRoute);
  if (rt === 'bluetooth_a2dp' || rt === 'bluetooth_sco') return true;
  return /bluetooth|a2dp/i.test(`${snapshot.outputRoute || ''} ${snapshot.deviceName || ''}`);
}

export function computeResamplingStatus(
  trackSampleRate: number | null | undefined,
  deviceSampleRate: number | null | undefined,
  isNative: boolean
): AudioResamplingStatus {
  if (!isNative) return 'Browser Managed';
  if (
    typeof trackSampleRate === 'number' &&
    Number.isFinite(trackSampleRate) &&
    trackSampleRate > 0 &&
    typeof deviceSampleRate === 'number' &&
    Number.isFinite(deviceSampleRate) &&
    deviceSampleRate > 0
  ) {
    return Math.round(trackSampleRate) === Math.round(deviceSampleRate)
      ? 'Passthrough'
      : 'Resampling Likely';
  }
  return 'Unknown';
}

function normalizeNativeResamplingStatus(
  raw: string | undefined,
  trackSampleRate: number | null,
  deviceSampleRate: number | null
): AudioResamplingStatus {
  if (raw === 'Passthrough') return 'Passthrough';
  if (raw === 'Resampling Likely') return 'Resampling Likely';
  if (raw === 'Browser Managed') return 'Browser Managed';
  return computeResamplingStatus(trackSampleRate, deviceSampleRate, true);
}

/**
 * Safely reads Web AudioContext sampleRate & baseLatency without keeping
 * an extra AudioContext alive or interrupting active playback.
 */
function readWebAudioContextMetrics(): {
  sampleRate: number | null;
  baseLatency: number | null;
  audioContextState: AudioContextState | null;
} {
  // Prefer the app's existing DSP AudioContext if active
  try {
    const activeInfo = sharedAudioDspEngine.getDiagnosticsAudioContextInfo();
    if (activeInfo.sampleRate !== null) {
      cachedWebAudioInfo = {
        sampleRate: activeInfo.sampleRate,
        baseLatency: activeInfo.baseLatency,
      };
      return {
        sampleRate: activeInfo.sampleRate,
        baseLatency: activeInfo.baseLatency,
        audioContextState: activeInfo.state,
      };
    }
  } catch {
    // ignore
  }

  if (cachedWebAudioInfo) {
    return {
      ...cachedWebAudioInfo,
      audioContextState: null,
    };
  }

  if (typeof window === 'undefined') {
    return { sampleRate: null, baseLatency: null, audioContextState: null };
  }

  const AudioCtxCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtxCtor) {
    return { sampleRate: null, baseLatency: null, audioContextState: null };
  }

  let tempCtx: AudioContext | null = null;
  try {
    tempCtx = new AudioCtxCtor();
    const rawBaseLatency = (tempCtx as AudioContext & { baseLatency?: number }).baseLatency;
    const sampleRate = Number.isFinite(tempCtx.sampleRate) ? tempCtx.sampleRate : null;
    const baseLatency =
      typeof rawBaseLatency === 'number' && Number.isFinite(rawBaseLatency)
        ? rawBaseLatency
        : null;
    cachedWebAudioInfo = { sampleRate, baseLatency };
    return {
      sampleRate,
      baseLatency,
      audioContextState: tempCtx.state,
    };
  } catch {
    return { sampleRate: null, baseLatency: null, audioContextState: null };
  } finally {
    if (tempCtx && tempCtx.state !== 'closed') {
      tempCtx.close().catch(() => {});
    }
  }
}

export function buildWebFallbackSnapshot(
  trackSampleRate?: number
): AudioPipelineSnapshot {
  const { sampleRate, baseLatency, audioContextState } = readWebAudioContextMetrics();
  return {
    platform: getPlatformTag(),
    isNativePlugin: false,
    timestamp: new Date().toISOString(),
    outputRoute: 'Web / Browser Output',
    routeType: 'web',
    deviceName: 'System Default',
    sampleRate,
    baseLatency,
    framesPerBuffer: null,
    trackSampleRate:
      typeof trackSampleRate === 'number' && Number.isFinite(trackSampleRate) && trackSampleRate > 0
        ? trackSampleRate
        : null,
    supportedSampleRates: [],
    resamplingLikely: false,
    resamplingStatus: 'Browser Managed',
    isBluetooth: false,
    codecNote: null,
    audioContextState,
  };
}

/**
 * Typed Capacitor wrapper for read-only audio pipeline & output route diagnostics.
 * Automatically falls back to safe Web/Browser metrics in Vite preview or when
 * the native Android plugin is not registered.
 */
export const audioDiagnostics = {
  isNativeAvailable(): boolean {
    return isNativeAudioDiagnosticsAvailable();
  },

  async getSnapshot(trackSampleRate?: number): Promise<AudioPipelineSnapshot> {
    const normalizedTrackRate =
      typeof trackSampleRate === 'number' &&
      Number.isFinite(trackSampleRate) &&
      trackSampleRate > 0
        ? trackSampleRate
        : null;

    if (!isNativeAudioDiagnosticsAvailable()) {
      return buildWebFallbackSnapshot(normalizedTrackRate ?? undefined);
    }

    try {
      const native = await AudioDiagnosticsNative.getSnapshot(
        normalizedTrackRate !== null ? { trackSampleRate: normalizedTrackRate } : undefined
      );
      const outputRoute = native?.outputRoute?.trim() || 'Unknown Route';
      const deviceName = native?.deviceName?.trim() || 'Unknown Device';
      const routeType = normalizeRouteType(native?.routeType, outputRoute);
      const sampleRate =
        typeof native?.sampleRate === 'number' &&
        Number.isFinite(native.sampleRate) &&
        native.sampleRate > 0
          ? native.sampleRate
          : null;
      const baseLatency =
        typeof native?.baseLatency === 'number' &&
        Number.isFinite(native.baseLatency) &&
        native.baseLatency >= 0
          ? native.baseLatency
          : null;
      const framesPerBuffer =
        typeof native?.framesPerBuffer === 'number' &&
        Number.isFinite(native.framesPerBuffer) &&
        native.framesPerBuffer > 0
          ? native.framesPerBuffer
          : null;
      const bluetooth = isBluetoothRoute({
        isBluetooth: native?.isBluetooth,
        routeType,
        outputRoute,
        deviceName,
      });
      const supportedSampleRates = Array.isArray(native?.supportedSampleRates)
        ? native.supportedSampleRates.filter(
            (r): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0
          )
        : [];
      const resamplingStatus = normalizeNativeResamplingStatus(
        native?.resamplingStatus,
        normalizedTrackRate,
        sampleRate
      );
      const resamplingLikely =
        typeof native?.resamplingLikely === 'boolean'
          ? native.resamplingLikely
          : resamplingStatus === 'Resampling Likely';
      const codecNote =
        typeof native?.codecNote === 'string' && native.codecNote.trim()
          ? native.codecNote.trim()
          : bluetooth
            ? 'System Managed (Not exposed by Android)'
            : null;

      return {
        platform: getPlatformTag(),
        isNativePlugin: true,
        timestamp: new Date().toISOString(),
        outputRoute,
        routeType,
        deviceName,
        sampleRate,
        baseLatency,
        framesPerBuffer,
        trackSampleRate: normalizedTrackRate,
        supportedSampleRates,
        resamplingLikely,
        resamplingStatus,
        isBluetooth: bluetooth,
        codecNote,
      };
    } catch {
      return buildWebFallbackSnapshot(normalizedTrackRate ?? undefined);
    }
  },

  async setFocusMonitoringActive(active: boolean): Promise<void> {
    if (!isNativeAudioDiagnosticsAvailable()) return;
    try {
      await AudioDiagnosticsNative.setFocusMonitoringActive({ active: Boolean(active) });
    } catch {
      // Safe no-op on older plugin versions or restricted OEM builds
    }
  },

  async addListener(
    eventName: 'audioRouteChanged' | 'audioFocusChanged',
    callback:
      | ((event: AudioRouteChangedEvent) => void)
      | ((event: AudioFocusChangedEvent) => void)
  ): Promise<DiagnosticsListenerHandle> {
    if (!isNativeAudioDiagnosticsAvailable()) {
      return {
        remove: async () => {
          // No-op on Web / Browser fallback
        },
      };
    }

    try {
      const handle =
        eventName === 'audioFocusChanged'
          ? await AudioDiagnosticsNative.addListener('audioFocusChanged', (event) => {
              try {
                (callback as (ev: AudioFocusChangedEvent) => void)(event);
              } catch {
                // Never allow listener errors to disrupt native event dispatch
              }
            })
          : await AudioDiagnosticsNative.addListener('audioRouteChanged', (event) => {
              try {
                (callback as (ev: AudioRouteChangedEvent) => void)(event);
              } catch {
                // Never allow listener errors to disrupt native event dispatch
              }
            });
      let removed = false;
      return {
        remove: async () => {
          if (removed) return;
          removed = true;
          try {
            await handle.remove();
          } catch {
            // ignore cleanup error
          }
        },
      };
    } catch {
      return {
        remove: async () => {
          // ignore unavailable plugin error
        },
      };
    }
  },
};
