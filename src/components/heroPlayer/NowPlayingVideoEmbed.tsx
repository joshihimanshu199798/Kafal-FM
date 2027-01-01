import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../../services/youtubeFallback';

export interface NowPlayingVideoHandle {
  play: () => void;
  pause: () => void;
  seekTo: (videoSeconds: number) => void;
  stop: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
}

export interface NowPlayingVideoEmbedProps {
  videoId: string;
  sessionId?: number;
  startSeconds?: number;
  autoPlay?: boolean;
  isVisible: boolean;
  onTimeUpdate: (videoTimeSec: number, videoDurationSec: number) => void;
  onStateChange: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  onReady?: (durationSec: number) => void;
  onError: (reason: string, kind: 'error' | 'timeout') => void;
}

const YT_STATE_ENDED = 0;
const YT_STATE_PLAYING = 1;
const YT_STATE_PAUSED = 2;
const YT_STATE_BUFFERING = 3;
const START_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

interface SharedPlayerCallbacks {
  token: number;
  videoId: string;
  isVisible: () => boolean;
  onReady?: (durationSec: number) => void;
  onTimeUpdate?: (videoTimeSec: number, videoDurationSec: number) => void;
  onStateChange?: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  onError?: (reason: string, kind: 'error' | 'timeout') => void;
}

/**
 * Module-level singleton YouTube IFrame Player so the official API script is
 * loaded once and a single YT.Player instance is reused across mode switches
 * and tracks. Every async action and callback is guarded by a monotonic token
 * so late responses from previous songs or parked sessions are ignored.
 */
let sharedWrapperEl: HTMLDivElement | null = null;
let sharedParkingEl: HTMLDivElement | null = null;
let sharedPlayer: YTPlayerInstance | null = null;
let sharedPlayerReady = false;
let sharedPlayerInitPromise: Promise<YTPlayerInstance | null> | null = null;
let sharedCallbacks: SharedPlayerCallbacks | null = null;
let sharedRequestSeq = 0;
let sharedActiveVideoId = '';
let sharedLastTime = 0;
let sharedLastDuration = 0;
let sharedPollTimer: number | null = null;
let sharedStartTimeout: number | null = null;

function ensureParkingEl(): HTMLDivElement {
  if (sharedParkingEl && sharedParkingEl.isConnected) return sharedParkingEl;
  const park = document.createElement('div');
  park.setAttribute('aria-hidden', 'true');
  park.style.position = 'fixed';
  park.style.left = '-9999px';
  park.style.top = '-9999px';
  park.style.width = '200px';
  park.style.height = '200px';
  park.style.pointerEvents = 'none';
  park.style.visibility = 'hidden';
  park.style.overflow = 'hidden';
  document.body.appendChild(park);
  sharedParkingEl = park;
  return park;
}

function ensureWrapperEl(): HTMLDivElement {
  if (!sharedWrapperEl) {
    const wrap = document.createElement('div');
    wrap.style.width = '100%';
    wrap.style.height = '100%';
    wrap.style.minWidth = '200px';
    wrap.style.minHeight = '200px';
    wrap.style.backgroundColor = '#000';
    sharedWrapperEl = wrap;
  }
  return sharedWrapperEl;
}

function clearStartTimeout(): void {
  if (sharedStartTimeout !== null) {
    window.clearTimeout(sharedStartTimeout);
    sharedStartTimeout = null;
  }
}

function readSharedTime(): number {
  try {
    if (
      sharedPlayer &&
      sharedPlayerReady &&
      typeof sharedPlayer.getCurrentTime === 'function'
    ) {
      const t = sharedPlayer.getCurrentTime();
      if (typeof t === 'number' && Number.isFinite(t) && t >= 0) {
        sharedLastTime = t;
        return t;
      }
    }
  } catch {
    // ignore detached iframe errors
  }
  return sharedLastTime;
}

function readSharedDuration(): number {
  try {
    if (
      sharedPlayer &&
      sharedPlayerReady &&
      typeof sharedPlayer.getDuration === 'function'
    ) {
      const d = sharedPlayer.getDuration();
      if (typeof d === 'number' && Number.isFinite(d) && d > 0) {
        sharedLastDuration = d;
        return d;
      }
    }
  } catch {
    // ignore detached iframe errors
  }
  return sharedLastDuration;
}

