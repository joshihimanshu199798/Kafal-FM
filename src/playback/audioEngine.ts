import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Track } from '../data/tracks';
import {
  isResolvedStreamFresh,
  resolveTrackAudioStream,
  supportsCorsAudioStream,
  type ResolvedAudioStreamResult,
} from '../services/audioResolver';
import { mediaSessionService } from '../services/mediaSessionService';
import {
  resetPlaybackProgress,
  updatePlaybackProgress,
} from '../utils/playbackProgressStore';
import {
  findTrackIndexByKey,
  getCanonicalTrackKey,
  verifyResolvedMatchesTrack,
} from './trackKey';
import { resolveTrackArtwork } from '../utils/trackArtworkPipeline';
import { prefetchTrackAmbientPalette } from '../utils/artworkAmbientGlow';
import {
  audioDiagnostics,
  type AudioFocusChangedEvent,
  type AudioFocusState,
  type AudioRouteChangedEvent,
  type AudioRouteType,
  type DiagnosticsListenerHandle,
} from '../plugins/audioDiagnostics';
import { sharedAudioDspEngine } from '../services/audioDspEngine';
import {
  buildDeviceProfileKey,
  clampHeadroomTrimDb,
  createDefaultDeviceProfile,
  getDeviceAudioProfile,
  hasStoredDeviceProfile,
  resetDeviceAudioProfile,
  saveDeviceAudioProfile,
  type DeviceAudioProfile,
  type DeviceAudioProfilePatch,
} from '../utils/deviceAudioProfiles';
import {
  getOfflineCachedTrack,
  isTrackCachedOffline,
} from '../utils/offlineCache';

export type EnginePlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'error'
  | 'ended';

export interface PlaybackLogEntry {
  timestamp: string;
  trackKey: string;
  stage: string;
  detail: string;
  code?: string | number;
  reason?: string;
}

export interface SessionHealthSnapshot {
  stallCount: number;
  avgStallMs: number;
  totalStallMs: number;
  retryCount: number;
  timeJumpCount: number;
  uptimeSec: number;
}

export type PlaybackSourceOrigin = 'cached' | 'streaming' | 'local' | 'idle';

export type TrackTransitionFadeSec = 0 | 1.5 | 3;

export type SleepTimerPreset = 'off' | 15 | 30 | 45 | 60 | 'end_of_track';

export interface SleepTimerSnapshot {
  mode: SleepTimerPreset;
  remainingMs: number | null;
  remainingSec: number | null;
  targetEndMs: number | null;
  isFadingOut: boolean;
  preFadeVolume: number | null;
}

export interface LastOsMediaAction {
  action: string;
  outputRoute: string;
  timestamp: string;
}

