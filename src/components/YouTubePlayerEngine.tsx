import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  RotateCcw,
  Headphones,
  Loader2,
  Globe,
  WifiOff,
  SkipBack,
  SkipForward,
  RefreshCw,
  Play,
  Pause,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { canSaveTrackOffline } from '../utils/trackLicensing';
import {
  getTrackLanguageGroup,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import {
  resolveDirectAudioStream,
  resolvePlayableYouTubeVideo,
} from '../utils/smartSearch';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import {
  buildProxiedImageUrl,
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import { TrackArtwork } from './TrackArtwork';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import {
  registerPlaybackServiceWorker,
  sendPlaybackHeartbeatToSW,
  subscribeToSWPlaybackEvents,
  syncPlaybackStateToSW,
} from '../utils/serviceWorkerPlaybackBridge';
import { resolveRelativeAssetUrl } from '../utils/capacitorRuntime';
import {
  isNativeCapacitorPlatform,
  mediaSessionService,
} from '../services/mediaSessionService';
import {
  resolveArchiveDirectMp3Url,
  resolvePlayableAudioSource,
} from '../services/audioSourceEngine';
import { updatePlaybackProgress } from '../utils/playbackProgressStore';

export type PlaybackMode = 'direct-audio' | 'clean-embed';

const DIRECT_AUDIO_CACHE_TTL_MS = 20 * 60 * 1000;
const directAudioStreamCache = new Map<
  string,
  { url: string; expiresAt: number }
>();

/**
 * Generates a valid 4-second 8kHz mono 16-bit PCM WAV containing a 20Hz sub-audible sine wave.
 * 20Hz sits below phone/laptop speaker reproduction thresholds (inaudible to listeners) while
 * maintaining non-zero RMS audio energy so mobile & desktop browsers keep the tab's audio
 * session, background timers, and lock-screen MediaSession controls alive during iframe playback.
 */
let cachedSilentKeepAliveUrl: string | null = null;
function getSilentKeepAliveWavUrl(): string {
  if (cachedSilentKeepAliveUrl) return cachedSilentKeepAliveUrl;
  const sampleRate = 8000;
  const durationSec = 4;
  const numSamples = sampleRate * durationSec;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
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

  // Smooth 32Hz sub-audible sine wave above browser silence detectors (-47 dBFS effective at volume 0.08)
  const freqHz = 32;
  const peakAmplitude = 1800;
  for (let i = 0; i < numSamples; i += 1) {
    const sample = Math.round(
      Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * peakAmplitude
    );
    view.setInt16(44 + i * 2, sample, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  cachedSilentKeepAliveUrl = URL.createObjectURL(blob);
  return cachedSilentKeepAliveUrl;
}

/**
 * Builds valid YouTube embed origin & widget_referrer query params.
 * Never passes `file://`, `null`, or opaque origins (which trigger YouTube Error 153).
 */
function getValidEmbedOriginParams(): string {
  if (typeof window === 'undefined') return '';
  try {
    const protocol = window.location.protocol;
    const origin = window.location.origin;
    const href = window.location.href;
    const isValidHttpOrigin =
      (protocol === 'https:' || protocol === 'http:') &&
      Boolean(origin) &&
      origin !== 'null' &&
      !origin.startsWith('file://');

    if (!isValidHttpOrigin) return '';

    const params = new URLSearchParams();
    params.set('origin', origin);
    if (href && (href.startsWith('https://') || href.startsWith('http://'))) {
      params.set('widget_referrer', href);
    }
    return `&${params.toString()}`;
  } catch {
    return '';
  }
}

function isAutoplayBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = String((err as { name?: string }).name || '');
  const message = String((err as { message?: string }).message || '').toLowerCase();
  return (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    message.includes('autoplay') ||
    message.includes('user didn\'t interact') ||
    message.includes('not allowed')
  );
}

interface YouTubePlayerEngineProps {
  currentTrack: Track;
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  seekRequest: { time: number; timestamp: number } | null;
  activeMediaOverride: {
    title: string;
    youtubeId?: string;
    searchQuery: string;
  } | null;
  onClearMediaOverride: () => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onTrackEnded: () => void;
  onSkipNext?: () => void;
  playbackMode: PlaybackMode;
  onPlaybackModeChange: (mode: PlaybackMode) => void;
  onResolvedPlayableVideoId?: (trackId: string, newVideoId: string) => void;
  isOffline?: boolean;
  cachedTrackEntry?: OfflineCachedTrackEntry | null;
  isCurrentTrackCached?: boolean;
  onToggleCacheCurrentTrack?: () => void;
  autoCacheEnabled?: boolean;
  onToggleAutoCache?: () => void;
  analyserNode?: AnalyserNode | null;
  crossfadeGain?: number;
  onPlayerError?: (context: string, detail?: unknown) => void;
  onPlayPauseToggle?: () => void;
  onSetPlaying?: (playing: boolean) => void;
  onSeek?: (newTimeSeconds: number) => void;
  onPreviousTrack?: () => void;
  backgroundPlayEnabled?: boolean;
  /** When true, hides the standalone Audio Mode card so the parent hero card renders unified track info once */
  embeddedAudioMode?: boolean;
  /** When true, the Now Playing sheet is expanded; when false, keeps the single iframe viewport-anchored */
  isSheetOpen?: boolean;
  /** Viewport rect of the 16:9 Video slot inside Now Playing (lets the single iframe live outside transformed sheet wrappers) */
  videoSlotRect?: {
    top: number;
    left: number;
    width: number;
    height: number;
    clipTop?: number;
  } | null;
}

export const YouTubePlayerEngine: React.FC<YouTubePlayerEngineProps> = ({
  currentTrack,
  isPlaying,
  volume,
  isMuted,
  playbackRate,
  seekRequest,
  activeMediaOverride,
  onClearMediaOverride,
  onTimeUpdate,
  onTrackEnded,
  onSkipNext,
  playbackMode,
  onPlaybackModeChange,
  onResolvedPlayableVideoId,
  isOffline = false,
  cachedTrackEntry = null,
  isCurrentTrackCached = false,
  onToggleCacheCurrentTrack,
  crossfadeGain = 1,
  onPlayerError,
  onPlayPauseToggle,
  onSetPlaying,
  onSeek,
  onPreviousTrack,
  backgroundPlayEnabled = true,
  embeddedAudioMode = false,
  isSheetOpen = true,
  videoSlotRect,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [showVideoOverlay, setShowVideoOverlay] = useState(false);

  const [streamError, setStreamError] = useState(false);
  const [iframeReady, setIframeReady] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [backgroundInterrupted, setBackgroundInterrupted] = useState(false);

  // Automatic Video Recovery & Stalled-Load Watchdog State
  const [recoveredVideoId, setRecoveredVideoId] = useState<string | null>(null);
  const [recoveringEmbed, setRecoveringEmbed] = useState(false);
  const [resolvedDirectAudioUrl, setResolvedDirectAudioUrl] = useState<
    string | null
  >(null);
  const [resolvedArchiveMp3Url, setResolvedArchiveMp3Url] = useState<
    string | null
  >(null);
  const [directAudioFailed, setDirectAudioFailed] = useState(false);
  const [usingPreviewFallback, setUsingPreviewFallback] = useState(false);
  const [cleanRetryNonce, setCleanRetryNonce] = useState(0);
  const [hasTriedCleanParamRetry, setHasTriedCleanParamRetry] = useState(false);
  const [fallbackStatusNotice, setFallbackStatusNotice] = useState<string | null>(
    null
  );
  const [allSourcesFailed, setAllSourcesFailed] = useState(false);
  const [autoAdvanceOnFail, setAutoAdvanceOnFail] = useState(false);

  // Lifecycle & anti-overlap guards
  const trackTransitionIdRef = useRef<number>(0);
  const failedVideoIdsRef = useRef<string[]>([]);
  const candidateVideoIdsRef = useRef<string[]>([]);
  const noticeTimeoutRef = useRef<number | null>(null);
  const autoplayVerifyTimerRef = useRef<number | null>(null);
  const autoplayVerifyCountRef = useRef<number>(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const foregroundRecoveryTimerRef = useRef<number | null>(null);
  const lastAudioProgressRef = useRef<number>(0);
  const wasPlayingBeforeHideRef = useRef<boolean>(false);
  const autoReinitAttemptCountRef = useRef<number>(0);
  const reinitStartSecondsRef = useRef<number>(0);

  // Single persistent YouTube iframe & native <audio> tracking refs
  const mountedIframeInitialVideoIdRef = useRef<string>('');
  const loadedIframeVideoIdRef = useRef<string>('');
  const activeVideoIdRef = useRef<string>('');
  const loadedNativeStreamRef = useRef<string>('');
  const hasEndedForSessionRef = useRef<boolean>(false);
  const trackLoadedAtRef = useRef<number>(Date.now());
  const isTearingDownRef = useRef<boolean>(false);

  // Engine mode refs (avoid stale closures in MediaSession / gesture / keep-alive handlers)
  const useNativeAudioElementRef = useRef<boolean>(false);
  const useYouTubeIframeRef = useRef<boolean>(false);
  const isDirectAudioStreamActiveRef = useRef<boolean>(false);
  const effectiveAudioStreamRef = useRef<string | null>(null);
  const allSourcesFailedRef = useRef<boolean>(false);
  allSourcesFailedRef.current = allSourcesFailed;

  // Latest playback refs (prevent stale closures in message/visibility/MediaSession handlers)
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const backgroundPlayRef = useRef<boolean>(backgroundPlayEnabled);
  backgroundPlayRef.current = backgroundPlayEnabled;
  const playbackRateRef = useRef<number>(playbackRate);
  playbackRateRef.current = playbackRate;
  const volumeRef = useRef<number>(volume);
  volumeRef.current = volume;
  const crossfadeGainRef = useRef<number>(crossfadeGain);
  crossfadeGainRef.current = crossfadeGain;
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const ytPlayerStateRef = useRef<number>(-1);
  const lastHiddenAtRef = useRef<number>(0);
  const lastUserPlayIntentAtRef = useRef<number>(0);
  const lastYtClockSyncAtRef = useRef<number>(0);
  const lastKeepAliveTimeUpdateAtRef = useRef<number>(0);
  const lastBgPlayNudgeAtRef = useRef<number>(0);
  const lastBgHeartbeatAtRef = useRef<number>(0);
  const keepAliveBlessedRef = useRef<boolean>(false);
  const explicitUserPauseRef = useRef<boolean>(false);
  const hasStartedPlaybackRef = useRef<boolean>(false);
  const isNativeApp = isNativeCapacitorPlatform();
  const backgroundRecoveryCountRef = useRef<number>(0);
  const backgroundResumeTimersRef = useRef<number[]>([]);
  const bgAudioCtxRef = useRef<{
    ctx: AudioContext;
    osc: OscillatorNode;
    gain: GainNode;
  } | null>(null);

  const clearBackgroundResumeTimers = useCallback(() => {
    if (backgroundResumeTimersRef.current.length > 0) {
      backgroundResumeTimersRef.current.forEach((id) => window.clearTimeout(id));
      backgroundResumeTimersRef.current = [];
    }
  }, []);

  const suspendBackgroundAudioCtx = useCallback(() => {
    const bundle = bgAudioCtxRef.current;
    if (bundle) {
      try {
        bundle.gain.gain.value = 0.0001;
      } catch {
        // ignore
      }
      if (bundle.ctx.state === 'running') {
        bundle.ctx.suspend().catch(() => {});
      }
    }
  }, []);

  const ensureBackgroundAudioSessionActive = useCallback(
    (options?: { silentPrimeOnly?: boolean }) => {
      if (typeof window === 'undefined') return;
      // On Capacitor Android/iOS, native @capgo/capacitor-media-session foreground service
      // + MainActivity WakeLock/BackgroundCapacitorWebView keep playback alive cleanly.
      // Avoid playing a competing 32Hz <audio> track on native so Android AudioFocus and
      // lock-screen MediaSessionCompat controls are never hijacked.
      if (isNativeCapacitorPlatform()) return;
      const silentPrimeOnly = Boolean(options?.silentPrimeOnly);
      const anchor = keepAliveAudioRef.current;

      if (anchor) {
        if (silentPrimeOnly) {
          if (!keepAliveBlessedRef.current && anchor.paused) {
            anchor.volume = 0.001;
            anchor.muted = false;
            anchor
              .play()
              .then(() => {
                keepAliveBlessedRef.current = true;
                window.setTimeout(() => {
                  const shouldStayActive =
                    isPlayingRef.current &&
                    backgroundPlayRef.current &&
                    useYouTubeIframeRef.current &&
                    !useNativeAudioElementRef.current &&
                    !allSourcesFailedRef.current;
                  if (!shouldStayActive) {
                    if (!anchor.paused) anchor.pause();
                  } else {
                    anchor.volume = 0.08;
                  }
                }, 140);
              })
              .catch(() => {
                // Will bless on next interaction
              });
          }
        } else {
          anchor.volume = 0.08;
          anchor.muted = false;
          if (anchor.paused) {
            anchor
              .play()
              .then(() => {
                keepAliveBlessedRef.current = true;
              })
              .catch(() => {
                // Will unlock on the next user interaction
              });
          }
        }
      }

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        if (!bgAudioCtxRef.current) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 32;
          gain.gain.value = silentPrimeOnly ? 0.0001 : 0.004;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          bgAudioCtxRef.current = { ctx, osc, gain };
        } else {
          bgAudioCtxRef.current.gain.gain.value = silentPrimeOnly ? 0.0001 : 0.004;
        }

        if (bgAudioCtxRef.current.ctx.state === 'suspended') {
          bgAudioCtxRef.current.ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore environments where Web Audio API is unavailable
      }
    },
    []
  );

  useEffect(() => {
    lastUserPlayIntentAtRef.current = Date.now();
    if (isPlaying) {
      explicitUserPauseRef.current = false;
      setAutoplayBlocked(false);
      setBackgroundInterrupted(false);
    } else {
      explicitUserPauseRef.current = true;
      wasPlayingBeforeHideRef.current = false;
      clearBackgroundResumeTimers();
      if (foregroundRecoveryTimerRef.current) {
        window.clearTimeout(foregroundRecoveryTimerRef.current);
        foregroundRecoveryTimerRef.current = null;
      }
    }
  }, [isPlaying, currentTrack.id, clearBackgroundResumeTimers]);

  // Single synchronized clock across Video & Audio modes
  const embedTimeRef = useRef<number>(0);
  const embedDurationRef = useRef<number>(currentTrack.durationSeconds || 240);
  const pendingAudioSeekRef = useRef<number | null>(null);
  const pendingEmbedSeekRef = useRef<number | null>(null);
  const lastSeekTimestampRef = useRef<number>(0);
  const prevPlaybackModeRef = useRef<PlaybackMode>(playbackMode);
  const lastPositionStateSyncRef = useRef<number>(0);

  const showStatusNotice = useCallback((msg: string) => {
    setFallbackStatusNotice(msg);
    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setFallbackStatusNotice(null);
    }, 3600);
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (autoplayVerifyTimerRef.current) {
      window.clearTimeout(autoplayVerifyTimerRef.current);
      autoplayVerifyTimerRef.current = null;
    }
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (foregroundRecoveryTimerRef.current) {
      window.clearTimeout(foregroundRecoveryTimerRef.current);
      foregroundRecoveryTimerRef.current = null;
    }
    clearBackgroundResumeTimers();
  }, [clearBackgroundResumeTimers]);

  const resolvedAudioSource = useMemo(
    () => resolvePlayableAudioSource(currentTrack),
    [currentTrack]
  );

  const hasOpenAudio = Boolean(
    resolvedAudioSource.engine === 'html5-audio' &&
      (resolvedAudioSource.streamUrl || resolvedArchiveMp3Url)
  );

  const openAudioStreamUrl =
    resolvedAudioSource.streamUrl || resolvedArchiveMp3Url || null;

  const hasItunesPreview = Boolean(
    currentTrack.previewUrl && currentTrack.previewUrl.startsWith('http')
  );

  const rawVideoId =
    extractCleanYouTubeId(activeMediaOverride?.youtubeId) ||
    extractCleanYouTubeId(currentTrack.youtubeId) ||
    '';

  const effectiveVideoId = recoveredVideoId || rawVideoId;
  activeVideoIdRef.current = effectiveVideoId;

  const isPlayingCachedOfflineWav = Boolean(
    isOffline && cachedTrackEntry?.audioDataUri
  );

  // Persistent HTML5 <audio> element handles offline cache, CC0/Audius/Archive direct MP3s,
  // resolved direct audio-only streams, and preview fallbacks. Falls back cleanly to the single
  // persistent YouTube iframe whenever Video Mode is selected or no direct audio URL is available.
  const isDirectAudioStreamActive = Boolean(
    playbackMode === 'direct-audio' &&
      !hasOpenAudio &&
      !resolvedAudioSource.needsLazyArchiveResolve &&
      !isPlayingCachedOfflineWav &&
      !isOffline &&
      !directAudioFailed &&
      resolvedDirectAudioUrl
  );
  isDirectAudioStreamActiveRef.current = isDirectAudioStreamActive;

  const effectiveAudioStream = isPlayingCachedOfflineWav
    ? cachedTrackEntry!.audioDataUri
    : hasOpenAudio
      ? openAudioStreamUrl
      : isDirectAudioStreamActive
        ? resolvedDirectAudioUrl!
        : usingPreviewFallback && hasItunesPreview
          ? currentTrack.previewUrl!
          : null;

  const useNativeAudioElement = Boolean(effectiveAudioStream && !streamError);
  useNativeAudioElementRef.current = useNativeAudioElement;
  effectiveAudioStreamRef.current = effectiveAudioStream;

  const useYouTubeIframe = Boolean(
    !useNativeAudioElement &&
      !resolvedAudioSource.needsLazyArchiveResolve &&
      !isOffline &&
      !allSourcesFailed &&
      effectiveVideoId
  );
  useYouTubeIframeRef.current = useYouTubeIframe;

  const fallbackFromDirectAudio = useCallback(() => {
    if (activeVideoIdRef.current) {
      directAudioStreamCache.delete(activeVideoIdRef.current);
    }
    const resumeAt = Math.max(0, Math.floor(embedTimeRef.current || 0));
    reinitStartSecondsRef.current = resumeAt;
    pendingEmbedSeekRef.current = resumeAt;
    setDirectAudioFailed(true);
    setResolvedDirectAudioUrl(null);
    setStreamError(false);
  }, []);

  const isAudioVisualMode =
    playbackMode === 'direct-audio' ||
    hasOpenAudio ||
    usingPreviewFallback ||
    isOffline;

  const sendYtCommand = useCallback(
    (func: string, args: unknown[] = []) => {
      try {
        const win = iframeRef.current?.contentWindow;
        if (!win) return;
        win.postMessage(
          JSON.stringify({
            event: 'command',
            func,
            args,
            id: 'kafal-yt-player',
            channel: 'widget',
          }),
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage restrictions
      }
    },
    []
  );

  /**
   * Immediately pauses and stops any currently playing audio or YouTube stream
   * before loading a new track, switching media engines, or unmounting.
   * Preserves the keep-alive audio session across background track-to-track changes
   * so browsers never drop Audio Focus or lock-screen MediaSession between songs.
   */
  const stopAllActiveMedia = useCallback(
    (options?: {
      unloadIframe?: boolean;
      preserveBackgroundSession?: boolean;
      skipYtStop?: boolean;
    }) => {
      isTearingDownRef.current = true;
      clearPendingTimers();

      // 1. Immediately pause & unload native <audio> element unless preserving continuous native session
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.currentTime = 0;
          if (!options?.preserveBackgroundSession && audio.getAttribute('src')) {
            loadedNativeStreamRef.current = '';
            audio.removeAttribute('src');
            audio.load();
          }
        } catch {
          // ignore
        }
      }

      // 2. Only pause keep-alive anchor & suspend Web Audio session when playback truly stops
      // (or switches out of background mode), never during a background track advance!
      if (!options?.preserveBackgroundSession) {
        const anchor = keepAliveAudioRef.current;
        if (anchor && !anchor.paused) {
          try {
            anchor.pause();
          } catch {
            // ignore
          }
        }
        suspendBackgroundAudioCtx();
      }

      // 3. Immediately pause & stop active YouTube iframe player unless loadVideoById will swap in-place
      const iframe = iframeRef.current;
      if (!options?.skipYtStop && iframe?.contentWindow) {
        try {
          sendYtCommand('pauseVideo');
          sendYtCommand('stopVideo');
        } catch {
          // ignore
        }
      }
      if (options?.unloadIframe && iframe) {
        try {
          iframe.src = 'about:blank';
        } catch {
          // ignore
        }
        mountedIframeInitialVideoIdRef.current = '';
        loadedIframeVideoIdRef.current = '';
      }

      ytPlayerStateRef.current = -1;
    },
    [clearPendingTimers, sendYtCommand, suspendBackgroundAudioCtx]
  );

  // Full cleanup on unmount (e.g. player dismissed) — guarantees zero lingering audio
  useEffect(() => {
    return () => {
      trackTransitionIdRef.current += 1;
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
      mediaSessionService.syncNativeBackgroundKeepAlive(false);
      void mediaSessionService.setPlaybackState({ playbackState: 'none' });
      stopAllActiveMedia({ unloadIframe: true });
      if (bgAudioCtxRef.current) {
        try {
          bgAudioCtxRef.current.osc.stop();
          bgAudioCtxRef.current.ctx.close().catch(() => {});
        } catch {
          // ignore
        }
        bgAudioCtxRef.current = null;
      }
    };
  }, [stopAllActiveMedia]);

  // Whenever switching away from YouTube iframe to native <audio> (or offline/error),
  // immediately stop & unload any previous YouTube stream; and when switching to YouTube,
  // immediately pause & unload any previous native <audio>.
  useEffect(() => {
    if (!useYouTubeIframe) {
      const iframe = iframeRef.current;
      if (iframe?.contentWindow) {
        sendYtCommand('pauseVideo');
        sendYtCommand('stopVideo');
      }
      if (iframe) {
        try {
          iframe.src = 'about:blank';
        } catch {
          // ignore
        }
      }
      mountedIframeInitialVideoIdRef.current = '';
      loadedIframeVideoIdRef.current = '';
      setIframeReady(false);
    } else {
      const audio = audioRef.current;
      if (audio) {
        try {
          loadedNativeStreamRef.current = '';
          audio.pause();
          audio.currentTime = 0;
          if (audio.getAttribute('src')) {
            audio.removeAttribute('src');
            audio.load();
          }
        } catch {
          // ignore
        }
      }
    }
  }, [useYouTubeIframe, sendYtCommand]);

  // Sync MediaSession position state smoothly (throttled to ~1s) across native Capacitor & Web
  const syncMediaSessionPosition = useCallback(
    (pos: number, dur: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastPositionStateSyncRef.current < 1000) return;
      if (!Number.isFinite(dur) || dur <= 0) return;
      lastPositionStateSyncRef.current = now;
      void mediaSessionService.setPositionState({
        duration: Math.max(1, dur),
        playbackRate: Math.max(0.25, playbackRateRef.current || 1),
        position: Math.max(0, Math.min(pos, dur)),
      });
    },
    []
  );

  // Latest callbacks ref so async timers & listeners never capture stale closures
  const latestHandlersRef = useRef({
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onTrackEnded,
    onSeek,
    onTimeUpdate,
  });
  latestHandlersRef.current = {
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onTrackEnded,
    onSeek,
    onTimeUpdate,
  };

  /**
   * Single-fire safe track-ended dispatcher:
   * Prevents teardown events or duplicate ticks from double-advancing the queue.
   */
  const fireTrackEndedOnce = useCallback(() => {
    if (isTearingDownRef.current) return;
    if (hasEndedForSessionRef.current) return;
    // Never fire ended within 1.5s of loading a fresh track (guards against stale teardown state=0)
    if (Date.now() - trackLoadedAtRef.current < 1500) return;
    hasEndedForSessionRef.current = true;
    embedTimeRef.current = 0;
    latestHandlersRef.current.onTrackEnded();
  }, []);

  /**
   * Schedule an autoplay verification check after requesting YouTube playback.
   * If the browser/webview blocks unmuted autoplay and the iframe remains unstarted/cued/paused,
   * sync React `isPlaying` to `false` and show a single-tap Play affordance instead of a fake "playing" UI.
   */
  const scheduleAutoplayVerification = useCallback(
    (transitionId: number, resetCount = true) => {
      if (autoplayVerifyTimerRef.current) {
        window.clearTimeout(autoplayVerifyTimerRef.current);
      }
      if (resetCount) {
        autoplayVerifyCountRef.current = 0;
      }
      autoplayVerifyTimerRef.current = window.setTimeout(() => {
        autoplayVerifyTimerRef.current = null;
        if (transitionId !== trackTransitionIdRef.current) return;
        if (!isPlayingRef.current) return;
        const st = ytPlayerStateRef.current;
        // 1 = PLAYING, 3 = BUFFERING -> playback is actively running/loading
        if (st === 1 || st === 3) {
          autoplayVerifyCountRef.current = 0;
          setAutoplayBlocked(false);
          return;
        }
        // While backgrounded with Background Play enabled, browsers throttle initial buffer
        // transitions (especially during background auto-advance). Keep keep-alive active
        // and retry playVideo up to 6 times instead of forcing React state to paused.
        if (
          (document.hidden || !document.hasFocus()) &&
          backgroundPlayRef.current &&
          !explicitUserPauseRef.current
        ) {
          ensureBackgroundAudioSessionActive();
          sendYtCommand('playVideo');
          if (autoplayVerifyCountRef.current < 6) {
            autoplayVerifyCountRef.current += 1;
            scheduleAutoplayVerification(transitionId, false);
          }
          return;
        }
        // Still -1 (unstarted), 5 (cued), or 2 (paused) while foregrounded -> browser blocked unmuted autoplay
        setAutoplayBlocked(true);
        latestHandlersRef.current.onSetPlaying?.(false);
      }, 2200);
    },
    [sendYtCommand, ensureBackgroundAudioSessionActive]
  );

  // Track Change Lifecycle:
  // Immediately stop/pause previous media, reset clock to 0:00, invalidate stale async lookups,
  // and validate/resolve playable YouTube video for the new track.
  useEffect(() => {
    const transitionId = ++trackTransitionIdRef.current;
    let cancelled = false;

    const stayingInYouTube = Boolean(
      !hasOpenAudio &&
        !isPlayingCachedOfflineWav &&
        !isOffline &&
        rawVideoId
    );
    const keepSessionAlive = Boolean(
      isPlayingRef.current && backgroundPlayRef.current && stayingInYouTube
    );

    // Pause previous audio/video cleanly while keeping background audio session alive across transitions
    stopAllActiveMedia({
      unloadIframe: false,
      preserveBackgroundSession: keepSessionAlive,
      skipYtStop: Boolean(keepSessionAlive && loadedIframeVideoIdRef.current),
    });

    hasEndedForSessionRef.current = false;
    trackLoadedAtRef.current = Date.now();
    embedTimeRef.current = 0;
    embedDurationRef.current = currentTrack.durationSeconds || 240;
    pendingAudioSeekRef.current = null;
    pendingEmbedSeekRef.current = null;
    lastAudioProgressRef.current = 0;
    wasPlayingBeforeHideRef.current = false;
    autoReinitAttemptCountRef.current = 0;
    reinitStartSecondsRef.current = 0;
    ytPlayerStateRef.current = -1;

    setRecoveredVideoId(null);
    setResolvedDirectAudioUrl(null);
    setResolvedArchiveMp3Url(null);
    setDirectAudioFailed(false);
    setUsingPreviewFallback(false);
    setStreamError(false);
    setAutoplayBlocked(false);
    setBackgroundInterrupted(false);
    setHasTriedCleanParamRetry(false);
    setAllSourcesFailed(false);
    setFallbackStatusNotice(null);
    failedVideoIdsRef.current = [];
    candidateVideoIdsRef.current = [];

    // Immediately report 0:00 elapsed time to the isolated progress store
    updatePlaybackProgress(0, currentTrack.durationSeconds || 240);
    latestHandlersRef.current.onTimeUpdate(0, currentTrack.durationSeconds || 240);

    // Release teardown lock on next microtask so new track events are accepted cleanly
    Promise.resolve().then(() => {
      if (transitionId === trackTransitionIdRef.current) {
        isTearingDownRef.current = false;
      }
    });

    // Lazily resolve archive://{identifier} direct MP3 streams into native HTML5 <audio>
    if (
      resolvedAudioSource.needsLazyArchiveResolve &&
      resolvedAudioSource.archiveIdentifier &&
      !isOffline
    ) {
      setRecoveringEmbed(true);
      resolveArchiveDirectMp3Url(resolvedAudioSource.archiveIdentifier)
        .then((mp3Url) => {
          if (cancelled || transitionId !== trackTransitionIdRef.current) return;
          if (mp3Url) {
            setResolvedArchiveMp3Url(mp3Url);
          } else {
            setAllSourcesFailed(true);
            latestHandlersRef.current.onSetPlaying?.(false);
            showStatusNotice('Archive MP3 unavailable right now');
          }
        })
        .finally(() => {
          if (!cancelled && transitionId === trackTransitionIdRef.current) {
            setRecoveringEmbed(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    if (hasOpenAudio || resolvedAudioSource.engine === 'html5-audio' || isOffline) {
      setRecoveringEmbed(false);
      return;
    }

    setRecoveringEmbed(!rawVideoId);

    const isOtherLang = getTrackLanguageGroup(currentTrack) === 'other';
    resolvePlayableYouTubeVideo({
      videoId: rawVideoId,
      title: activeMediaOverride?.title || currentTrack.title,
      artist: currentTrack.artist,
      searchQuery:
        currentTrack.youtubeSearchQuery ||
        (isOtherLang
          ? `${currentTrack.artist} ${currentTrack.title} official audio`
          : `${currentTrack.artist} ${currentTrack.title} Garhwali Kumaoni song`),
    })
      .then((res) => {
        if (cancelled || transitionId !== trackTransitionIdRef.current) return;
        if (res.candidates && res.candidates.length > 0) {
          candidateVideoIdsRef.current = res.candidates
            .map((c) => c.videoId)
            .filter(Boolean);
        }
        if (res.playableVideoId && res.playableVideoId !== rawVideoId) {
          setRecoveredVideoId(res.playableVideoId);
          showStatusNotice('Switched to backup stream');
          if (!activeMediaOverride && onResolvedPlayableVideoId) {
            onResolvedPlayableVideoId(currentTrack.id, res.playableVideoId);
          }
        } else if (!res.playableVideoId && !rawVideoId) {
          if (hasItunesPreview) {
            setUsingPreviewFallback(true);
            onPlaybackModeChange('direct-audio');
            showStatusNotice('Playing backup audio stream');
          } else {
            setAllSourcesFailed(true);
          }
        }
      })
      .finally(() => {
        if (!cancelled && transitionId === trackTransitionIdRef.current) {
          setRecoveringEmbed(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack.id,
    rawVideoId,
    hasOpenAudio,
    hasItunesPreview,
    isPlayingCachedOfflineWav,
    isOffline,
    activeMediaOverride,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.durationSeconds,
    currentTrack.youtubeSearchQuery,
    onResolvedPlayableVideoId,
    onPlaybackModeChange,
    showStatusNotice,
    stopAllActiveMedia,
  ]);

  // Unified fallback handler when a video mirror or audio stream fails (including Error 153 / 150 / 101)
  const handleNextOrFallbackSource = useCallback(
    (failedId?: string, errorReason?: string) => {
      if (recoveringEmbed || hasOpenAudio || isOffline) return;

      const transitionId = trackTransitionIdRef.current;
      const targetFailedId = failedId || effectiveVideoId;

      if (onPlayerError && errorReason) {
        onPlayerError(errorReason, targetFailedId);
      }

      // Immediately silence the failed stream before switching/retrying
      sendYtCommand('pauseVideo');
      sendYtCommand('stopVideo');

      if (
        !hasTriedCleanParamRetry &&
        targetFailedId &&
        !errorReason?.includes('150') &&
        !errorReason?.includes('153') &&
        !errorReason?.includes('100') &&
        !errorReason?.includes('101')
      ) {
        setHasTriedCleanParamRetry(true);
        setIframeReady(false);
        mountedIframeInitialVideoIdRef.current = '';
        loadedIframeVideoIdRef.current = '';
        setCleanRetryNonce((n) => n + 1);
        showStatusNotice('Retrying stream...');
        return;
      }

      if (
        targetFailedId &&
        !failedVideoIdsRef.current.includes(targetFailedId)
      ) {
        failedVideoIdsRef.current.push(targetFailedId);
      }

      const nextCachedCandidate = candidateVideoIdsRef.current.find(
        (cid) => cid && !failedVideoIdsRef.current.includes(cid)
      );
      if (nextCachedCandidate) {
        setAllSourcesFailed(false);
        setUsingPreviewFallback(false);
        setRecoveredVideoId(nextCachedCandidate);
        showStatusNotice('Switched to backup stream');
        if (!activeMediaOverride && onResolvedPlayableVideoId) {
          onResolvedPlayableVideoId(currentTrack.id, nextCachedCandidate);
        }
        return;
      }

      setRecoveringEmbed(true);
      resolvePlayableYouTubeVideo({
        videoId: targetFailedId,
        title: activeMediaOverride?.title || currentTrack.title,
        artist: currentTrack.artist,
        searchQuery:
          currentTrack.youtubeSearchQuery ||
          `${currentTrack.artist} ${currentTrack.title} official audio`,
        excludeIds: failedVideoIdsRef.current,
        forceSearch: true,
      })
        .then((res) => {
          // Guard against stale async fallback resolving after user skipped to another track!
          if (transitionId !== trackTransitionIdRef.current) return;

          if (res.candidates && res.candidates.length > 0) {
            candidateVideoIdsRef.current = res.candidates
              .map((c) => c.videoId)
              .filter((cid) => !failedVideoIdsRef.current.includes(cid));
          }
          const nextPlayable =
            res.playableVideoId &&
            !failedVideoIdsRef.current.includes(res.playableVideoId)
              ? res.playableVideoId
              : candidateVideoIdsRef.current[0] || null;

          if (nextPlayable && nextPlayable !== targetFailedId) {
            setAllSourcesFailed(false);
            setUsingPreviewFallback(false);
            setRecoveredVideoId(nextPlayable);
            showStatusNotice('Switched to backup stream');
            if (!activeMediaOverride && onResolvedPlayableVideoId) {
              onResolvedPlayableVideoId(currentTrack.id, nextPlayable);
            }
          } else if (hasItunesPreview && !usingPreviewFallback) {
            setAllSourcesFailed(false);
            setUsingPreviewFallback(true);
            showStatusNotice('Switched to backup audio stream');
          } else {
            setAllSourcesFailed(true);
            latestHandlersRef.current.onSetPlaying?.(false);
            showStatusNotice('Stream unavailable right now');
            if (autoAdvanceOnFail && latestHandlersRef.current.onSkipNext) {
              autoAdvanceTimerRef.current = window.setTimeout(() => {
                if (transitionId === trackTransitionIdRef.current) {
                  latestHandlersRef.current.onSkipNext?.();
                }
              }, 1200);
            }
          }
        })
        .finally(() => {
          if (transitionId === trackTransitionIdRef.current) {
            setRecoveringEmbed(false);
          }
        });
    },
    [
      recoveringEmbed,
      hasOpenAudio,
      hasItunesPreview,
      usingPreviewFallback,
      isOffline,
      effectiveVideoId,
      hasTriedCleanParamRetry,
      activeMediaOverride,
      currentTrack.id,
      currentTrack.title,
      currentTrack.artist,
      currentTrack.youtubeSearchQuery,
      autoAdvanceOnFail,
      onPlayerError,
      onResolvedPlayableVideoId,
      showStatusNotice,
      sendYtCommand,
    ]
  );

  const handleManualRetryStream = useCallback(() => {
    stopAllActiveMedia({ unloadIframe: true });
    if (activeVideoIdRef.current) {
      directAudioStreamCache.delete(activeVideoIdRef.current);
    }
    reinitStartSecondsRef.current = 0;
    autoReinitAttemptCountRef.current = 0;
    setAllSourcesFailed(false);
    setStreamError(false);
    setDirectAudioFailed(false);
    setResolvedDirectAudioUrl(null);
    setUsingPreviewFallback(false);
    setAutoplayBlocked(false);
    setBackgroundInterrupted(false);
    setIframeReady(false);
    setHasTriedCleanParamRetry(false);
    failedVideoIdsRef.current = [];
    setRecoveredVideoId(null);
    setCleanRetryNonce((n) => n + 1);
    showStatusNotice('Retrying stream...');
  }, [showStatusNotice, stopAllActiveMedia]);

  // Resolve a direct HTML5 <audio> stream in Audio Mode so Android's mediaPlayback
  // foreground service keeps audio playing cleanly when minimized or screen-locked.
  useEffect(() => {
    if (
      playbackMode !== 'direct-audio' ||
      hasOpenAudio ||
      isPlayingCachedOfflineWav ||
      isOffline ||
      directAudioFailed ||
      !effectiveVideoId
    ) {
      setResolvedDirectAudioUrl(null);
      return;
    }

    const cached = directAudioStreamCache.get(effectiveVideoId);
    if (cached && cached.expiresAt > Date.now()) {
      if (embedTimeRef.current > 1) {
        pendingAudioSeekRef.current = embedTimeRef.current;
      }
      setResolvedDirectAudioUrl(cached.url);
      return;
    }

    let cancelled = false;
    const transitionId = trackTransitionIdRef.current;

    resolveDirectAudioStream(effectiveVideoId)
      .then((streamUrl) => {
        if (cancelled || transitionId !== trackTransitionIdRef.current) return;
        if (!streamUrl) return;
        directAudioStreamCache.set(effectiveVideoId, {
          url: streamUrl,
          expiresAt: Date.now() + DIRECT_AUDIO_CACHE_TTL_MS,
        });
        if (embedTimeRef.current > 1) {
          pendingAudioSeekRef.current = embedTimeRef.current;
        }
        setResolvedDirectAudioUrl(streamUrl);
      })
      .catch(() => {
        // Keep persistent YouTube iframe active if direct audio lookup is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [
    playbackMode,
    hasOpenAudio,
    isPlayingCachedOfflineWav,
    isOffline,
    directAudioFailed,
    effectiveVideoId,
    cleanRetryNonce,
  ]);

  /**
   * Re-initializes the active audio/YouTube stream in-place at the exact current timestamp
   * without requiring a page refresh. Used both for self-healing after background suspension
   * and when the user taps "Reconnect" on the recovery banner.
   */
  const reinitializeStreamAtCurrentTime = useCallback(
    (silentAuto = false) => {
      const resumeAt = Math.max(0, Math.floor(embedTimeRef.current || 0));
      clearPendingTimers();
      explicitUserPauseRef.current = false;
      lastUserPlayIntentAtRef.current = Date.now();
      setBackgroundInterrupted(false);
      setAutoplayBlocked(false);
      setAllSourcesFailed(false);
      setStreamError(false);

      if (useNativeAudioElement && audioRef.current) {
        const audio = audioRef.current;
        pendingAudioSeekRef.current = resumeAt;
        try {
          audio.pause();
          audio.load();
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                latestHandlersRef.current.onSetPlaying?.(true);
                if (!silentAuto) showStatusNotice('Stream reconnected');
              })
              .catch(() => {
                setBackgroundInterrupted(true);
                latestHandlersRef.current.onSetPlaying?.(false);
              });
          } else {
            latestHandlersRef.current.onSetPlaying?.(true);
          }
        } catch {
          setBackgroundInterrupted(true);
          latestHandlersRef.current.onSetPlaying?.(false);
        }
        return;
      }

      if (useYouTubeIframe && effectiveVideoId) {
        if (backgroundPlayRef.current) {
          ensureBackgroundAudioSessionActive();
        }
        reinitStartSecondsRef.current = resumeAt;
        pendingEmbedSeekRef.current = resumeAt;
        mountedIframeInitialVideoIdRef.current = '';
        loadedIframeVideoIdRef.current = '';
        ytPlayerStateRef.current = -1;
        setIframeReady(false);
        latestHandlersRef.current.onSetPlaying?.(true);
        setCleanRetryNonce((n) => n + 1);
        if (!silentAuto) {
          showStatusNotice('Reconnecting stream...');
        }
      } else {
        latestHandlersRef.current.onSetPlaying?.(true);
      }
    },
    [
      clearPendingTimers,
      useNativeAudioElement,
      useYouTubeIframe,
      effectiveVideoId,
      ensureBackgroundAudioSessionActive,
      showStatusNotice,
    ]
  );

  // Load new video into the SINGLE persistent YouTube iframe whenever effectiveVideoId changes
  // (replaces the active stream inside the same player instance so zero old audio can overlap!)
  useEffect(() => {
    if (!useYouTubeIframe || !effectiveVideoId || !iframeReady) return;
    if (loadedIframeVideoIdRef.current === effectiveVideoId) return;

    const transitionId = trackTransitionIdRef.current;
    loadedIframeVideoIdRef.current = effectiveVideoId;
    ytPlayerStateRef.current = -1;
    hasEndedForSessionRef.current = false;
    trackLoadedAtRef.current = Date.now();
    const startSec =
      pendingEmbedSeekRef.current && pendingEmbedSeekRef.current > 0
        ? Math.floor(pendingEmbedSeekRef.current)
        : 0;
    pendingEmbedSeekRef.current = null;

    const effectiveVol = Math.max(
      0,
      Math.min(1, (volumeRef.current / 100) * crossfadeGainRef.current)
    );
    sendYtCommand('setVolume', [
      isMutedRef.current ? 0 : Math.round(effectiveVol * 100),
    ]);
    sendYtCommand('setPlaybackRate', [playbackRateRef.current || 1]);

    if (isPlayingRef.current) {
      // Load directly without calling stopVideo beforehand so active background audio focus is preserved
      sendYtCommand('loadVideoById', [
        { videoId: effectiveVideoId, startSeconds: startSec },
      ]);
      scheduleAutoplayVerification(transitionId);
    } else {
      sendYtCommand('stopVideo');
      sendYtCommand('cueVideoById', [
        { videoId: effectiveVideoId, startSeconds: startSec },
      ]);
    }
  }, [
    useYouTubeIframe,
    effectiveVideoId,
    iframeReady,
    sendYtCommand,
    scheduleAutoplayVerification,
  ]);

  // Watchdog: Detect stalled initial YouTube iframe loading (> 6.5s without onReady)
  useEffect(() => {
    if (
      !useYouTubeIframe ||
      iframeReady ||
      allSourcesFailed ||
      recoveringEmbed
    ) {
      return;
    }

    const transitionId = trackTransitionIdRef.current;
    const stallTimer = window.setTimeout(() => {
      if (transitionId !== trackTransitionIdRef.current) return;
      handleNextOrFallbackSource(effectiveVideoId, 'youtube_stalled_load_6s');
    }, 6500);

    return () => window.clearTimeout(stallTimer);
  }, [
    useYouTubeIframe,
    effectiveVideoId,
    iframeReady,
    allSourcesFailed,
    recoveringEmbed,
    cleanRetryNonce,
    handleNextOrFallbackSource,
  ]);

  // Listen to YouTube IFrame postMessage API events strictly scoped to the active iframe contentWindow
  useEffect(() => {
    if (!useYouTubeIframe || !effectiveVideoId) return;

    const handleYtMessage = (event: MessageEvent) => {
      // Strictly verify message originates from our ONE active iframe window
      if (
        !iframeRef.current?.contentWindow ||
        event.source !== iframeRef.current.contentWindow
      ) {
        return;
      }
      if (
        typeof event.origin !== 'string' ||
        (!event.origin.startsWith('https://www.youtube.com') &&
          !event.origin.startsWith('https://www.youtube-nocookie.com'))
      ) {
        return;
      }
      if (isTearingDownRef.current) return;

      try {
        const data =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;

        if (data?.event === 'onReady' || data?.event === 'initialDelivery') {
          setIframeReady(true);
          setAllSourcesFailed(false);
        }

        // Ignore stale state/ended events belonging to a previously unloaded video ID
        const reportedVideoId = data?.info?.videoData?.video_id;
        if (
          typeof reportedVideoId === 'string' &&
          reportedVideoId.length > 0 &&
          activeVideoIdRef.current &&
          reportedVideoId !== activeVideoIdRef.current
        ) {
          return;
        }

        const reportedState =
          data?.event === 'onStateChange' && typeof data?.info === 'number'
            ? data.info
            : data?.event === 'infoDelivery' &&
                typeof data?.info?.playerState === 'number'
              ? data.info.playerState
              : null;

        if (reportedState !== null) {
          ytPlayerStateRef.current = reportedState;
          const intentElapsedMs = Date.now() - lastUserPlayIntentAtRef.current;
          const isInBackgroundGuardWindow =
            backgroundPlayRef.current &&
            !explicitUserPauseRef.current &&
            (document.hidden ||
              !document.hasFocus() ||
              Date.now() - lastHiddenAtRef.current < 5000);

          if (reportedState === 1) {
            hasStartedPlaybackRef.current = true;
            backgroundRecoveryCountRef.current = 0;
            autoReinitAttemptCountRef.current = 0;
            autoplayVerifyCountRef.current = 0;
            clearBackgroundResumeTimers();
            if (foregroundRecoveryTimerRef.current) {
              window.clearTimeout(foregroundRecoveryTimerRef.current);
              foregroundRecoveryTimerRef.current = null;
            }
            setAutoplayBlocked(false);
            setBackgroundInterrupted(false);
            void mediaSessionService.setPlaybackState({
              playbackState: 'playing',
            });
            if (autoplayVerifyTimerRef.current) {
              window.clearTimeout(autoplayVerifyTimerRef.current);
              autoplayVerifyTimerRef.current = null;
            }
          }

          // Background Play Continuity Guard:
          // Prevent browser/OS tab-backgrounding, blur, or screen-lock from silently pausing playback.
          if (
            reportedState === 2 &&
            isPlayingRef.current &&
            isInBackgroundGuardWindow
          ) {
            const backoffSchedule = [120, 350, 800, 1500, 2800, 4500, 7000];
            if (backgroundRecoveryCountRef.current < backoffSchedule.length) {
              const delayMs = backoffSchedule[backgroundRecoveryCountRef.current];
              backgroundRecoveryCountRef.current += 1;
              ensureBackgroundAudioSessionActive();
              window.setTimeout(() => {
                if (
                  isPlayingRef.current &&
                  backgroundPlayRef.current &&
                  !explicitUserPauseRef.current &&
                  ytPlayerStateRef.current !== 1
                ) {
                  sendYtCommand('playVideo');
                }
              }, delayMs);
            }
          } else if (
            reportedState === 1 &&
            !isPlayingRef.current &&
            intentElapsedMs > 650
          ) {
            // Iframe started playing (e.g. user tapped directly inside video frame or OS resumed)
            explicitUserPauseRef.current = false;
            latestHandlersRef.current.onSetPlaying?.(true);
          } else if (
            reportedState === 2 &&
            isPlayingRef.current &&
            !isInBackgroundGuardWindow &&
            intentElapsedMs > 650
          ) {
            // Iframe paused (user tapped video frame or paused externally while foregrounded & focused)
            explicitUserPauseRef.current = true;
            latestHandlersRef.current.onSetPlaying?.(false);
          }
        }

        if (data?.event === 'infoDelivery') {
          if (
            typeof data?.info?.duration === 'number' &&
            data.info.duration > 0
          ) {
            embedDurationRef.current = data.info.duration;
          }
          if (
            typeof data?.info?.currentTime === 'number' &&
            data.info.currentTime >= 0
          ) {
            setIframeReady(true);
            // Ignore stale pre-seek ticks or pre-track-switch ticks
            if (
              Date.now() - lastSeekTimestampRef.current >= 450 &&
              Date.now() - trackLoadedAtRef.current >= 300
            ) {
              lastYtClockSyncAtRef.current = Date.now();
              embedTimeRef.current = data.info.currentTime;
              updatePlaybackProgress(
                data.info.currentTime,
                embedDurationRef.current
              );
              latestHandlersRef.current.onTimeUpdate(
                data.info.currentTime,
                embedDurationRef.current
              );
              syncMediaSessionPosition(
                data.info.currentTime,
                embedDurationRef.current
              );
            }
          }
        }

        // State 0 = Ended (strictly single-fire, ignored during track switches)
        if (reportedState === 0) {
          fireTrackEndedOnce();
        }

        const ytErrCode =
          data?.event === 'onError'
            ? data?.info
            : data?.event === 'infoDelivery' &&
                typeof data?.info?.errorCode === 'number'
              ? data.info.errorCode
              : null;
        if (ytErrCode !== null && ytErrCode !== undefined) {
          handleNextOrFallbackSource(
            activeVideoIdRef.current || effectiveVideoId,
            `youtube_embed_error_${ytErrCode}`
          );
        }
      } catch {
        // Ignore non-JSON postMessages
      }
    };

    window.addEventListener('message', handleYtMessage);
    return () => window.removeEventListener('message', handleYtMessage);
  }, [
    useYouTubeIframe,
    effectiveVideoId,
    handleNextOrFallbackSource,
    sendYtCommand,
    syncMediaSessionPosition,
    fireTrackEndedOnce,
    clearBackgroundResumeTimers,
    ensureBackgroundAudioSessionActive,
  ]);

  // =========================================================================
  // BACKGROUND PLAY: Keep-Alive Audio Session Anchor + Service Worker Bridge
  // =========================================================================
  const keepAliveWavUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    try {
      return getSilentKeepAliveWavUrl();
    } catch {
      return '';
    }
  }, []);

  // Always use the instant in-memory Blob WAV URL so SW controllerclaim never reloads <audio> mid-song
  const effectiveKeepAliveAudioSrc = keepAliveWavUrl;

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    void registerPlaybackServiceWorker();
  }, []);

  const scheduleBackgroundResumeBurst = useCallback(() => {
    clearBackgroundResumeTimers();
    const delays = [120, 480, 1200, 2500];
    delays.forEach((delay) => {
      const timerId = window.setTimeout(() => {
        if (
          !isPlayingRef.current ||
          !backgroundPlayRef.current ||
          explicitUserPauseRef.current
        ) {
          return;
        }
        if (ytPlayerStateRef.current === 1) {
          clearBackgroundResumeTimers();
          return;
        }
        ensureBackgroundAudioSessionActive();
        sendYtCommand('playVideo');
      }, delay);
      backgroundResumeTimersRef.current.push(timerId);
    });
  }, [
    clearBackgroundResumeTimers,
    ensureBackgroundAudioSessionActive,
    sendYtCommand,
  ]);

  // Synchronize native Android BackgroundCapacitorWebView & PARTIAL_WAKE_LOCK bridge:
  // Keeps Chromium WebView & CPU alive ONLY while music is actively playing with Background Play ON,
  // and immediately releases WakeLock on pause so idle battery impact is zero.
  useEffect(() => {
    const shouldKeepNativeAlive = Boolean(
      isPlaying && backgroundPlayEnabled && !allSourcesFailed
    );
    mediaSessionService.syncNativeBackgroundKeepAlive(shouldKeepNativeAlive);
  }, [isPlaying, backgroundPlayEnabled, allSourcesFailed, currentTrack.id]);

  useEffect(() => {
    const el = keepAliveAudioRef.current;
    if (!el || !effectiveKeepAliveAudioSrc) return;
    // Never run 32Hz keep-alive on native Capacitor (handled natively by MediaSessionService +
    // BackgroundCapacitorWebView + WakeLock) or when native <audio> is already playing.
    const shouldRunKeepAlive =
      !isNativeApp &&
      backgroundPlayEnabled &&
      isPlaying &&
      useYouTubeIframe &&
      !useNativeAudioElement &&
      !allSourcesFailed;

    if (shouldRunKeepAlive) {
      lastKeepAliveTimeUpdateAtRef.current = performance.now();
      ensureBackgroundAudioSessionActive();
    } else {
      if (!el.paused) {
        el.pause();
      }
      suspendBackgroundAudioCtx();
    }
  }, [
    isNativeApp,
    backgroundPlayEnabled,
    isPlaying,
    useYouTubeIframe,
    useNativeAudioElement,
    allSourcesFailed,
    effectiveKeepAliveAudioSrc,
    currentTrack.id,
    ensureBackgroundAudioSessionActive,
    suspendBackgroundAudioCtx,
  ]);

  // Prime & unlock both keepAliveAudioRef and AudioContext inside real capture-phase user
  // gestures (even BEFORE React commits isPlaying=true) so browsers bless background playback.
  useEffect(() => {
    if (typeof window === 'undefined' || isNativeApp) return;
    const unlockOnGesture = () => {
      if (!backgroundPlayRef.current) return;
      const shouldBeAudibleKeepAlive =
        isPlayingRef.current &&
        useYouTubeIframeRef.current &&
        !useNativeAudioElementRef.current &&
        !allSourcesFailedRef.current;

      if (shouldBeAudibleKeepAlive) {
        ensureBackgroundAudioSessionActive({ silentPrimeOnly: false });
      } else if (!keepAliveBlessedRef.current || !bgAudioCtxRef.current) {
        ensureBackgroundAudioSessionActive({ silentPrimeOnly: true });
      }
    };

    window.addEventListener('pointerdown', unlockOnGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('touchstart', unlockOnGesture, {
      capture: true,
      passive: true,
    });
    window.addEventListener('keydown', unlockOnGesture, {
      capture: true,
      passive: true,
    });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture, true);
      window.removeEventListener('touchstart', unlockOnGesture, true);
      window.removeEventListener('keydown', unlockOnGesture, true);
    };
  }, [ensureBackgroundAudioSessionActive]);

  // Sync authoritative playback metadata & play state to the Service Worker
  useEffect(() => {
    const sanitizedThumb = sanitizeImageUrl(currentTrack.thumbnailUrl);
    const ytArt = effectiveVideoId
      ? `https://i.ytimg.com/vi/${effectiveVideoId}/hqdefault.jpg`
      : '';
    const rawArt = sanitizedThumb || ytArt;
    const proxiedArt = rawArt ? buildProxiedImageUrl(rawArt) : '';

    syncPlaybackStateToSW({
      trackId: currentTrack.id,
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.albumTitle || 'Kafal FM',
      artworkUrl:
        proxiedArt || rawArt || resolveRelativeAssetUrl('./pwa-512x512.png'),
      isPlaying,
      currentTime: embedTimeRef.current,
      duration: embedDurationRef.current || currentTrack.durationSeconds || 240,
      playbackRate,
      backgroundPlayEnabled,
    });
  }, [
    currentTrack.id,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.albumTitle,
    currentTrack.thumbnailUrl,
    currentTrack.durationSeconds,
    effectiveVideoId,
    isPlaying,
    playbackRate,
    backgroundPlayEnabled,
  ]);

  // Service Worker Background Heartbeat & Cross-Tab/Lock-Screen Transport Subscriber
  useEffect(() => {
    const unsubscribe = subscribeToSWPlaybackEvents((ev) => {
      if (ev.type === 'PLAYBACK_HEARTBEAT_ACK') {
        if (
          document.hidden &&
          isPlayingRef.current &&
          backgroundPlayRef.current &&
          !explicitUserPauseRef.current
        ) {
          if (useNativeAudioElement && audioRef.current) {
            if (audioRef.current.paused && !audioRef.current.ended) {
              audioRef.current.play().catch(() => {});
            }
          } else if (useYouTubeIframe && iframeReady) {
            ensureBackgroundAudioSessionActive();
            if (ytPlayerStateRef.current !== 1 && ytPlayerStateRef.current !== 3) {
              sendYtCommand('playVideo');
            } else if (ytPlayerStateRef.current === 1) {
              const totalDur = Math.max(
                embedDurationRef.current || currentTrack.durationSeconds || 240,
                1
              );
              syncMediaSessionPosition(embedTimeRef.current, totalDur);
              if (embedTimeRef.current >= totalDur - 0.5) {
                fireTrackEndedOnce();
              }
            }
          }
        }
        return;
      }

      if (ev.type === 'PLAYBACK_REMOTE_PAUSE') {
        // Another Kafal FM tab started playing -> pause cleanly here to avoid overlap
        explicitUserPauseRef.current = true;
        wasPlayingBeforeHideRef.current = false;
        clearBackgroundResumeTimers();
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        if (keepAliveAudioRef.current && !keepAliveAudioRef.current.paused) {
          keepAliveAudioRef.current.pause();
        }
        suspendBackgroundAudioCtx();
        sendYtCommand('pauseVideo');
        latestHandlersRef.current.onSetPlaying?.(false);
        return;
      }

      if (ev.type === 'PLAYBACK_COMMAND') {
        const h = latestHandlersRef.current;
        if (ev.action === 'play') {
          explicitUserPauseRef.current = false;
          setBackgroundInterrupted(false);
          setAutoplayBlocked(false);
          h.onSetPlaying?.(true);
          if (useNativeAudioElement && audioRef.current) {
            audioRef.current.play().catch(() => {});
          } else if (useYouTubeIframe) {
            if (backgroundPlayRef.current) ensureBackgroundAudioSessionActive();
            sendYtCommand('playVideo');
          }
        } else if (ev.action === 'pause') {
          explicitUserPauseRef.current = true;
          clearBackgroundResumeTimers();
          h.onSetPlaying?.(false);
          if (audioRef.current && !audioRef.current.paused) audioRef.current.pause();
          if (keepAliveAudioRef.current && !keepAliveAudioRef.current.paused) {
            keepAliveAudioRef.current.pause();
          }
          suspendBackgroundAudioCtx();
          sendYtCommand('pauseVideo');
        } else if (ev.action === 'toggle') {
          h.onPlayPauseToggle?.();
        } else if (ev.action === 'next') {
          if (h.onSkipNext) h.onSkipNext();
          else h.onTrackEnded();
        } else if (ev.action === 'prev') {
          h.onPreviousTrack?.();
        } else if (
          ev.action === 'seek' &&
          typeof ev.seekTime === 'number' &&
          Number.isFinite(ev.seekTime)
        ) {
          h.onSeek?.(Math.max(0, ev.seekTime));
        } else if (ev.action === 'reconnect') {
          reinitializeStreamAtCurrentTime(false);
        }
      }
    });

    return unsubscribe;
  }, [
    useNativeAudioElement,
    useYouTubeIframe,
    iframeReady,
    currentTrack.durationSeconds,
    sendYtCommand,
    syncMediaSessionPosition,
    fireTrackEndedOnce,
    clearBackgroundResumeTimers,
    ensureBackgroundAudioSessionActive,
    suspendBackgroundAudioCtx,
    reinitializeStreamAtCurrentTime,
  ]);

  // Periodic SW Heartbeat while actively playing with Background Play enabled
  useEffect(() => {
    if (!isPlaying || !backgroundPlayEnabled || allSourcesFailed) return;
    const heartbeatInterval = window.setInterval(() => {
      sendPlaybackHeartbeatToSW({
        trackId: currentTrack.id,
        isPlaying: isPlayingRef.current,
        currentTime: embedTimeRef.current,
        duration: embedDurationRef.current || currentTrack.durationSeconds || 240,
      });
    }, 4000);
    return () => window.clearInterval(heartbeatInterval);
  }, [
    isPlaying,
    backgroundPlayEnabled,
    allSourcesFailed,
    currentTrack.id,
    currentTrack.durationSeconds,
  ]);

  // Page Visibility, PageShow & Window Focus/Blur Continuity Guard with Auto-Resume & Self-Healing Re-Init
  useEffect(() => {
    const verifyForegroundRecovery = () => {
      if (foregroundRecoveryTimerRef.current) {
        window.clearTimeout(foregroundRecoveryTimerRef.current);
      }
      const transitionId = trackTransitionIdRef.current;
      foregroundRecoveryTimerRef.current = window.setTimeout(() => {
        foregroundRecoveryTimerRef.current = null;
        if (transitionId !== trackTransitionIdRef.current) return;
        if (document.hidden || explicitUserPauseRef.current) return;
        if (!isPlayingRef.current) return;

        if (useNativeAudioElement && audioRef.current) {
          if (audioRef.current.paused && !audioRef.current.ended) {
            if (autoReinitAttemptCountRef.current < 1) {
              autoReinitAttemptCountRef.current += 1;
              reinitializeStreamAtCurrentTime(true);
            } else {
              setBackgroundInterrupted(true);
            }
          }
          return;
        }

        if (useYouTubeIframe) {
          const st = ytPlayerStateRef.current;
          if (st !== 1 && st !== 3) {
            if (autoReinitAttemptCountRef.current < 2) {
              autoReinitAttemptCountRef.current += 1;
              reinitializeStreamAtCurrentTime(true);
            } else {
              setBackgroundInterrupted(true);
            }
          }
        }
      }, 950);
    };

    const resumeAfterForegroundReturn = () => {
      backgroundRecoveryCountRef.current = 0;
      clearBackgroundResumeTimers();
      const shouldRestore =
        (wasPlayingBeforeHideRef.current || isPlayingRef.current) &&
        !explicitUserPauseRef.current &&
        backgroundPlayRef.current;

      wasPlayingBeforeHideRef.current = false;
      if (!shouldRestore) return;

      if (!isPlayingRef.current) {
        latestHandlersRef.current.onSetPlaying?.(true);
      }

      if (useNativeAudioElement && audioRef.current) {
        if (audioRef.current.paused && !audioRef.current.ended) {
          audioRef.current.play().catch(() => {
            setBackgroundInterrupted(true);
          });
        }
        verifyForegroundRecovery();
      } else if (useYouTubeIframe) {
        ensureBackgroundAudioSessionActive();
        if (iframeReady) {
          if (ytPlayerStateRef.current !== 1 && ytPlayerStateRef.current !== 3) {
            sendYtCommand('playVideo');
          }
          verifyForegroundRecovery();
        } else {
          reinitializeStreamAtCurrentTime(true);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        lastHiddenAtRef.current = Date.now();
        backgroundRecoveryCountRef.current = 0;
        if (!isPlayingRef.current) {
          wasPlayingBeforeHideRef.current = false;
          return;
        }

        // Never pause playback on visibilitychange so mobile WebViews, Capacitor Android,
        // and tab switches maintain uninterrupted playback and lock-screen controls.
        wasPlayingBeforeHideRef.current = !explicitUserPauseRef.current;
        lastKeepAliveTimeUpdateAtRef.current = performance.now();

        // Immediately snapshot playback state to Service Worker before browser throttles the tab
        sendPlaybackHeartbeatToSW({
          trackId: currentTrack.id,
          isPlaying: true,
          currentTime: embedTimeRef.current,
          duration: embedDurationRef.current || currentTrack.durationSeconds || 240,
        });

        // Background Play is ON: keep native foreground MediaSession & active stream alive
        void mediaSessionService.setPlaybackState({ playbackState: 'playing' });

        if (useNativeAudioElement && audioRef.current) {
          if (audioRef.current.paused && !audioRef.current.ended) {
            audioRef.current.play().catch(() => {});
          }
        } else if (useYouTubeIframe) {
          ensureBackgroundAudioSessionActive();
          if (iframeReady) {
            scheduleBackgroundResumeBurst();
          }
        }
      } else {
        resumeAfterForegroundReturn();
      }
    };

    const handlePageShow = () => {
      if (!document.hidden) {
        resumeAfterForegroundReturn();
      }
    };

    const handleWindowFocus = () => {
      if (!document.hidden && wasPlayingBeforeHideRef.current) {
        resumeAfterForegroundReturn();
      }
    };

    const handleWindowBlur = () => {
      if (
        !isPlayingRef.current ||
        !backgroundPlayRef.current ||
        explicitUserPauseRef.current
      ) {
        return;
      }
      lastHiddenAtRef.current = Date.now();
      if (useYouTubeIframe) {
        ensureBackgroundAudioSessionActive();
        if (iframeReady && ytPlayerStateRef.current === 2) {
          sendYtCommand('playVideo');
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    useYouTubeIframe,
    useNativeAudioElement,
    iframeReady,
    currentTrack.id,
    currentTrack.durationSeconds,
    sendYtCommand,
    clearBackgroundResumeTimers,
    scheduleBackgroundResumeBurst,
    ensureBackgroundAudioSessionActive,
    suspendBackgroundAudioCtx,
    reinitializeStreamAtCurrentTime,
  ]);

  // =========================================================================
  // NATIVE CAPACITOR + WEB LOCK SCREEN, NOTIFICATION & BLUETOOTH MEDIA SESSION
  // Delegates to unified mediaSessionService (@capgo/capacitor-media-session on
  // Android/iOS with automatic navigator.mediaSession fallback on web).
  // =========================================================================
  const parsedMediaEntities = useMemo(
    () => parseTrackEntities(currentTrack),
    [currentTrack]
  );

  useEffect(() => {
    const toAbs = (url: string | null | undefined): string =>
      url ? resolveRelativeAssetUrl(url) : '';

    const sanitizedThumb = sanitizeImageUrl(currentTrack.thumbnailUrl);
    const ytArt = effectiveVideoId
      ? `https://i.ytimg.com/vi/${effectiveVideoId}/hqdefault.jpg`
      : '';
    const rawArt = sanitizedThumb || ytArt;
    const proxiedArt = toAbs(rawArt ? buildProxiedImageUrl(rawArt) : '');
    const regionalArt = toAbs(
      getRegionalFallbackArtwork(currentTrack.region)?.imageSrc || ''
    );
    const pwaIcon192 = resolveRelativeAssetUrl('./pwa-192x192.png');
    const pwaIcon512 = resolveRelativeAssetUrl('./pwa-512x512.png');

    const artworkEntries: MediaImage[] = [];
    if (rawArt) {
      artworkEntries.push({
        src: rawArt,
        sizes: '480x360',
        type: 'image/jpeg',
      });
    }
    if (!isNativeApp && proxiedArt) {
      artworkEntries.push(
        { src: proxiedArt, sizes: '192x192', type: 'image/jpeg' },
        { src: proxiedArt, sizes: '512x512', type: 'image/jpeg' }
      );
    }
    if (regionalArt) {
      artworkEntries.push({
        src: regionalArt,
        sizes: '512x512',
        type: 'image/jpeg',
      });
    }
    if (pwaIcon192 && pwaIcon512) {
      artworkEntries.push(
        { src: pwaIcon192, sizes: '192x192', type: 'image/png' },
        { src: pwaIcon512, sizes: '512x512', type: 'image/png' }
      );
    }

    void mediaSessionService.setMetadata({
      title: parsedMediaEntities.cleanTitle || currentTrack.title,
      artist: parsedMediaEntities.displayArtistLine || currentTrack.artist,
      album: currentTrack.albumTitle || 'Kafal FM',
      artwork: artworkEntries,
    });
    if (isPlayingRef.current) {
      hasStartedPlaybackRef.current = true;
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
    } else if (hasStartedPlaybackRef.current) {
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    }

    syncMediaSessionPosition(
      embedTimeRef.current,
      embedDurationRef.current || currentTrack.durationSeconds || 240,
      true
    );
  }, [
    isNativeApp,
    currentTrack.id,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.albumTitle,
    currentTrack.thumbnailUrl,
    currentTrack.region,
    currentTrack.durationSeconds,
    parsedMediaEntities.cleanTitle,
    parsedMediaEntities.displayArtistLine,
    effectiveVideoId,
    syncMediaSessionPosition,
  ]);

  useEffect(() => {
    if (isPlaying) {
      hasStartedPlaybackRef.current = true;
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
    } else if (hasStartedPlaybackRef.current) {
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    }
    syncMediaSessionPosition(
      embedTimeRef.current,
      embedDurationRef.current || currentTrack.durationSeconds || 240,
      true
    );
  }, [isPlaying, currentTrack.durationSeconds, syncMediaSessionPosition]);

  useEffect(() => {
    return mediaSessionService.setActionHandlers({
      play: () => {
        explicitUserPauseRef.current = false;
        wasPlayingBeforeHideRef.current = false;
        lastUserPlayIntentAtRef.current = Date.now();
        setBackgroundInterrupted(false);
        setAutoplayBlocked(false);
        void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(true);
        } else if (!isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        if (
          useNativeAudioElementRef.current &&
          audioRef.current &&
          audioRef.current.getAttribute('src')
        ) {
          audioRef.current.play().catch(() => {
            reinitializeStreamAtCurrentTime(true);
          });
        } else if (useYouTubeIframeRef.current) {
          if (backgroundPlayRef.current) {
            ensureBackgroundAudioSessionActive();
          }
          sendYtCommand('playVideo');
          const transitionId = trackTransitionIdRef.current;
          window.setTimeout(() => {
            if (
              transitionId === trackTransitionIdRef.current &&
              isPlayingRef.current &&
              !explicitUserPauseRef.current &&
              ytPlayerStateRef.current !== 1 &&
              ytPlayerStateRef.current !== 3
            ) {
              reinitializeStreamAtCurrentTime(true);
            }
          }, 1150);
        }
      },
      pause: () => {
        explicitUserPauseRef.current = true;
        wasPlayingBeforeHideRef.current = false;
        lastUserPlayIntentAtRef.current = Date.now();
        clearBackgroundResumeTimers();
        void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(false);
        } else if (isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        if (keepAliveAudioRef.current && !keepAliveAudioRef.current.paused) {
          keepAliveAudioRef.current.pause();
        }
        suspendBackgroundAudioCtx();
        sendYtCommand('pauseVideo');
      },
      stop: () => {
        explicitUserPauseRef.current = true;
        wasPlayingBeforeHideRef.current = false;
        lastUserPlayIntentAtRef.current = Date.now();
        clearBackgroundResumeTimers();
        void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(false);
        } else if (isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        if (keepAliveAudioRef.current && !keepAliveAudioRef.current.paused) {
          keepAliveAudioRef.current.pause();
        }
        suspendBackgroundAudioCtx();
        sendYtCommand('pauseVideo');
      },
      previoustrack: () => {
        latestHandlersRef.current.onPreviousTrack?.();
      },
      nexttrack: () => {
        const h = latestHandlersRef.current;
        if (h.onSkipNext) {
          h.onSkipNext();
        } else {
          h.onTrackEnded();
        }
      },
      seekbackward: (seekOffset) => {
        const offset = seekOffset || 10;
        const nextTime = Math.max(0, embedTimeRef.current - offset);
        latestHandlersRef.current.onSeek?.(nextTime);
      },
      seekforward: (seekOffset) => {
        const offset = seekOffset || 10;
        const dur = Math.max(embedDurationRef.current || 240, 1);
        const nextTime = Math.min(dur, embedTimeRef.current + offset);
        latestHandlersRef.current.onSeek?.(nextTime);
      },
      seekto: (seekTime) => {
        if (typeof seekTime === 'number' && Number.isFinite(seekTime)) {
          latestHandlersRef.current.onSeek?.(Math.max(0, seekTime));
        }
      },
    });
  }, [
    sendYtCommand,
    clearBackgroundResumeTimers,
    ensureBackgroundAudioSessionActive,
    suspendBackgroundAudioCtx,
    reinitializeStreamAtCurrentTime,
  ]);

  // Watchdog: Detect stalled <audio> buffering (> 6.5s while playing)
  useEffect(() => {
    if (
      !useNativeAudioElement ||
      !isPlaying ||
      isOffline ||
      !effectiveAudioStream ||
      effectiveAudioStream.startsWith('data:audio/wav') ||
      allSourcesFailed
    ) {
      return;
    }
    const checkStartProgress = lastAudioProgressRef.current;
    const timer = window.setTimeout(() => {
      const audio = audioRef.current;
      if (
        audio &&
        audio.readyState < 2 &&
        lastAudioProgressRef.current === checkStartProgress
      ) {
        if (isDirectAudioStreamActiveRef.current) {
          fallbackFromDirectAudio();
        } else if (!hasOpenAudio) {
          setStreamError(true);
        } else {
          setAllSourcesFailed(true);
        }
      }
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [
    useNativeAudioElement,
    isPlaying,
    isOffline,
    effectiveAudioStream,
    allSourcesFailed,
    hasOpenAudio,
    fallbackFromDirectAudio,
  ]);

  // Sync persistent Native <audio> element src & play/pause without recreating the DOM node
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!useNativeAudioElement || !effectiveAudioStream) {
      if (loadedNativeStreamRef.current || audio.getAttribute('src')) {
        loadedNativeStreamRef.current = '';
        try {
          audio.pause();
          audio.currentTime = 0;
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // ignore
        }
      }
      return;
    }

    const streamChanged = loadedNativeStreamRef.current !== effectiveAudioStream;
    if (streamChanged) {
      loadedNativeStreamRef.current = effectiveAudioStream;
      audio.loop = effectiveAudioStream.startsWith('data:audio/wav');
      audio.src = effectiveAudioStream;
      const effectiveVol = Math.max(
        0,
        Math.min(1, (volumeRef.current / 100) * crossfadeGainRef.current)
      );
      audio.volume = effectiveVol;
      audio.muted = isMutedRef.current;
      audio.playbackRate = playbackRateRef.current || 1;
      audio.load();
    }

    if (isPlaying) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setAutoplayBlocked(false);
          })
          .catch((err) => {
            if (isAutoplayBlockedError(err)) {
              // Browser blocked autoplay — keep stream ready, sync UI to paused, show single-tap play affordance
              setAutoplayBlocked(true);
              latestHandlersRef.current.onSetPlaying?.(false);
              return;
            }
            if (isDirectAudioStreamActiveRef.current) {
              fallbackFromDirectAudio();
              return;
            }
            if (onPlayerError) onPlayerError('audio_play_failed', err);
            setStreamError(true);
          });
      }
    } else {
      audio.pause();
    }
  }, [
    isPlaying,
    useNativeAudioElement,
    effectiveAudioStream,
    onPlayerError,
    fallbackFromDirectAudio,
  ]);

  // Sync YouTube IFrame playVideo / pauseVideo via postMessage (never reloads iframe)
  useEffect(() => {
    if (!useYouTubeIframe || !effectiveVideoId || !iframeReady) return;
    if (loadedIframeVideoIdRef.current !== effectiveVideoId) return;

    const transitionId = trackTransitionIdRef.current;
    if (isPlaying) {
      setAutoplayBlocked(false);
      sendYtCommand('playVideo');
      scheduleAutoplayVerification(transitionId);
    } else {
      if (autoplayVerifyTimerRef.current) {
        window.clearTimeout(autoplayVerifyTimerRef.current);
        autoplayVerifyTimerRef.current = null;
      }
      sendYtCommand('pauseVideo');
    }
  }, [
    isPlaying,
    useYouTubeIframe,
    effectiveVideoId,
    iframeReady,
    sendYtCommand,
    scheduleAutoplayVerification,
  ]);

  // Sync Volume, Crossfade Gain, Mute, and PlaybackRate on active engine
  useEffect(() => {
    const effectiveVol = Math.max(0, Math.min(1, (volume / 100) * crossfadeGain));
    const audio = audioRef.current;
    if (audio && useNativeAudioElement) {
      audio.volume = effectiveVol;
      audio.muted = isMuted;
      audio.playbackRate = playbackRate;
    }
    if (useYouTubeIframe && effectiveVideoId && iframeReady) {
      sendYtCommand('setVolume', [isMuted ? 0 : Math.round(effectiveVol * 100)]);
      sendYtCommand('setPlaybackRate', [playbackRate]);
    }
  }, [
    volume,
    crossfadeGain,
    isMuted,
    playbackRate,
    useNativeAudioElement,
    useYouTubeIframe,
    effectiveVideoId,
    iframeReady,
    sendYtCommand,
  ]);

  // Audio <-> Video Mode Transition Guard:
  // Ensures zero duplicate engines are active and resumes cleanly if the layout switch caused a pause.
  useEffect(() => {
    if (prevPlaybackModeRef.current === playbackMode) return;
    const previousMode = prevPlaybackModeRef.current;
    prevPlaybackModeRef.current = playbackMode;

    // Preserve exact timestamp when transitioning from direct <audio> mode to Video Mode
    if (
      previousMode === 'direct-audio' &&
      playbackMode === 'clean-embed' &&
      embedTimeRef.current > 1
    ) {
      const resumeAt = Math.floor(embedTimeRef.current);
      reinitStartSecondsRef.current = resumeAt;
      pendingEmbedSeekRef.current = resumeAt;
    }

    // If user switched to Video mode while on a native audio preview fallback, stop the <audio> immediately
    if (playbackMode === 'clean-embed' && usingPreviewFallback && rawVideoId) {
      stopAllActiveMedia({ unloadIframe: false });
      setUsingPreviewFallback(false);
      setStreamError(false);
      return;
    }

    if (!useYouTubeIframe || !iframeReady || !isPlayingRef.current) return;

    const transitionId = trackTransitionIdRef.current;
    const resumeGuardTimer = window.setTimeout(() => {
      if (transitionId !== trackTransitionIdRef.current) return;
      if (
        isPlayingRef.current &&
        ytPlayerStateRef.current !== 1 &&
        ytPlayerStateRef.current !== 3
      ) {
        sendYtCommand('playVideo');
      }
    }, 150);

    return () => window.clearTimeout(resumeGuardTimer);
  }, [
    playbackMode,
    useYouTubeIframe,
    iframeReady,
    usingPreviewFallback,
    rawVideoId,
    sendYtCommand,
    stopAllActiveMedia,
  ]);

  // Handle explicit user seek requests across both Video and Audio modes
  useEffect(() => {
    if (!seekRequest) return;
    lastSeekTimestampRef.current = seekRequest.timestamp;
    embedTimeRef.current = seekRequest.time;
    pendingAudioSeekRef.current = seekRequest.time;
    pendingEmbedSeekRef.current = seekRequest.time;

    const audio = audioRef.current;
    if (audio && useNativeAudioElement && effectiveAudioStream) {
      try {
        if (audio.readyState >= 1) {
          audio.currentTime = seekRequest.time;
          pendingAudioSeekRef.current = null;
        }
      } catch {
        // Ignore
      }
    }
    if (useYouTubeIframe && effectiveVideoId && iframeReady) {
      sendYtCommand('seekTo', [Math.max(0, Math.floor(seekRequest.time)), true]);
      pendingEmbedSeekRef.current = null;
      if (isPlayingRef.current) {
        sendYtCommand('playVideo');
      }
    }
    syncMediaSessionPosition(
      seekRequest.time,
      embedDurationRef.current || currentTrack.durationSeconds || 240,
      true
    );
  }, [
    seekRequest,
    useNativeAudioElement,
    effectiveAudioStream,
    useYouTubeIframe,
    effectiveVideoId,
    iframeReady,
    sendYtCommand,
    syncMediaSessionPosition,
    currentTrack.durationSeconds,
  ]);

  // Flush pending embed seek as soon as freshly mounted YouTube iframe reports ready
  useEffect(() => {
    if (
      useYouTubeIframe &&
      effectiveVideoId &&
      iframeReady &&
      pendingEmbedSeekRef.current !== null &&
      pendingEmbedSeekRef.current > 0
    ) {
      const target = Math.max(0, Math.floor(pendingEmbedSeekRef.current));
      embedTimeRef.current = target;
      sendYtCommand('seekTo', [target, true]);
      pendingEmbedSeekRef.current = null;
      if (isPlayingRef.current) {
        sendYtCommand('playVideo');
      }
    }
  }, [useYouTubeIframe, effectiveVideoId, iframeReady, sendYtCommand]);

  // Smooth progress timer ONLY when YouTube iframe is genuinely PLAYING (state === 1)
  // or when playing a cached offline WAV loop — never fakes progress if autoplay was blocked!
  useEffect(() => {
    const isUsingCachedLoop = Boolean(
      useNativeAudioElement &&
        effectiveAudioStream &&
        effectiveAudioStream.startsWith('data:audio/wav')
    );
    if (
      (!useYouTubeIframe && !isUsingCachedLoop) ||
      !isPlaying ||
      allSourcesFailed
    ) {
      return;
    }
    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = Math.max(0, ((now - lastTick) / 1000) * playbackRate);
      lastTick = now;

      if (Date.now() - lastSeekTimestampRef.current < 450) {
        return;
      }
      if (useYouTubeIframe) {
        // Strictly require actual YouTube PLAYING state (1) before interpolating clock
        if (ytPlayerStateRef.current !== 1) {
          return;
        }
        if (Date.now() - lastYtClockSyncAtRef.current < 1300) {
          return;
        }
      }

      const totalDur = Math.max(
        embedDurationRef.current || currentTrack.durationSeconds || 240,
        1
      );
      const nextTime = embedTimeRef.current + deltaSec;
      if (nextTime <= totalDur) {
        embedTimeRef.current = nextTime;
        updatePlaybackProgress(nextTime, totalDur);
        latestHandlersRef.current.onTimeUpdate(nextTime, totalDur);
        syncMediaSessionPosition(nextTime, totalDur);
      } else {
        fireTrackEndedOnce();
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [
    useYouTubeIframe,
    useNativeAudioElement,
    effectiveAudioStream,
    isPlaying,
    allSourcesFailed,
    playbackRate,
    currentTrack.id,
    currentTrack.durationSeconds,
    syncMediaSessionPosition,
    fireTrackEndedOnce,
  ]);

  const originParam = useMemo(() => getValidEmbedOriginParams(), []);

  // Capture initial video ID ONCE per single-iframe lifecycle so switching tracks
  // uses `loadVideoById` on the SAME iframe instead of mounting a duplicate iframe!
  if (
    useYouTubeIframe &&
    effectiveVideoId &&
    !mountedIframeInitialVideoIdRef.current
  ) {
    mountedIframeInitialVideoIdRef.current = effectiveVideoId;
  }
  const initialIframeVideoId =
    mountedIframeInitialVideoIdRef.current || effectiveVideoId;

  const cleanEmbedUrl = useMemo(() => {
    if (!initialIframeVideoId) return '';
    const initialAutoplay = isPlayingRef.current ? 1 : 0;
    const startSec =
      reinitStartSecondsRef.current > 0
        ? Math.floor(reinitStartSecondsRef.current)
        : 0;
    return `https://www.youtube.com/embed/${initialIframeVideoId}?autoplay=${initialAutoplay}&rel=0&playsinline=1&modestbranding=1&enablejsapi=1${
      startSec > 0 ? `&start=${startSec}` : ''
    }${cleanRetryNonce > 0 ? `&retry=${cleanRetryNonce}` : ''}${originParam}`;
  }, [initialIframeVideoId, cleanRetryNonce, originParam]);

  const directExternalUrl = currentTrack.sourceUrl
    ? currentTrack.sourceUrl
    : activeMediaOverride
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(
          activeMediaOverride.searchQuery
        )}`
      : effectiveVideoId
        ? `https://www.youtube.com/watch?v=${effectiveVideoId}`
        : `https://www.youtube.com/results?search_query=${encodeURIComponent(
            `${currentTrack.title} ${currentTrack.artist}`
          )}`;

  const artworkFallback =
    sanitizeImageUrl(currentTrack.thumbnailUrl) ||
    (effectiveVideoId
      ? `https://i.ytimg.com/vi/${effectiveVideoId}/hqdefault.jpg`
      : '');

  const handleIframeLoad = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;

    const currentActiveId = activeVideoIdRef.current;
    const transitionId = trackTransitionIdRef.current;
    reinitStartSecondsRef.current = 0;
    setIframeReady(true);

    try {
      win.postMessage(
        JSON.stringify({
          event: 'listening',
          id: 'kafal-yt-player',
          channel: 'widget',
        }),
        '*'
      );
      sendYtCommand('addEventListener', ['onError']);
      sendYtCommand('addEventListener', ['onStateChange']);

      const effectiveVol = Math.max(
        0,
        Math.min(1, (volumeRef.current / 100) * crossfadeGainRef.current)
      );
      sendYtCommand('setVolume', [
        isMutedRef.current ? 0 : Math.round(effectiveVol * 100),
      ]);
      sendYtCommand('setPlaybackRate', [playbackRateRef.current || 1]);

      if (
        currentActiveId &&
        mountedIframeInitialVideoIdRef.current &&
        currentActiveId !== mountedIframeInitialVideoIdRef.current
      ) {
        // User skipped to another track while the initial iframe was still booting
        loadedIframeVideoIdRef.current = currentActiveId;
        if (isPlayingRef.current) {
          sendYtCommand('loadVideoById', [
            { videoId: currentActiveId, startSeconds: 0 },
          ]);
          scheduleAutoplayVerification(transitionId);
        } else {
          sendYtCommand('cueVideoById', [
            { videoId: currentActiveId, startSeconds: 0 },
          ]);
        }
      } else {
        loadedIframeVideoIdRef.current =
          mountedIframeInitialVideoIdRef.current || currentActiveId;
        if (isPlayingRef.current) {
          sendYtCommand('playVideo');
          scheduleAutoplayVerification(transitionId);
        } else {
          sendYtCommand('pauseVideo');
        }
      }
    } catch {
      // Ignore cross-origin postMessage restrictions
    }
  }, [sendYtCommand, scheduleAutoplayVerification]);

  const handleResumeFromAutoplayBlock = useCallback(() => {
    setAutoplayBlocked(false);
    setBackgroundInterrupted(false);
    explicitUserPauseRef.current = false;
    lastUserPlayIntentAtRef.current = Date.now();
    if (useNativeAudioElement && audioRef.current) {
      audioRef.current
        .play()
        .then(() => {
          latestHandlersRef.current.onSetPlaying?.(true);
        })
        .catch(() => {
          reinitializeStreamAtCurrentTime(false);
        });
    } else if (useYouTubeIframe) {
      if (backgroundPlayRef.current) {
        ensureBackgroundAudioSessionActive();
      }
      if (!iframeReady) {
        reinitializeStreamAtCurrentTime(false);
        return;
      }
      sendYtCommand('playVideo');
      latestHandlersRef.current.onSetPlaying?.(true);
      const transitionId = trackTransitionIdRef.current;
      window.setTimeout(() => {
        if (
          transitionId === trackTransitionIdRef.current &&
          isPlayingRef.current &&
          !explicitUserPauseRef.current &&
          ytPlayerStateRef.current !== 1 &&
          ytPlayerStateRef.current !== 3
        ) {
          reinitializeStreamAtCurrentTime(false);
        }
      }, 1400);
    } else {
      latestHandlersRef.current.onSetPlaying?.(true);
    }
  }, [
    useNativeAudioElement,
    useYouTubeIframe,
    iframeReady,
    sendYtCommand,
    ensureBackgroundAudioSessionActive,
    reinitializeStreamAtCurrentTime,
  ]);

  // Portal-free lifted host mode: when rendered outside transformed sheets, track the exact
  // viewport Video slot rect when open in Video mode, and stay cleanly viewport-anchored (never
  // offscreen or display:none) in Audio mode or when minimized to the mini-player.
  const isLiftedViewportHost = videoSlotRect !== undefined;
  const hasVisibleVideoSlot = Boolean(
    isLiftedViewportHost &&
      !isAudioVisualMode &&
      isSheetOpen &&
      videoSlotRect &&
      videoSlotRect.width > 40 &&
      videoSlotRect.height > 40 &&
      videoSlotRect.top + videoSlotRect.height > 72
  );
  const showInteractiveVideoChrome = isLiftedViewportHost
    ? hasVisibleVideoSlot
    : !isAudioVisualMode && isSheetOpen;

  const iframeWrapperStyle: React.CSSProperties | undefined = isLiftedViewportHost
    ? hasVisibleVideoSlot && videoSlotRect
      ? {
          position: 'fixed',
          top: `${Math.round(videoSlotRect.top)}px`,
          left: `${Math.round(videoSlotRect.left)}px`,
          width: `${Math.round(videoSlotRect.width)}px`,
          height: `${Math.round(videoSlotRect.height)}px`,
          zIndex: 56,
          opacity: 1,
          pointerEvents: 'auto',
          borderRadius: '20px',
          clipPath:
            videoSlotRect.clipTop && videoSlotRect.clipTop > 0
              ? `inset(${Math.round(videoSlotRect.clipTop)}px 0px 0px 0px round 20px)`
              : undefined,
        }
      : {
          position: 'fixed',
          top: '76px',
          right: '8px',
          width: '220px',
          height: '124px',
          zIndex: 2,
          opacity: 0.025,
          pointerEvents: 'none',
        }
    : undefined;

  return (
    <div className={isLiftedViewportHost ? '' : 'w-full space-y-2'}>
      {/* Sub-Audible Background-Play Keep-Alive Audio Session Anchor (native audio thread keeps
          background clock, MediaSession, & YouTube continuity alive even when setInterval throttles) */}
      {effectiveKeepAliveAudioSrc && (
        <audio
          ref={keepAliveAudioRef}
          src={effectiveKeepAliveAudioSrc}
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          onTimeUpdate={() => {
            const nowPerf = performance.now();
            const deltaSec = lastKeepAliveTimeUpdateAtRef.current
              ? Math.max(0, Math.min(2, ((nowPerf - lastKeepAliveTimeUpdateAtRef.current) / 1000) * (playbackRateRef.current || 1)))
              : 0;
            lastKeepAliveTimeUpdateAtRef.current = nowPerf;

            if (
              !document.hidden ||
              !isPlayingRef.current ||
              !backgroundPlayRef.current ||
              explicitUserPauseRef.current ||
              !useYouTubeIframeRef.current ||
              allSourcesFailedRef.current
            ) {
              return;
            }

            const nowMs = Date.now();
            if (nowMs - lastBgHeartbeatAtRef.current >= 4000) {
              lastBgHeartbeatAtRef.current = nowMs;
              sendPlaybackHeartbeatToSW({
                trackId: currentTrack.id,
                isPlaying: true,
                currentTime: embedTimeRef.current,
                duration: embedDurationRef.current || currentTrack.durationSeconds || 240,
              });
            }

            if (ytPlayerStateRef.current === 2 && nowMs - lastBgPlayNudgeAtRef.current >= 2200) {
              lastBgPlayNudgeAtRef.current = nowMs;
              sendYtCommand('playVideo');
            }

            if (
              ytPlayerStateRef.current === 1 &&
              nowMs - lastYtClockSyncAtRef.current >= 1300 &&
              nowMs - lastSeekTimestampRef.current >= 450 &&
              deltaSec > 0
            ) {
              const totalDur = Math.max(
                embedDurationRef.current || currentTrack.durationSeconds || 240,
                1
              );
              const nextTime = embedTimeRef.current + deltaSec;
              if (nextTime < totalDur - 0.5) {
                embedTimeRef.current = nextTime;
                updatePlaybackProgress(nextTime, totalDur);
                latestHandlersRef.current.onTimeUpdate(nextTime, totalDur);
                syncMediaSessionPosition(nextTime, totalDur);
              } else {
                fireTrackEndedOnce();
              }
            }
          }}
          className="fixed bottom-0 left-0 w-px h-px opacity-[0.001] pointer-events-none"
        />
      )}

      {/* Clear Single-Tap Resume & Stream Re-Initialize Banner (Zero Page Refresh) */}
      {(autoplayBlocked || backgroundInterrupted) && !allSourcesFailed && (
        <div
          role="status"
          className={
            isLiftedViewportHost
              ? 'fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] px-3.5 py-2 rounded-2xl kafal-card border border-[var(--accent-primary)]/40 flex items-center justify-between gap-2 shadow-lg animate-fade-in-up'
              : 'px-3.5 py-2 rounded-2xl kafal-card border border-[var(--accent-primary)]/40 flex items-center justify-between gap-2 shadow-sm animate-fade-in-up'
          }
        >
          <span className="text-xs font-semibold kafal-text-primary truncate">
            {backgroundInterrupted
              ? 'Playback interrupted in background'
              : 'Playback paused by browser — tap to resume'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResumeFromAutoplayBlock}
              className="min-h-[34px] px-3 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume</span>
            </button>
            <button
              type="button"
              onClick={() => reinitializeStreamAtCurrentTime(false)}
              title="Re-initialize stream at current position without refreshing"
              className="min-h-[34px] px-2.5 py-1.5 rounded-full kafal-elevated border border-[var(--border-hairline)] text-xs font-semibold kafal-text-primary inline-flex items-center gap-1 cursor-pointer kafal-press"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reconnect</span>
            </button>
          </div>
        </div>
      )}

      {/* Brief Non-Blocking Stream Recovery Notice */}
      {fallbackStatusNotice && (!isLiftedViewportHost || isSheetOpen) && (
        <div
          role="status"
          className={
            isLiftedViewportHost
              ? 'fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] px-3 py-1.5 rounded-xl kafal-highlight-bg text-[11px] font-bold flex items-center justify-between gap-2 shadow-md animate-fade-in-up'
              : 'px-3 py-1.5 rounded-xl kafal-highlight-bg text-[11px] font-bold flex items-center justify-between gap-2 animate-fade-in-up'
          }
        >
          <span className="flex items-center gap-1.5 truncate">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{fallbackStatusNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setFallbackStatusNotice(null)}
            className="opacity-90 hover:opacity-100 text-[10px] font-black shrink-0 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Single Persistent Native <audio> element (NO key prop so mobile background auto-advance stays gesture-unlocked) */}
      <audio
        ref={audioRef}
        playsInline
        preload="auto"
        aria-hidden="true"
        className="fixed bottom-0 left-0 w-px h-px opacity-[0.001] pointer-events-none"
        onLoadedMetadata={(e) => {
          const stream = effectiveAudioStreamRef.current;
          if (!useNativeAudioElementRef.current || !stream) return;
          const el = e.currentTarget;
          if (
            pendingAudioSeekRef.current !== null &&
            pendingAudioSeekRef.current > 0
          ) {
            try {
              el.currentTime = pendingAudioSeekRef.current;
              pendingAudioSeekRef.current = null;
            } catch {
              // ignore
            }
          }
          if (
            !stream.startsWith('data:audio/wav') &&
            el.duration &&
            Number.isFinite(el.duration)
          ) {
            embedDurationRef.current = el.duration;
            updatePlaybackProgress(el.currentTime, el.duration);
            latestHandlersRef.current.onTimeUpdate(
              el.currentTime,
              el.duration
            );
            syncMediaSessionPosition(el.currentTime, el.duration, true);
          }
        }}
        onPlay={() => {
          if (!useNativeAudioElementRef.current || !effectiveAudioStreamRef.current) return;
          hasStartedPlaybackRef.current = true;
          setAutoplayBlocked(false);
          explicitUserPauseRef.current = false;
          void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
          if (
            !isPlayingRef.current &&
            Date.now() - lastUserPlayIntentAtRef.current > 400
          ) {
            latestHandlersRef.current.onSetPlaying?.(true);
          }
        }}
        onPause={(e) => {
          const el = e.currentTarget;
          if (
            !useNativeAudioElementRef.current ||
            !effectiveAudioStreamRef.current ||
            !el.getAttribute('src')
          ) {
            return;
          }
          if (
            !el.ended &&
            isPlayingRef.current &&
            !explicitUserPauseRef.current &&
            (document.hidden || !document.hasFocus() || Date.now() - lastHiddenAtRef.current < 5000)
          ) {
            el.play().catch(() => {
              latestHandlersRef.current.onSetPlaying?.(false);
            });
            return;
          }
          if (
            !el.ended &&
            isPlayingRef.current &&
            Date.now() - lastUserPlayIntentAtRef.current > 400
          ) {
            latestHandlersRef.current.onSetPlaying?.(false);
          }
        }}
        onTimeUpdate={(e) => {
          const stream = effectiveAudioStreamRef.current;
          if (!useNativeAudioElementRef.current || !stream || stream.startsWith('data:audio/wav')) {
            return;
          }
          if (Date.now() - lastSeekTimestampRef.current < 250) {
            return;
          }
          const el = e.currentTarget;
          lastAudioProgressRef.current = el.currentTime;
          embedTimeRef.current = el.currentTime;
          const dur =
            el.duration && Number.isFinite(el.duration)
              ? el.duration
              : embedDurationRef.current || currentTrack.durationSeconds;
          embedDurationRef.current = dur;
          updatePlaybackProgress(el.currentTime, dur);
          latestHandlersRef.current.onTimeUpdate(el.currentTime, dur);
          syncMediaSessionPosition(el.currentTime, dur);
        }}
        onEnded={() => {
          const stream = effectiveAudioStreamRef.current;
          if (!useNativeAudioElementRef.current || !stream || stream.startsWith('data:audio/wav')) {
            return;
          }
          fireTrackEndedOnce();
        }}
        onError={() => {
          const el = audioRef.current;
          if (
            !useNativeAudioElementRef.current ||
            !effectiveAudioStreamRef.current ||
            !el?.getAttribute('src')
          ) {
            return;
          }
          if (isDirectAudioStreamActiveRef.current) {
            fallbackFromDirectAudio();
            return;
          }
          setStreamError(true);
          if (usingPreviewFallback) {
            setUsingPreviewFallback(false);
            setAllSourcesFailed(true);
            latestHandlersRef.current.onSetPlaying?.(false);
          } else if (hasItunesPreview && !effectiveVideoId) {
            setUsingPreviewFallback(true);
            showStatusNotice('Switched to backup audio stream');
          } else if (!effectiveVideoId) {
            setAllSourcesFailed(true);
            latestHandlersRef.current.onSetPlaying?.(false);
          }
        }}
      />

      {/* ALL SOURCES FAILED RECOVERY CARD */}
      {allSourcesFailed ? (
        (!isLiftedViewportHost || isSheetOpen) && (
          <div
            style={
              isLiftedViewportHost && hasVisibleVideoSlot && videoSlotRect
                ? {
                    position: 'fixed',
                    top: `${Math.round(videoSlotRect.top)}px`,
                    left: `${Math.round(videoSlotRect.left)}px`,
                    width: `${Math.round(videoSlotRect.width)}px`,
                    height: `${Math.round(videoSlotRect.height)}px`,
                    zIndex: 57,
                  }
                : undefined
            }
            className={
              isLiftedViewportHost && !hasVisibleVideoSlot
                ? 'fixed top-[max(5rem,calc(env(safe-area-inset-top,0px)+4.5rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] rounded-2xl overflow-hidden kafal-card border border-[var(--border-hairline)] p-4 flex flex-col justify-between gap-2 shadow-xl kafal-text-primary'
                : 'w-full aspect-video rounded-2xl overflow-hidden kafal-card border border-[var(--border-hairline)] p-4 flex flex-col justify-between gap-2 kafal-text-primary'
            }
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md kafal-highlight-bg text-[10px] font-extrabold uppercase tracking-wider">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Stream Unavailable</span>
                </span>
                <h4 className="font-display font-extrabold text-sm truncate mt-1">
                  {currentTrack.title}
                </h4>
                <p className="text-[11px] kafal-text-secondary truncate">
                  {currentTrack.artist} · {getTrackLanguageLabel(currentTrack)}
                </p>
              </div>
              <label className="flex items-center gap-1.5 text-[10px] font-bold cursor-pointer shrink-0 select-none">
                <input
                  type="checkbox"
                  checked={autoAdvanceOnFail}
                  onChange={(e) => setAutoAdvanceOnFail(e.target.checked)}
                  className="kafal-scrubber w-3.5 h-3.5"
                />
                <span>Auto-Skip</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualRetryStream}
                className="px-3 py-1.5 rounded-lg kafal-btn-primary text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>

              <a
                href={directExternalUrl}
                target="_blank"
                rel="noopener"
                className="px-3 py-1.5 rounded-lg kafal-elevated kafal-text-primary text-[11px] font-bold flex items-center gap-1"
              >
                <span>Open YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              {onSkipNext && (
                <button
                  type="button"
                  onClick={onSkipNext}
                  className="px-3 py-1.5 rounded-lg kafal-highlight-bg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <SkipForward className="w-3 h-3 fill-current" />
                  <span>Next Track</span>
                </button>
              )}
            </div>
          </div>
        )
      ) : (
        <>
          {/* SINGLE PERSISTENT YOUTUBE IFRAME:
              One active YouTube embed shared across Video Mode, Audio Mode, and Mini-Player.
              Stays anchored inside the visible viewport (never inside transformed off-screen sheets)
              so background playback continues reliably on tab switch, minimize, and screen lock. */}
          {useYouTubeIframe && cleanEmbedUrl && (
            <div
              style={iframeWrapperStyle}
              onClick={() => {
                if (showInteractiveVideoChrome) {
                  setShowVideoOverlay((prev) => !prev);
                }
              }}
              className={
                isLiftedViewportHost
                  ? showInteractiveVideoChrome
                    ? 'overflow-hidden shadow-2xl bg-black group'
                    : 'overflow-hidden'
                  : isAudioVisualMode
                    ? 'fixed top-[76px] right-2 w-[220px] h-[124px] opacity-[0.025] pointer-events-none z-[2] overflow-hidden'
                    : 'relative w-full aspect-video overflow-hidden rounded-[20px] shadow-2xl bg-black group transition-all duration-300'
              }
            >
              <iframe
                ref={iframeRef}
                key={`kafal-single-yt-player-${cleanRetryNonce}`}
                title={`${currentTrack.title} — ${currentTrack.artist}`}
                src={cleanEmbedUrl}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen={showInteractiveVideoChrome}
                onLoad={handleIframeLoad}
                aria-hidden={!showInteractiveVideoChrome}
                tabIndex={showInteractiveVideoChrome ? 0 : -1}
                className="absolute inset-0 w-full h-full border-0"
              />

              {showInteractiveVideoChrome && recoveringEmbed && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 text-white text-xs z-10">
                  <Loader2 className="w-5 h-5 kafal-highlight-text animate-spin" />
                  <span>Loading video stream...</span>
                </div>
              )}

              {showInteractiveVideoChrome && activeMediaOverride && (
                <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-black/80 backdrop-blur-md text-xs text-white">
                  <span className="font-medium truncate">
                    Playing: {activeMediaOverride.title}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearMediaOverride();
                    }}
                    className="px-2.5 py-0.5 rounded-md kafal-highlight-bg text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Back to Song</span>
                  </button>
                </div>
              )}

              {/* Subtle Interactive Video Viewport Overlay Controls */}
              {showInteractiveVideoChrome && (
                <div
                  className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 pb-2.5 pt-6 flex items-center justify-between gap-2 transition-opacity duration-200 ${
                    showVideoOverlay
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {onPreviousTrack && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviousTrack();
                        }}
                        aria-label="Previous track"
                        className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer kafal-press"
                      >
                        <SkipBack className="w-3.5 h-3.5 fill-current" />
                      </button>
                    )}
                    {onPlayPauseToggle && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayPauseToggle();
                        }}
                        aria-label={isPlaying ? 'Pause' : 'Play'}
                        className="w-9 h-9 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-md cursor-pointer kafal-press"
                      >
                        {isPlaying ? (
                          <Pause className="w-4 h-4 fill-current" />
                        ) : (
                          <Play className="w-4 h-4 fill-current ml-0.5" />
                        )}
                      </button>
                    )}
                    {onSkipNext && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSkipNext();
                        }}
                        aria-label="Next track"
                        className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center cursor-pointer kafal-press"
                      >
                        <SkipForward className="w-3.5 h-3.5 fill-current" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlaybackModeChange('direct-audio');
                    }}
                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer kafal-press"
                  >
                    <Headphones className="w-3 h-3" />
                    <span>Audio</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Standalone Audio Card (only when NOT embedded inside the unified Hero Card) */}
          {isAudioVisualMode && !embeddedAudioMode && (
            <div className="relative w-full overflow-hidden rounded-2xl kafal-card border border-[var(--border-hairline)] p-3.5 transition-all duration-300">
              {artworkFallback && (
                <img
                  src={artworkFallback}
                  alt=""
                  aria-hidden="true"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="absolute inset-0 w-full h-full object-cover opacity-15 blur-xl scale-110 pointer-events-none"
                />
              )}

              <div className="relative z-10 flex items-center gap-3.5">
                <TrackArtwork
                  trackId={currentTrack.id}
                  videoId={effectiveVideoId}
                  thumbnailUrl={currentTrack.thumbnailUrl}
                  region={currentTrack.region}
                  alt={currentTrack.title}
                  artist={currentTrack.artist}
                  isActive={true}
                  isPlaying={isPlaying}
                  showEqualizer={true}
                  className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-xl shrink-0 shadow-md ring-1 ring-black/10 dark:ring-white/10"
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold kafal-sync-pill">
                      {isOffline ? (
                        <>
                          <WifiOff className="w-3 h-3 shrink-0" />
                          <span>
                            {cachedTrackEntry ? 'Offline Vault' : 'Offline Mode'}
                          </span>
                        </>
                      ) : hasOpenAudio ? (
                        <>
                          <Globe className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {currentTrack.sourceName || 'Open Audio'}
                          </span>
                        </>
                      ) : recoveringEmbed ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          <span>Connecting Audio...</span>
                        </>
                      ) : (
                        <>
                          <Headphones className="w-3 h-3 shrink-0" />
                          <span>Audio Mode</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div>
                    <p className="font-display font-bold text-sm kafal-text-primary truncate">
                      {currentTrack.title}
                    </p>
                    <p className="text-xs kafal-text-secondary truncate">
                      {currentTrack.artist}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Compact Offline Notice when embedded inside unified hero card */}
          {isAudioVisualMode &&
            embeddedAudioMode &&
            (!isLiftedViewportHost || isSheetOpen) &&
            isOffline &&
            !cachedTrackEntry &&
            onToggleCacheCurrentTrack &&
            canSaveTrackOffline(currentTrack) &&
            !isCurrentTrackCached && (
              <div
                className={
                  isLiftedViewportHost
                    ? 'fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/15 backdrop-blur-md border border-amber-500/30 text-[11px] shadow-md'
                    : 'flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px]'
                }
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Offline playback ready to save</span>
                </span>
                <button
                  type="button"
                  onClick={onToggleCacheCurrentTrack}
                  className="px-2.5 py-1 rounded-lg kafal-btn-primary text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Save Offline
                </button>
              </div>
            )}
        </>
      )}
    </div>
  );
};