function readLoadedVideoId(): string {
  try {
    const id = sharedPlayer?.getVideoData?.()?.video_id;
    if (typeof id === 'string' && id.trim()) return id.trim();
  } catch {
    // ignore
  }
  try {
    const url = sharedPlayer?.getVideoUrl?.();
    if (typeof url === 'string' && url) {
      const match = url.match(/[?&]v=([A-Za-z0-9_-]{11})/);
      if (match?.[1]) return match[1];
    }
  } catch {
    // ignore
  }
  return '';
}

/**
 * Best-effort ad detection on YouTube's official IFrame Player API:
 * during pre-roll/mid-roll ads, YouTube temporarily reports a different
 * video_id than the requested track (or enters PLAYING with a different ID).
 */
function isAdOrDifferentActiveVideo(requestedVideoId: string): boolean {
  if (!sharedPlayer || !sharedPlayerReady) return false;
  const loadedId = readLoadedVideoId();
  if (!loadedId) return false;
  if (loadedId !== requestedVideoId) {
    try {
      const st = sharedPlayer.getPlayerState?.();
      if (st === YT_STATE_PLAYING || st === YT_STATE_BUFFERING || st === YT_STATE_PAUSED) {
        return true;
      }
    } catch {
      return true;
    }
  }
  return false;
}

function isHiddenOrBackgrounded(): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return true;
  }
  return !sharedCallbacks || !sharedCallbacks.isVisible();
}

function stopSharedPoll(): void {
  if (sharedPollTimer !== null) {
    window.clearInterval(sharedPollTimer);
    sharedPollTimer = null;
  }
}

function startSharedPoll(): void {
  if (sharedPollTimer !== null) return;
  sharedPollTimer = window.setInterval(() => {
    const cb = sharedCallbacks;
    if (!sharedPlayerReady || !cb || cb.token !== sharedRequestSeq) return;
    if (isHiddenOrBackgrounded()) return;
    // Skip reporting ad playback time into the song seek bar & lyrics
    if (isAdOrDifferentActiveVideo(cb.videoId)) {
      clearStartTimeout();
      return;
    }
    cb.onTimeUpdate?.(readSharedTime(), readSharedDuration());
  }, POLL_INTERVAL_MS);
}

function armStartTimeout(token: number, requestedVideoId: string): void {
  clearStartTimeout();
  const checkAfterMs = (delayMs: number) => {
    sharedStartTimeout = window.setTimeout(() => {
      sharedStartTimeout = null;
      const cb = sharedCallbacks;
      if (!cb || cb.token !== token || sharedRequestSeq !== token) return;
      if (isHiddenOrBackgrounded()) return;

      // Never time out if player is actively playing (including during an ad)
      try {
        const state = sharedPlayer?.getPlayerState?.();
        if (state === YT_STATE_PLAYING) {
          clearStartTimeout();
          return;
        }
        if (isAdOrDifferentActiveVideo(requestedVideoId)) {
          // Re-check gently while ad finishes instead of falsely timing out
          checkAfterMs(4000);
          return;
        }
      } catch {
        // fall through to timeout
      }

      cb.onError?.('Video did not start within 10 seconds', 'timeout');
    }, delayMs);
  };
  checkAfterMs(START_TIMEOUT_MS);
}

function parkSharedPlayer(stopPlayback: boolean): void {
  sharedRequestSeq += 1;
  clearStartTimeout();
  stopSharedPoll();
  if (sharedPlayer && sharedPlayerReady) {
    try {
      sharedPlayer.pauseVideo?.();
    } catch {
      // ignore
    }
    if (stopPlayback) {
      try {
        sharedPlayer.stopVideo?.();
      } catch {
        // ignore
      }
    }
  }
  if (sharedWrapperEl && typeof document !== 'undefined' && document.body) {
    try {
      ensureParkingEl().appendChild(sharedWrapperEl);
    } catch {
      // ignore
    }
  }
}