export interface AudioEngineSnapshot {
  status: EnginePlaybackStatus;
  trackKey: string;
  currentTrack: Track | null;
  queue: Track[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  sourceLabel: string | null;
  sourceOrigin: PlaybackSourceOrigin;
  volume: number;
  playbackRate: number;
  smartBufferingEnabled: boolean;
  pauseOnOutputDisconnect: boolean;
  autoResumeOnReconnect: boolean;
  trackTransitionFadeSec: TrackTransitionFadeSec;
  mediaSessionSynced: boolean;
  lastOsAction: LastOsMediaAction | null;
  focusState: AudioFocusState;
  sleepTimer: SleepTimerSnapshot;
  activeDeviceProfile: DeviceAudioProfile;
  sessionHealth: SessionHealthSnapshot;
  isNativeBridge: boolean;
  requestSeq: number;
  logCount: number;
}

export interface KafalPlaybackPlugin {
  playStream(options: {
    url: string;
    trackKey: string;
    title: string;
    artist: string;
    album?: string;
    artworkUrl?: string;
    startPositionMs?: number;
  }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seekTo(options: { positionMs: number }): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: 'stateChange',
    listenerFunc: (event: {
      state: 'idle' | 'buffering' | 'ready' | 'playing' | 'paused' | 'ended';
      positionMs?: number;
      durationMs?: number;
      trackKey?: string;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'ended',
    listenerFunc: (event: { trackKey?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'error',
    listenerFunc: (event: { trackKey?: string; message?: string; code?: number }) => void
  ): Promise<PluginListenerHandle>;
}

const KafalPlaybackNative = registerPlugin<KafalPlaybackPlugin>('KafalPlayback');

const MAX_LOG_ENTRIES = 100;
const PREFETCH_REMAINING_SECONDS = 25;
const RETRY_BACKOFF_DELAYS_MS = [250, 700, 1500, 2800] as const;
const SMART_BUFFERING_STORAGE_KEY = 'kafal_smart_buffering_v1';
const PAUSE_ON_DISCONNECT_STORAGE_KEY = 'kafal_pause_on_output_disconnect_v1';
const AUTO_RESUME_RECONNECT_STORAGE_KEY = 'kafal_auto_resume_reconnect_v1';
const TRACK_TRANSITION_STORAGE_KEY = 'kafal_track_transition_fade_v1';
const ROUTE_CHANGE_DEBOUNCE_MS = 300;
const RECONNECT_RESUME_WINDOW_MS = 30_000;
const RAPID_SKIP_GUARD_MS = 600;
const POST_INTERRUPT_GUARD_MS = 3_000;
const DUCK_TARGET_MULTIPLIER = 0.25;
const DUCK_FADE_MS = 250;
const FOCUS_RESTORE_FADE_MS = 350;
const RECONNECT_FADE_IN_MS = 400;
const SLEEP_TIMED_FADE_MS = 10_000;
const SLEEP_END_OF_TRACK_FADE_SEC = 5;
const SLEEP_TIMER_TICK_MS = 250;
const STALL_LOG_THRESHOLD_MS = 800;
const RESOLVE_TIMEOUT_MS = 7500;
const MIN_BUFFER_AHEAD_HEALTHY_SEC = 0.75;

function getBackoffDelayMs(attemptIndex: number): number {
  const base =
    RETRY_BACKOFF_DELAYS_MS[
      Math.min(attemptIndex, RETRY_BACKOFF_DELAYS_MS.length - 1)
    ];
  const jitter = Math.round(base * (0.85 + Math.random() * 0.3));
  return jitter;
}

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
    return true;
  }
  return navigator.onLine;
}

function readSmartBufferingPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(SMART_BUFFERING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readPauseOnDisconnectPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(PAUSE_ON_DISCONNECT_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readAutoResumeReconnectPreference(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(AUTO_RESUME_RECONNECT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readTrackTransitionPreference(): TrackTransitionFadeSec {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = Number(localStorage.getItem(TRACK_TRANSITION_STORAGE_KEY));
    if (raw === 1.5) return 1.5;
    if (raw === 3) return 3;
    return 0;
  } catch {
    return 0;
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function isExternalOutputRoute(routeType: AudioRouteType | undefined, routeLabel: string): boolean {
  if (
    routeType === 'bluetooth_a2dp' ||
    routeType === 'bluetooth_sco' ||
    routeType === 'wired_headset' ||
    routeType === 'usb_audio'
  ) {
    return true;
  }
  return /bluetooth|a2dp|ble audio|wired|headphone|headset|usb audio/i.test(routeLabel);
}

function isBuiltInSpeakerRoute(routeType: AudioRouteType | undefined, routeLabel: string): boolean {
  if (routeType === 'speaker') return true;
  return /built-in speaker/i.test(routeLabel);
}

interface TransportCallbacks {
  onNext?: () => void;
  onPrevious?: () => void;
  onEnded?: () => void;
  onPlayStateExternal?: (playing: boolean) => void;
}

type Listener = () => void;

function hasNativeKafalPlaybackPlugin(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('KafalPlayback')
    );
  } catch {
    return false;
  }
}

/**
 * Clean-room decoupled singleton audio playback engine for Kafal FM.
 *
 * Lives entirely outside React component lifecycles so tab switches, opening
 * Settings, modal overlays, and UI re-renders never unmount or interrupt audio.
 *
 * Guarantees:
 * - Single canonical `trackKey` (e.g. `yt:${videoId}`) across queues & logs.
 * - Monotonic `requestSeq` guard cancels stale async stream resolutions.
 * - Never persists raw stream URLs to `localStorage` or `IndexedDB`.
 * - Races authorized/open stream sources via `Promise.any()`.
 * - Prefetches next track when ~20 seconds remain.
 * - Retries transient errors once with a fresh URL; never blind auto-skips.
 * - Routes native Android Capacitor calls to `KafalPlayback` (Media3 service).
 * - Maintains a rolling 100-entry playback diagnostic event log.
 */
class KafalAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private listeners = new Set<Listener>();
  private eventLog: PlaybackLogEntry[] = [];
  private emitQueued = false;

  // Monotonic sequence counter preventing stale async resolutions from hijacking playback
  private requestSeq = 0;
  private activeAbortController: AbortController | null = null;
  private retryCountBySeq = new Map<number, number>();
  private corsDisabledForSeq = new Set<number>();
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingOnlineResume = false;
  private pendingOnlineResumePos = 0;
  private networkListenersBound = false;
  private prefetchedKeys = new Set<string>();
  private inMemoryPrefetched = new Map<string, ResolvedAudioStreamResult>();

  // Engine state
  private status: EnginePlaybackStatus = 'idle';
  private queue: Track[] = [];
  private currentTrack: Track | null = null;
  private currentTrackKey = '';
  private currentTime = 0;
  private duration = 240;
  private errorMessage: string | null = null;
  private sourceLabel: string | null = null;
  private sourceOrigin: PlaybackSourceOrigin = 'idle';
  private attemptedCachedForSeq = new Set<number>();
  private volume = 1;
  private playbackRate = 1;
  private preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps';
  private smartBufferingEnabled = readSmartBufferingPreference();
  private pauseOnOutputDisconnect = readPauseOnDisconnectPreference();
  private autoResumeOnReconnect = readAutoResumeReconnectPreference();
  private trackTransitionFadeSec: TrackTransitionFadeSec = readTrackTransitionPreference();
  private mediaSessionSynced = false;
  private lastOsAction: LastOsMediaAction | null = null;
  private lastTransitionAtMs = 0;
  private lastFocusOrDisconnectAtMs = 0;
  private pendingTransitionFadeInMs = 0;
  private transitionTimer: ReturnType<typeof setTimeout> | null = null;
  private focusState: AudioFocusState = audioDiagnostics.isNativeAvailable()
    ? 'granted'
    : 'web_fallback';
  private focusGainMultiplier = 1;
  private sleepGainMultiplier = 1;
  private sleepTimerMode: SleepTimerPreset = 'off';
  private sleepTimerTargetEndMs: number | null = null;
  private sleepTimerIsFadingOut = false;
  private sleepTimerPreFadeVolume: number | null = null;
  private sleepTimerLastEmittedSec: number | null = null;
  private sleepTimerInterval: ReturnType<typeof setInterval> | null = null;
  private sleepTimerCompleting = false;
  private visibilityListenerBound = false;
  private visibilityChangeHandler: (() => void) | null = null;
  private rampTimer: ReturnType<typeof setInterval> | null = null;
  private rampToken = 0;
  private pausedByTransientFocus = false;
  private disconnectAutoPauseInfo: {
    deviceKey: string;
    outputRoute: string;
    deviceName: string;
    pausedAtMs: number;
  } | null = null;
  private manualPauseSinceDisconnect = false;
  private activeDeviceProfile: DeviceAudioProfile = createDefaultDeviceProfile(
    'Web / Browser Output',
    'System Default'
  );
  private sessionStartedAtMs = Date.now();
  private stallStartedAtMs: number | null = null;
  private stallCount = 0;
  private totalStallDurationMs = 0;
  private retryEventsCount = 0;
  private timeJumpCount = 0;
  private lastSeekAtMs = 0;
  private lastObservedTrackTime: { sec: number; atMs: number; key: string } | null = null;
  private routeListenerBound = false;
  private isSimulationActive = false;
  private routeListenerHandle: DiagnosticsListenerHandle | null = null;
  private focusListenerHandle: DiagnosticsListenerHandle | null = null;
  private routeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingRouteEvent: AudioRouteChangedEvent | null = null;
  private lastKnownRoute: {
    outputRoute: string;
    routeType: AudioRouteType;
    deviceName: string;
  } | null = null;
  private waitingBufferTimer: ReturnType<typeof setTimeout> | null = null;
  private smoothPlayPrefetchTimer: ReturnType<typeof setTimeout> | null = null;
  private nativeListenersBound = false;
  private transportCallbacks: TransportCallbacks = {};
  private mediaSessionCleanup: (() => void) | null = null;
  private lastPositionSyncAt = 0;
  private lastEndedSeq = -1;

  private snapshot: AudioEngineSnapshot = this.buildSnapshot();

  constructor() {
    this.ensureWebAudioElement();
    this.bindNativeListenersIfAvailable();
    this.bindNetworkListeners();
    this.bindRouteDiagnosticsListener();
  }

  private getBufferedAheadSeconds(el: HTMLAudioElement | null): number {
    if (!el || !el.buffered || el.buffered.length === 0) return 0;
    const cur = el.currentTime || 0;
    for (let i = 0; i < el.buffered.length; i += 1) {
      const start = el.buffered.start(i);
      const end = el.buffered.end(i);
      if (cur >= start - 0.1 && cur <= end) {
        return Math.max(0, end - cur);
      }
    }
    return 0;
  }

  private bindNetworkListeners(): void {
    if (this.networkListenersBound || typeof window === 'undefined') return;
    this.networkListenersBound = true;

    window.addEventListener('offline', () => {
      if (this.retryTimer) {
        globalThis.clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      if (this.currentTrack && (this.status === 'playing' || this.status === 'loading')) {
        this.pendingOnlineResume = true;
        this.pendingOnlineResumePos = Math.max(0, this.currentTime);
        this.recordEvent(
          'network-offline',
          `savedPos=${this.pendingOnlineResumePos.toFixed(1)}s`,
          this.currentTrackKey
        );
      }
    });

    window.addEventListener('online', () => {
      if (!this.pendingOnlineResume || !this.currentTrack) return;
      const resumePos = this.pendingOnlineResumePos;
      this.pendingOnlineResume = false;
      this.pendingOnlineResumePos = 0;
      const track = this.currentTrack;
      const seq = this.requestSeq;
      this.retryCountBySeq.set(seq, 0);
      this.recordEvent(
        'network-online-recover',
        `resuming at t=${resumePos.toFixed(1)}s`,
        this.currentTrackKey
      );
      this.status = 'loading';
      this.errorMessage = null;
      this.emit();
      void this.resolveAndStart(seq, track, resumePos, true);
    });
  }

  private buildSnapshot(): AudioEngineSnapshot {
    return {
      status: this.status,
      trackKey: this.currentTrackKey,
      currentTrack: this.currentTrack,
      queue: this.queue,
      currentTime: this.currentTime,
      duration: this.duration,
      isPlaying: this.status === 'playing',
      isLoading: this.status === 'loading',
      errorMessage: this.errorMessage,
      sourceLabel: this.sourceLabel,
      sourceOrigin: this.sourceOrigin,
      volume: this.volume,
      playbackRate: this.playbackRate,
      smartBufferingEnabled: this.smartBufferingEnabled,
      pauseOnOutputDisconnect: this.pauseOnOutputDisconnect,
      autoResumeOnReconnect: this.autoResumeOnReconnect,
      trackTransitionFadeSec: this.trackTransitionFadeSec,
      mediaSessionSynced: this.mediaSessionSynced,
      lastOsAction: this.lastOsAction,
      focusState: this.focusState,
      sleepTimer: this.buildSleepTimerSnapshot(),
      activeDeviceProfile: this.activeDeviceProfile,
      sessionHealth: {
        stallCount: this.stallCount,
        avgStallMs:
          this.stallCount > 0 ? Math.round(this.totalStallDurationMs / this.stallCount) : 0,
        totalStallMs: this.totalStallDurationMs,
        retryCount: this.retryEventsCount,
        timeJumpCount: this.timeJumpCount,
        uptimeSec: Math.max(0, Math.floor((Date.now() - this.sessionStartedAtMs) / 1000)),
      },
      isNativeBridge: hasNativeKafalPlaybackPlugin(),
      requestSeq: this.requestSeq,
      logCount: this.eventLog.length,
    };
  }

  private emit(): void {
    if (this.emitQueued) return;
    this.emitQueued = true;
    queueMicrotask(() => {
      this.emitQueued = false;
      this.snapshot = this.buildSnapshot();
      this.listeners.forEach((listener) => {
        try {
          listener();
        } catch {
          // ignore subscriber errors
        }
      });
    });
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): AudioEngineSnapshot => {
    return this.snapshot;
  };

  public recordEvent(
    stage: string,
    detail: string,
    trackKey?: string,
    meta?: { code?: string | number; reason?: string }
  ): void {
    const entry: PlaybackLogEntry = {
      timestamp: new Date().toISOString(),
      trackKey: trackKey || this.currentTrackKey || 'none',
      stage,
      detail: String(detail || '').slice(0, 260),
      ...(meta?.code !== undefined && meta?.code !== '' ? { code: meta.code } : {}),
      ...(meta?.reason ? { reason: String(meta.reason).slice(0, 200) } : {}),
    };
    this.eventLog.push(entry);
    if (this.eventLog.length > MAX_LOG_ENTRIES) {
      this.eventLog.splice(0, this.eventLog.length - MAX_LOG_ENTRIES);
    }
    this.emit();
  }

  public getPlaybackLog(): readonly PlaybackLogEntry[] {
    return this.eventLog;
  }

  public clearPlaybackLog(): void {
    this.eventLog = [];
    this.emit();
  }

  public formatPlaybackLog(): string {
    if (this.eventLog.length === 0) {
      return 'Kafal FM Playback Log (empty)';
    }
    const header = [
      `Kafal FM Playback Log (${this.eventLog.length} entries)`,
      `Platform: ${hasNativeKafalPlaybackPlugin() ? 'Android Media3 Native' : 'Web HTML5 Audio'}`,
      `Smart Track Buffering: ${this.smartBufferingEnabled ? 'ON' : 'OFF'}`,
      `Current trackKey: ${this.currentTrackKey || 'none'}`,
      `Status: ${this.status}`,
      '---',
    ];
    const lines = this.eventLog.map((e) => {
      const codePart = e.code !== undefined ? ` [code=${e.code}]` : '';
      const reasonPart = e.reason ? ` reason="${e.reason}"` : '';
      return `[${e.timestamp}] (${e.trackKey}) ${e.stage}${codePart}: ${e.detail}${reasonPart}`;
    });
    return [...header, ...lines].join('\n');
  }

  private applyDeviceProfileSmoothly(profile: DeviceAudioProfile): void {
    this.activeDeviceProfile = profile;
    this.pauseOnOutputDisconnect = profile.pauseOnDisconnect;
    try {
      sharedAudioDspEngine.setHeadroomTrimDb(profile.headroomTrimDb);
      const dspSettings = sharedAudioDspEngine.getSettings();
      if (dspSettings.nightDriveLeveler !== profile.loudnessNormalization) {
        sharedAudioDspEngine.updateSettings({
          nightDriveLeveler: profile.loudnessNormalization,
        });
      }
    } catch {
      // Never interrupt playback if DSP is unavailable
    }
  }

  public updateActiveDeviceProfile(patch: DeviceAudioProfilePatch): void {
    if (this.isSimulationActive) {
      const next: DeviceAudioProfile = {
        ...this.activeDeviceProfile,
        ...(typeof patch.loudnessNormalization === 'boolean'
          ? { loudnessNormalization: patch.loudnessNormalization }
          : {}),
        ...(patch.headroomTrimDb !== undefined
          ? { headroomTrimDb: clampHeadroomTrimDb(patch.headroomTrimDb) }
          : {}),
        ...(typeof patch.pauseOnDisconnect === 'boolean'
          ? { pauseOnDisconnect: patch.pauseOnDisconnect }
          : {}),
        updatedAt: new Date().toISOString(),
      };
      this.activeDeviceProfile = next;
      this.pauseOnOutputDisconnect = next.pauseOnDisconnect;
      this.recordEvent(
        'device_profile',
        `[SIM] ${next.displayName} | norm=${next.loudnessNormalization ? 'on' : 'off'} | trim=${next.headroomTrimDb.toFixed(1)}dB (in-memory only)`
      );
      this.emit();
      return;
    }

    const saved = saveDeviceAudioProfile(
      this.activeDeviceProfile.outputRoute,
      this.activeDeviceProfile.deviceName,
      patch
    );
    this.applyDeviceProfileSmoothly(saved);
    if (typeof patch.pauseOnDisconnect === 'boolean') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(PAUSE_ON_DISCONNECT_STORAGE_KEY, String(patch.pauseOnDisconnect));
        }
      } catch {
        // ignore
      }
    }
    this.recordEvent(
      'device_profile',
      `${saved.displayName} | norm=${saved.loudnessNormalization ? 'on' : 'off'} | trim=${saved.headroomTrimDb.toFixed(1)}dB`
    );
    this.emit();
  }

  public resetActiveDeviceProfile(): void {
    if (this.isSimulationActive) {
      const defaults = createDefaultDeviceProfile(
        this.activeDeviceProfile.outputRoute,
        this.activeDeviceProfile.deviceName
      );
      this.activeDeviceProfile = defaults;
      this.pauseOnOutputDisconnect = defaults.pauseOnDisconnect;
      this.recordEvent('device_profile', `[SIM] Reset profile in memory for ${defaults.displayName}`);
      this.emit();
      return;
    }

    const reset = resetDeviceAudioProfile(
      this.activeDeviceProfile.outputRoute,
      this.activeDeviceProfile.deviceName
    );
    this.applyDeviceProfileSmoothly(reset);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PAUSE_ON_DISCONNECT_STORAGE_KEY, String(reset.pauseOnDisconnect));
      }
    } catch {
      // ignore
    }
    this.recordEvent('device_profile', `Reset profile for ${reset.displayName}`);
    this.emit();
  }

