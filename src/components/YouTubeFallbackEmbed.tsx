import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ExternalLink,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  YTPlayerInstance,
  buildYouTubeMusicWatchUrl,
  isValidYouTubeVideoId,
  loadYouTubeIframeApi,
} from '../services/youtubeFallback';

export interface YouTubeFallbackEmbedProps {
  videoId: string;
  trackTitle: string;
  channelName?: string;
  isPlaying: boolean;
  isSheetOpen: boolean;
  showVideoDrawer: boolean;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  seekRequest: { time: number; timestamp: number } | null;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onPlayingStateChange: (playing: boolean) => void;
  onEnded: () => void;
  onError: (code: number) => void;
  onRetryDirectAudio: () => void;
  onHideVideoDrawer: () => void;
  onExpandFullPlayer?: () => void;
  onDismiss: () => void;
}

/**
 * Single persistent embedded YouTube IFrame Player (minimum 200x200 CSS px).
 * - Uses `https://www.youtube-nocookie.com` with
 *   `enablejsapi=1&playsinline=1&controls=0&modestbranding=1&iv_load_policy=3&rel=0`.
 * - Stays cleanly tucked behind the player UI when `showVideoDrawer` is false so
 *   1:1 album artwork, waveform scrubber, and transport buttons remain unobstructed.
 * - Opens smoothly inside a compact collapsible Watch Video drawer on demand without
 *   unmounting or interrupting playback.
 */
