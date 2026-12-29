import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { Track } from '../data/tracks';
import {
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
  volume: number;
  playbackRate: number;
  smartBufferingEnabled: boolean;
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
  private volume = 1;
  private playbackRate = 1;
  private preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps';
  private smartBufferingEnabled = readSmartBufferingPreference();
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
      volume: this.volume,
      playbackRate: this.playbackRate,
      smartBufferingEnabled: this.smartBufferingEnabled,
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
      scheduleStallRecovery('waiting');
    });

    el.addEventListener('stalled', () => {
      scheduleStallRecovery('stalled');
    });

    el.addEventListener('canplay', () => {
      if (this.waitingBufferTimer) {
        globalThis.clearTimeout(this.waitingBufferTimer);
        this.waitingBufferTimer = null;
      }
    });

    el.addEventListener('playing', () => {
      if (this.waitingBufferTimer) {
        globalThis.clearTimeout(this.waitingBufferTimer);
        this.waitingBufferTimer = null;
      }
      this.status = 'playing';
      this.errorMessage = null;
      this.recordEvent('playing', `t=${el.currentTime.toFixed(1)}s`);
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
      mediaSessionService.syncNativeBackgroundKeepAlive(true);
      this.transportCallbacks.onPlayStateExternal?.(true);
      this.scheduleSmoothPlayPrefetch();
      this.emit();
    });

    el.addEventListener('pause', () => {
      if (this.smoothPlayPrefetchTimer) {
        globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
        this.smoothPlayPrefetchTimer = null;
      }
      if (this.status === 'loading' || this.status === 'error' || this.status === 'ended') {
        return;
      }
      this.status = 'paused';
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
      this.currentTime = cur;
      this.duration = dur;
      updatePlaybackProgress(cur, dur, this.currentTrack?.id ?? null);
      this.syncMediaSessionPosition(cur, dur);
      this.maybePrefetchNextTrack(cur, dur);
    });

    el.addEventListener('ended', () => {
      if (this.smoothPlayPrefetchTimer) {
        globalThis.clearTimeout(this.smoothPlayPrefetchTimer);
        this.smoothPlayPrefetchTimer = null;
      }
      if (this.lastEndedSeq === this.requestSeq) return;
      this.lastEndedSeq = this.requestSeq;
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
        void this.resume();
      },
      pause: () => {
        void this.pause();
      },
      previoustrack: () => {
        if (this.transportCallbacks.onPrevious) {
          this.transportCallbacks.onPrevious();
        } else {
          this.playPrevious();
        }
      },
      nexttrack: () => {
        if (this.transportCallbacks.onNext) {
          this.transportCallbacks.onNext();
        } else {
          this.playNext();
        }
      },
      seekto: (seekTime) => {
        void this.seekTo(seekTime);
      },
      seekbackward: (offset = 10) => {
        void this.seekTo(Math.max(0, this.currentTime - offset));
      },
      seekforward: (offset = 10) => {
        void this.seekTo(Math.min(this.duration, this.currentTime + offset));
      },
    });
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

  private syncMediaSessionPosition(cur: number, dur: number): void {
    const now = Date.now();
    if (now - this.lastPositionSyncAt < 950) return;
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
    // Warm square artwork & dominant ambient palette silently in background
    void resolveTrackArtwork(targetTrack).catch(() => {});
    void prefetchTrackAmbientPalette(targetTrack).catch(() => {});
    void resolveTrackAudioStream(targetTrack, {
      preferredQuality: this.preferredQuality,
      skipCache: false,
    })
      .then((res) => {
        if (res?.streamUrl) {
          this.inMemoryPrefetched.set(targetKey, res);
          this.recordEvent('prefetch-ok', `source=${res.source}`, targetKey);
        }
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
        return prefetched;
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
    if (
      typeof resolved.durationSeconds === 'number' &&
      resolved.durationSeconds > 0
    ) {
      this.duration = resolved.durationSeconds;
    }
    this.syncMediaSessionMetadata(track, resolved.artworkUrl);
    this.recordEvent(
      'resolve-ok',
      `source=${resolved.source} quality=${resolved.quality}`,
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
      el.volume = this.volume;
      el.muted = this.volume <= 0;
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
    const seq = this.beginTrackSelection(track, options?.queue);
    this.status = 'loading';
    this.errorMessage = null;
    this.lastEndedSeq = -1;
    resetPlaybackProgress(this.duration, track.id);
    this.bindMediaSessionHandlers();
    this.syncMediaSessionMetadata(track);
    this.emit();

    await this.resolveAndStart(seq, track, options?.startAtSeconds ?? 0, false);
  }

  public async resume(): Promise<void> {
    if (!this.currentTrack) return;
    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.resume();
        this.status = 'playing';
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
      el.volume = this.volume;
      el.muted = this.volume <= 0;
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

  public async pause(): Promise<void> {
    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.pause();
        this.status = 'paused';
        this.recordEvent('pause', 'native');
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
      await this.pause();
    } else if (this.status === 'error' && this.currentTrack) {
      await this.loadTrack(this.currentTrack);
    } else {
      await this.resume();
    }
  }

  public async seekTo(seconds: number): Promise<void> {
    const safe = Math.max(0, Math.min(seconds, Math.max(1, this.duration)));
    this.currentTime = safe;
    updatePlaybackProgress(safe, this.duration, this.currentTrack?.id ?? null);

    if (hasNativeKafalPlaybackPlugin()) {
      try {
        await KafalPlaybackNative.seekTo({ positionMs: Math.round(safe * 1000) });
      } catch {
        // ignore
      }
      this.recordEvent('seek', `native t=${safe.toFixed(1)}s`);
      this.emit();
      return;
    }
    if (this.audioEl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = safe;
    }
    this.syncMediaSessionPosition(safe, this.duration);
    this.recordEvent('seek', `t=${safe.toFixed(1)}s`);
    this.emit();
  }

  public async stop(): Promise<void> {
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
    this.currentTime = 0;
    this.errorMessage = null;
    mediaSessionService.syncNativeBackgroundKeepAlive(false);
    this.recordEvent('stop', 'stopped');
    this.emit();
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 1));
    this.volume = clamped;
    if (this.audioEl) {
      try {
        this.audioEl.volume = clamped;
        this.audioEl.muted = clamped <= 0;
      } catch {
        // ignore Android WebView restricted volume errors
      }
    }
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