  private finalizeStallIfActive(trackKeyOverride?: string): void {
    if (this.stallStartedAtMs === null) return;
    const durationMs = Math.max(0, Math.round(Date.now() - this.stallStartedAtMs));
    this.stallStartedAtMs = null;
    if (durationMs > STALL_LOG_THRESHOLD_MS) {
      this.stallCount += 1;
      this.totalStallDurationMs += durationMs;
      const activeRoute =
        this.lastKnownRoute?.outputRoute || this.activeDeviceProfile.outputRoute || 'Unknown';
      this.recordEvent(
        'buffer_stall',
        `duration=${durationMs}ms | route="${activeRoute}"`,
        trackKeyOverride || this.currentTrackKey || 'none'
      );
      this.emit();
    }
  }

  public setPauseOnOutputDisconnect(enabled: boolean): void {
    const next = Boolean(enabled);
    if (
      this.pauseOnOutputDisconnect === next &&
      this.activeDeviceProfile.pauseOnDisconnect === next
    ) {
      return;
    }
    this.pauseOnOutputDisconnect = next;
    if (this.isSimulationActive) {
      this.activeDeviceProfile = {
        ...this.activeDeviceProfile,
        pauseOnDisconnect: next,
        updatedAt: new Date().toISOString(),
      };
      this.recordEvent(
        'setting',
        `[SIM] Pause on audio output disconnect ${next ? 'enabled' : 'disabled'} (in-memory only)`
      );
      this.emit();
      return;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PAUSE_ON_DISCONNECT_STORAGE_KEY, String(next));
      }
    } catch {
      // ignore storage errors
    }
    const saved = saveDeviceAudioProfile(
      this.activeDeviceProfile.outputRoute,
      this.activeDeviceProfile.deviceName,
      { pauseOnDisconnect: next }
    );
    this.activeDeviceProfile = saved;
    this.recordEvent(
      'setting',
      `Pause on audio output disconnect ${next ? 'enabled' : 'disabled'}`
    );
    this.emit();
  }

  private applyEffectiveOutputVolume(): void {
    const effective = clamp01(
      this.volume *
        clamp01(this.focusGainMultiplier) *
        clamp01(this.sleepGainMultiplier)
    );
    if (this.audioEl) {
      try {
        this.audioEl.volume = effective;
        this.audioEl.muted = effective <= 0;
      } catch {
        // ignore Android WebView restricted volume errors
      }
    }
    try {
      sharedAudioDspEngine.setOutputGain(effective, effective <= 0);
    } catch {
      // ignore if DSP context not active
    }
  }

  private buildSleepTimerSnapshot(): SleepTimerSnapshot {
    if (this.sleepTimerMode === 'off') {
      return {
        mode: 'off',
        remainingMs: null,
        remainingSec: null,
        targetEndMs: null,
        isFadingOut: false,
        preFadeVolume: null,
      };
    }
    if (this.sleepTimerMode === 'end_of_track') {
      return {
        mode: 'end_of_track',
        remainingMs: null,
        remainingSec: null,
        targetEndMs: null,
        isFadingOut: this.sleepTimerIsFadingOut,
        preFadeVolume: this.sleepTimerPreFadeVolume,
      };
    }
    const remainingMs =
      this.sleepTimerTargetEndMs !== null
        ? Math.max(0, this.sleepTimerTargetEndMs - Date.now())
        : 0;
    return {
      mode: this.sleepTimerMode,
      remainingMs,
      remainingSec: Math.ceil(remainingMs / 1000),
      targetEndMs: this.sleepTimerTargetEndMs,
      isFadingOut: this.sleepTimerIsFadingOut,
      preFadeVolume: this.sleepTimerPreFadeVolume,
    };
  }

  private clearSleepTimerInterval(): void {
    if (this.sleepTimerInterval !== null) {
      globalThis.clearInterval(this.sleepTimerInterval);
      this.sleepTimerInterval = null;
    }
  }

  private bindVisibilityListenerForSleep(): void {
    if (this.visibilityListenerBound || typeof document === 'undefined') return;
    this.visibilityListenerBound = true;
    this.visibilityChangeHandler = () => {
      if (document.visibilityState === 'visible') {
        if (typeof this.sleepTimerMode === 'number') {
          this.tickSleepTimer();
        } else if (this.sleepTimerMode === 'end_of_track') {
          this.checkEndOfTrackSleepTimer(this.currentTime, this.duration);
        }
      }
    };
    document.addEventListener('visibilitychange', this.visibilityChangeHandler);
  }

  private unbindVisibilityListenerForSleep(): void {
    if (!this.visibilityListenerBound || typeof document === 'undefined') return;
    if (this.visibilityChangeHandler) {
      document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
      this.visibilityChangeHandler = null;
    }
    this.visibilityListenerBound = false;
  }

  private restoreSleepVolumeState(): void {
    if (this.sleepTimerPreFadeVolume !== null) {
      this.volume = clamp01(this.sleepTimerPreFadeVolume);
    }
    this.sleepGainMultiplier = 1;
    this.sleepTimerIsFadingOut = false;
    this.sleepTimerPreFadeVolume = null;
    this.applyEffectiveOutputVolume();
  }

  private resetSleepTimerSafely(reason?: string): void {
    const wasActive = this.sleepTimerMode !== 'off' || this.sleepGainMultiplier < 1 || this.sleepTimerPreFadeVolume !== null;
    if (!wasActive) return;
    this.clearSleepTimerInterval();
    this.sleepTimerMode = 'off';
    this.sleepTimerTargetEndMs = null;
    this.sleepTimerLastEmittedSec = null;
    this.restoreSleepVolumeState();
    if (reason) {
      this.recordEvent(
        'setting',
        `Sleep timer reset (${reason}) — target volume restored to ${Math.round(this.volume * 100)}%`,
        this.currentTrackKey || 'none'
      );
    }
    this.emit();
  }

  public setSleepTimer(preset: SleepTimerPreset): void {
    this.clearSleepTimerInterval();
    this.sleepTimerCompleting = false;

    if (preset === 'off') {
      this.sleepTimerMode = 'off';
      this.sleepTimerTargetEndMs = null;
      this.sleepTimerLastEmittedSec = null;
      this.restoreSleepVolumeState();
      this.emit();
      return;
    }

    // Preserve the true target volume before any active fade
    const targetVolume =
      this.sleepTimerPreFadeVolume !== null
        ? clamp01(this.sleepTimerPreFadeVolume)
        : clamp01(this.volume);
    this.sleepTimerPreFadeVolume = targetVolume;
    this.volume = targetVolume;
    this.sleepGainMultiplier = 1;
    this.sleepTimerIsFadingOut = false;
    this.applyEffectiveOutputVolume();
    this.bindVisibilityListenerForSleep();

    if (preset === 'end_of_track') {
      this.sleepTimerMode = 'end_of_track';
      this.sleepTimerTargetEndMs = null;
      this.sleepTimerLastEmittedSec = null;
      this.checkEndOfTrackSleepTimer(this.currentTime, this.duration);
      this.emit();
      return;
    }

    const durationMs = preset * 60 * 1000;
    this.sleepTimerMode = preset;
    this.sleepTimerTargetEndMs = Date.now() + durationMs;
    this.sleepTimerLastEmittedSec = Math.ceil(durationMs / 1000);
    this.sleepTimerInterval = globalThis.setInterval(() => {
      this.tickSleepTimer();
    }, SLEEP_TIMER_TICK_MS);
    this.emit();
  }

  public clearSleepTimer(): void {
    this.setSleepTimer('off');
  }

  private tickSleepTimer(): void {
    if (
      typeof this.sleepTimerMode !== 'number' ||
      this.sleepTimerTargetEndMs === null ||
      this.sleepTimerCompleting
    ) {
      return;
    }
    const remainingMs = this.sleepTimerTargetEndMs - Date.now();
    if (remainingMs <= 0) {
      void this.completeSleepTimer();
      return;
    }

    let shouldEmit = false;
    if (remainingMs <= SLEEP_TIMED_FADE_MS) {
      if (!this.sleepTimerIsFadingOut) {
        this.sleepTimerIsFadingOut = true;
        shouldEmit = true;
      }
      if (this.status === 'playing') {
        this.sleepGainMultiplier = clamp01(remainingMs / SLEEP_TIMED_FADE_MS);
        this.applyEffectiveOutputVolume();
      }
    } else if (this.sleepTimerIsFadingOut || this.sleepGainMultiplier !== 1) {
      this.sleepTimerIsFadingOut = false;
      this.sleepGainMultiplier = 1;
      this.applyEffectiveOutputVolume();
      shouldEmit = true;
    }

    const nextSec = Math.ceil(remainingMs / 1000);
    if (nextSec !== this.sleepTimerLastEmittedSec) {
      this.sleepTimerLastEmittedSec = nextSec;
      shouldEmit = true;
    }
    if (shouldEmit) {
      this.emit();
    }
  }

  private checkEndOfTrackSleepTimer(cur: number, dur: number): void {
    if (this.sleepTimerMode !== 'end_of_track' || this.sleepTimerCompleting) {
      return;
    }
    if (!Number.isFinite(dur) || dur <= SLEEP_END_OF_TRACK_FADE_SEC) {
      if (this.sleepTimerIsFadingOut) {
        this.sleepTimerIsFadingOut = false;
        this.sleepGainMultiplier = 1;
        this.applyEffectiveOutputVolume();
        this.emit();
      }
      return;
    }
    const remaining = dur - cur;
    if (this.status === 'playing' && remaining <= SLEEP_END_OF_TRACK_FADE_SEC && remaining > 0) {
      const wasFading = this.sleepTimerIsFadingOut;
      this.sleepTimerIsFadingOut = true;
      this.sleepGainMultiplier = clamp01(remaining / SLEEP_END_OF_TRACK_FADE_SEC);
      this.applyEffectiveOutputVolume();
      if (!wasFading) {
        this.emit();
      }
    } else if (this.sleepTimerIsFadingOut || this.sleepGainMultiplier !== 1) {
      this.sleepTimerIsFadingOut = false;
      this.sleepGainMultiplier = 1;
      this.applyEffectiveOutputVolume();
      this.emit();
    }
  }

  private async completeSleepTimer(): Promise<void> {
    if (this.sleepTimerCompleting || this.sleepTimerMode === 'off') return;
    this.sleepTimerCompleting = true;
    const completedMode = this.sleepTimerMode;
    const savedVolume = clamp01(this.sleepTimerPreFadeVolume ?? this.volume);

    this.clearSleepTimerInterval();
    this.sleepTimerMode = 'off';
    this.sleepTimerTargetEndMs = null;
    this.sleepTimerLastEmittedSec = null;
    this.sleepTimerIsFadingOut = false;

    // Clamp to 0 right before pausing so no audio tail leaks out
    this.sleepGainMultiplier = 0;
    this.applyEffectiveOutputVolume();

    try {
      await this.pause({ source: 'sleep_timer' });
    } finally {
      // Immediately restore pre-fade volume so the next manual play starts at expected level
      this.volume = savedVolume;
      this.sleepGainMultiplier = 1;
      this.sleepTimerPreFadeVolume = null;
      this.sleepTimerCompleting = false;
      this.applyEffectiveOutputVolume();
      const label = completedMode === 'end_of_track' ? 'End of Track' : `${completedMode}m`;
      this.recordEvent(
        'sleep_timer_pause',
        `completed (${label}) — paused & restored vol=${Math.round(savedVolume * 100)}%`,
        this.currentTrackKey || 'none'
      );
      this.emit();
    }
  }

  private cancelGainRamp(): void {
    this.rampToken += 1;
    if (this.rampTimer !== null) {
      globalThis.clearInterval(this.rampTimer);
      this.rampTimer = null;
    }
    if (this.transitionTimer !== null) {
      globalThis.clearTimeout(this.transitionTimer);
      this.transitionTimer = null;
    }
  }

  private rampFocusMultiplier(
    target: number,
    durationMs: number,
    curve: 'ease_out' | 'equal_power' = 'ease_out',
    onComplete?: () => void
  ): void {
    this.cancelGainRamp();
    const safeTarget = clamp01(target);
    const startVal = clamp01(this.focusGainMultiplier);
    if (durationMs <= 0 || Math.abs(safeTarget - startVal) < 0.005) {
      this.focusGainMultiplier = safeTarget;
      this.applyEffectiveOutputVolume();
      onComplete?.();
      return;
    }
    const token = this.rampToken;
    const stepMs = 25;
    const steps = Math.max(1, Math.round(durationMs / stepMs));
    let currentStep = 0;

    this.rampTimer = globalThis.setInterval(() => {
      if (token !== this.rampToken) {
        if (this.rampTimer !== null) {
          globalThis.clearInterval(this.rampTimer);
          this.rampTimer = null;
        }
        return;
      }
      currentStep += 1;
      const progress = Math.min(1, currentStep / steps);
      const factor =
        curve === 'equal_power'
          ? Math.sin(progress * (Math.PI / 2))
          : 1 - Math.pow(1 - progress, 2);
      this.focusGainMultiplier = clamp01(startVal + (safeTarget - startVal) * factor);
      this.applyEffectiveOutputVolume();
      if (progress >= 1 && this.rampTimer !== null) {
        globalThis.clearInterval(this.rampTimer);
        this.rampTimer = null;
        onComplete?.();
      }
    }, stepMs);
  }

  public setTrackTransitionFadeSec(seconds: TrackTransitionFadeSec): void {
    const safe: TrackTransitionFadeSec =
      seconds === 1.5 ? 1.5 : seconds === 3 ? 3 : 0;
    if (this.trackTransitionFadeSec === safe) return;
    this.trackTransitionFadeSec = safe;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TRACK_TRANSITION_STORAGE_KEY, String(safe));
      }
    } catch {
      // ignore storage errors
    }
    this.recordEvent(
      'setting',
      `Smooth track transition set to ${safe === 0 ? 'Off' : `${safe.toFixed(1)}s`}`
    );
    this.emit();
  }

  private shouldApplyTrackTransitionFade(): boolean {
    if (this.trackTransitionFadeSec <= 0) return false;
    const now = Date.now();
    if (now - this.lastTransitionAtMs < RAPID_SKIP_GUARD_MS) return false;
    if (now - this.lastFocusOrDisconnectAtMs < POST_INTERRUPT_GUARD_MS) return false;
    if (this.focusState === 'lost' || this.focusState === 'lost_transient') return false;
    return true;
  }

  private logOsMediaAction(action: string): void {
    const outputRoute =
      this.lastKnownRoute?.outputRoute || this.activeDeviceProfile.outputRoute || 'Unknown';
    const timestamp = new Date().toISOString();
    this.lastOsAction = { action, outputRoute, timestamp };
    this.recordEvent(
      'os_media_action',
      `action=${action} | route="${outputRoute}"`,
      this.currentTrackKey || 'none'
    );
    this.emit();
  }

  private syncNativeFocusMonitoring(active: boolean): void {
    if (!audioDiagnostics.isNativeAvailable()) return;
    void audioDiagnostics.setFocusMonitoringActive(active);
  }

  public setAutoResumeOnReconnect(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.autoResumeOnReconnect === next) return;
    this.autoResumeOnReconnect = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(AUTO_RESUME_RECONNECT_STORAGE_KEY, String(next));
      }
    } catch {
      // ignore storage errors
    }
    if (!next) {
      this.disconnectAutoPauseInfo = null;
    }
    this.recordEvent(
      'setting',
      `Auto-resume on quick reconnect ${next ? 'enabled' : 'disabled'}`
    );
    this.emit();
  }

  private handleAudioFocusChange(event: AudioFocusChangedEvent): void {
    const nextState = event.state;
    if (!nextState) return;
    const reason = event.reason || nextState;
    const activeRoute =
      this.lastKnownRoute?.outputRoute || this.activeDeviceProfile.outputRoute || 'Unknown';

    if (nextState === 'ducked') {
      this.focusState = 'ducked';
      this.rampFocusMultiplier(DUCK_TARGET_MULTIPLIER, DUCK_FADE_MS);
      this.recordEvent(
        'focus_duck',
        `ducked to ${Math.round(DUCK_TARGET_MULTIPLIER * 100)}% | route="${activeRoute}"`,
        this.currentTrackKey || 'none',
        { reason }
      );
      this.emit();
      return;
    }

    if (nextState === 'lost') {
      this.lastFocusOrDisconnectAtMs = Date.now();
      this.focusState = 'lost';
      this.pausedByTransientFocus = false;
      this.disconnectAutoPauseInfo = null;
      this.pendingTransitionFadeInMs = 0;
      this.cancelGainRamp();
      this.focusGainMultiplier = 1;
      this.resetSleepTimerSafely('focus_loss');
      this.applyEffectiveOutputVolume();
      this.recordEvent(
        'focus_loss',
        `full loss — paused | route="${activeRoute}"`,
        this.currentTrackKey || 'none',
        { reason }
      );
      if (this.status === 'playing') {
        void this.pause({ source: 'focus' });
      } else {
        this.emit();
      }
      return;
    }

    if (nextState === 'lost_transient') {
      this.lastFocusOrDisconnectAtMs = Date.now();
      this.focusState = 'lost_transient';
      this.pendingTransitionFadeInMs = 0;
      const wasPlaying = this.status === 'playing';
      if (wasPlaying) {
        this.pausedByTransientFocus = true;
      }
      this.cancelGainRamp();
      this.focusGainMultiplier = 1;
      this.resetSleepTimerSafely('focus_loss_transient');
      this.applyEffectiveOutputVolume();
      this.recordEvent(
        'focus_loss',
        `transient loss — ${wasPlaying ? 'paused' : 'idle'} | route="${activeRoute}"`,
        this.currentTrackKey || 'none',
        { reason }
      );
      if (wasPlaying) {
        void this.pause({ source: 'focus_transient' });
      } else {
        this.emit();
      }
      return;
    }

    if (nextState === 'granted') {
      const prev = this.focusState;
      this.focusState = 'granted';
      if (prev === 'ducked') {
        this.rampFocusMultiplier(1, FOCUS_RESTORE_FADE_MS);
        this.recordEvent(
          'focus_gain',
          `restored volume after duck | route="${activeRoute}"`,
          this.currentTrackKey || 'none',
          { reason }
        );
      } else if (
        prev === 'lost_transient' &&
        this.pausedByTransientFocus &&
        !this.manualPauseSinceDisconnect &&
        this.status === 'paused'
      ) {
        this.pausedByTransientFocus = false;
        this.recordEvent(
          'focus_gain',
          `transient focus regained — resuming with ${RECONNECT_FADE_IN_MS}ms fade-in`,
          this.currentTrackKey || 'none',
          { reason }
        );
        void this.resumeWithFadeIn(RECONNECT_FADE_IN_MS);
        return;
      }
      this.emit();
    }
  }

  private async resumeWithFadeIn(durationMs: number): Promise<void> {
    this.cancelGainRamp();
    this.focusGainMultiplier = 0;
    this.applyEffectiveOutputVolume();
    await this.resume();
    if (this.status === 'playing') {
      this.rampFocusMultiplier(1, durationMs);
    } else {
      this.focusGainMultiplier = 1;
      this.applyEffectiveOutputVolume();
    }
  }

  public disposeRouteListener(): void {
    this.cancelGainRamp();
    this.clearSleepTimerInterval();
    this.unbindVisibilityListenerForSleep();
    this.resetSleepTimerSafely();
    this.syncNativeFocusMonitoring(false);
    if (this.routeDebounceTimer) {
      globalThis.clearTimeout(this.routeDebounceTimer);
      this.routeDebounceTimer = null;
    }
    this.pendingRouteEvent = null;
    if (this.routeListenerHandle) {
      const handle = this.routeListenerHandle;
      this.routeListenerHandle = null;
      void handle.remove().catch(() => {});
    }
    if (this.focusListenerHandle) {
      const handle = this.focusListenerHandle;
      this.focusListenerHandle = null;
      void handle.remove().catch(() => {});
    }
    this.routeListenerBound = false;
  }

  private bindRouteDiagnosticsListener(): void {
    if (this.routeListenerBound || typeof window === 'undefined') return;
    this.routeListenerBound = true;

    // Seed initial route & load matching per-device profile silently
    void audioDiagnostics
      .getSnapshot()
      .then((snap) => {
        if (!this.lastKnownRoute) {
          this.lastKnownRoute = {
            outputRoute: snap.outputRoute,
            routeType: snap.routeType,
            deviceName: snap.deviceName,
          };
          const profile = getDeviceAudioProfile(snap.outputRoute, snap.deviceName);
          // Respect explicit global pause-on-disconnect preference if user has never saved this device
          if (!hasStoredDeviceProfile(snap.outputRoute, snap.deviceName)) {
            profile.pauseOnDisconnect = readPauseOnDisconnectPreference();
          }
          this.applyDeviceProfileSmoothly(profile);
          this.emit();
        }
      })
      .catch(() => {});

    void audioDiagnostics
      .addListener('audioRouteChanged', (event: AudioRouteChangedEvent) => {
        this.pendingRouteEvent = event;
        if (this.routeDebounceTimer) {
          globalThis.clearTimeout(this.routeDebounceTimer);
        }
        this.routeDebounceTimer = globalThis.setTimeout(() => {
          this.routeDebounceTimer = null;
          const latest = this.pendingRouteEvent;
          this.pendingRouteEvent = null;
          if (!latest) return;
          this.handleDebouncedRouteChange(latest);
        }, ROUTE_CHANGE_DEBOUNCE_MS);
      })
      .then((handle) => {
        if (!this.routeListenerBound) {
          void handle.remove().catch(() => {});
          return;
        }
        this.routeListenerHandle = handle;
      })
      .catch(() => {});

    void audioDiagnostics
      .addListener('audioFocusChanged', (event: AudioFocusChangedEvent) => {
        this.handleAudioFocusChange(event);
      })
      .then((handle) => {
        if (!this.routeListenerBound) {
          void handle.remove().catch(() => {});
          return;
        }
        this.focusListenerHandle = handle;
      })
      .catch(() => {});
  }

  private handleDebouncedRouteChange(
    event: AudioRouteChangedEvent,
    options?: { simulated?: boolean; forcedPrevious?: { outputRoute: string; routeType: AudioRouteType; deviceName: string } }
  ): void {
    const isSim = Boolean(options?.simulated);
    const simPrefix = isSim ? '[SIM] ' : '';
    const nextRoute = event.outputRoute?.trim() || 'Unknown Route';
    const nextDevice = event.deviceName?.trim() || nextRoute;
    const nextRouteType: AudioRouteType = event.routeType || 'unknown';
    const resamplingStatus =
      event.resamplingStatus ||
      (audioDiagnostics.isNativeAvailable() ? 'Unknown' : 'Browser Managed');

    const prev = options?.forcedPrevious || this.lastKnownRoute;
    if (!isSim) {
      this.lastKnownRoute = {
        outputRoute: nextRoute,
        routeType: nextRouteType,
        deviceName: nextDevice,
      };
    }

    // Read matching profile for newly active device (safe read-only; never writes over real profiles)
    const nextProfile = getDeviceAudioProfile(nextRoute, nextDevice);
    const shouldPauseOnDrop = prev ? this.pauseOnOutputDisconnect : nextProfile.pauseOnDisconnect;
    if (isSim) {
      // In simulation mode, reflect swapped profile in memory without persisting or overwriting real device settings
      this.activeDeviceProfile = nextProfile;
      this.pauseOnOutputDisconnect = nextProfile.pauseOnDisconnect;
    } else {
      this.applyDeviceProfileSmoothly(nextProfile);
    }

    if (!prev || prev.outputRoute === nextRoute) {
      this.emit();
      return;
    }

    const activeTrackKey = this.currentTrackKey || 'none';
    this.recordEvent(
      'route_change',
      `${simPrefix}${prev.outputRoute} -> ${nextRoute} | device="${nextDevice}" | resampling=${resamplingStatus}`,
      activeTrackKey
    );

    const droppedToSpeaker =
      (this.status === 'playing' || isSim) &&
      isExternalOutputRoute(prev.routeType, prev.outputRoute) &&
      isBuiltInSpeakerRoute(nextRouteType, nextRoute);

    if (droppedToSpeaker) {
      this.lastFocusOrDisconnectAtMs = Date.now();
      this.pendingTransitionFadeInMs = 0;
      this.resetSleepTimerSafely('output_disconnect');
      this.recordEvent(
        'output_disconnected_fallback',
        `${simPrefix}${prev.outputRoute} disconnected -> ${nextRoute} | device="${nextDevice}" | autoPause=${shouldPauseOnDrop ? 'on' : 'off'}`,
        activeTrackKey
      );
      if (shouldPauseOnDrop && this.status === 'playing') {
        this.disconnectAutoPauseInfo = {
          deviceKey: buildDeviceProfileKey(prev.outputRoute, prev.deviceName),
          outputRoute: prev.outputRoute,
          deviceName: prev.deviceName,
          pausedAtMs: Date.now(),
        };
        this.manualPauseSinceDisconnect = false;
        void this.pause({ source: 'disconnect' });
      }
    } else if (this.disconnectAutoPauseInfo) {
      const elapsedMs = Date.now() - this.disconnectAutoPauseInfo.pausedAtMs;
      const nextKey = buildDeviceProfileKey(nextRoute, nextDevice);
      if (elapsedMs > RECONNECT_RESUME_WINDOW_MS) {
        this.disconnectAutoPauseInfo = null;
      } else if (
        this.autoResumeOnReconnect &&
        !this.manualPauseSinceDisconnect &&
        this.status === 'paused' &&
        nextKey === this.disconnectAutoPauseInfo.deviceKey
      ) {
        const elapsedSec = (elapsedMs / 1000).toFixed(1);
        this.disconnectAutoPauseInfo = null;
        this.recordEvent(
          'route_reconnect_resume',
          `${simPrefix}reconnected "${nextDevice}" in ${elapsedSec}s | fadeIn=${RECONNECT_FADE_IN_MS}ms`,
          activeTrackKey
        );
        void this.resumeWithFadeIn(RECONNECT_FADE_IN_MS);
      }
    }
    this.emit();
  }

  public simulateBluetoothDisconnect(): void {
    this.isSimulationActive = true;
    this.handleDebouncedRouteChange(
      {
        outputRoute: 'Built-in Speaker',
        routeType: 'speaker',
        deviceName: 'Built-in Speaker',
        resamplingStatus: audioDiagnostics.isNativeAvailable() ? 'Passthrough' : 'Browser Managed',
        isBluetooth: false,
        timestamp: new Date().toISOString(),
      },
      {
        simulated: true,
        forcedPrevious: {
          outputRoute: 'Bluetooth A2DP',
          routeType: 'bluetooth_a2dp',
          deviceName: 'Simulated AirPods Pro',
        },
      }
    );
  }

  public simulateBufferStall(durationMs = 1200): void {
    const safeMs = Math.max(850, Math.round(durationMs));
    this.stallCount += 1;
    this.totalStallDurationMs += safeMs;
    const activeRoute =
      this.lastKnownRoute?.outputRoute || this.activeDeviceProfile.outputRoute || 'Unknown';
    this.recordEvent(
      'buffer_stall',
      `[SIM] duration=${safeMs}ms | route="${activeRoute}"`,
      this.currentTrackKey || 'none'
    );
    this.emit();
  }

  public async resetSimulationState(): Promise<void> {
    this.isSimulationActive = false;
    try {
      const snap = await audioDiagnostics.getSnapshot();
      this.lastKnownRoute = {
        outputRoute: snap.outputRoute,
        routeType: snap.routeType,
        deviceName: snap.deviceName,
      };
      const realProfile = getDeviceAudioProfile(snap.outputRoute, snap.deviceName);
      if (!hasStoredDeviceProfile(snap.outputRoute, snap.deviceName)) {
        realProfile.pauseOnDisconnect = readPauseOnDisconnectPreference();
      }
      this.applyDeviceProfileSmoothly(realProfile);
      this.emit();
    } catch {
      this.emit();
    }
  }

  public clearDiagnosticsLogOnly(): void {
    const diagStages = new Set([
      'route_change',
      'route-change',
      'output_disconnected_fallback',
      'route_reconnect_resume',
      'os_media_action',
      'cache_fallback',
      'focus_loss',
      'focus_duck',
      'focus_gain',
      'sleep_timer_pause',
      'buffer_stall',
      'buffer-cushion',
      'retry',
      'offline-wait',
      'cors-fallback',
      'error',
    ]);
    this.eventLog = this.eventLog.filter((e) => {
      const st = e.stage.toLowerCase();
      return !diagStages.has(st) && !st.endsWith('-error');
    });
    this.lastOsAction = null;
    this.stallCount = 0;
    this.totalStallDurationMs = 0;
    this.stallStartedAtMs = null;
    this.retryEventsCount = 0;
    this.timeJumpCount = 0;
    this.emit();
  }

  public setTransportCallbacks(callbacks: TransportCallbacks): void {
    this.transportCallbacks = { ...callbacks };
    this.bindMediaSessionHandlers();
  }

  public setPreferredQuality(quality: '96kbps' | '192kbps' | '320kbps'): void {
    this.preferredQuality = quality;
  }

  public setSmartBufferingEnabled(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.smartBufferingEnabled === next) return;
    this.smartBufferingEnabled = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SMART_BUFFERING_STORAGE_KEY, String(next));
      }
    } catch {
      // ignore storage errors
    }
    if (this.audioEl) {
      this.audioEl.preload = next ? 'auto' : 'metadata';
    }
    this.recordEvent(
      'setting',
      `smartBuffering=${next ? 'on' : 'off'}`
    );
    this.emit();
  }

  public isSmartBufferingEnabled(): boolean {
    return this.smartBufferingEnabled;
  }

  public setQueue(nextQueue: Track[], activeTrack?: Track | null): void {
    this.queue = Array.isArray(nextQueue) ? [...nextQueue] : [];
    if (activeTrack) {
      this.currentTrack = activeTrack;
      this.currentTrackKey = getCanonicalTrackKey(activeTrack);
    }
    this.emit();
  }

  /**
   * Advances the monotonic request sequence and logs selection immediately when
   * the user taps any track in the UI so any in-flight resolution is invalidated.
   */
  public beginTrackSelection(track: Track, nextQueue?: Track[]): number {
    this.requestSeq += 1;
    const seq = this.requestSeq;
    const key = getCanonicalTrackKey(track);

    if (this.waitingBufferTimer) {
      globalThis.clearTimeout(this.waitingBufferTimer);
      this.waitingBufferTimer = null;
    }
    if (this.retryTimer) {
      globalThis.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.pendingOnlineResume = false;
    this.pendingOnlineResumePos = 0;
    if (this.smoothPlayPrefetchTimer) {
      globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
      this.smoothPlayPrefetchTimer = null;
    }
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    // Immediately pause any previously playing source so rapid taps never overlap audio
    if (this.audioEl && !this.audioEl.paused) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
    }
    if (hasNativeKafalPlaybackPlugin()) {
      void KafalPlaybackNative.pause().catch(() => {});
    }

    this.currentTrack = track;
    this.currentTrackKey = key;
    if (Array.isArray(nextQueue)) {
      this.queue = [...nextQueue];
    }
    this.errorMessage = null;
    this.duration =
      typeof track.durationSeconds === 'number' && track.durationSeconds > 0
        ? track.durationSeconds
        : 240;
    this.finalizeStallIfActive();
    this.disconnectAutoPauseInfo = null;
    this.manualPauseSinceDisconnect = false;
    this.pausedByTransientFocus = false;
    this.cancelGainRamp();
    this.focusGainMultiplier = 1;
    this.lastObservedTrackTime = null;
    this.currentTime = 0;
    this.recordEvent('select', `seq=${seq} title="${track.title}"`, key);
    return seq;
  }

  public getRequestSeq(): number {
    return this.requestSeq;
  }

  private ensureWebAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (this.audioEl) return this.audioEl;

    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.volume = this.volume;
    el.playbackRate = this.playbackRate;

    const scheduleStallRecovery = (reasonLabel: string) => {
      if (!this.currentTrack || this.status !== 'playing') return;
      if (this.waitingBufferTimer) return;
      const cushionSeq = this.requestSeq;
      const cushionTrack = this.currentTrack;
      const cushionKey = getCanonicalTrackKey(cushionTrack);
      const startTimeAtStall = this.audioEl?.currentTime ?? this.currentTime;
      const bufferedAhead = this.getBufferedAheadSeconds(this.audioEl);
      if (bufferedAhead >= MIN_BUFFER_AHEAD_HEALTHY_SEC * 2) {
        return;
      }
      this.recordEvent(
        'buffer-cushion',
        `${reasonLabel} ahead=${bufferedAhead.toFixed(2)}s`,
        cushionKey
      );
      const timeoutMs = this.smartBufferingEnabled ? 7000 : 9000;
      this.waitingBufferTimer = globalThis.setTimeout(() => {
        this.waitingBufferTimer = null;
        if (cushionSeq !== this.requestSeq || !this.audioEl) return;
        const nowAhead = this.getBufferedAheadSeconds(this.audioEl);
        const advanced = Math.abs(this.audioEl.currentTime - startTimeAtStall) >= 0.15;
        if (
          !advanced &&
          !this.audioEl.paused &&
          (this.audioEl.readyState < 3 || nowAhead < MIN_BUFFER_AHEAD_HEALTHY_SEC)
        ) {
          this.handleTransientPlaybackFailure(
            cushionSeq,
            cushionTrack,
            `Buffering stalled (${reasonLabel}, ahead=${nowAhead.toFixed(2)}s)`,
            'BUFFER_STALL'
          );
        }
      }, timeoutMs);
    };

    el.addEventListener('waiting', () => {
      if (this.currentTrack && this.status === 'playing' && this.stallStartedAtMs === null) {
        this.stallStartedAtMs = Date.now();
      }
      scheduleStallRecovery('waiting');
    });

    el.addEventListener('stalled', () => {
      if (this.currentTrack && this.status === 'playing' && this.stallStartedAtMs === null) {
        this.stallStartedAtMs = Date.now();
      }
      scheduleStallRecovery('stalled');
    });

    el.addEventListener('canplay', () => {
      this.finalizeStallIfActive();
      if (this.waitingBufferTimer) {
        globalThis.clearTimeout(this.waitingBufferTimer);
        this.waitingBufferTimer = null;
      }
    });

    el.addEventListener('playing', () => {
      this.finalizeStallIfActive();
      if (this.waitingBufferTimer) {
        globalThis.clearTimeout(this.waitingBufferTimer);
        this.waitingBufferTimer = null;
      }
      this.status = 'playing';
      this.errorMessage = null;
      this.manualPauseSinceDisconnect = false;
      this.pausedByTransientFocus = false;
      if (this.pendingTransitionFadeInMs > 0) {
        const fadeInMs = this.pendingTransitionFadeInMs;
        this.pendingTransitionFadeInMs = 0;
        this.focusGainMultiplier = 0;
        this.applyEffectiveOutputVolume();
        this.rampFocusMultiplier(1, fadeInMs, 'equal_power');
      }
      this.syncNativeFocusMonitoring(true);
      this.recordEvent('playing', `t=${el.currentTime.toFixed(1)}s`);
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
      this.syncMediaSessionPosition(el.currentTime || 0, this.duration, true);
      mediaSessionService.syncNativeBackgroundKeepAlive(true);
      this.transportCallbacks.onPlayStateExternal?.(true);
      this.scheduleSmoothPlayPrefetch();
      this.emit();
    });

    el.addEventListener('pause', () => {
      this.stallStartedAtMs = null;
      this.lastObservedTrackTime = null;
      if (this.smoothPlayPrefetchTimer) {
        globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
        this.smoothPlayPrefetchTimer = null;
      }
      if (this.status === 'loading' || this.status === 'error' || this.status === 'ended') {
        return;
      }
      this.status = 'paused';
      this.syncNativeFocusMonitoring(false);
      this.recordEvent('pause', `t=${el.currentTime.toFixed(1)}s`);
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
      mediaSessionService.syncNativeBackgroundKeepAlive(false);
      this.transportCallbacks.onPlayStateExternal?.(false);
      this.emit();
    });

    el.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.duration = el.duration;
        updatePlaybackProgress(this.currentTime, this.duration, this.currentTrack?.id ?? null);
        this.syncMediaSessionPosition(this.currentTime, this.duration);
        this.emit();
      }
    });

    el.addEventListener('timeupdate', () => {
      const cur = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const dur =
        Number.isFinite(el.duration) && el.duration > 0 ? el.duration : this.duration;
      const nowMs = Date.now();
      if (
        this.status === 'playing' &&
        this.lastObservedTrackTime &&
        this.lastObservedTrackTime.key === this.currentTrackKey &&
        nowMs - this.lastSeekAtMs > 1500
      ) {
        const wallDeltaSec = (nowMs - this.lastObservedTrackTime.atMs) / 1000;
        const audioDeltaSec = cur - this.lastObservedTrackTime.sec;
        // Unexpected forward/backward jump during continuous playback
        if (wallDeltaSec > 0 && wallDeltaSec < 2.2 && Math.abs(audioDeltaSec - wallDeltaSec * this.playbackRate) > 3.0) {
          this.timeJumpCount += 1;
          this.emit();
        }
      }
      if (this.status === 'playing') {
        this.lastObservedTrackTime = { sec: cur, atMs: nowMs, key: this.currentTrackKey };
      }
      this.currentTime = cur;
      this.duration = dur;
      updatePlaybackProgress(cur, dur, this.currentTrack?.id ?? null);
      this.syncMediaSessionPosition(cur, dur);
      this.checkEndOfTrackSleepTimer(cur, dur);
      this.maybePrefetchNextTrack(cur, dur);
    });

    el.addEventListener('ended', () => {
      if (this.smoothPlayPrefetchTimer) {
        globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
        this.smoothPlayPrefetchTimer = null;
      }
      if (this.lastEndedSeq === this.requestSeq) return;
      this.lastEndedSeq = this.requestSeq;
      if (this.sleepTimerMode === 'end_of_track') {
        void this.completeSleepTimer();
        return;
      }
      this.status = 'ended';
      this.recordEvent('ended', `seq=${this.requestSeq}`);
      if (this.transportCallbacks.onEnded) {
        this.transportCallbacks.onEnded();
      } else {
        this.playNext();
      }
      this.emit();
    });

    el.addEventListener('error', () => {
      if (!this.currentTrack || this.status === 'idle') return;
      const code = el.error?.code;
      const reason = el.error?.message || `MediaError code=${code ?? 'unknown'}`;
      this.handleTransientPlaybackFailure(
        this.requestSeq,
        this.currentTrack,
        reason,
        code
      );
    });

    this.audioEl = el;
    return el;
  }

  private bindNativeListenersIfAvailable(): void {
    if (this.nativeListenersBound || !hasNativeKafalPlaybackPlugin()) return;
    this.nativeListenersBound = true;

    void KafalPlaybackNative.addListener('stateChange', (event) => {
      if (event.trackKey && this.currentTrackKey && event.trackKey !== this.currentTrackKey) {
        return;
      }
      if (typeof event.durationMs === 'number' && event.durationMs > 0) {
        this.duration = event.durationMs / 1000;
      }
      if (typeof event.positionMs === 'number' && event.positionMs >= 0) {
        this.currentTime = event.positionMs / 1000;
        updatePlaybackProgress(this.currentTime, this.duration, this.currentTrack?.id ?? null);
        this.checkEndOfTrackSleepTimer(this.currentTime, this.duration);
        this.maybePrefetchNextTrack(this.currentTime, this.duration);
      }

      if (event.state === 'playing') {
        this.status = 'playing';
        this.errorMessage = null;
        this.transportCallbacks.onPlayStateExternal?.(true);
      } else if (event.state === 'paused') {
        this.status = 'paused';
        this.transportCallbacks.onPlayStateExternal?.(false);
      } else if (event.state === 'buffering') {
        this.status = 'loading';
      } else if (event.state === 'ended') {
        this.status = 'ended';
      }
      this.emit();
    }).catch(() => {});

    void KafalPlaybackNative.addListener('ended', (event) => {
      if (event.trackKey && this.currentTrackKey && event.trackKey !== this.currentTrackKey) {
        return;
      }
      if (this.lastEndedSeq === this.requestSeq) return;
      this.lastEndedSeq = this.requestSeq;
      if (this.sleepTimerMode === 'end_of_track') {
        void this.completeSleepTimer();
        return;
      }
      this.status = 'ended';
      this.recordEvent('native-ended', `seq=${this.requestSeq}`);
      if (this.transportCallbacks.onEnded) {
        this.transportCallbacks.onEnded();
      } else {
        this.playNext();
      }
      this.emit();
    }).catch(() => {});

    void KafalPlaybackNative.addListener('error', (event) => {
      if (event.trackKey && this.currentTrackKey && event.trackKey !== this.currentTrackKey) {
        return;
      }
      if (!this.currentTrack) return;
      const reason = event.message || `Native ExoPlayer error ${event.code ?? ''}`.trim();
      this.handleTransientPlaybackFailure(
        this.requestSeq,
        this.currentTrack,
        reason,
        event.code
      );
    }).catch(() => {});
  }

  private bindMediaSessionHandlers(): void {
    if (this.mediaSessionCleanup) {
      this.mediaSessionCleanup();
      this.mediaSessionCleanup = null;
    }
    this.mediaSessionCleanup = mediaSessionService.setActionHandlers({
      play: () => {
        this.logOsMediaAction('play');
        if (this.currentTrack && this.status !== 'playing') {
          void this.resume();
        }
      },
      pause: () => {
        this.logOsMediaAction('pause');
        void this.pause({ source: 'manual' });
      },
      previoustrack: () => {
        this.logOsMediaAction('previoustrack');
        if (this.transportCallbacks.onPrevious) {
          this.transportCallbacks.onPrevious();
        } else {
          this.playPrevious();
        }
      },
      nexttrack: () => {
        this.logOsMediaAction('nexttrack');
        if (this.transportCallbacks.onNext) {
          this.transportCallbacks.onNext();
        } else {
          this.playNext();
        }
      },
      seekto: (seekTime) => {
        this.logOsMediaAction('seekto');
        void this.seekTo(seekTime);
      },
      seekbackward: (offset = 10) => {
        this.logOsMediaAction('seekbackward');
        void this.seekTo(Math.max(0, this.currentTime - offset));
      },
      seekforward: (offset = 10) => {
        this.logOsMediaAction('seekforward');
        void this.seekTo(Math.min(this.duration, this.currentTime + offset));
      },
    });
    this.mediaSessionSynced = mediaSessionService.isMediaSessionAvailable();
  }

  private syncMediaSessionMetadata(track: Track, artworkOverride?: string): void {
    const art = artworkOverride || track.thumbnailUrl || '';
    void mediaSessionService.setMetadata({
      title: track.title || 'Kafal FM',
      artist: track.artist || 'Kafal FM',
      album: track.albumTitle || 'Kafal FM',
      artwork: art
        ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
  }

  private syncMediaSessionPosition(cur: number, dur: number, force = false): void {
    const now = Date.now();
    if (!force && now - this.lastPositionSyncAt < 950) return;
    this.lastPositionSyncAt = now;
    void mediaSessionService.setPositionState({
      position: cur,
      duration: Math.max(1, dur),
      playbackRate: this.playbackRate,
    });
  }

  private scheduleSmoothPlayPrefetch(): void {
    if (this.smoothPlayPrefetchTimer) {
      globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
      this.smoothPlayPrefetchTimer = null;
    }
    const seq = this.requestSeq;
    this.smoothPlayPrefetchTimer = globalThis.setTimeout(() => {
      this.smoothPlayPrefetchTimer = null;
      if (seq !== this.requestSeq || this.status !== 'playing') return;
      this.prefetchNextTrackNow('smooth-1.2s');
    }, 1200);
  }

  private prefetchTrackAtOffset(offset: number, reason: string): void {
    if (this.queue.length < 2 || !this.currentTrackKey) return;
    if (offset >= this.queue.length) return;

    const idx = findTrackIndexByKey(
      this.queue,
      this.currentTrackKey,
      this.currentTrack?.id
    );
    if (idx < 0) return;
    const targetTrack = this.queue[(idx + offset) % this.queue.length];
    if (!targetTrack) return;

    const targetKey = getCanonicalTrackKey(targetTrack);
    if (!targetKey || targetKey === this.currentTrackKey || this.prefetchedKeys.has(targetKey)) return;
    this.prefetchedKeys.add(targetKey);

    this.recordEvent('prefetch', `next+${offset}=${targetKey} (${reason})`, targetKey);
    // Resolve audio stream link FIRST so network priority goes to playback, not artwork
    void resolveTrackAudioStream(targetTrack, {
      preferredQuality: this.preferredQuality,
      skipCache: false,
    })
      .then((res) => {
        if (res?.streamUrl) {
          this.inMemoryPrefetched.set(targetKey, {
            ...res,
            timestamp: res.timestamp || Date.now(),
          });
          this.recordEvent('prefetch-ok', `source=${res.source}`, targetKey);
        }
        void resolveTrackArtwork(targetTrack).catch(() => {});
        void prefetchTrackAmbientPalette(targetTrack).catch(() => {});
      })
      .catch(() => {
        this.prefetchedKeys.delete(targetKey);
      });
  }

  public prefetchNextTrackNow(reason = 'manual'): void {
    this.prefetchTrackAtOffset(1, reason);
    if (this.queue.length >= 3) {
      this.prefetchTrackAtOffset(2, `${reason}-lookahead`);
    }
  }

  private maybePrefetchNextTrack(cur: number, dur: number): void {
    if (!Number.isFinite(dur) || dur <= 0) return;
    const remaining = dur - cur;
    if (remaining > PREFETCH_REMAINING_SECONDS || remaining < 1) return;
    this.prefetchNextTrackNow(`${Math.round(remaining)}s left`);
  }

  private handleTransientPlaybackFailure(
    seq: number,
    track: Track,
    reason: string,
    code?: string | number
  ): void {
    if (seq !== this.requestSeq) return;
    const trackKey = getCanonicalTrackKey(track);
    const retries = this.retryCountBySeq.get(seq) || 0;
    const savedPos = Math.max(0, this.currentTime);

    // Avoid burning retries while offline — wait for browser `online` event to resume from exact position
    if (!isBrowserOnline()) {
      this.pendingOnlineResume = true;
      this.pendingOnlineResumePos = savedPos;
      this.status = 'error';
      this.errorMessage = `Network disconnected. "${track.title}" will resume when you're back online.`;
      this.recordEvent('offline-wait', `savedPos=${savedPos.toFixed(1)}s`, trackKey, {
        code,
        reason,
      });
      this.transportCallbacks.onPlayStateExternal?.(false);
      this.emit();
      return;
    }

    // Instant CORS-off retry if the active HTMLAudioElement failed with anonymous CORS enabled
    if (
      this.audioEl &&
      this.audioEl.hasAttribute('crossorigin') &&
      !this.corsDisabledForSeq.has(seq) &&
      this.audioEl.src
    ) {
      this.corsDisabledForSeq.add(seq);
      this.recordEvent('cors-fallback', 'retrying stream without crossOrigin', trackKey, { code, reason });
      try {
        const retryUrl = this.audioEl.src;
        this.audioEl.removeAttribute('crossorigin');
        this.audioEl.crossOrigin = null;
        this.audioEl.src = retryUrl;
        if (savedPos > 0) {
          try {
            this.audioEl.currentTime = savedPos;
          } catch {
            // ignore seek before metadata
          }
        }
        this.audioEl.load();
        void this.audioEl.play().catch(() => {});
      } catch {
        // Fall through to full fresh resolution on next error
      }
      return;
    }

    if (retries < RETRY_BACKOFF_DELAYS_MS.length - 1) {
      const delayMs = getBackoffDelayMs(retries);
      this.retryCountBySeq.set(seq, retries + 1);
      this.retryEventsCount += 1;
      this.recordEvent(
        'retry',
        `attempt=${retries + 1} delay=${delayMs}ms pos=${savedPos.toFixed(1)}s`,
        trackKey,
        { code, reason }
      );
      this.inMemoryPrefetched.delete(trackKey);
      if (this.retryTimer) {
        globalThis.clearTimeout(this.retryTimer);
      }
      this.retryTimer = globalThis.setTimeout(() => {
        this.retryTimer = null;
        if (seq !== this.requestSeq) return;
        void this.resolveAndStart(seq, track, savedPos, true);
      }, delayMs);
      return;
    }

    // Never auto-skip on transient errors — surface a clear error state instead.
    this.status = 'error';
    this.errorMessage = `Unable to play "${track.title}". Tap Retry to resolve a fresh stream.`;
    this.recordEvent('error', 'exhausted retries', trackKey, { code, reason });
    void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    this.transportCallbacks.onPlayStateExternal?.(false);
    this.emit();
  }

  private async resolveStreamFresh(
    track: Track,
    skipCache: boolean
  ): Promise<ResolvedAudioStreamResult | null> {
    const key = getCanonicalTrackKey(track);
    if (!skipCache) {
      const prefetched = this.inMemoryPrefetched.get(key);
      if (prefetched?.streamUrl) {
        this.inMemoryPrefetched.delete(key);
        if (isResolvedStreamFresh(prefetched, 15_000)) {
          return prefetched;
        }
      }
    }

    // Resolve fresh URL on demand with timeout — never from localStorage / IndexedDB
    return new Promise<ResolvedAudioStreamResult | null>((resolve, reject) => {
      const timer = globalThis.setTimeout(() => {
        reject(new Error(`Stream resolution timed out after ${RESOLVE_TIMEOUT_MS}ms`));
      }, RESOLVE_TIMEOUT_MS);

      resolveTrackAudioStream(track, {
        preferredQuality: this.preferredQuality,
        skipCache: skipCache,
      }).then(
        (res) => {
          globalThis.clearTimeout(timer);
          resolve(res);
        },
        (err) => {
          globalThis.clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  private async resolveAndStart(
    seq: number,
    track: Track,
    startAtSeconds: number,
    isRetry: boolean
  ): Promise<void> {
    const key = getCanonicalTrackKey(track);
    this.recordEvent(
      isRetry ? 'resolve-retry' : 'resolve-start',
      `seq=${seq}`,
      key
    );

    const controller = new AbortController();
    this.activeAbortController = controller;

    let resolved: ResolvedAudioStreamResult | null = null;
    try {
      resolved = await this.resolveStreamFresh(track, isRetry);
    } catch (err) {
      if (seq !== this.requestSeq || controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Stream lookup failed';
      this.handleTransientPlaybackFailure(seq, track, msg, 'RESOLVE_TIMEOUT');
      return;
    }

    if (
      seq !== this.requestSeq ||
      controller.signal.aborted ||
      this.currentTrackKey !== key
    ) {
      this.recordEvent(
        'stale-drop',
        `dropped seq=${seq} (current=${this.requestSeq})`,
        key
      );
      return;
    }

    if (!resolved?.streamUrl) {
      this.handleTransientPlaybackFailure(
        seq,
        track,
        'No exact playable stream URL returned',
        'NO_EXACT_MATCH'
      );
      return;
    }

    if (
      !verifyResolvedMatchesTrack(track, {
        title: resolved.title,
        artist: resolved.artist,
        source: resolved.source,
      })
    ) {
      this.recordEvent(
        'mismatch-drop',
        `resolved "${resolved.title || ''}" did not match "${track.title}"`,
        key,
        { code: 'TRACK_KEY_MISMATCH', reason: 'Rejected mismatched stream candidate' }
      );
      this.handleTransientPlaybackFailure(
        seq,
        track,
        'Resolved stream did not match requested song',
        'TRACK_KEY_MISMATCH'
      );
      return;
    }

    this.sourceLabel = resolved.source;
    const isLocalSource =
      resolved.quality === 'local' ||
      resolved.streamUrl.startsWith('blob:') ||
      track.id.startsWith('local-');
    const isCachedLocalAudio = resolved.streamUrl.startsWith('data:audio/');
    const markedCached = isTrackCachedOffline(track.id);
    if (isLocalSource) {
      this.sourceOrigin = 'local';
    } else if (isCachedLocalAudio) {
      this.sourceOrigin = 'cached';
      this.attemptedCachedForSeq.add(seq);
    } else {
      this.sourceOrigin = 'streaming';
      if (markedCached) {
        const cachedEntry = getOfflineCachedTrack(track.id);
        const failedLocal = this.attemptedCachedForSeq.has(seq);
        const missingLocalAudio = !cachedEntry?.audioDataUri;
        if (failedLocal || missingLocalAudio) {
          this.recordEvent(
            'cache_fallback',
            failedLocal
              ? 'cached audio failed locally — fell back to network stream'
              : 'cached entry missing audio data — fell back to network stream',
            key
          );
          this.attemptedCachedForSeq.delete(seq);
        }
      }
    }
    if (
      typeof resolved.durationSeconds === 'number' &&
      resolved.durationSeconds > 0
    ) {
      this.duration = resolved.durationSeconds;
    }
    this.syncMediaSessionMetadata(track, resolved.artworkUrl);
    this.recordEvent(
      'resolve-ok',
      `source=${resolved.source} quality=${resolved.quality} origin=${this.sourceOrigin}`,
      key
    );

    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.playStream({
          url: resolved.streamUrl,
          trackKey: key,
          title: track.title || 'Kafal FM',
          artist: track.artist || 'Kafal FM',
          album: track.albumTitle || 'Kafal FM',
          artworkUrl: resolved.artworkUrl || track.thumbnailUrl || '',
          startPositionMs: Math.max(0, Math.round(startAtSeconds * 1000)),
        });
        if (seq !== this.requestSeq) return;
        this.status = 'playing';
        this.errorMessage = null;
        mediaSessionService.syncNativeBackgroundKeepAlive(true);
        this.transportCallbacks.onPlayStateExternal?.(true);
        this.emit();
      } catch (err) {
        if (seq !== this.requestSeq) return;
        const msg = err instanceof Error ? err.message : 'Native playStream failed';
        this.handleTransientPlaybackFailure(seq, track, msg);
      }
      return;
    }

    const el = this.ensureWebAudioElement();
    if (!el) {
      this.status = 'error';
      this.errorMessage = 'Audio playback is unavailable in this environment.';
      this.emit();
      return;
    }

    try {
      const useCors =
        !this.corsDisabledForSeq.has(seq) && supportsCorsAudioStream(resolved.streamUrl);
      if (useCors) {
        el.crossOrigin = 'anonymous';
      } else {
        el.removeAttribute('crossorigin');
        el.crossOrigin = null;
      }
      el.preload = 'auto';
      el.src = resolved.streamUrl;
      el.playbackRate = this.playbackRate;
      this.applyEffectiveOutputVolume();
      if (startAtSeconds > 0) {
        try {
          el.currentTime = startAtSeconds;
        } catch {
          // ignore if metadata not yet loaded
        }
      }
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await Promise.race([
          playPromise,
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, 6500);
          }),
        ]);
      }
      if (seq !== this.requestSeq) return;
    } catch (err) {
      if (seq !== this.requestSeq) return;
      const msg = err instanceof Error ? err.message : 'Browser play() rejected';
      // Autoplay block should not trigger retry spam
      if (/NotAllowedError|interact/i.test(msg)) {
        this.status = 'paused';
        this.errorMessage = 'Tap Play to start audio.';
        this.recordEvent('autoplay-blocked', msg, key);
        this.emit();
        return;
      }
      this.handleTransientPlaybackFailure(seq, track, msg);
    }
  }

  public async loadTrack(
    track: Track,
    options?: {
      queue?: Track[];
      startAtSeconds?: number;
    }
  ): Promise<void> {
    if (!track) return;
    const nextKey = getCanonicalTrackKey(track);
    const shouldFade =
      this.status === 'playing' &&
      this.currentTrack !== null &&
      nextKey !== this.currentTrackKey &&
      this.shouldApplyTrackTransitionFade();
    this.lastTransitionAtMs = Date.now();

    if (shouldFade) {
      const totalMs = Math.round(this.trackTransitionFadeSec * 1000);
      const outMs = Math.min(600, Math.round(totalMs * 0.4));
      const inMs = Math.max(250, totalMs - outMs);
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        this.rampFocusMultiplier(0, outMs, 'equal_power', finish);
        this.transitionTimer = globalThis.setTimeout(() => {
          this.transitionTimer = null;
          finish();
        }, outMs + 80);
      });
      this.pendingTransitionFadeInMs = inMs;
    } else {
      this.pendingTransitionFadeInMs = 0;
    }

    const seq = this.beginTrackSelection(track, options?.queue);
    // Preserve pending equal-power fade-in queued by loadTrack above
    if (shouldFade) {
      const totalMs = Math.round(this.trackTransitionFadeSec * 1000);
      const outMs = Math.min(600, Math.round(totalMs * 0.4));
      this.pendingTransitionFadeInMs = Math.max(250, totalMs - outMs);
    }
    this.status = 'loading';
    this.errorMessage = null;
    this.lastEndedSeq = -1;
    resetPlaybackProgress(this.duration, track.id);
    this.bindMediaSessionHandlers();
    this.syncMediaSessionMetadata(track);
    this.syncMediaSessionPosition(options?.startAtSeconds ?? 0, this.duration, true);
    void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    this.emit();

    await this.resolveAndStart(seq, track, options?.startAtSeconds ?? 0, false);
  }

  public async resume(): Promise<void> {
    if (!this.currentTrack) return;
    this.manualPauseSinceDisconnect = false;
    this.disconnectAutoPauseInfo = null;
    this.pausedByTransientFocus = false;
    if (audioDiagnostics.isNativeAvailable()) {
      this.focusState = 'granted';
    }
    this.syncNativeFocusMonitoring(true);

    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.resume();
        this.status = 'playing';
        void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
        this.syncMediaSessionPosition(this.currentTime, this.duration, true);
        this.recordEvent('resume', 'native');
        this.transportCallbacks.onPlayStateExternal?.(true);
        this.emit();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Native resume failed';
        this.recordEvent('resume-error', msg);
      }
      return;
    }

    const resumeSeq = this.requestSeq;
    const el = this.ensureWebAudioElement();
    if (!el || !el.src) {
      await this.loadTrack(this.currentTrack, { startAtSeconds: this.currentTime });
      return;
    }
    try {
      this.applyEffectiveOutputVolume();
      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        await Promise.race([
          playPromise,
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, 4500);
          }),
        ]);
      }
      if (resumeSeq !== this.requestSeq) return;
      this.status = 'playing';
      this.errorMessage = null;
      this.emit();
    } catch (err) {
      if (resumeSeq !== this.requestSeq) return;
      const msg = err instanceof Error ? err.message : 'Resume failed';
      this.recordEvent('resume-error', msg);
    }
  }

  public async pause(options?: {
    source?: 'manual' | 'disconnect' | 'focus' | 'focus_transient' | 'sleep_timer';
  }): Promise<void> {
    const source = options?.source ?? 'manual';
    if (source === 'manual' || source === 'sleep_timer') {
      this.manualPauseSinceDisconnect = true;
      this.disconnectAutoPauseInfo = null;
      this.pausedByTransientFocus = false;
    }
    if (source !== 'focus_transient') {
      this.syncNativeFocusMonitoring(false);
    }

    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.pause();
        this.status = 'paused';
        void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
        this.syncMediaSessionPosition(this.currentTime, this.duration, true);
        this.recordEvent('pause', source === 'manual' ? 'native' : `native (${source})`);
        this.transportCallbacks.onPlayStateExternal?.(false);
        this.emit();
      } catch {
        // ignore
      }
      return;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore paused element errors
      }
    }
    this.status = 'paused';
    try {
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    } catch {
      // ignore media session bridge errors
    }
    this.emit();
  }

  public async togglePlayPause(): Promise<void> {
    if (this.status === 'playing') {
      await this.pause({ source: 'manual' });
    } else if (this.status === 'error' && this.currentTrack) {
      await this.loadTrack(this.currentTrack);
    } else {
      await this.resume();
    }
  }

  public async seekTo(seconds: number): Promise<void> {
    const safe = Math.max(0, Math.min(seconds, Math.max(1, this.duration)));
    this.lastSeekAtMs = Date.now();
    this.lastObservedTrackTime = null;
    this.currentTime = safe;
    updatePlaybackProgress(safe, this.duration, this.currentTrack?.id ?? null);

    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.seekTo({ positionMs: Math.round(safe * 1000) });
      } catch {
        // ignore
      }
      this.syncMediaSessionPosition(safe, this.duration, true);
      this.recordEvent('seek', `native t=${safe.toFixed(1)}s`);
      this.emit();
      return;
    }
    if (this.audioEl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = safe;
    }
    this.syncMediaSessionPosition(safe, this.duration, true);
    this.recordEvent('seek', `t=${safe.toFixed(1)}s`);
    this.emit();
  }

  public async stop(): Promise<void> {
    this.finalizeStallIfActive();
    this.lastObservedTrackTime = null;
    this.requestSeq += 1;
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.stop();
      } catch {
        // ignore
      }
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // ignore detached media element errors
      }
    }
    this.status = 'idle';
    this.sourceOrigin = 'idle';
    this.currentTime = 0;
    this.errorMessage = null;
    this.disconnectAutoPauseInfo = null;
    this.manualPauseSinceDisconnect = false;
    this.pausedByTransientFocus = false;
    this.pendingTransitionFadeInMs = 0;
    this.cancelGainRamp();
    this.focusGainMultiplier = 1;
    this.resetSleepTimerSafely();
    this.syncNativeFocusMonitoring(false);
    void mediaSessionService.setPlaybackState({ playbackState: 'none' });
    mediaSessionService.syncNativeBackgroundKeepAlive(false);
    this.recordEvent('stop', 'stopped');
    this.emit();
  }

  public setVolume(vol: number): void {
    const clamped = clamp01(vol);
    this.volume = clamped;
    if (this.sleepTimerMode !== 'off' && !this.sleepTimerCompleting) {
      this.sleepTimerPreFadeVolume = clamped;
    }
    this.applyEffectiveOutputVolume();
    this.emit();
  }

  public setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.5, Math.min(2, Number.isFinite(rate) ? rate : 1));
    this.playbackRate = clamped;
    if (this.audioEl) {
      try {
        this.audioEl.playbackRate = clamped;
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  public playNext(): void {
    if (this.queue.length === 0) return;
    const idx = findTrackIndexByKey(
      this.queue,
      this.currentTrackKey,
      this.currentTrack?.id
    );
    const nextIdx = idx >= 0 ? (idx + 1) % this.queue.length : 0;
    const nextTrack = this.queue[nextIdx];
    if (nextTrack) {
      void this.loadTrack(nextTrack, { queue: this.queue });
    }
  }

  public playPrevious(): void {
    if (this.currentTime > 4) {
      void this.seekTo(0);
      return;
    }
    if (this.queue.length === 0) return;
    const idx = findTrackIndexByKey(
      this.queue,
      this.currentTrackKey,
      this.currentTrack?.id
    );
    const prevIdx =
      idx >= 0 ? (idx - 1 + this.queue.length) % this.queue.length : 0;
    const prevTrack = this.queue[prevIdx];
    if (prevTrack) {
      void this.loadTrack(prevTrack, { queue: this.queue });
    }
  }

  public async retryCurrent(): Promise<void> {
    if (!this.currentTrack) return;
    await this.loadTrack(this.currentTrack, { queue: this.queue });
  }
}

export const audioEngine = new KafalAudioEngine();
