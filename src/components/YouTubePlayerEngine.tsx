import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  SkipForward,
  WifiOff,
  Youtube,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { canSaveTrackOffline } from '../utils/trackLicensing';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import {
  buildProxiedImageUrl,
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import { getInstantArtwork } from '../utils/instantArtworkResolver';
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
  ResolvedAudioStreamResult,
  ResolvedStreamSource,
  clearAudioResolutionDiagnostics,
  getLastAudioResolutionDiagnostics,
  invalidateCachedResolvedStream,
  isResolvedStreamFresh,
} from '../services/audioResolver';
import {
  healBrokenTrackStream,
  markStreamUrlFailed,
  resolveWithAutoHeal,
} from '../services/streamAutoHealer';
import type { AudioFailureTier } from '../utils/playbackIssuesStore';
import {
  AudioDspSettings,
  readAudioDspSettings,
  sharedAudioDspEngine,
  subscribeAudioDspSettings,
} from '../services/audioDspEngine';
import {
  resetPlaybackProgress,
  setPlaybackBuffering,
  updatePlaybackProgress,
} from '../utils/playbackProgressStore';
import {
  markTrackFirstSound,
  markTrackResolveDone,
  preconnectStreamOrigin,
} from '../services/playbackWarmup';
import { EqualizerPreset } from '../utils/audioEqualizer';
import {
  YouTubeFallbackResult,
  buildYouTubeMusicSearchUrl,
  resolveYouTubeFallback,
  loadYouTubeIframeApi,
} from '../services/youtubeFallback';
import { YouTubeFallbackEmbed } from './YouTubeFallbackEmbed';
import { audioEngine } from '../playback/audioEngine';
import {
  getCanonicalTrackKey,
  verifyResolvedMatchesTrack,
} from '../playback/trackKey';

export type PlaybackMode = 'direct-audio' | 'youtube-fallback';

function isAutoplayBlockedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = String((err as { name?: string }).name || '');
  const message = String(
    (err as { message?: string }).message || ''
  ).toLowerCase();
  return (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    message.includes('autoplay') ||
    message.includes("user didn't interact") ||
    message.includes('not allowed')
  );
}

export interface YouTubePlayerEngineProps {
  currentTrack: Track;
  nextTrack?: Track | null;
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
  onAutoSkipNext?: () => void;
  onPlayMusicVideo?: (track: Track) => void;
  playbackTrigger?: 'user-tap' | 'natural-end' | 'auto-skip';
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
  embeddedAudioMode?: boolean;
  isSheetOpen?: boolean;
  audioQuality?: '96kbps' | '192kbps' | '320kbps';
  eqPreset?: EqualizerPreset;
  eqBands?: number[];
  onWebAudioEqActiveChange?: (active: boolean) => void;
  onStreamToast?: (message: string) => void;
  forceYouTubeFallback?: { trackId: string; nonce: number } | null;
  onFallbackStateChange?: (
    active: boolean,
    info?: YouTubeFallbackResult | null
  ) => void;
  onExpandFullPlayer?: () => void;
  onResolvedAudioSourceChange?: (info: {
    source: ResolvedStreamSource | 'youtube-fallback' | null;
    label: string | null;
  }) => void;
  manualVersionOverride?: {
    trackId: string;
    kind: 'audio' | 'youtube';
    audio?: ResolvedAudioStreamResult;
    youtube?: YouTubeFallbackResult;
    nonce: number;
  } | null;
  onOpenVersionPicker?: (track: Track) => void;
  showYouTubeVideoDrawer?: boolean;
  onHideYouTubeVideoDrawer?: () => void;
}

