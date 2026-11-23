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
import { resolvePlayableYouTubeVideo } from '../utils/smartSearch';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import {
  buildProxiedImageUrl,
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import { TrackArtwork } from './TrackArtwork';

export type PlaybackMode = 'direct-audio' | 'clean-embed';

/**
 * Generates a tiny valid 2-second near-silent 8kHz mono PCM WAV Blob URL once per session.
 * Playing this looped anchor at minimal volume when background play is active keeps
 * mobile/desktop OS audio focus & lock-screen MediaSession controls alive during iframe playback.
 */
let cachedSilentKeepAliveUrl: string | null = null;
function getSilentKeepAliveWavUrl(): string {
  if (cachedSilentKeepAliveUrl) return cachedSilentKeepAliveUrl;
  const sampleRate = 8000;
  const durationSec = 2;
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // Subtle 1-bit dither (inaudible, prevents browser zero-buffer optimization)
  for (let i = 0; i < numSamples; i += 1) {
    view.setInt16(44 + i * 2, i % 2 === 0 ? 1 : -1, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  cachedSilentKeepAliveUrl = URL.createObjectURL(blob);
  return cachedSilentKeepAliveUrl;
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
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [showVideoOverlay, setShowVideoOverlay] = useState(false);

  const [streamError, setStreamError] = useState(false);
  const [iframeReady, setIframeReady] = useState(false);

  // Automatic Video Recovery & Stalled-Load Watchdog State
  const [recoveredVideoId, setRecoveredVideoId] = useState<string | null>(null);
  const [recoveringEmbed, setRecoveringEmbed] = useState(false);
  const [usingPreviewFallback, setUsingPreviewFallback] = useState(false);
  const [cleanRetryNonce, setCleanRetryNonce] = useState(0);
  const [hasTriedCleanParamRetry, setHasTriedCleanParamRetry] = useState(false);
  const [fallbackStatusNotice, setFallbackStatusNotice] = useState<string | null>(
    null
  );
  const [allSourcesFailed, setAllSourcesFailed] = useState(false);
  const [autoAdvanceOnFail, setAutoAdvanceOnFail] = useState(false);

  const failedVideoIdsRef = useRef<string[]>([]);
  const candidateVideoIdsRef = useRef<string[]>([]);
  const noticeTimeoutRef = useRef<number | null>(null);
  const lastAudioProgressRef = useRef<number>(0);

  // Latest playback refs (so MediaSession / visibilitychange / immutable iframe URL never go stale)
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const backgroundPlayRef = useRef<boolean>(backgroundPlayEnabled);
  backgroundPlayRef.current = backgroundPlayEnabled;
  const playbackRateRef = useRef<number>(playbackRate);
  playbackRateRef.current = playbackRate;
  const ytPlayerStateRef = useRef<number>(-1);
  const lastHiddenAtRef = useRef<number>(0);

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

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const hasOpenAudio = Boolean(
    currentTrack.audioUrl &&
      (currentTrack.audioUrl.startsWith('http') ||
        currentTrack.audioUrl.startsWith('blob:') ||
        currentTrack.audioUrl.startsWith('data:audio/'))
  );

  const hasItunesPreview = Boolean(
    currentTrack.previewUrl && currentTrack.previewUrl.startsWith('http')
  );

  const rawVideoId =
    extractCleanYouTubeId(activeMediaOverride?.youtubeId) ||
    extractCleanYouTubeId(currentTrack.youtubeId) ||
    '';

  const effectiveVideoId = recoveredVideoId || rawVideoId;

  const isPlayingCachedOfflineWav = Boolean(
    isOffline && cachedTrackEntry?.audioDataUri
  );

  // Native <audio> element is ONLY used for genuine native audio tracks (open audio, offline cache, or preview fallback).
  // For YouTube tracks, the SINGLE persistent YouTube <iframe> stays continuously mounted across BOTH Video and Audio modes
  // so switching Audio <-> Video NEVER unmounts, freezes, or restarts playback from 0:00!
  const effectiveAudioStream = isPlayingCachedOfflineWav
    ? cachedTrackEntry!.audioDataUri
    : hasOpenAudio
    ? currentTrack.audioUrl!
    : usingPreviewFallback && hasItunesPreview
    ? currentTrack.previewUrl!
    : null;

  const useNativeAudioElement = Boolean(effectiveAudioStream && !streamError);

  const useYouTubeIframe = Boolean(
    !useNativeAudioElement &&
      !isOffline &&
      !allSourcesFailed &&
      effectiveVideoId
  );

  const isAudioVisualMode =
    playbackMode === 'direct-audio' ||
    hasOpenAudio ||
    usingPreviewFallback ||
    isOffline;

  const sendYtCommand = useCallback(
    (func: string, args: unknown[] = []) => {
      try {
        const win = iframeRef.current?.contentWindow;
        if (!win || !effectiveVideoId) return;
        win.postMessage(
          JSON.stringify({
            event: 'command',
            func,
            args,
            id: effectiveVideoId,
            channel: 'widget',
          }),
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage restrictions
      }
    },
    [effectiveVideoId]
  );

  // Sync MediaSession position state smoothly (throttled to ~1s)
  const syncMediaSessionPosition = useCallback(
    (pos: number, dur: number, force = false) => {
      if (
        typeof navigator === 'undefined' ||
        !('mediaSession' in navigator) ||
        typeof navigator.mediaSession.setPositionState !== 'function'
      ) {
        return;
      }
      const now = Date.now();
      if (!force && now - lastPositionStateSyncRef.current < 1000) return;
      if (!Number.isFinite(dur) || dur <= 0) return;
      lastPositionStateSyncRef.current = now;
      try {
        navigator.mediaSession.setPositionState({
          duration: Math.max(1, dur),
          playbackRate: Math.max(0.25, playbackRateRef.current || 1),
          position: Math.max(0, Math.min(pos, dur)),
        });
      } catch {
        // Ignore browser MediaSession position validation errors
      }
    },
    []
  );

  // Reset recovery state & validate/resolve playable YouTube video on track change
  useEffect(() => {
    let cancelled = false;
    setRecoveredVideoId(null);
    setUsingPreviewFallback(false);
    setStreamError(false);
    setIframeReady(false);
    setCleanRetryNonce(0);
    setHasTriedCleanParamRetry(false);
    setAllSourcesFailed(false);
    setFallbackStatusNotice(null);
    failedVideoIdsRef.current = [];
    candidateVideoIdsRef.current = [];
    lastAudioProgressRef.current = 0;
    ytPlayerStateRef.current = -1;
    embedDurationRef.current = currentTrack.durationSeconds || 240;

    if (hasOpenAudio || isOffline) {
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
        if (cancelled) return;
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
        if (!cancelled) setRecoveringEmbed(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    currentTrack.id,
    rawVideoId,
    hasOpenAudio,
    hasItunesPreview,
    isOffline,
    activeMediaOverride,
    currentTrack.title,
    currentTrack.artist,
    currentTrack.durationSeconds,
    currentTrack.youtubeSearchQuery,
    onResolvedPlayableVideoId,
    onPlaybackModeChange,
    showStatusNotice,
  ]);

  // Unified fallback handler when a video mirror or audio stream fails
  const handleNextOrFallbackSource = useCallback(
    (failedId?: string, errorReason?: string) => {
      if (recoveringEmbed || hasOpenAudio || isOffline) return;

      const targetFailedId = failedId || effectiveVideoId;

      if (onPlayerError && errorReason) {
        onPlayerError(errorReason, targetFailedId);
      }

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
        setIframeReady(false);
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
            setIframeReady(false);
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
            showStatusNotice('Stream unavailable right now');
            if (autoAdvanceOnFail && onSkipNext) {
              window.setTimeout(() => {
                onSkipNext();
              }, 1200);
            }
          }
        })
        .finally(() => {
          setRecoveringEmbed(false);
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
      onSkipNext,
      onPlayerError,
      onResolvedPlayableVideoId,
      showStatusNotice,
    ]
  );

  const handleManualRetryStream = useCallback(() => {
    setAllSourcesFailed(false);
    setStreamError(false);
    setUsingPreviewFallback(false);
    setIframeReady(false);
    setHasTriedCleanParamRetry(false);
    setCleanRetryNonce((n) => n + 1);
    failedVideoIdsRef.current = [];
    setRecoveredVideoId(null);
    showStatusNotice('Retrying stream...');
  }, [showStatusNotice]);

  // Watchdog: Detect stalled YouTube iframe loading (> 6.5 seconds without onReady)
  useEffect(() => {
    if (
      !useYouTubeIframe ||
      iframeReady ||
      allSourcesFailed ||
      recoveringEmbed
    ) {
      return;
    }

    const stallTimer = window.setTimeout(() => {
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

  // Listen to YouTube IFrame postMessage API events (onReady, onStateChange, infoDelivery, onError)
  useEffect(() => {
    if (!useYouTubeIframe || !effectiveVideoId) return;

    const handleYtMessage = (event: MessageEvent) => {
      if (
        typeof event.origin !== 'string' ||
        !event.origin.includes('youtube')
      ) {
        return;
      }
      try {
        const data =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (data?.event === 'onReady' || data?.event === 'initialDelivery') {
          setIframeReady(true);
          setAllSourcesFailed(false);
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
          // Background Play Continuity Guard:
          // If browser/OS auto-paused YouTube iframe right after tab switch or screen lock
          // while backgroundPlayEnabled & isPlaying are both true, immediately resume playback!
          if (
            reportedState === 2 &&
            isPlayingRef.current &&
            backgroundPlayRef.current &&
            (document.hidden || Date.now() - lastHiddenAtRef.current < 1500)
          ) {
            window.setTimeout(() => {
              if (isPlayingRef.current && backgroundPlayRef.current) {
                sendYtCommand('playVideo');
              }
            }, 90);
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
            embedTimeRef.current = data.info.currentTime;
            onTimeUpdate(data.info.currentTime, embedDurationRef.current);
            syncMediaSessionPosition(
              data.info.currentTime,
              embedDurationRef.current
            );
          }
        }

        // State 0 = Ended
        if (reportedState === 0) {
          embedTimeRef.current = 0;
          onTrackEnded();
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
            effectiveVideoId,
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
    onTimeUpdate,
    onTrackEnded,
    handleNextOrFallbackSource,
    sendYtCommand,
    syncMediaSessionPosition,
  ]);

  // =========================================================================
  // BACKGROUND PLAY: Silent Keep-Alive Audio Session Anchor + Visibility Guard
  // =========================================================================
  const keepAliveWavUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    try {
      return getSilentKeepAliveWavUrl();
    } catch {
      return '';
    }
  }, []);

  // Activate silent keep-alive <audio> whenever YouTube iframe is playing with Background Play ON
  // so Android/iOS/Desktop OS keeps audio focus & lock-screen MediaSession controls active
  useEffect(() => {
    const el = keepAliveAudioRef.current;
    if (!el || !keepAliveWavUrl) return;
    const shouldRunKeepAlive =
      backgroundPlayEnabled && isPlaying && useYouTubeIframe && !allSourcesFailed;

    el.volume = 0.005;
    el.muted = false;

    if (shouldRunKeepAlive) {
      if (el.paused) {
        el.play().catch(() => {
          // Will start automatically on next user gesture
        });
      }
    } else if (!el.paused) {
      el.pause();
    }
  }, [
    backgroundPlayEnabled,
    isPlaying,
    useYouTubeIframe,
    allSourcesFailed,
    keepAliveWavUrl,
    currentTrack.id,
  ]);

  // Page Visibility Guard for Background Play (tab switch / screen lock / app switch)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        lastHiddenAtRef.current = Date.now();
        if (!isPlayingRef.current) return;

        if (!backgroundPlayRef.current) {
          // User explicitly disabled Background Play — pause cleanly
          if (onSetPlaying) {
            onSetPlaying(false);
          } else if (onPlayPauseToggle) {
            onPlayPauseToggle();
          }
          return;
        }

        // Background Play is ON: keep silent anchor & YouTube iframe running smoothly
        const anchor = keepAliveAudioRef.current;
        if (anchor && useYouTubeIframe && anchor.paused) {
          anchor.play().catch(() => {});
        }
        if (useYouTubeIframe && iframeReady) {
          // Gently assert playVideo after short delay in case mobile browser suspends on hide
          window.setTimeout(() => {
            if (
              document.hidden &&
              isPlayingRef.current &&
              backgroundPlayRef.current &&
              ytPlayerStateRef.current !== 1
            ) {
              sendYtCommand('playVideo');
            }
          }, 250);
        }
      } else {
        // Returned to foreground: sync UI state cleanly without resetting playback
        if (isPlayingRef.current && useYouTubeIframe && iframeReady) {
          if (ytPlayerStateRef.current === 2) {
            sendYtCommand('playVideo');
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    useYouTubeIframe,
    iframeReady,
    sendYtCommand,
    onSetPlaying,
    onPlayPauseToggle,
  ]);

  // =========================================================================
  // LOCK SCREEN, NOTIFICATION & BLUETOOTH MEDIA SESSION API
  // =========================================================================
  const latestHandlersRef = useRef({
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onTrackEnded,
    onSeek,
  });
  latestHandlersRef.current = {
    onPlayPauseToggle,
    onSetPlaying,
    onPreviousTrack,
    onSkipNext,
    onTrackEnded,
    onSeek,
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
      return;
    }
    try {
      const sanitizedThumb = sanitizeImageUrl(currentTrack.thumbnailUrl);
      const ytArt = effectiveVideoId
        ? `https://i.ytimg.com/vi/${effectiveVideoId}/hqdefault.jpg`
        : '';
      const rawArt = sanitizedThumb || ytArt;
      const proxiedArt = rawArt ? buildProxiedImageUrl(rawArt) : '';
      const regionalArt = getRegionalFallbackArtwork(currentTrack.region)?.imageSrc || '';

      const artworkEntries: MediaImage[] = [];
      if (rawArt) {
        artworkEntries.push({
          src: rawArt,
          sizes: '480x360',
          type: 'image/jpeg',
        });
      }
      if (proxiedArt) {
        artworkEntries.push({
          src: proxiedArt,
          sizes: '512x512',
          type: 'image/jpeg',
        });
      }
      if (regionalArt) {
        artworkEntries.push({
          src: regionalArt,
          sizes: '512x512',
          type: 'image/jpeg',
        });
      }

      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.albumTitle || 'Kafal FM',
        artwork: artworkEntries,
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      const setHandler = (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null
      ) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // Some browsers do not support every action type
        }
      };

      setHandler('play', () => {
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(true);
        } else if (!isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        sendYtCommand('playVideo');
      });

      setHandler('pause', () => {
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(false);
        } else if (isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        sendYtCommand('pauseVideo');
      });

      setHandler('stop', () => {
        const h = latestHandlersRef.current;
        if (h.onSetPlaying) {
          h.onSetPlaying(false);
        } else if (isPlayingRef.current && h.onPlayPauseToggle) {
          h.onPlayPauseToggle();
        }
        sendYtCommand('pauseVideo');
      });

      setHandler(
        'previoustrack',
        latestHandlersRef.current.onPreviousTrack
          ? () => latestHandlersRef.current.onPreviousTrack?.()
          : null
      );

      setHandler('nexttrack', () => {
        const h = latestHandlersRef.current;
        if (h.onSkipNext) {
          h.onSkipNext();
        } else {
          h.onTrackEnded();
        }
      });

      setHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        const nextTime = Math.max(0, embedTimeRef.current - offset);
        latestHandlersRef.current.onSeek?.(nextTime);
      });

      setHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        const dur = embedDurationRef.current || currentTrack.durationSeconds || 240;
        const nextTime = Math.min(dur, embedTimeRef.current + offset);
        latestHandlersRef.current.onSeek?.(nextTime);
      });

      setHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
          latestHandlersRef.current.onSeek?.(Math.max(0, details.seekTime));
        }
      });

      syncMediaSessionPosition(
        embedTimeRef.current,
        embedDurationRef.current || currentTrack.durationSeconds || 240,
        true
      );
    } catch {
      // Ignore MediaSession errors
    }
  }, [
    currentTrack,
    effectiveVideoId,
    isPlaying,
    sendYtCommand,
    syncMediaSessionPosition,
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
        if (!hasOpenAudio) {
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
  ]);

  // Sync Native <audio> element play/pause
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !useNativeAudioElement || !effectiveAudioStream) return;
    if (isPlaying) {
      audio.play().catch((err) => {
        if (onPlayerError) onPlayerError('audio_play_blocked', err);
        setStreamError(true);
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, useNativeAudioElement, effectiveAudioStream, onPlayerError]);

  // Sync YouTube IFrame playVideo / pauseVideo via postMessage (NEVER reloads iframe!)
  useEffect(() => {
    if (!useYouTubeIframe || !effectiveVideoId || !iframeReady) return;
    sendYtCommand(isPlaying ? 'playVideo' : 'pauseVideo');
  }, [isPlaying, useYouTubeIframe, effectiveVideoId, iframeReady, sendYtCommand]);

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

  // Reset playback clock ONLY on actual track ID change
  useEffect(() => {
    if (Date.now() - lastSeekTimestampRef.current > 600) {
      embedTimeRef.current = 0;
      pendingAudioSeekRef.current = null;
      pendingEmbedSeekRef.current = null;
    }
  }, [currentTrack.id]);

  // Seamless Video <-> Audio Mode Transition Safety Guard:
  // Because the SINGLE YouTube <iframe> stays continuously mounted with an immutable URL,
  // toggling playbackMode does NOT reload or seek-restart the video!
  // We ONLY send a non-destructive `playVideo` nudge if a mobile browser briefly paused it during CSS layout switch.
  useEffect(() => {
    if (prevPlaybackModeRef.current === playbackMode) return;
    prevPlaybackModeRef.current = playbackMode;

    if (!useYouTubeIframe || !iframeReady || !isPlayingRef.current) return;

    const resumeGuardTimer = window.setTimeout(() => {
      if (
        isPlayingRef.current &&
        ytPlayerStateRef.current !== 1 &&
        ytPlayerStateRef.current !== 3
      ) {
        sendYtCommand('playVideo');
      }
    }, 140);

    return () => window.clearTimeout(resumeGuardTimer);
  }, [playbackMode, useYouTubeIframe, iframeReady, sendYtCommand]);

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

  // Smooth progress timer when YouTube iframe or cached offline WAV is driving playback
  useEffect(() => {
    const isUsingCachedLoop = Boolean(
      useNativeAudioElement &&
        effectiveAudioStream &&
        effectiveAudioStream.startsWith('data:audio/wav')
    );
    if ((!useYouTubeIframe && !isUsingCachedLoop) || !isPlaying || allSourcesFailed) {
      return;
    }
    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = ((now - lastTick) / 1000) * playbackRate;
      lastTick = now;
      const totalDur = Math.max(
        embedDurationRef.current || currentTrack.durationSeconds || 240,
        1
      );
      const nextTime = embedTimeRef.current + deltaSec;
      if (nextTime <= totalDur) {
        embedTimeRef.current = nextTime;
        onTimeUpdate(nextTime, totalDur);
        syncMediaSessionPosition(nextTime, totalDur);
      } else {
        embedTimeRef.current = 0;
        onTrackEnded();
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
    onTimeUpdate,
    onTrackEnded,
    syncMediaSessionPosition,
  ]);

  const originParam = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `&origin=${encodeURIComponent(
      window.location.origin
    )}&widget_referrer=${encodeURIComponent(window.location.href)}`;
  }, []);

  // IMMUTABLE iframe src per (effectiveVideoId, cleanRetryNonce):
  // NEVER depends on isPlaying, playbackMode, or pendingEmbedSeekRef so the browser
  // NEVER reloads the iframe or restarts the track when pausing or toggling Audio <-> Video!
  const cleanEmbedUrl = useMemo(() => {
    if (!effectiveVideoId) return '';
    const initialAutoplay = isPlayingRef.current ? 1 : 0;
    return `https://www.youtube-nocookie.com/embed/${effectiveVideoId}?autoplay=${initialAutoplay}&rel=0&playsinline=1&modestbranding=1&enablejsapi=1${
      cleanRetryNonce > 0 ? `&retry=${cleanRetryNonce}` : ''
    }${originParam}`;
  }, [effectiveVideoId, cleanRetryNonce, originParam]);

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
    setIframeReady(true);
    try {
      const win = iframeRef.current?.contentWindow;
      if (!win || !effectiveVideoId) return;
      win.postMessage(
        JSON.stringify({
          event: 'listening',
          id: effectiveVideoId,
          channel: 'widget',
        }),
        '*'
      );
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'addEventListener',
          args: ['onError'],
          id: effectiveVideoId,
          channel: 'widget',
        }),
        '*'
      );
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: 'addEventListener',
          args: ['onStateChange'],
          id: effectiveVideoId,
          channel: 'widget',
        }),
        '*'
      );
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func: isPlayingRef.current ? 'playVideo' : 'pauseVideo',
          args: [],
          id: effectiveVideoId,
          channel: 'widget',
        }),
        '*'
      );
    } catch {
      // Ignore cross-origin postMessage restrictions
    }
  }, [effectiveVideoId]);

  return (
    <div className="w-full space-y-2">
      {/* Silent Background-Play Keep-Alive Audio Session Anchor */}
      {keepAliveWavUrl && (
        <audio
          ref={keepAliveAudioRef}
          src={keepAliveWavUrl}
          loop
          playsInline
          preload="auto"
          aria-hidden="true"
          className="hidden"
        />
      )}

      {/* Brief Non-Blocking Stream Recovery Notice */}
      {fallbackStatusNotice && (
        <div
          role="status"
          className="px-3 py-1.5 rounded-xl kafal-highlight-bg text-[11px] font-bold flex items-center justify-between gap-2 animate-fade-in-up"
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

      {/* Hidden native <audio> element when playing Open / Offline / Preview audio */}
      {useNativeAudioElement && effectiveAudioStream && (
        <audio
          key={`${currentTrack.id}-${effectiveAudioStream}`}
          ref={audioRef}
          src={effectiveAudioStream}
          autoPlay={isPlaying}
          playsInline
          loop={effectiveAudioStream.startsWith('data:audio/wav')}
          onLoadedMetadata={(e) => {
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
              !effectiveAudioStream.startsWith('data:audio/wav') &&
              el.duration &&
              Number.isFinite(el.duration)
            ) {
              embedDurationRef.current = el.duration;
              onTimeUpdate(el.currentTime, el.duration);
              syncMediaSessionPosition(el.currentTime, el.duration, true);
            }
          }}
          onTimeUpdate={(e) => {
            if (effectiveAudioStream.startsWith('data:audio/wav')) {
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
            onTimeUpdate(el.currentTime, dur);
            syncMediaSessionPosition(el.currentTime, dur);
          }}
          onEnded={() => {
            if (!effectiveAudioStream.startsWith('data:audio/wav')) {
              embedTimeRef.current = 0;
              onTrackEnded();
            }
          }}
          onError={() => {
            setStreamError(true);
            if (usingPreviewFallback) {
              setUsingPreviewFallback(false);
              setAllSourcesFailed(true);
            } else if (hasItunesPreview && !effectiveVideoId) {
              setUsingPreviewFallback(true);
              showStatusNotice('Switched to backup audio stream');
            } else if (!effectiveVideoId) {
              setAllSourcesFailed(true);
            }
          }}
        />
      )}

      {/* ALL SOURCES FAILED RECOVERY CARD */}
      {allSourcesFailed ? (
        <div className="w-full aspect-video rounded-2xl overflow-hidden kafal-card border border-[var(--border-hairline)] p-4 flex flex-col justify-between gap-2 kafal-text-primary">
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
              rel="noopener noreferrer"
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
      ) : (
        <>
          {/* SINGLE PERSISTENT YOUTUBE IFRAME:
              Stays continuously mounted with valid non-throttled dimensions across Video & Audio modes
              so switching Audio <-> Video NEVER unmounts, freezes, or restarts playback! */}
          {useYouTubeIframe && (
            <div
              onClick={() => {
                if (!isAudioVisualMode) {
                  setShowVideoOverlay((prev) => !prev);
                }
              }}
              className={
                isAudioVisualMode
                  ? 'fixed bottom-2 right-2 w-[240px] h-[135px] opacity-[0.001] pointer-events-none -z-10 overflow-hidden'
                  : 'relative w-full aspect-video overflow-hidden rounded-2xl bg-black group transition-all duration-300'
              }
            >
              <iframe
                ref={iframeRef}
                key={`yt-stream-${currentTrack.id}-${effectiveVideoId}-${cleanRetryNonce}`}
                title={`${currentTrack.title} — ${currentTrack.artist}`}
                src={cleanEmbedUrl}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen={!isAudioVisualMode}
                onLoad={handleIframeLoad}
                aria-hidden={isAudioVisualMode}
                tabIndex={isAudioVisualMode ? -1 : 0}
                className="absolute inset-0 w-full h-full border-0"
              />

              {!isAudioVisualMode && recoveringEmbed && (
                <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center gap-2 text-white text-xs z-10">
                  <Loader2 className="w-5 h-5 kafal-highlight-text animate-spin" />
                  <span>Loading video stream...</span>
                </div>
              )}

              {!isAudioVisualMode && activeMediaOverride && (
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
              {!isAudioVisualMode && (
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
            isOffline &&
            !cachedTrackEntry &&
            onToggleCacheCurrentTrack &&
            canSaveTrackOffline(currentTrack) &&
            !isCurrentTrackCached && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px]">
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