function ensureSharedPlayer(
  initialVideoId: string,
  initialStartSeconds: number,
  autoPlay: boolean
): Promise<YTPlayerInstance | null> {
  if (sharedPlayer && sharedPlayerReady) {
    return Promise.resolve(sharedPlayer);
  }
  if (sharedPlayerInitPromise) {
    return sharedPlayerInitPromise;
  }

  sharedPlayerInitPromise = loadYouTubeIframeApi()
    .then((YT) => {
      if (!YT || typeof YT.Player !== 'function') {
        sharedPlayerInitPromise = null;
        return null;
      }

      const wrapper = ensureWrapperEl();
      const mountChild = document.createElement('div');
      mountChild.style.width = '100%';
      mountChild.style.height = '100%';
      wrapper.innerHTML = '';
      wrapper.appendChild(mountChild);

      if (!wrapper.isConnected && document.body) {
        ensureParkingEl().appendChild(wrapper);
      }

      const startInt = Math.max(0, Math.floor(initialStartSeconds));
      const origin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : '';
      const playerVars: Record<string, string | number> = {
        autoplay: autoPlay ? 1 : 0,
        controls: 1,
        playsinline: 1,
        rel: 0,
        modestbranding: 1,
        start: startInt,
      };
      if (origin && origin !== 'null' && /^https?:\/\//i.test(origin)) {
        playerVars.origin = origin;
      }

      return new Promise<YTPlayerInstance | null>((resolve) => {
        const initTimeoutId = window.setTimeout(() => {
          if (!sharedPlayerReady) {
            sharedPlayerInitPromise = null;
            resolve(null);
          }
        }, START_TIMEOUT_MS);

        try {
          sharedActiveVideoId = initialVideoId;
          sharedPlayer = new YT.Player(mountChild, {
            host: 'https://www.youtube.com',
            videoId: initialVideoId,
            width: '100%',
            height: '100%',
            playerVars,
            events: {
              onReady: () => {
                window.clearTimeout(initTimeoutId);
                sharedPlayerReady = true;
                sharedPlayerInitPromise = null;
                resolve(sharedPlayer);
              },
              onStateChange: (ev) => {
                const cb = sharedCallbacks;
                const state = ev.data;

                // Never allow a parked/hidden/backgrounded player to keep playing
                if (!cb || cb.token !== sharedRequestSeq || isHiddenOrBackgrounded()) {
                  if (state === YT_STATE_PLAYING || state === YT_STATE_BUFFERING) {
                    try {
                      sharedPlayer?.pauseVideo?.();
                    } catch {
                      // ignore
                    }
                  }
                  return;
                }

                // Ad playback started: clear timeout and keep audio paused, don't corrupt seek bar
                if (state === YT_STATE_PLAYING && isAdOrDifferentActiveVideo(cb.videoId)) {
                  clearStartTimeout();
                  cb.onStateChange?.('playing');
                  return;
                }

                if (state === YT_STATE_PLAYING) {
                  clearStartTimeout();
                  cb.onStateChange?.('playing');
                } else if (state === YT_STATE_PAUSED) {
                  cb.onStateChange?.('paused');
                } else if (state === YT_STATE_BUFFERING) {
                  cb.onStateChange?.('buffering');
                } else if (state === YT_STATE_ENDED) {
                  // Ignore ad-end transition into the actual video
                  if (isAdOrDifferentActiveVideo(cb.videoId)) return;
                  clearStartTimeout();
                  cb.onStateChange?.('ended');
                }
                if (!isAdOrDifferentActiveVideo(cb.videoId)) {
                  cb.onTimeUpdate?.(readSharedTime(), readSharedDuration());
                }
              },
              onError: (ev) => {
                const cb = sharedCallbacks;
                if (!cb || cb.token !== sharedRequestSeq) return;
                clearStartTimeout();
                cb.onError?.(
                  `YouTube error code ${ev?.data ?? 'unknown'}`,
                  'error'
                );
              },
            },
          });
        } catch {
          window.clearTimeout(initTimeoutId);
          sharedPlayerInitPromise = null;
          resolve(null);
        }
      });
    })
    .catch(() => {
      sharedPlayerInitPromise = null;
      return null;
    });

  return sharedPlayerInitPromise;
}