export const YouTubePlayerEngine: React.FC<YouTubePlayerEngineProps> = ({
  currentTrack,
  nextTrack = null,
  isPlaying,
  volume,
  isMuted,
  playbackRate,
  seekRequest,
  activeMediaOverride,
  onTimeUpdate,
  onTrackEnded,
  onSkipNext,
  onAutoSkipNext,
  onPlayMusicVideo,
  playbackTrigger = 'user-tap',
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
  audioQuality = '320kbps',
  onWebAudioEqActiveChange,
  onStreamToast,
  forceYouTubeFallback = null,
  onFallbackStateChange,
  onExpandFullPlayer,
  onResolvedAudioSourceChange,
  manualVersionOverride = null,
  onOpenVersionPicker,
  showYouTubeVideoDrawer = false,
  onHideYouTubeVideoDrawer,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [boundAudioEl, setBoundAudioEl] = useState<HTMLAudioElement | null>(null);

  const [resolvedResult, setResolvedResult] =
    useState<ResolvedAudioStreamResult | null>(null);
  const [isResolvingStream, setIsResolvingStream] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const handledManualOverrideNonceRef = useRef<number>(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [backgroundInterrupted, setBackgroundInterrupted] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [fallbackStatusNotice, setFallbackStatusNotice] = useState<string | null>(
    null
  );
  const [ytFallbackResult, setYtFallbackResult] =
    useState<YouTubeFallbackResult | null>(null);
  const [isResolvingYtFallback, setIsResolvingYtFallback] = useState(false);
  const [autoAdvanceOnFail, setAutoAdvanceOnFail] = useState(true);
  const [dspSettings, setDspSettings] = useState<AudioDspSettings>(() =>
    readAudioDspSettings()
  );
  const attemptedYtFallbackForTransitionRef = useRef<number>(-1);
  const ytFallbackActiveRef = useRef<boolean>(false);
  ytFallbackActiveRef.current = Boolean(ytFallbackResult);
  const handledForceYtNonceRef = useRef<number>(0);

  const trackTransitionIdRef = useRef<number>(0);
  const loadedStreamUrlRef = useRef<string>('');
  const preloadedNextIdRef = useRef<string | null>(null);
  const preloadedDeckReadyTrackIdRef = useRef<string | null>(null);
  const preloadedResultMapRef = useRef<
    Map<string, ResolvedAudioStreamResult>
  >(new Map());
  const refreshingPreloadTrackIdRef = useRef<string | null>(null);
  const crossfadedTrackIdRef = useRef<string | null>(null);
  const pendingAdoptedDeckElRef = useRef<HTMLAudioElement | null>(null);
  const hasTriggeredCrossfadeRef = useRef<boolean>(false);
  const hasEndedForSessionRef = useRef<boolean>(false);
  const trackLoadedAtRef = useRef<number>(Date.now());
  const isTearingDownRef = useRef<boolean>(false);
  const ytPrewarmDelayTimerRef = useRef<number | null>(null);
  const noticeTimeoutRef = useRef<number | null>(null);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const audioStallTimerRef = useRef<number | null>(null);
  const consecutiveAutoSkipCountRef = useRef<number>(0);
  const autoAdvanceOnFailRef = useRef<boolean>(autoAdvanceOnFail);
  autoAdvanceOnFailRef.current = autoAdvanceOnFail;
  const lastAudioProgressRef = useRef<number>(0);
  const currentTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(currentTrack.durationSeconds || 240);
  const pendingAudioSeekRef = useRef<number | null>(null);
  const lastSeekTimestampRef = useRef<number>(0);
  const lastPositionStateSyncRef = useRef<number>(0);
  const hasStartedPlaybackRef = useRef<boolean>(false);
  const explicitUserPauseRef = useRef<boolean>(false);
  const wasPlayingBeforeHideRef = useRef<boolean>(false);
  const lastUserPlayIntentAtRef = useRef<number>(0);
  const lastHiddenAtRef = useRef<number>(0);
  const healAttemptsUsedRef = useRef<number>(0);
  const isHealingRef = useRef<boolean>(false);
  const interruptedByNetworkRef = useRef<{
    trackId: string;
    resumePosSec: number;
  } | null>(null);
  const ytPrewarmPromiseRef = useRef<{
    transitionId: number;
    promise: Promise<YouTubeFallbackResult | null>;
  } | null>(null);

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
  const streamErrorRef = useRef<boolean>(streamError);
  streamErrorRef.current = streamError;
  const dspSettingsRef = useRef<AudioDspSettings>(dspSettings);
  dspSettingsRef.current = dspSettings;
  const currentTrackRef = useRef<Track>(currentTrack);
  currentTrackRef.current = currentTrack;
  const resolvedResultRef = useRef<ResolvedAudioStreamResult | null>(resolvedResult);
  resolvedResultRef.current = resolvedResult;
  const isNativeApp = isNativeCapacitorPlatform();

  const latestHandlersRef = useRef({
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onAutoSkipNext,
    onPlayMusicVideo,
    onTrackEnded,
    onSeek,
    onTimeUpdate,
    onStreamToast,
    onPlayerError,
    onWebAudioEqActiveChange,
    onFallbackStateChange,
  });
  latestHandlersRef.current = {
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onAutoSkipNext,
    onPlayMusicVideo,
    onTrackEnded,
    onSeek,
    onTimeUpdate,
    onStreamToast,
    onPlayerError,
    onWebAudioEqActiveChange,
    onFallbackStateChange,
  };
  const playbackTriggerRef = useRef<'user-tap' | 'natural-end' | 'auto-skip'>(
    playbackTrigger
  );
  playbackTriggerRef.current = playbackTrigger;

  useEffect(() => {
    if (playbackTrigger === 'user-tap') {
      consecutiveAutoSkipCountRef.current = 0;
    }
  }, [playbackTrigger, currentTrack.id]);

  useEffect(() => {
    const unsubSettings = subscribeAudioDspSettings((next) => {
      setDspSettings(next);
    });
    const unsubStatus = sharedAudioDspEngine.subscribeStatus((status) => {
      latestHandlersRef.current.onWebAudioEqActiveChange?.(status.isDspActive);
    });
    return () => {
      unsubSettings();
      unsubStatus();
    };
  }, []);

  // Pre-warm YouTube IFrame API on mount so the 0-opacity background player initializes instantly if needed
  useEffect(() => {
    if (!isOffline) {
      void loadYouTubeIframeApi().catch(() => {});
    }
  }, [isOffline]);

  // Graceful network recovery: automatically resume from exact saved position when back online
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      const pending = interruptedByNetworkRef.current;
      if (!pending || pending.trackId !== currentTrackRef.current.id) return;
      interruptedByNetworkRef.current = null;
      pendingAudioSeekRef.current = pending.resumePosSec;
      healAttemptsUsedRef.current = 0;
      setStreamError(false);
      showStatusNotice('Back online — resuming playback');
      audioEngine.recordEvent(
        'network-online-recover',
        `resumePos=${pending.resumePosSec.toFixed(1)}s`,
        getCanonicalTrackKey(currentTrackRef.current)
      );
      setRetryNonce((n) => n + 1);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const showStatusNotice = useCallback((msg: string) => {
    setFallbackStatusNotice(msg);
    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setFallbackStatusNotice(null);
    }, 3200);
  }, []);

  const clearTimers = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (audioStallTimerRef.current) {
      window.clearTimeout(audioStallTimerRef.current);
      audioStallTimerRef.current = null;
    }
    if (ytPrewarmDelayTimerRef.current) {
      window.clearTimeout(ytPrewarmDelayTimerRef.current);
      ytPrewarmDelayTimerRef.current = null;
    }
  }, []);

  const stopAllDecksCleanly = useCallback(() => {
    isTearingDownRef.current = true;
    clearTimers();
    loadedStreamUrlRef.current = '';
    sharedAudioDspEngine.stopAllDecks();
    audioRef.current = null;
    setBoundAudioEl(null);
  }, [clearTimers]);

  useEffect(() => {
    lastUserPlayIntentAtRef.current = Date.now();
    if (isPlaying) {
      explicitUserPauseRef.current = false;
      setAutoplayBlocked(false);
      setBackgroundInterrupted(false);
    } else {
      explicitUserPauseRef.current = true;
      wasPlayingBeforeHideRef.current = false;
    }
  }, [isPlaying, currentTrack.id]);

  useEffect(() => {
    return () => {
      trackTransitionIdRef.current += 1;
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
      mediaSessionService.syncNativeBackgroundKeepAlive(false);
      void mediaSessionService.setPlaybackState({ playbackState: 'none' });
      stopAllDecksCleanly();
    };
  }, [stopAllDecksCleanly]);

  const syncMediaSessionPosition = useCallback(
    (pos: number, dur: number, force = false) => {
      const now = Date.now();
      if (!force && now - lastPositionStateSyncRef.current < 1000) return;
      if (!Number.isFinite(dur) || dur <= 0) return;
      lastPositionStateSyncRef.current = now;
      const safePos = Math.max(0, Math.min(pos, dur));
      const safeRate = Math.max(0.25, playbackRateRef.current || 1);

      void mediaSessionService.setPositionState({
        duration: Math.max(1, dur),
        playbackRate: safeRate,
        position: safePos,
      });
    },
    []
  );

  const fireTrackEndedOnce = useCallback(() => {
    if (isTearingDownRef.current || hasEndedForSessionRef.current) return;
    if (Date.now() - trackLoadedAtRef.current < 1200) return;
    hasEndedForSessionRef.current = true;
    currentTimeRef.current = 0;
    latestHandlersRef.current.onTrackEnded();
  }, []);

  const triggerFailureOrAutoSkip = useCallback(
    (
      reason: 'stalled' | 'unavailable',
      transitionId: number,
      extraTiers: AudioFailureTier[] = []
    ) => {
      if (transitionId !== trackTransitionIdRef.current) return;
      clearTimers();
      setIsResolvingStream(false);
      setStreamError(true);

      const activeTrack = currentTrackRef.current;
      const diag = getLastAudioResolutionDiagnostics(activeTrack.id);
      const failedTiers = Array.from(
        new Set<AudioFailureTier>([...(diag?.failedTiers || []), ...extraTiers])
      );
      const detailedReason =
        diag?.reason ||
        (reason === 'stalled'
          ? 'Audio stream stalled during playback'
          : 'Audio stream unavailable across all tiers');

      latestHandlersRef.current.onPlayerError?.(
        reason === 'stalled' ? 'stream_stalled' : 'stream_unavailable',
        {
          trackId: activeTrack.id,
          title: activeTrack.title,
          artist: activeTrack.artist,
          reason: detailedReason,
          failedTiers,
          youtubeId: activeTrack.youtubeId,
          playbackTrigger: playbackTriggerRef.current,
        }
      );

      const finishWithoutFallback = (extraFailTiers: AudioFailureTier[] = []) => {
        if (transitionId !== trackTransitionIdRef.current) return;
        setIsResolvingYtFallback(false);
        setYtFallbackResult(null);
        latestHandlersRef.current.onFallbackStateChange?.(false, null);
        setStreamError(true);

        if (extraFailTiers.length > 0) {
          latestHandlersRef.current.onPlayerError?.('youtube_fallback_unavailable', {
            trackId: activeTrack.id,
            title: activeTrack.title,
            artist: activeTrack.artist,
            reason: `${detailedReason}; YouTube fallback returned no playable match`,
            failedTiers: Array.from(new Set<AudioFailureTier>([...failedTiers, ...extraFailTiers])),
            youtubeId: activeTrack.youtubeId,
            playbackTrigger: playbackTriggerRef.current,
          });
        }

        // Never blind auto-skip or silently substitute a fuzzy YouTube search result on error:
        // retry once with a fresh URL (in attemptSilentHealAndRecover), then surface explicit Retry state.
        audioEngine.recordEvent(
          'error',
          `${failedTiers.join(',') || 'stream'}`,
          getCanonicalTrackKey(activeTrack),
          {
            code: reason === 'stalled' ? 'STREAM_STALLED' : 'STREAM_UNAVAILABLE',
            reason: detailedReason,
          }
        );
        latestHandlersRef.current.onSetPlaying?.(false);
        const stopMsg =
          reason === 'stalled'
            ? 'Stream stalled — tap Retry to reload'
            : 'Exact match unavailable — tap Retry or pick another version';
        showStatusNotice(stopMsg);
      };

      // Reuse the parallel YouTube lookup already started at track selection for instant handoff
      if (
        !isOffline &&
        attemptedYtFallbackForTransitionRef.current !== transitionId
      ) {
        attemptedYtFallbackForTransitionRef.current = transitionId;
        setIsResolvingYtFallback(true);
        setStreamError(false);

        const ytLookupPromise =
          ytPrewarmPromiseRef.current?.transitionId === transitionId
            ? ytPrewarmPromiseRef.current.promise
            : resolveYouTubeFallback(activeTrack);

        void ytLookupPromise
          .then((ytMatch) => {
            if (transitionId !== trackTransitionIdRef.current) return;
            setIsResolvingYtFallback(false);
            if (ytMatch?.videoId) {
              isTearingDownRef.current = false;
              latestHandlersRef.current.onWebAudioEqActiveChange?.(false);
              setStreamError(false);
              setPlaybackBuffering(false, activeTrack.id);
              setYtFallbackResult(ytMatch);
              markTrackResolveDone(
                getCanonicalTrackKey(activeTrack),
                'youtube_fallback',
                ytMatch.source || 'youtube'
              );
              latestHandlersRef.current.onFallbackStateChange?.(true, ytMatch);
              latestHandlersRef.current.onSetPlaying?.(true);
              audioEngine.recordEvent(
                'yt-auto-fallback',
                `videoId=${ytMatch.videoId} source=${ytMatch.source}`,
                getCanonicalTrackKey(activeTrack)
              );
              return;
            }
            finishWithoutFallback(['youtube_fallback']);
          })
          .catch(() => {
            if (transitionId === trackTransitionIdRef.current) {
              finishWithoutFallback(['youtube_fallback']);
            }
          });
        return;
      }

      finishWithoutFallback();
    },
    [clearTimers, isOffline, showStatusNotice]
  );

  const attemptSilentHealAndRecover = useCallback(
    async (
      reason: 'stalled' | 'unavailable',
      failedUrl: string,
      transitionId: number
    ) => {
      if (transitionId !== trackTransitionIdRef.current) return;
      if (isHealingRef.current) return;

      const resumePos = Math.max(0, currentTimeRef.current || 0);
      const browserOffline =
        isOffline ||
        (typeof navigator !== 'undefined' &&
          typeof navigator.onLine === 'boolean' &&
          !navigator.onLine);

      if (browserOffline) {
        interruptedByNetworkRef.current = {
          trackId: currentTrackRef.current.id,
          resumePosSec: resumePos,
        };
        audioEngine.recordEvent(
          'offline-wait',
          `savedPos=${resumePos.toFixed(1)}s`,
          getCanonicalTrackKey(currentTrackRef.current)
        );
        showStatusNotice('Connection lost — will resume when back online');
        latestHandlersRef.current.onSetPlaying?.(false);
        return;
      }

      if (
        healAttemptsUsedRef.current >= 2 ||
        failedUrl.startsWith('blob:') ||
        failedUrl.startsWith('data:audio/wav')
      ) {
        triggerFailureOrAutoSkip(reason, transitionId, ['html5_audio']);
        return;
      }

      isHealingRef.current = true;
      const attemptNum = healAttemptsUsedRef.current + 1;
      healAttemptsUsedRef.current = attemptNum;
      const trackKey = getCanonicalTrackKey(currentTrackRef.current);
      const backoffMs = attemptNum === 1 ? 350 : 1000;
      audioEngine.recordEvent(
        'retry',
        `reason=${reason} attempt=${attemptNum} delay=${backoffMs}ms pos=${resumePos.toFixed(1)}s`,
        trackKey
      );
      markStreamUrlFailed(currentTrackRef.current.id, failedUrl);

      if (attemptNum > 1) {
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, backoffMs);
        });
        if (transitionId !== trackTransitionIdRef.current) {
          isHealingRef.current = false;
          return;
        }
      }

      try {
        const healed = await healBrokenTrackStream(
          currentTrackRef.current,
          failedUrl,
          {
            preferredQuality: audioQuality,
            maxAlternates: 2,
          }
        );

        if (transitionId !== trackTransitionIdRef.current) return;

        if (healed?.streamUrl && healed.streamUrl !== failedUrl) {
          // Preserve exact listening position when recovering mid-track
          if (resumePos > 1) {
            pendingAudioSeekRef.current = resumePos;
          }
          audioEngine.recordEvent(
            'retry-ok',
            `source=${healed.source} quality=${healed.quality || 'auto'} resume=${resumePos.toFixed(1)}s`,
            trackKey
          );
          setStreamError(false);
          setResolvedResult(healed);
          return;
        }
      } catch {
        // Fall through to fallback / retry notice
      } finally {
        isHealingRef.current = false;
      }

      if (transitionId === trackTransitionIdRef.current) {
        triggerFailureOrAutoSkip(reason, transitionId, ['html5_audio', 'alternates']);
      }
    },
    [audioQuality, isOffline, triggerFailureOrAutoSkip, showStatusNotice]
  );

  const scheduleAudioStallWatchdog = useCallback(
    (el: HTMLAudioElement) => {
      if (
        !isPlayingRef.current ||
        streamErrorRef.current ||
        !loadedStreamUrlRef.current ||
        loadedStreamUrlRef.current.startsWith('data:audio/wav')
      ) {
        return;
      }
      if (audioStallTimerRef.current) return;
      const transitionId = trackTransitionIdRef.current;
      const startPos = el.currentTime;
      const activeUrl = loadedStreamUrlRef.current;
      audioStallTimerRef.current = window.setTimeout(() => {
        audioStallTimerRef.current = null;
        if (transitionId !== trackTransitionIdRef.current) return;
        if (!isPlayingRef.current || streamErrorRef.current) return;
        const stillStalled =
          !el.paused && Math.abs(el.currentTime - startPos) < 0.15;
        if (!stillStalled) return;
        void attemptSilentHealAndRecover('stalled', activeUrl, transitionId);
      }, 6500);
    },
    [attemptSilentHealAndRecover]
  );

  // =========================================================================
  // TRACK RESOLUTION LIFECYCLE (Crossfade Adoption -> Offline -> Preload -> Auto-Healed Resolver)
  // =========================================================================
  useEffect(() => {
    const transitionId = ++trackTransitionIdRef.current;
    let cancelled = false;

    // Seamless Dual-Deck Adoption: adopt the already-buffered second hidden audio
    // player on BOTH automatic crossfade AND manual Next/skip taps!
    const activeTrackKey = getCanonicalTrackKey(currentTrack);
    const canAdoptWarmStandby =
      retryNonce === 0 &&
      !activeMediaOverride &&
      !isOffline &&
      (crossfadedTrackIdRef.current === currentTrack.id ||
        preloadedDeckReadyTrackIdRef.current === currentTrack.id);

    if (canAdoptWarmStandby) {
      const preloadedMeta = preloadedResultMapRef.current.get(currentTrack.id) || null;
      const isFreshOrAlreadyCrossfaded =
        crossfadedTrackIdRef.current === currentTrack.id ||
        !preloadedMeta ||
        isResolvedStreamFresh(preloadedMeta, 15_000);

      if (isFreshOrAlreadyCrossfaded) {
        const wasCrossfaded = crossfadedTrackIdRef.current === currentTrack.id;
        crossfadedTrackIdRef.current = null;
        hasEndedForSessionRef.current = false;
        hasTriggeredCrossfadeRef.current = false;
        trackLoadedAtRef.current = Date.now();
        preloadedNextIdRef.current = null;
        preloadedDeckReadyTrackIdRef.current = null;
        refreshingPreloadTrackIdRef.current = null;
        healAttemptsUsedRef.current = 0;
        isHealingRef.current = false;
        isTearingDownRef.current = false;
        preloadedResultMapRef.current.delete(currentTrack.id);

        const adoptedEl = wasCrossfaded
          ? pendingAdoptedDeckElRef.current ||
            sharedAudioDspEngine.getIncomingDeckAudioElement() ||
            sharedAudioDspEngine.getActiveAudioElement()
          : sharedAudioDspEngine.startCrossfadeToStandby(0.05);
        pendingAdoptedDeckElRef.current = null;

        if (adoptedEl) {
          if (preloadedMeta?.streamUrl) {
            loadedStreamUrlRef.current = preloadedMeta.streamUrl;
            setResolvedResult(preloadedMeta);
          } else if (adoptedEl.currentSrc || adoptedEl.src) {
            loadedStreamUrlRef.current = adoptedEl.currentSrc || adoptedEl.src;
          }
          audioRef.current = adoptedEl;
          setBoundAudioEl(adoptedEl);
          setIsResolvingStream(false);
          setStreamError(false);
          setPlaybackBuffering(false, currentTrack.id);
          markTrackResolveDone(
            activeTrackKey,
            'standby_deck',
            preloadedMeta?.source || 'preloaded'
          );
          if (!wasCrossfaded && isPlayingRef.current) {
            try {
              adoptedEl.currentTime = 0;
            } catch {
              // ignore if metadata pending
            }
            void adoptedEl.play().catch(() => {});
          }
          updatePlaybackProgress(
            adoptedEl.currentTime || 0,
            durationRef.current || currentTrack.durationSeconds || 240,
            currentTrack.id
          );
          return;
        }
      } else {
        // Preloaded URL expired — drop it so a fresh link is fetched below
        preloadedResultMapRef.current.delete(currentTrack.id);
        preloadedDeckReadyTrackIdRef.current = null;
      }
    }

    stopAllDecksCleanly();
    pendingAdoptedDeckElRef.current = null;
    hasEndedForSessionRef.current = false;
    hasTriggeredCrossfadeRef.current = false;
    crossfadedTrackIdRef.current = null;
    trackLoadedAtRef.current = Date.now();
    currentTimeRef.current = 0;
    durationRef.current = currentTrack.durationSeconds || 240;
    pendingAudioSeekRef.current = null;
    lastAudioProgressRef.current = 0;
    preloadedNextIdRef.current = null;
    preloadedDeckReadyTrackIdRef.current = null;
    healAttemptsUsedRef.current = 0;
    isHealingRef.current = false;

    setStreamError(false);
    setAutoplayBlocked(false);
    setBackgroundInterrupted(false);
    setFallbackStatusNotice(null);
    setYtFallbackResult(null);
    setIsResolvingYtFallback(false);
    latestHandlersRef.current.onFallbackStateChange?.(false, null);

    resetPlaybackProgress(
      currentTrack.durationSeconds || 240,
      currentTrack.id
    );
    latestHandlersRef.current.onTimeUpdate(0, currentTrack.durationSeconds || 240);

    Promise.resolve().then(() => {
      if (transitionId === trackTransitionIdRef.current) {
        isTearingDownRef.current = false;
      }
    });

    // Offline Vault cached track
    if (isOffline && cachedTrackEntry?.audioDataUri) {
      markTrackResolveDone(activeTrackKey, 'offline_cache', 'offline');
      setResolvedResult({
        streamUrl: cachedTrackEntry.audioDataUri,
        source: 'offline',
        quality: 'offline',
        artworkUrl: currentTrack.thumbnailUrl,
        title: currentTrack.title,
        artist: currentTrack.artist,
        durationSeconds: currentTrack.durationSeconds,
        timestamp: Date.now(),
      });
      setPlaybackBuffering(false, currentTrack.id);
      setIsResolvingStream(false);
      return;
    }

    if (
      isOffline &&
      !cachedTrackEntry?.audioDataUri &&
      !currentTrack.audioUrl?.startsWith('blob:')
    ) {
      setResolvedResult(null);
      setPlaybackBuffering(false, currentTrack.id);
      setIsResolvingStream(false);
      setStreamError(true);
      latestHandlersRef.current.onSetPlaying?.(false);
      latestHandlersRef.current.onPlayerError?.('offline_unavailable', {
        trackId: currentTrack.id,
        title: currentTrack.title,
        artist: currentTrack.artist,
        reason: 'Track not cached for offline playback',
        failedTiers: ['offline'],
        youtubeId: currentTrack.youtubeId,
      });
      return;
    }

    // Gapless handoff: reuse prefetched URL only if it has not expired
    const preloadedCandidate =
      retryNonce === 0 && !activeMediaOverride
        ? preloadedResultMapRef.current.get(currentTrack.id) || null
        : null;
    if (preloadedCandidate && isResolvedStreamFresh(preloadedCandidate, 15_000)) {
      preloadedResultMapRef.current.delete(currentTrack.id);
      preconnectStreamOrigin(preloadedCandidate.streamUrl);
      markTrackResolveDone(activeTrackKey, 'prefetched_url', preloadedCandidate.source);
      setPlaybackBuffering(true, currentTrack.id);
      setResolvedResult(preloadedCandidate);
      setIsResolvingStream(false);
      return;
    }
    if (preloadedCandidate) {
      preloadedResultMapRef.current.delete(currentTrack.id);
    }

    // Manual One-Tap "Try YouTube": jump directly to Priority 2 for this track
    if (
      forceYouTubeFallback &&
      forceYouTubeFallback.trackId === currentTrack.id &&
      forceYouTubeFallback.nonce !== handledForceYtNonceRef.current
    ) {
      handledForceYtNonceRef.current = forceYouTubeFallback.nonce;
      attemptedYtFallbackForTransitionRef.current = transitionId;
      setResolvedResult(null);
      setIsResolvingStream(false);
      setIsResolvingYtFallback(true);
      showStatusNotice('Searching YouTube Music fallback...');

      resolveYouTubeFallback(currentTrack)
        .then((ytMatch) => {
          if (cancelled || transitionId !== trackTransitionIdRef.current) return;
          setIsResolvingYtFallback(false);
          if (ytMatch) {
            isTearingDownRef.current = false;
            latestHandlersRef.current.onWebAudioEqActiveChange?.(false);
            setStreamError(false);
            setYtFallbackResult(ytMatch);
            latestHandlersRef.current.onFallbackStateChange?.(true, ytMatch);
            latestHandlersRef.current.onSetPlaying?.(true);
            showStatusNotice('Playing via YouTube Fallback');
          } else {
            setStreamError(true);
            latestHandlersRef.current.onSetPlaying?.(false);
            showStatusNotice('No YouTube Music match found');
          }
        })
        .catch(() => {
          if (!cancelled && transitionId === trackTransitionIdRef.current) {
            setIsResolvingYtFallback(false);
            setStreamError(true);
            latestHandlersRef.current.onSetPlaying?.(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }

    // Manual "Wrong Song? Pick Version" override for this track
    if (
      manualVersionOverride &&
      manualVersionOverride.trackId === currentTrack.id &&
      manualVersionOverride.nonce !== handledManualOverrideNonceRef.current
    ) {
      handledManualOverrideNonceRef.current = manualVersionOverride.nonce;
      clearTimers();
      stopAllDecksCleanly();
      isTearingDownRef.current = false;
      hasEndedForSessionRef.current = false;
      trackLoadedAtRef.current = Date.now();
      setStreamError(false);
      setIsResolvingStream(false);
      setIsResolvingYtFallback(false);

      if (manualVersionOverride.kind === 'youtube' && manualVersionOverride.youtube) {
        attemptedYtFallbackForTransitionRef.current = transitionId;
        setResolvedResult(null);
        setYtFallbackResult(manualVersionOverride.youtube);
        latestHandlersRef.current.onWebAudioEqActiveChange?.(false);
        latestHandlersRef.current.onFallbackStateChange?.(
          true,
          manualVersionOverride.youtube
        );
        latestHandlersRef.current.onSetPlaying?.(true);
        showStatusNotice('Playing selected YouTube version');
        return () => {
          cancelled = true;
        };
      }

      if (manualVersionOverride.kind === 'audio' && manualVersionOverride.audio) {
        setYtFallbackResult(null);
        latestHandlersRef.current.onFallbackStateChange?.(false, null);
        setResolvedResult(manualVersionOverride.audio);
        latestHandlersRef.current.onSetPlaying?.(true);
        showStatusNotice(
          `Playing selected ${
            manualVersionOverride.audio.source === 'audius' ? 'Audius' : 'JioSaavn'
          } version`
        );
        return () => {
          cancelled = true;
        };
      }
    }

    setResolvedResult(null);
    setIsResolvingStream(true);
    setPlaybackBuffering(true, currentTrack.id);
    audioEngine.recordEvent(
      'resolve-start',
      `${currentTrack.title} (${audioQuality}) retry=${retryNonce}`,
      activeTrackKey
    );

    // Give direct audio 100% network priority on tap: defer YouTube fallback prewarm
    // by 600ms and skip it if audio has already started playing.
    ytPrewarmPromiseRef.current = null;
    if (!isOffline) {
      ytPrewarmDelayTimerRef.current = window.setTimeout(() => {
        ytPrewarmDelayTimerRef.current = null;
        if (cancelled || transitionId !== trackTransitionIdRef.current) return;
        const activeEl = audioRef.current;
        if (activeEl && !activeEl.paused && activeEl.readyState >= 3) return;
        void loadYouTubeIframeApi().catch(() => {});
        const prewarmPromise = resolveYouTubeFallback(currentTrack).catch(() => null);
        ytPrewarmPromiseRef.current = { transitionId, promise: prewarmPromise };
      }, 600);
    }

    resolveWithAutoHeal(currentTrack, {
      preferredQuality: audioQuality,
      skipCache: retryNonce > 0,
      maxAlternates: 2,
      forceQueryTitle:
        activeMediaOverride?.searchQuery || activeMediaOverride?.title,
    })
      .then((res) => {
        if (cancelled || transitionId !== trackTransitionIdRef.current) {
          audioEngine.recordEvent(
            'stale-drop',
            `dropped stale resolution seq=${transitionId}`,
            activeTrackKey
          );
          return;
        }
        if (res?.streamUrl) {
          if (
            !verifyResolvedMatchesTrack(currentTrack, {
              title: res.title,
              artist: res.artist,
              source: res.source,
            })
          ) {
            audioEngine.recordEvent(
              'mismatch-drop',
              `resolved "${res.title || ''}" did not match "${currentTrack.title}"`,
              activeTrackKey,
              {
                code: 'TRACK_KEY_MISMATCH',
                reason: 'Rejected mismatched stream candidate',
              }
            );
            setResolvedResult(null);
            triggerFailureOrAutoSkip('unavailable', transitionId);
            return;
          }
          const stamped: ResolvedAudioStreamResult = {
            ...res,
            timestamp: res.timestamp || Date.now(),
          };
          preconnectStreamOrigin(stamped.streamUrl);
          markTrackResolveDone(
            activeTrackKey,
            stamped.streamUrl.startsWith('blob:') ? 'local_file' : 'live_resolve',
            stamped.source
          );
          audioEngine.recordEvent(
            'resolve-ok',
            `source=${stamped.source} quality=${stamped.quality || 'auto'}`,
            activeTrackKey
          );
          setResolvedResult(stamped);
          setStreamError(false);
        } else {
          audioEngine.recordEvent(
            'resolve-miss',
            'no exact playable stream',
            activeTrackKey,
            { code: 'NO_EXACT_MATCH', reason: 'All exact sources missed or timed out' }
          );
          setResolvedResult(null);
          triggerFailureOrAutoSkip('unavailable', transitionId);
        }
      })
      .catch((err) => {
        if (!cancelled && transitionId === trackTransitionIdRef.current) {
          const reasonMsg = err instanceof Error ? err.message : 'resolver threw';
          audioEngine.recordEvent(
            'resolve-error',
            'resolver threw',
            activeTrackKey,
            { code: 'RESOLVE_ERROR', reason: reasonMsg }
          );
          setResolvedResult(null);
          triggerFailureOrAutoSkip('unavailable', transitionId);
        }
      })
      .finally(() => {
        if (!cancelled && transitionId === trackTransitionIdRef.current) {
          setIsResolvingStream(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack.id,
    currentTrack.audioUrl,
    currentTrack.previewUrl,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.durationSeconds,
    currentTrack.thumbnailUrl,
    manualVersionOverride?.nonce,
    manualVersionOverride?.trackId,
    isOffline,
    cachedTrackEntry?.audioDataUri,
    audioQuality,
    retryNonce,
    activeMediaOverride?.title,
    activeMediaOverride?.searchQuery,
    stopAllDecksCleanly,
    triggerFailureOrAutoSkip,
    forceYouTubeFallback?.trackId,
    forceYouTubeFallback?.nonce,
    showStatusNotice,
  ]);

  const effectiveAudioStream = resolvedResult?.streamUrl || null;
  const effectiveAudioStreamRef = useRef<string | null>(effectiveAudioStream);
  effectiveAudioStreamRef.current = effectiveAudioStream;

  // =========================================================================
  // CORS-SAFE DUAL-DECK AUDIO LOADER & PLAY / PAUSE CONTROL
  // =========================================================================
  useEffect(() => {
    let cancelled = false;
    const transitionId = trackTransitionIdRef.current;

    if (!effectiveAudioStream || streamError || ytFallbackResult) {
      if (loadedStreamUrlRef.current) {
        loadedStreamUrlRef.current = '';
        sharedAudioDspEngine.stopAllDecks();
        audioRef.current = null;
        setBoundAudioEl(null);
      }
      return;
    }

    const activeDeckId =
      sharedAudioDspEngine.getStandbyDeckId() === 'A' ? 'B' : 'A';
    const alreadyLoadedOnActive =
      loadedStreamUrlRef.current === effectiveAudioStream &&
      audioRef.current === sharedAudioDspEngine.getActiveAudioElement();

    if (!alreadyLoadedOnActive) {
      loadedStreamUrlRef.current = effectiveAudioStream;
      sharedAudioDspEngine.setOutputGain(
        Math.max(0, Math.min(1, (volumeRef.current / 100) * crossfadeGainRef.current)),
        isMutedRef.current
      );

      void sharedAudioDspEngine
        .loadDeck(activeDeckId, effectiveAudioStream, {
          volume: 1,
          muted: isMutedRef.current,
          playbackRate: playbackRateRef.current || 1,
          startTimeSec: pendingAudioSeekRef.current || undefined,
          autoplay: isPlayingRef.current,
          loop: effectiveAudioStream.startsWith('data:audio/wav'),
          onCorsFallback: () => {
            if (!cancelled && transitionId === trackTransitionIdRef.current) {
              latestHandlersRef.current.onWebAudioEqActiveChange?.(false);
            }
          },
          onFatalError: () => {
            if (!cancelled && transitionId === trackTransitionIdRef.current) {
              void attemptSilentHealAndRecover(
                'unavailable',
                effectiveAudioStream,
                transitionId
              );
            }
          },
        })
        .then(({ element, mode }) => {
          if (cancelled || transitionId !== trackTransitionIdRef.current) return;
          audioRef.current = element;
          setBoundAudioEl(element);
          latestHandlersRef.current.onWebAudioEqActiveChange?.(mode === 'dsp');

          if (isPlayingRef.current && element.paused) {
            const p = element.play();
            if (p && typeof p.then === 'function') {
              p.then(() => setAutoplayBlocked(false)).catch((err) => {
                if (isAutoplayBlockedError(err)) {
                  setAutoplayBlocked(true);
                  latestHandlersRef.current.onSetPlaying?.(false);
                  return;
                }
                latestHandlersRef.current.onPlayerError?.('html5_audio_play_failed', err);
                void attemptSilentHealAndRecover(
                  'unavailable',
                  effectiveAudioStream,
                  transitionId
                );
              });
            }
          }
        })
        .catch(() => {
          if (!cancelled && transitionId === trackTransitionIdRef.current) {
            void attemptSilentHealAndRecover(
              'unavailable',
              effectiveAudioStream,
              transitionId
            );
          }
        });

      return () => {
        cancelled = true;
      };
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setAutoplayBlocked(false);
          })
          .catch((err) => {
            if (isAutoplayBlockedError(err)) {
              setAutoplayBlocked(true);
              latestHandlersRef.current.onSetPlaying?.(false);
              return;
            }
            latestHandlersRef.current.onPlayerError?.('html5_audio_play_failed', err);
            void attemptSilentHealAndRecover(
              'unavailable',
              effectiveAudioStream,
              transitionId
            );
          });
      }
    } else {
      audio.pause();
    }

    return () => {
      cancelled = true;
    };
  }, [
    effectiveAudioStream,
    streamError,
    ytFallbackResult,
    isPlaying,
    currentTrack.id,
    attemptSilentHealAndRecover,
  ]);

  // Volume / Mute / PlaybackRate sync
  useEffect(() => {
    sharedAudioDspEngine.setOutputGain(
      Math.max(0, Math.min(1, (volume / 100) * crossfadeGain)),
      isMuted
    );
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate || 1;
    }
  }, [volume, crossfadeGain, isMuted, playbackRate, boundAudioEl]);

  // Explicit Seek Requests
  useEffect(() => {
    if (!seekRequest) return;
    lastSeekTimestampRef.current = seekRequest.timestamp;
    currentTimeRef.current = seekRequest.time;
    pendingAudioSeekRef.current = seekRequest.time;

    const audio = audioRef.current;
    if (audio && effectiveAudioStream) {
      try {
        if (audio.readyState >= 1) {
          const safeTarget =
            audio.duration && Number.isFinite(audio.duration) && audio.duration > 1
              ? Math.max(0, Math.min(seekRequest.time, audio.duration - 0.8))
              : Math.max(0, seekRequest.time);
          audio.currentTime = safeTarget;
          currentTimeRef.current = safeTarget;
          pendingAudioSeekRef.current = null;
        }
      } catch {
        // Ignore seek errors while loading
      }
    }
    syncMediaSessionPosition(
      currentTimeRef.current,
      durationRef.current || currentTrack.durationSeconds || 240,
      true
    );
  }, [
    seekRequest,
    effectiveAudioStream,
    syncMediaSessionPosition,
    currentTrack.durationSeconds,
  ]);

  // Offline WAV synthetic clock progression (only for cached WAV loop files)
  useEffect(() => {
    const isCachedWavLoop = Boolean(
      effectiveAudioStream &&
        effectiveAudioStream.startsWith('data:audio/wav') &&
        isPlaying &&
        !streamError
    );
    if (!isCachedWavLoop) return;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, ((now - lastTick) / 1000) * playbackRate);
      lastTick = now;
      if (Date.now() - lastSeekTimestampRef.current < 350) return;
      const totalDur = Math.max(
        durationRef.current || currentTrack.durationSeconds || 240,
        1
      );
      const nextTime = currentTimeRef.current + delta;
      if (nextTime < totalDur) {
        currentTimeRef.current = nextTime;
        updatePlaybackProgress(nextTime, totalDur, currentTrackRef.current.id);
        latestHandlersRef.current.onTimeUpdate(nextTime, totalDur);
        syncMediaSessionPosition(nextTime, totalDur);
      } else {
        fireTrackEndedOnce();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [
    effectiveAudioStream,
    isPlaying,
    streamError,
    playbackRate,
    currentTrack.durationSeconds,
    syncMediaSessionPosition,
    fireTrackEndedOnce,
  ]);

  // =========================================================================
  // GAPLESS NEXT-TRACK PRELOADER + SECOND HIDDEN AUDIO DECK + EXPIRY REFRESH
  // =========================================================================
  const triggerNextTrackPreloadIfReady = useCallback(
    (elapsed: number, totalDur: number) => {
      if (
        !nextTrack ||
        nextTrack.id === currentTrack.id ||
        isOffline ||
        totalDur < 10
      ) {
        return;
      }
      const remaining = Math.max(0, totalDur - elapsed);
      // Start early while current song is playing (after 1.2s)
      if (elapsed < 1.2 && remaining > 28) return;

      const nextTrackKey = getCanonicalTrackKey(nextTrack);
      const targetNextId = nextTrack.id;
      const transitionId = trackTransitionIdRef.current;

      const warmStandbyWithResult = (res: ResolvedAudioStreamResult) => {
        if (
          !res.streamUrl ||
          res.streamUrl.startsWith('data:audio/wav') ||
          transitionId !== trackTransitionIdRef.current
        ) {
          return;
        }
        preloadedDeckReadyTrackIdRef.current = targetNextId;
        const standbyDeckId = sharedAudioDspEngine.getStandbyDeckId();
        void sharedAudioDspEngine
          .loadDeck(standbyDeckId, res.streamUrl, {
            volume: 0,
            muted: isMutedRef.current,
            playbackRate: playbackRateRef.current || 1,
            autoplay: false,
            preload: 'auto',
          })
          .catch(() => {
            if (preloadedDeckReadyTrackIdRef.current === targetNextId) {
              preloadedDeckReadyTrackIdRef.current = null;
            }
          });
      };

      // Check if an already-prefetched link is expired or within 60s of expiring
      const existingCached = preloadedResultMapRef.current.get(targetNextId) || null;
      const needsRefresh =
        preloadedNextIdRef.current === nextTrackKey &&
        existingCached !== null &&
        !isResolvedStreamFresh(existingCached, 60_000) &&
        refreshingPreloadTrackIdRef.current !== targetNextId;

      if (preloadedNextIdRef.current !== nextTrackKey || needsRefresh) {
        const isExpiryRefresh = needsRefresh;
        preloadedNextIdRef.current = nextTrackKey;
        if (isExpiryRefresh) {
          refreshingPreloadTrackIdRef.current = targetNextId;
          preloadedResultMapRef.current.delete(targetNextId);
          preloadedDeckReadyTrackIdRef.current = null;
        }
        audioEngine.recordEvent(
          isExpiryRefresh ? 'prefetch-refresh' : 'prefetch-start',
          `elapsed=${elapsed.toFixed(1)}s remaining=${remaining.toFixed(1)}s`,
          nextTrackKey
        );

        void resolveWithAutoHeal(nextTrack, {
          preferredQuality: audioQuality,
          skipCache: isExpiryRefresh,
          maxAlternates: 2,
        })
          .then((res) => {
            if (refreshingPreloadTrackIdRef.current === targetNextId) {
              refreshingPreloadTrackIdRef.current = null;
            }
            if (!res?.streamUrl || transitionId !== trackTransitionIdRef.current) return;
            const stamped: ResolvedAudioStreamResult = {
              ...res,
              timestamp: res.timestamp || Date.now(),
            };
            preconnectStreamOrigin(stamped.streamUrl);
            preloadedResultMapRef.current.set(targetNextId, stamped);
            audioEngine.recordEvent(
              isExpiryRefresh ? 'prefetch-refresh-ok' : 'prefetch-ok',
              `source=${stamped.source}`,
              nextTrackKey
            );
            // Warm the second hidden audio deck immediately so manual Next AND auto-advance start fast
            warmStandbyWithResult(stamped);
          })
          .catch(() => {
            if (refreshingPreloadTrackIdRef.current === targetNextId) {
              refreshingPreloadTrackIdRef.current = null;
            }
          });
        return;
      }

      // If URL is already cached & fresh but standby deck isn't warmed yet, warm it now
      if (
        existingCached &&
        isResolvedStreamFresh(existingCached, 60_000) &&
        preloadedDeckReadyTrackIdRef.current !== targetNextId
      ) {
        warmStandbyWithResult(existingCached);
      }
    },
    [nextTrack, currentTrack.id, isOffline, audioQuality]
  );

  // =========================================================================
  // BIND DOM AUDIO EVENTS TO CURRENT ACTIVE DECK ELEMENT
  // =========================================================================
  useEffect(() => {
    const el = boundAudioEl;
    if (!el) return;

    const isManagedElement = (target: HTMLAudioElement) =>
      target === sharedAudioDspEngine.getActiveAudioElement() ||
      target === sharedAudioDspEngine.getIncomingDeckAudioElement();

    const handleLoadedMetadata = () => {
      if (isTearingDownRef.current) return;
      if (!isManagedElement(el)) return;
      const stream = effectiveAudioStreamRef.current;
      if (!stream) return;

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
        const track = currentTrackRef.current;
        const fullTrackDur =
          typeof track.durationSeconds === 'number' && track.durationSeconds >= 50
            ? track.durationSeconds
            : 0;
        const isShortPreview =
          resolvedResultRef.current?.source === 'preview' ||
          (el.duration > 0 && el.duration <= 38 && fullTrackDur >= 50);

        // Never play a 30-second preview while showing a full track duration!
        // Reject it immediately and switch to the full-length YouTube background player.
        if (isShortPreview && !isOffline) {
          const tId = trackTransitionIdRef.current;
          markStreamUrlFailed(track.id, stream);
          invalidateCachedResolvedStream(track);
          el.pause();
          setResolvedResult(null);
          triggerFailureOrAutoSkip('unavailable', tId, ['preview']);
          return;
        }

        const resolvedDur = Math.max(el.duration, el.currentTime || 0, 1);
        durationRef.current = resolvedDur;
        updatePlaybackProgress(el.currentTime, resolvedDur, track.id);
        latestHandlersRef.current.onTimeUpdate(el.currentTime, resolvedDur);
        syncMediaSessionPosition(el.currentTime, resolvedDur, true);
      }
    };

    const handlePlaying = () => {
      clearTimers();
      consecutiveAutoSkipCountRef.current = 0;
      hasStartedPlaybackRef.current = true;
      setAutoplayBlocked(false);
      setBackgroundInterrupted(false);
      setPlaybackBuffering(false, currentTrackRef.current.id);
      explicitUserPauseRef.current = false;
      const trackKey = getCanonicalTrackKey(currentTrackRef.current);
      markTrackFirstSound(trackKey, (stage, detail, key) =>
        audioEngine.recordEvent(stage, detail, key)
      );
      audioEngine.recordEvent(
        'playing',
        `source=${resolvedResultRef.current?.source || 'direct'}`,
        trackKey
      );
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
      if (
        !isPlayingRef.current &&
        Date.now() - lastUserPlayIntentAtRef.current > 400
      ) {
        latestHandlersRef.current.onSetPlaying?.(true);
      }
    };

    const handleCanPlay = () => {
      if (isManagedElement(el)) {
        setPlaybackBuffering(false, currentTrackRef.current.id);
      }
    };

    const handleWaitingOrStalled = () => {
      if (isManagedElement(el) && isPlayingRef.current) {
        setPlaybackBuffering(true, currentTrackRef.current.id);
      }
      scheduleAudioStallWatchdog(el);
    };

    const handlePause = () => {
      clearTimers();
      setPlaybackBuffering(false, currentTrackRef.current.id);
      if (!effectiveAudioStreamRef.current || !el.getAttribute('src')) {
        return;
      }
      // Ignore pause triggered on outgoing deck during active crossfade
      if (!isManagedElement(el)) return;

      if (
        !el.ended &&
        isPlayingRef.current &&
        !explicitUserPauseRef.current &&
        backgroundPlayRef.current &&
        (document.hidden ||
          !document.hasFocus() ||
          Date.now() - lastHiddenAtRef.current < 5000)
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
    };

    const handleTimeUpdate = () => {
      if (isTearingDownRef.current) return;
      if (!isManagedElement(el)) return;
      const stream = effectiveAudioStreamRef.current;
      if (!stream || stream.startsWith('data:audio/wav')) return;
      if (Date.now() - lastSeekTimestampRef.current < 250) return;

      if (Math.abs(el.currentTime - lastAudioProgressRef.current) >= 0.15) {
        clearTimers();
      }
      lastAudioProgressRef.current = el.currentTime;
      currentTimeRef.current = el.currentTime;

      const track = currentTrackRef.current;
      const fullTrackDur =
        typeof track.durationSeconds === 'number' && track.durationSeconds >= 50
          ? track.durationSeconds
          : 0;
      const isShortPreview =
        resolvedResultRef.current?.source === 'preview' ||
        (el.duration > 0 && el.duration <= 38 && fullTrackDur >= 50);
      if (isShortPreview && !isOffline) {
        const tId = trackTransitionIdRef.current;
        markStreamUrlFailed(track.id, stream);
        invalidateCachedResolvedStream(track);
        el.pause();
        setResolvedResult(null);
        triggerFailureOrAutoSkip('unavailable', tId, ['preview']);
        return;
      }

      const dur = Math.max(
        el.duration && Number.isFinite(el.duration)
          ? el.duration
          : durationRef.current || track.durationSeconds || 240,
        el.currentTime || 0,
        1
      );
      durationRef.current = dur;

      updatePlaybackProgress(el.currentTime, dur, track.id);
      latestHandlersRef.current.onTimeUpdate(el.currentTime, dur);
      syncMediaSessionPosition(el.currentTime, dur);
      triggerNextTrackPreloadIfReady(el.currentTime, dur);

      // Seamless Dual-Deck Handoff:
      // - Uses user's configured crossfadeSeconds when > 0
      // - Uses a crisp 0.35s gapless micro-crossfade when crossfadeSeconds === 0
      const cfSec = dspSettingsRef.current.crossfadeSeconds || 0;
      const effectiveFadeSec = cfSec > 0 ? cfSec : 0.35;
      const triggerWindowSec = cfSec > 0 ? cfSec : 0.45;
      const remainingSec = dur - el.currentTime;
      if (
        dur >= 12 &&
        remainingSec > 0.08 &&
        remainingSec <= triggerWindowSec &&
        !hasTriggeredCrossfadeRef.current &&
        !hasEndedForSessionRef.current &&
        nextTrack &&
        nextTrack.id !== track.id &&
        preloadedDeckReadyTrackIdRef.current === nextTrack.id
      ) {
        hasTriggeredCrossfadeRef.current = true;
        crossfadedTrackIdRef.current = nextTrack.id;
        pendingAdoptedDeckElRef.current = sharedAudioDspEngine.startCrossfadeToStandby(
          effectiveFadeSec
        );
        if (pendingAdoptedDeckElRef.current) {
          fireTrackEndedOnce();
        } else {
          crossfadedTrackIdRef.current = null;
          hasTriggeredCrossfadeRef.current = false;
        }
      }
    };

    const handleEnded = () => {
      clearTimers();
      const stream = effectiveAudioStreamRef.current;
      if (!stream || stream.startsWith('data:audio/wav')) return;
      // Ignore spurious ended events triggered right after an explicit seek tap
      if (Date.now() - lastSeekTimestampRef.current < 900) return;

      const track = currentTrackRef.current;
      const fullTrackDur =
        typeof track.durationSeconds === 'number' && track.durationSeconds >= 50
          ? track.durationSeconds
          : 0;
      const tId = trackTransitionIdRef.current;
      // If a stream abruptly ended around 30s on a full-length song, auto-heal to YouTube instead of skipping!
      if (
        !isOffline &&
        el.currentTime <= 38 &&
        fullTrackDur >= 50 &&
        attemptedYtFallbackForTransitionRef.current !== tId
      ) {
        markStreamUrlFailed(track.id, stream);
        invalidateCachedResolvedStream(track);
        setResolvedResult(null);
        triggerFailureOrAutoSkip('unavailable', tId, ['preview']);
        return;
      }

      // Fallback gapless adopt if timeupdate skipped past the micro-fade window
      if (
        !hasTriggeredCrossfadeRef.current &&
        nextTrack &&
        nextTrack.id !== track.id &&
        preloadedDeckReadyTrackIdRef.current === nextTrack.id
      ) {
        const adopted = sharedAudioDspEngine.startCrossfadeToStandby(0.15);
        if (adopted) {
          hasTriggeredCrossfadeRef.current = true;
          crossfadedTrackIdRef.current = nextTrack.id;
          pendingAdoptedDeckElRef.current = adopted;
        }
      }

      audioEngine.recordEvent(
        'ended',
        `t=${el.currentTime.toFixed(1)}s`,
        getCanonicalTrackKey(track)
      );
      fireTrackEndedOnce();
    };

    const handleError = () => {
      clearTimers();
      setPlaybackBuffering(false, currentTrackRef.current.id);
      const failedUrl = effectiveAudioStreamRef.current;
      if (!failedUrl || sharedAudioDspEngine.getActiveAudioElement() !== el) {
        return;
      }
      void attemptSilentHealAndRecover(
        'unavailable',
        failedUrl,
        trackTransitionIdRef.current
      );
    };

    el.addEventListener('loadedmetadata', handleLoadedMetadata);
    el.addEventListener('canplay', handleCanPlay);
    el.addEventListener('playing', handlePlaying);
    el.addEventListener('waiting', handleWaitingOrStalled);
    el.addEventListener('stalled', handleWaitingOrStalled);
    el.addEventListener('pause', handlePause);
    el.addEventListener('timeupdate', handleTimeUpdate);
    el.addEventListener('ended', handleEnded);
    el.addEventListener('error', handleError);

    return () => {
      el.removeEventListener('loadedmetadata', handleLoadedMetadata);
      el.removeEventListener('canplay', handleCanPlay);
      el.removeEventListener('playing', handlePlaying);
      el.removeEventListener('waiting', handleWaitingOrStalled);
      el.removeEventListener('stalled', handleWaitingOrStalled);
      el.removeEventListener('pause', handlePause);
      el.removeEventListener('timeupdate', handleTimeUpdate);
      el.removeEventListener('ended', handleEnded);
      el.removeEventListener('error', handleError);
    };
  }, [
    boundAudioEl,
    nextTrack,
    isOffline,
    clearTimers,
    syncMediaSessionPosition,
    scheduleAudioStallWatchdog,
    triggerNextTrackPreloadIfReady,
    triggerFailureOrAutoSkip,
    fireTrackEndedOnce,
    attemptSilentHealAndRecover,
  ]);

  // =========================================================================
  // SERVICE WORKER + CAPACITOR / WEB LOCKSCREEN MEDIA SESSION
  // =========================================================================
  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void registerPlaybackServiceWorker();
    }
  }, []);

  useEffect(() => {
    mediaSessionService.syncNativeBackgroundKeepAlive(
      Boolean(isPlaying && backgroundPlayEnabled && !streamError)
    );
  }, [isPlaying, backgroundPlayEnabled, streamError, currentTrack.id]);

  const parsedEntities = useMemo(
    () => parseTrackEntities(currentTrack),
    [currentTrack]
  );

  const resolvedArtworkUrl =
    sanitizeImageUrl(resolvedResult?.artworkUrl) ||
    getInstantArtwork(currentTrack) ||
    '';

  useEffect(() => {
    const toAbs = (url: string | null | undefined): string =>
      url ? resolveRelativeAssetUrl(url) : '';

    const rawArt = resolvedArtworkUrl;
    const proxiedArt = toAbs(rawArt ? buildProxiedImageUrl(rawArt) : '');
    const regionalArt = toAbs(
      getRegionalFallbackArtwork(currentTrack.region)?.imageSrc || ''
    );
    const pwaIcon192 = resolveRelativeAssetUrl('./pwa-192x192.png');
    const pwaIcon512 = resolveRelativeAssetUrl('./pwa-512x512.png');

    const artworkEntries: MediaImage[] = [];
    if (rawArt) {
      const absRaw = toAbs(rawArt);
      artworkEntries.push(
        { src: absRaw, sizes: '96x96', type: 'image/jpeg' },
        { src: absRaw, sizes: '256x256', type: 'image/jpeg' },
        { src: absRaw, sizes: '512x512', type: 'image/jpeg' }
      );
    }
    if (!isNativeApp && proxiedArt) {
      artworkEntries.push(
        { src: proxiedArt, sizes: '256x256', type: 'image/jpeg' },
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

    const title = parsedEntities.cleanTitle || currentTrack.title;
    const artist = parsedEntities.displayArtistLine || currentTrack.artist;
    const album = currentTrack.albumTitle || 'Kafal FM';

    void mediaSessionService.setMetadata({
      title,
      artist,
      album,
      artwork: artworkEntries,
    });

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title,
          artist,
          album,
          artwork: artworkEntries,
        });
      } catch {
        // ignore browser MediaMetadata fallback issues
      }
    }

    if (isPlayingRef.current) {
      hasStartedPlaybackRef.current = true;
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
    } else if (hasStartedPlaybackRef.current) {
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
    }

    const audio = audioRef.current;
    const dur =
      (audio?.duration && Number.isFinite(audio.duration) ? audio.duration : 0) ||
      durationRef.current ||
      currentTrack.durationSeconds ||
      240;
    syncMediaSessionPosition(audio?.currentTime ?? currentTimeRef.current, dur, true);

    syncPlaybackStateToSW({
      trackId: currentTrack.id,
      title,
      artist,
      album,
      artworkUrl: proxiedArt || rawArt || pwaIcon512,
      isPlaying: isPlayingRef.current,
      currentTime: currentTimeRef.current,
      duration: dur,
      playbackRate,
      backgroundPlayEnabled,
    });
  }, [
    isNativeApp,
    currentTrack.id,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.albumTitle,
    currentTrack.region,
    currentTrack.durationSeconds,
    parsedEntities.cleanTitle,
    parsedEntities.displayArtistLine,
    resolvedArtworkUrl,
    playbackRate,
    backgroundPlayEnabled,
    syncMediaSessionPosition,
  ]);

  useEffect(() => {
    const state = isPlaying
      ? 'playing'
      : hasStartedPlaybackRef.current
        ? 'paused'
        : 'none';
    if (isPlaying) {
      hasStartedPlaybackRef.current = true;
    }
    if (state !== 'none') {
      void mediaSessionService.setPlaybackState({ playbackState: state });
    }
    const audio = audioRef.current;
    const dur =
      (audio?.duration && Number.isFinite(audio.duration) ? audio.duration : 0) ||
      durationRef.current ||
      currentTrack.durationSeconds ||
      240;
    syncMediaSessionPosition(audio?.currentTime ?? currentTimeRef.current, dur, true);
  }, [isPlaying, currentTrack.durationSeconds, syncMediaSessionPosition]);

  const reconnectAudioAtCurrentTime = useCallback(
    (silentAuto = false) => {
      const audio = audioRef.current;
      const resumeAt = Math.max(0, Math.floor(currentTimeRef.current || 0));
      explicitUserPauseRef.current = false;
      lastUserPlayIntentAtRef.current = Date.now();
      setBackgroundInterrupted(false);
      setAutoplayBlocked(false);
      setStreamError(false);

      if (audio && effectiveAudioStreamRef.current) {
        pendingAudioSeekRef.current = resumeAt;
        try {
          if (audio.paused) {
            audio
              .play()
              .then(() => {
                latestHandlersRef.current.onSetPlaying?.(true);
                if (!silentAuto) showStatusNotice('Audio reconnected');
              })
              .catch(() => {
                setBackgroundInterrupted(true);
                latestHandlersRef.current.onSetPlaying?.(false);
              });
          }
        } catch {
          setBackgroundInterrupted(true);
        }
      } else {
        setRetryNonce((n) => n + 1);
      }
    },
    [showStatusNotice]
  );

  // Direct navigator.mediaSession + Capacitor MediaSession transport handlers
  useEffect(() => {
    const handlePlayAction = () => {
      explicitUserPauseRef.current = false;
      wasPlayingBeforeHideRef.current = false;
      lastUserPlayIntentAtRef.current = Date.now();
      setBackgroundInterrupted(false);
      setAutoplayBlocked(false);
      void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
      latestHandlersRef.current.onSetPlaying?.(true);
      const audio = audioRef.current;
      if (audio && audio.getAttribute('src')) {
        audio.play().catch(() => {
          reconnectAudioAtCurrentTime(true);
        });
      }
    };

    const handlePauseAction = () => {
      explicitUserPauseRef.current = true;
      wasPlayingBeforeHideRef.current = false;
      lastUserPlayIntentAtRef.current = Date.now();
      void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
      latestHandlersRef.current.onSetPlaying?.(false);
      const audio = audioRef.current;
      if (audio && !audio.paused) audio.pause();
    };

    const handleNextAction = () => {
      const h = latestHandlersRef.current;
      if (h.onSkipNext) h.onSkipNext();
      else h.onTrackEnded();
    };

    const handlePrevAction = () => {
      latestHandlersRef.current.onPreviousTrack?.();
    };

    const handleSeekToAction = (seekTime: number) => {
      if (typeof seekTime === 'number' && Number.isFinite(seekTime)) {
        const audio = audioRef.current;
        const clamped =
          audio && audio.duration && Number.isFinite(audio.duration) && audio.duration > 1
            ? Math.max(0, Math.min(seekTime, audio.duration - 0.8))
            : Math.max(0, seekTime);
        if (audio && audio.readyState >= 1) {
          audio.currentTime = clamped;
        }
        latestHandlersRef.current.onSeek?.(clamped);
      }
    };

    return mediaSessionService.setActionHandlers({
      play: handlePlayAction,
      pause: handlePauseAction,
      stop: handlePauseAction,
      previoustrack: handlePrevAction,
      nexttrack: handleNextAction,
      seekbackward: (seekOffset) => {
        const nextTime = Math.max(0, currentTimeRef.current - (seekOffset || 10));
        handleSeekToAction(nextTime);
      },
      seekforward: (seekOffset) => {
        const dur = Math.max(durationRef.current || 240, 1);
        const nextTime = Math.min(dur, currentTimeRef.current + (seekOffset || 10));
        handleSeekToAction(nextTime);
      },
      seekto: handleSeekToAction,
    });
  }, [reconnectAudioAtCurrentTime]);

  // Service Worker transport events
  useEffect(() => {
    return subscribeToSWPlaybackEvents((ev) => {
      if (ev.type === 'PLAYBACK_HEARTBEAT_ACK') {
        const audio = audioRef.current;
        if (
          document.hidden &&
          isPlayingRef.current &&
          backgroundPlayRef.current &&
          !explicitUserPauseRef.current &&
          audio &&
          audio.paused &&
          !audio.ended
        ) {
          audio.play().catch(() => {});
        }
        return;
      }
      if (ev.type === 'PLAYBACK_REMOTE_PAUSE') {
        explicitUserPauseRef.current = true;
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        latestHandlersRef.current.onSetPlaying?.(false);
        return;
      }
      if (ev.type === 'PLAYBACK_COMMAND') {
        const h = latestHandlersRef.current;
        if (ev.action === 'play') {
          explicitUserPauseRef.current = false;
          h.onSetPlaying?.(true);
          audioRef.current?.play().catch(() => {});
        } else if (ev.action === 'pause') {
          explicitUserPauseRef.current = true;
          h.onSetPlaying?.(false);
          audioRef.current?.pause();
        } else if (ev.action === 'toggle') {
          h.onPlayPauseToggle?.();
        } else if (ev.action === 'next') {
          if (h.onSkipNext) h.onSkipNext();
          else h.onTrackEnded();
        } else if (ev.action === 'prev') {
          h.onPreviousTrack?.();
        } else if (ev.action === 'seek' && typeof ev.seekTime === 'number') {
          h.onSeek?.(Math.max(0, ev.seekTime));
        } else if (ev.action === 'reconnect') {
          reconnectAudioAtCurrentTime(false);
        }
      }
    });
  }, [reconnectAudioAtCurrentTime]);

  // Periodic SW Heartbeat + Page Visibility continuity for background / lockscreen
  useEffect(() => {
    if (!isPlaying || !backgroundPlayEnabled || streamError) return;
    const interval = window.setInterval(() => {
      sendPlaybackHeartbeatToSW({
        trackId: currentTrack.id,
        isPlaying: isPlayingRef.current,
        currentTime: currentTimeRef.current,
        duration: durationRef.current || currentTrack.durationSeconds || 240,
      });
    }, 4000);
    return () => window.clearInterval(interval);
  }, [
    isPlaying,
    backgroundPlayEnabled,
    streamError,
    currentTrack.id,
    currentTrack.durationSeconds,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      const audio = audioRef.current;
      if (document.hidden) {
        lastHiddenAtRef.current = Date.now();
        wasPlayingBeforeHideRef.current =
          isPlayingRef.current && !explicitUserPauseRef.current;
        if (
          wasPlayingBeforeHideRef.current &&
          backgroundPlayRef.current &&
          audio &&
          audio.paused &&
          !audio.ended
        ) {
          audio.play().catch(() => {});
        }
      } else {
        const shouldRestore =
          (wasPlayingBeforeHideRef.current || isPlayingRef.current) &&
          !explicitUserPauseRef.current &&
          backgroundPlayRef.current;
        wasPlayingBeforeHideRef.current = false;
        if (shouldRestore && audio && audio.paused && !audio.ended) {
          audio.play().catch(() => {
            setBackgroundInterrupted(true);
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const handleManualRetry = useCallback(() => {
    consecutiveAutoSkipCountRef.current = 0;
    healAttemptsUsedRef.current = 0;
    isHealingRef.current = false;
    clearAudioResolutionDiagnostics(currentTrack.id);
    invalidateCachedResolvedStream(currentTrack);
    setStreamError(false);
    setAutoplayBlocked(false);
    setBackgroundInterrupted(false);
    setRetryNonce((n) => n + 1);
    latestHandlersRef.current.onSetPlaying?.(true);
    showStatusNotice('Retrying direct audio stream...');
  }, [currentTrack, showStatusNotice]);

  const handleTryYouTubeManually = useCallback(() => {
    const transitionId = trackTransitionIdRef.current;
    attemptedYtFallbackForTransitionRef.current = transitionId;
    clearTimers();
    stopAllDecksCleanly();
    isTearingDownRef.current = false;
    setStreamError(false);
    setIsResolvingStream(false);
    setIsResolvingYtFallback(true);
    showStatusNotice('Searching YouTube Music fallback...');

    void resolveYouTubeFallback(currentTrackRef.current)
      .then((ytMatch) => {
        if (transitionId !== trackTransitionIdRef.current) return;
        setIsResolvingYtFallback(false);
        if (ytMatch) {
          hasEndedForSessionRef.current = false;
          trackLoadedAtRef.current = Date.now();
          latestHandlersRef.current.onWebAudioEqActiveChange?.(false);
          setYtFallbackResult(ytMatch);
          latestHandlersRef.current.onFallbackStateChange?.(true, ytMatch);
          latestHandlersRef.current.onSetPlaying?.(true);
          showStatusNotice('Playing via YouTube Fallback');
        } else {
          setStreamError(true);
          latestHandlersRef.current.onSetPlaying?.(false);
          showStatusNotice('No YouTube match found — try opening YouTube Music');
        }
      })
      .catch(() => {
        if (transitionId === trackTransitionIdRef.current) {
          setIsResolvingYtFallback(false);
          setStreamError(true);
          latestHandlersRef.current.onSetPlaying?.(false);
        }
      });
  }, [clearTimers, showStatusNotice, stopAllDecksCleanly]);

  useEffect(() => {
    if (!onResolvedAudioSourceChange) return;
    if (ytFallbackResult) {
      onResolvedAudioSourceChange({
        source: 'youtube-fallback',
        label: 'YT Audio',
      });
      return;
    }
    if (resolvedResult?.source) {
      const labelMap: Record<ResolvedStreamSource, string> = {
        jiosaavn: 'Audio',
        audius: 'Audio',
        archive: 'Audio',
        direct: 'Audio',
        offline: 'Offline',
        preview: 'Preview',
      };
      onResolvedAudioSourceChange({
        source: resolvedResult.source,
        label: labelMap[resolvedResult.source] || 'Audio',
      });
      return;
    }
    onResolvedAudioSourceChange({ source: null, label: null });
  }, [ytFallbackResult, resolvedResult?.source, onResolvedAudioSourceChange]);

  const ytMusicSearchUrl = useMemo(
    () => buildYouTubeMusicSearchUrl(currentTrack),
    [currentTrack.title, currentTrack.artist]
  );

  return (
    <div>
      {/* Persistent Hybrid YouTube IFrame Fallback Player (>= 200x200 CSS px, never hidden off-screen) */}
      {ytFallbackResult && (
        <YouTubeFallbackEmbed
          videoId={ytFallbackResult.videoId}
          trackTitle={currentTrack.title}
          channelName={ytFallbackResult.channel || currentTrack.artist}
          isPlaying={isPlaying}
          isSheetOpen={isSheetOpen}
          showVideoDrawer={showYouTubeVideoDrawer}
          volume={volume}
          isMuted={isMuted}
          playbackRate={playbackRate}
          seekRequest={seekRequest}
          onTimeUpdate={(cur, dur) => {
            currentTimeRef.current = cur;
            durationRef.current = dur;
            updatePlaybackProgress(cur, dur, currentTrackRef.current.id);
            latestHandlersRef.current.onTimeUpdate(cur, dur);
            syncMediaSessionPosition(cur, dur);
          }}
          onPlayingStateChange={(playing) => {
            if (playing) {
              hasStartedPlaybackRef.current = true;
              consecutiveAutoSkipCountRef.current = 0;
              audioEngine.recordEvent(
                'playing',
                'source=youtube-fallback',
                getCanonicalTrackKey(currentTrackRef.current)
              );
              void mediaSessionService.setPlaybackState({ playbackState: 'playing' });
            } else {
              audioEngine.recordEvent(
                'pause',
                'source=youtube-fallback',
                getCanonicalTrackKey(currentTrackRef.current)
              );
              void mediaSessionService.setPlaybackState({ playbackState: 'paused' });
            }
            latestHandlersRef.current.onSetPlaying?.(playing);
          }}
          onEnded={() => {
            audioEngine.recordEvent(
              'ended',
              'source=youtube-fallback',
              getCanonicalTrackKey(currentTrackRef.current)
            );
            fireTrackEndedOnce();
          }}
          onError={() => {
            audioEngine.recordEvent(
              'error',
              'youtube embed restricted',
              getCanonicalTrackKey(currentTrackRef.current)
            );
            showStatusNotice('YouTube embed restricted — open on YouTube Music');
          }}
          onRetryDirectAudio={handleManualRetry}
          onHideVideoDrawer={() => onHideYouTubeVideoDrawer?.()}
          onExpandFullPlayer={onExpandFullPlayer}
          onDismiss={() => {
            onHideYouTubeVideoDrawer?.();
            setYtFallbackResult(null);
            latestHandlersRef.current.onFallbackStateChange?.(false, null);
            latestHandlersRef.current.onSetPlaying?.(false);
          }}
        />
      )}

      {/* Subtle Loading Indicator when resolving stream inside Now Playing */}
      {(isResolvingStream || isResolvingYtFallback) && isSheetOpen && !streamError && !ytFallbackResult && (
        <div
          role="status"
          className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 z-[58] px-3.5 py-1.5 rounded-full kafal-card border border-[var(--border-hairline)] text-[11px] font-semibold kafal-text-primary flex items-center gap-2 shadow-lg"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B5C]" />
          <span>
            {isResolvingYtFallback
              ? 'Finding YouTube Music fallback...'
              : 'Connecting audio stream...'}
          </span>
        </div>
      )}

      {/* Autoplay / Background Resume Banner */}
      {(autoplayBlocked || backgroundInterrupted) && !streamError && (
        <div
          role="status"
          className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] px-3.5 py-2 rounded-2xl kafal-card border border-[var(--accent-primary)]/40 flex items-center justify-between gap-2 shadow-lg animate-fade-in-up"
        >
          <span className="text-xs font-semibold kafal-text-primary truncate">
            {backgroundInterrupted
              ? 'Playback interrupted in background'
              : 'Tap Resume to start audio playback'}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => reconnectAudioAtCurrentTime(false)}
              className="min-h-[34px] px-3 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Resume</span>
            </button>
          </div>
        </div>
      )}

      {/* Brief Status Notice */}
      {fallbackStatusNotice && isSheetOpen && !streamError && (
        <div
          role="status"
          className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] px-3 py-1.5 rounded-xl kafal-highlight-bg text-[11px] font-bold flex items-center justify-between gap-2 shadow-md animate-fade-in-up"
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

      {/* Clean Audio Error Recovery Card */}
      {streamError && (
        <div
          role="alert"
          className="fixed top-[max(5rem,calc(env(safe-area-inset-top,0px)+4.5rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] rounded-2xl overflow-hidden kafal-card border border-[var(--border-hairline)] p-4 flex flex-col justify-between gap-3 shadow-xl kafal-text-primary"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md kafal-highlight-bg text-[10px] font-extrabold uppercase tracking-wider">
                <AlertTriangle className="w-3 h-3" />
                <span>Exact match not found</span>
              </span>
              <h4 className="font-display font-extrabold text-sm truncate mt-1">
                {currentTrack.title}
              </h4>
              <p className="text-[11px] kafal-text-secondary truncate">
                {currentTrack.artist} · {getTrackLanguageLabel(currentTrack)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStreamError(false)}
              aria-label="Dismiss error"
              className="px-2 py-1 rounded-lg text-[11px] font-bold kafal-text-secondary hover:kafal-text-primary cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleManualRetry}
              className="px-3 py-1.5 rounded-lg kafal-btn-primary text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>

            {onOpenVersionPicker && (
              <button
                type="button"
                onClick={() => {
                  setStreamError(false);
                  onOpenVersionPicker(currentTrack);
                }}
                className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/18 hover:bg-white/16 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Pick Version</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTryYouTubeManually}
              className="px-3 py-1.5 rounded-lg bg-[#FF3B5C]/15 text-[#FF3B5C] border border-[#FF3B5C]/30 hover:bg-[#FF3B5C]/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Youtube className="w-3.5 h-3.5" />
              <span>Try YouTube</span>
            </button>

            <a
              href={ytMusicSearchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-white/8 border border-white/15 hover:bg-white/14 text-[11px] font-bold flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Search on YouTube Music</span>
            </a>

            {onPlayMusicVideo && extractCleanYouTubeId(currentTrack.youtubeId) && (
              <button
                type="button"
                onClick={() => onPlayMusicVideo(currentTrack)}
                className="px-3 py-1.5 rounded-lg bg-[#FF3B5C]/10 text-[#FF3B5C] border border-[#FF3B5C]/25 hover:bg-[#FF3B5C]/20 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play music video</span>
              </button>
            )}

            {onSkipNext && (
              <button
                type="button"
                onClick={onSkipNext}
                className="px-3 py-1.5 rounded-lg kafal-highlight-bg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <SkipForward className="w-3 h-3 fill-current" />
                <span>Next</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Offline Vault Quick Save Prompt */}
      {embeddedAudioMode &&
        isSheetOpen &&
        isOffline &&
        !cachedTrackEntry &&
        onToggleCacheCurrentTrack &&
        canSaveTrackOffline(currentTrack) &&
        !isCurrentTrackCached && (
          <div className="fixed top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4rem))] left-1/2 -translate-x-1/2 w-[min(92vw,34rem)] z-[58] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/15 backdrop-blur-md border border-amber-500/30 text-[11px] shadow-md">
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
    </div>
  );
};

export const Html5AudioPlayerEngine = YouTubePlayerEngine;