export const YouTubeFallbackEmbed: React.FC<YouTubeFallbackEmbedProps> = ({
  videoId,
  trackTitle,
  channelName,
  isPlaying,
  isSheetOpen,
  showVideoDrawer,
  volume,
  isMuted,
  playbackRate,
  seekRequest,
  onTimeUpdate,
  onPlayingStateChange,
  onEnded,
  onError,
  onRetryDirectAudio,
  onHideVideoDrawer,
  onExpandFullPlayer,
  onDismiss,
}) => {
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string>('');
  const lastSeekTsRef = useRef<number>(0);
  const endedFiredForVideoRef = useRef<string>('');
  const [playerReady, setPlayerReady] = useState(false);
  const [embedErrorCode, setEmbedErrorCode] = useState<number | null>(null);

  const callbacksRef = useRef({
    onTimeUpdate,
    onPlayingStateChange,
    onEnded,
    onError,
  });
  callbacksRef.current = {
    onTimeUpdate,
    onPlayingStateChange,
    onEnded,
    onError,
  };

  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;

  const safeVideoId = isValidYouTubeVideoId(videoId) ? videoId.trim() : '';

  // Initialize / reuse YT.Player once using privacy-enhanced youtube-nocookie host
  useEffect(() => {
    if (!safeVideoId) return;
    let cancelled = false;
    setEmbedErrorCode(null);
    endedFiredForVideoRef.current = '';

    // Reuse existing player instance when switching tracks in fallback mode
    if (ytPlayerRef.current && playerReady) {
      if (loadedVideoIdRef.current !== safeVideoId) {
        loadedVideoIdRef.current = safeVideoId;
        try {
          if (isPlayingRef.current) {
            ytPlayerRef.current.loadVideoById?.(safeVideoId, 0);
          } else {
            ytPlayerRef.current.cueVideoById?.(safeVideoId, 0);
          }
        } catch {
          // ignore transient reload error
        }
      }
      return;
    }

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !YT || typeof YT.Player !== 'function') {
        if (!cancelled) {
          setEmbedErrorCode(-1);
          callbacksRef.current.onError(-1);
        }
        return;
      }
      if (!playerMountRef.current || ytPlayerRef.current) return;

      const mountTarget = document.createElement('div');
      mountTarget.style.width = '100%';
      mountTarget.style.height = '100%';
      playerMountRef.current.innerHTML = '';
      playerMountRef.current.appendChild(mountTarget);

      loadedVideoIdRef.current = safeVideoId;

      try {
        ytPlayerRef.current = new YT.Player(mountTarget, {
          host: 'https://www.youtube-nocookie.com',
          videoId: safeVideoId,
          width: '100%',
          height: '100%',
          playerVars: {
            enablejsapi: 1,
            playsinline: 1,
            controls: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            rel: 0,
            autoplay: isPlayingRef.current ? 1 : 0,
            origin:
              typeof window !== 'undefined' ? window.location.origin : undefined,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              setPlayerReady(true);
              try {
                ev.target.setVolume?.(Math.max(0, Math.min(100, volumeRef.current)));
                if (isMutedRef.current) ev.target.mute?.();
                else ev.target.unMute?.();
                ev.target.setPlaybackRate?.(playbackRateRef.current || 1);
                if (isPlayingRef.current) ev.target.playVideo?.();
              } catch {
                // ignore
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const ended = YT.PlayerState?.ENDED ?? 0;
              const playing = YT.PlayerState?.PLAYING ?? 1;
              const paused = YT.PlayerState?.PAUSED ?? 2;
              if (ev.data === ended) {
                if (endedFiredForVideoRef.current !== loadedVideoIdRef.current) {
                  endedFiredForVideoRef.current = loadedVideoIdRef.current;
                  callbacksRef.current.onEnded();
                }
              } else if (ev.data === playing) {
                endedFiredForVideoRef.current = '';
                callbacksRef.current.onPlayingStateChange(true);
              } else if (ev.data === paused) {
                callbacksRef.current.onPlayingStateChange(false);
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              setEmbedErrorCode(ev.data);
              callbacksRef.current.onError(ev.data);
            },
          },
        });
      } catch {
        setEmbedErrorCode(-1);
        callbacksRef.current.onError(-1);
      }
    });

    return () => {
      cancelled = true;
    };
    // Intentionally keep player instance alive across prop changes; cleanup runs on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeVideoId]);

  // Clean unmount destruction
  useEffect(() => {
    return () => {
      try {
        ytPlayerRef.current?.destroy?.();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
      loadedVideoIdRef.current = '';
    };
  }, []);

  // Sync Play / Pause
  useEffect(() => {
    if (!playerReady || !ytPlayerRef.current) return;
    try {
      if (isPlaying) ytPlayerRef.current.playVideo?.();
      else ytPlayerRef.current.pauseVideo?.();
    } catch {
      // ignore
    }
  }, [isPlaying, playerReady]);

  // Sync Volume / Mute / PlaybackRate
  useEffect(() => {
    if (!playerReady || !ytPlayerRef.current) return;
    try {
      ytPlayerRef.current.setVolume?.(Math.max(0, Math.min(100, volume)));
      if (isMuted) ytPlayerRef.current.mute?.();
      else ytPlayerRef.current.unMute?.();
      ytPlayerRef.current.setPlaybackRate?.(playbackRate || 1);
    } catch {
      // ignore
    }
  }, [volume, isMuted, playbackRate, playerReady]);

  // Sync Seek requests from Kafal FM's waveform/scrubber
  useEffect(() => {
    if (!seekRequest || !playerReady || !ytPlayerRef.current) return;
    if (seekRequest.timestamp === lastSeekTsRef.current) return;
    lastSeekTsRef.current = seekRequest.timestamp;
    try {
      const dur = ytPlayerRef.current.getDuration?.() ?? 0;
      const safeTarget =
        Number.isFinite(dur) && dur > 2
          ? Math.max(0, Math.min(seekRequest.time, dur - 1))
          : Math.max(0, seekRequest.time);
      ytPlayerRef.current.seekTo?.(safeTarget, true);
    } catch {
      // ignore
    }
  }, [seekRequest, playerReady]);

  // Poll current time & duration while ready so waveform + mini-player hairline stay synced
  useEffect(() => {
    if (!playerReady) return;
    const timer = window.setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime?.() ?? 0;
        const dur = p.getDuration?.() ?? 0;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
      } catch {
        // ignore
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [playerReady]);

  if (!safeVideoId) return null;

  const watchUrl = buildYouTubeMusicWatchUrl(safeVideoId);

  // When Watch Video drawer is closed, keep the single persistent YT.Player mounted
  // at 200x200 behind the UI with opacity-0 and pointer-events-none so audio keeps
  // playing smoothly without cluttering the 1:1 album artwork or custom controls.
  const wrapperClass = showVideoDrawer
    ? isSheetOpen
      ? 'fixed left-1/2 -translate-x-1/2 top-[max(4.5rem,calc(env(safe-area-inset-top,0px)+4.1rem))] w-[min(88vw,328px)] z-[58] rounded-2xl overflow-hidden bg-[#09090B]/98 backdrop-blur-xl border border-white/[0.12] shadow-[0_24px_54px_rgba(0,0,0,0.85)] transition-all duration-200'
      : 'fixed right-3 bottom-[max(9.75rem,calc(9.75rem+env(safe-area-inset-bottom,0px)))] w-[min(78vw,280px)] z-[46] rounded-2xl overflow-hidden bg-[#141417]/96 backdrop-blur-xl border border-white/[0.12] shadow-[0_16px_40px_rgba(0,0,0,0.75)] transition-all duration-200'
    : 'fixed right-3 bottom-3 w-[200px] h-[200px] z-[1] opacity-0 pointer-events-none overflow-hidden';

  return (
    <div
      className={wrapperClass}
      aria-label="YouTube Video Drawer"
      aria-hidden={!showVideoDrawer}
    >
      {/* Minimal collapsible Watch Video drawer bar (only visible when explicitly opened) */}
      {showVideoDrawer && (
        <div className="px-2.5 py-1.5 bg-[#09090B]/95 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold text-[#E4E4E7] truncate">
            {trackTitle}
            {channelName ? ` · ${channelName}` : ''}
          </span>

          <div className="flex items-center gap-0.5 shrink-0">
            {!isSheetOpen && onExpandFullPlayer && (
              <button
                type="button"
                onClick={onExpandFullPlayer}
                aria-label="Open full player"
                title="Open full player"
                className="w-6 h-6 rounded-full text-[#A1A1AA] hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5 rotate-180" />
              </button>
            )}
            <button
              type="button"
              onClick={onRetryDirectAudio}
              title="Retry direct audio"
              aria-label="Retry direct audio"
              className="w-6 h-6 rounded-full text-[#A1A1AA] hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on YouTube Music"
              aria-label="Open on YouTube Music"
              className="w-6 h-6 rounded-full text-[#A1A1AA] hover:text-white hover:bg-white/10 flex items-center justify-center"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={onHideVideoDrawer}
              aria-label="Hide video"
              title="Hide video"
              className="w-6 h-6 rounded-full text-[#A1A1AA] hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Stop YouTube stream"
              title="Stop stream"
              className="w-6 h-6 rounded-full text-[#A1A1AA] hover:text-[#FF3B5C] hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Persistent YouTube IFrame container — ALWAYS >= 200x200 CSS pixels */}
      <div
        className={
          showVideoDrawer
            ? isSheetOpen
              ? 'relative w-full h-[200px] sm:h-[224px] bg-black'
              : 'relative w-full h-[200px] bg-black'
            : 'relative w-[200px] h-[200px] bg-black'
        }
        style={{ minWidth: '200px', minHeight: '200px' }}
      >
        <div
          ref={playerMountRef}
          className="w-full h-full"
          style={{ minWidth: '200px', minHeight: '200px' }}
        />

        {showVideoDrawer && embedErrorCode !== null && (
          <div className="absolute inset-0 bg-[#09090B]/95 p-3 flex flex-col items-center justify-center text-center gap-2">
            <p className="text-[11px] font-semibold text-white">
              Video unavailable (code {embedErrorCode})
            </p>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-full bg-[#FF3B5C] text-white text-[11px] font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Play on YouTube Music</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