/**
 * Official YouTube IFrame Player API embed for the Now Playing Video mode.
 *
 * - Loads the YouTube IFrame API once and reuses a single YT.Player instance.
 * - Guards all async responses with monotonic tokens so rapid skips never leak.
 * - Times out after 10s if playback never starts, while never timing out during ads.
 * - Pauses automatically when hidden or when the app moves to the background.
 */
export const NowPlayingVideoEmbed = forwardRef<
  NowPlayingVideoHandle,
  NowPlayingVideoEmbedProps
>(
  (
    {
      videoId,
      sessionId = 0,
      startSeconds = 0,
      autoPlay = true,
      isVisible,
      onTimeUpdate,
      onStateChange,
      onReady,
      onError,
    },
    ref
  ) => {
    const slotRef = useRef<HTMLDivElement | null>(null);
    const activeRef = useRef(true);
    const failedRef = useRef(false);
    const myTokenRef = useRef(0);
    const isVisibleRef = useRef(isVisible);
    const startSecondsRef = useRef(Math.max(0, startSeconds));
    const autoPlayRef = useRef(autoPlay);
    isVisibleRef.current = isVisible;
    startSecondsRef.current = Math.max(0, startSeconds);
    autoPlayRef.current = autoPlay;

    const onTimeUpdateRef = useRef(onTimeUpdate);
    const onStateChangeRef = useRef(onStateChange);
    const onReadyRef = useRef(onReady);
    const onErrorRef = useRef(onError);
    onTimeUpdateRef.current = onTimeUpdate;
    onStateChangeRef.current = onStateChange;
    onReadyRef.current = onReady;
    onErrorRef.current = onError;

    useImperativeHandle(ref, () => ({
      play: () => {
        try {
          if (sharedPlayerReady && sharedCallbacks?.token === myTokenRef.current) {
            sharedPlayer?.playVideo?.();
          }
        } catch {
          // ignore
        }
      },
      pause: () => {
        clearStartTimeout();
        try {
          if (sharedPlayerReady) {
            sharedPlayer?.pauseVideo?.();
          }
        } catch {
          // ignore
        }
      },
      seekTo: (videoSeconds: number) => {
        const safe = Math.max(0, Number.isFinite(videoSeconds) ? videoSeconds : 0);
        sharedLastTime = safe;
        try {
          if (sharedPlayerReady && sharedCallbacks?.token === myTokenRef.current) {
            sharedPlayer?.seekTo?.(safe, true);
          }
        } catch {
          // ignore
        }
      },
      stop: () => {
        activeRef.current = false;
        sharedCallbacks = null;
        parkSharedPlayer(true);
      },
      getCurrentTime: () => readSharedTime(),
      getDuration: () => readSharedDuration(),
    }));

    // Attach the single shared YT.Player into this cover-art slot and load the requested videoId
    useEffect(() => {
      const safeVideoId = videoId.trim();
      if (!safeVideoId) {
        onErrorRef.current('Missing video ID', 'error');
        return;
      }

      const token = ++sharedRequestSeq;
      myTokenRef.current = token;
      activeRef.current = true;
      failedRef.current = false;
      sharedLastTime = startSecondsRef.current;

      const callbacks: SharedPlayerCallbacks = {
        token,
        videoId: safeVideoId,
        isVisible: () => isVisibleRef.current,
        onReady: (dur) => {
          if (activeRef.current && !failedRef.current && sharedRequestSeq === token) {
            onReadyRef.current?.(dur);
          }
        },
        onTimeUpdate: (t, d) => {
          if (activeRef.current && !failedRef.current && sharedRequestSeq === token) {
            onTimeUpdateRef.current(t, d);
          }
        },
        onStateChange: (s) => {
          if (activeRef.current && !failedRef.current && sharedRequestSeq === token) {
            onStateChangeRef.current(s);
          }
        },
        onError: (reason, kind) => {
          if (!activeRef.current || failedRef.current || sharedRequestSeq !== token) {
            return;
          }
          failedRef.current = true;
          clearStartTimeout();
          onErrorRef.current(reason, kind);
        },
      };
      sharedCallbacks = callbacks;

      // Move the shared wrapper directly into the visible slot so the iframe is reused
      const slotEl = slotRef.current;
      const wrapperEl = ensureWrapperEl();
      if (slotEl && wrapperEl.parentElement !== slotEl) {
        slotEl.appendChild(wrapperEl);
      }

      const desiredStart = startSecondsRef.current;
      const shouldAutoPlay = autoPlayRef.current;
      const wasAlreadyReady = sharedPlayerReady;

      // Arm ad-safe 10s start timeout when expecting playback to begin
      if (shouldAutoPlay && isVisibleRef.current && document.visibilityState !== 'hidden') {
        armStartTimeout(token, safeVideoId);
      }

      void ensureSharedPlayer(safeVideoId, desiredStart, shouldAutoPlay).then(
        (player) => {
          // Ignore late resolution if user skipped or switched back to audio
          if (!activeRef.current || failedRef.current || sharedRequestSeq !== token) {
            return;
          }
          if (!player) {
            failedRef.current = true;
            clearStartTimeout();
            onErrorRef.current('YouTube player failed to load', 'error');
            return;
          }

          // Re-ensure wrapper is mounted inside this slot in case DOM moved during async API init
          if (slotRef.current && wrapperEl.parentElement !== slotRef.current) {
            slotRef.current.appendChild(wrapperEl);
          }

          const shouldStayPaused =
            !shouldAutoPlay ||
            !isVisibleRef.current ||
            document.visibilityState === 'hidden';

          if (wasAlreadyReady) {
            try {
              if (shouldStayPaused) {
                player.cueVideoById?.(safeVideoId, desiredStart);
              } else {
                player.loadVideoById?.(safeVideoId, desiredStart);
              }
              sharedActiveVideoId = safeVideoId;
            } catch {
              if (sharedActiveVideoId === safeVideoId && desiredStart > 0.5) {
                try {
                  player.seekTo?.(desiredStart, true);
                } catch {
                  // ignore
                }
              }
            }
          } else if (shouldStayPaused) {
            try {
              player.pauseVideo?.();
            } catch {
              // ignore
            }
          } else if (desiredStart > 0.5) {
            try {
              player.seekTo?.(desiredStart, true);
            } catch {
              // ignore
            }
          }

          if (shouldStayPaused) {
            clearStartTimeout();
          }

          const dur = readSharedDuration();
          onReadyRef.current?.(dur);
          onTimeUpdateRef.current(readSharedTime(), dur);
          startSharedPoll();
        }
      );

      return () => {
        activeRef.current = false;
        if (sharedCallbacks === callbacks) {
          sharedCallbacks = null;
        }
        // Only park if no newer session has already claimed the shared player
        if (sharedRequestSeq === token) {
          parkSharedPlayer(false);
        }
      };
    }, [videoId, sessionId]);

    // Pause immediately when player becomes hidden
    useEffect(() => {
      if (!isVisible && sharedPlayerReady) {
        clearStartTimeout();
        try {
          sharedPlayer?.pauseVideo?.();
        } catch {
          // ignore
        }
      }
    }, [isVisible]);

    // Pause immediately when app goes to background
    useEffect(() => {
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden' && sharedPlayerReady) {
          clearStartTimeout();
          try {
            sharedPlayer?.pauseVideo?.();
          } catch {
            // ignore
          }
        }
      };
      const handlePageHide = () => {
        clearStartTimeout();
        if (sharedPlayerReady) {
          try {
            sharedPlayer?.pauseVideo?.();
          } catch {
            // ignore
          }
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('pagehide', handlePageHide);
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('pagehide', handlePageHide);
      };
    }, []);

    return (
      <div
        ref={slotRef}
        data-testid="now-playing-youtube-video"
        className="w-full h-full min-w-[200px] min-h-[200px] bg-black"
      />
    );
  }
);

NowPlayingVideoEmbed.displayName = 'NowPlayingVideoEmbed';
