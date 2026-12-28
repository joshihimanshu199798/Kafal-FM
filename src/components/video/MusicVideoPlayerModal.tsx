import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Info,
  ListVideo,
  Play,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import { getInstantArtwork } from '../../utils/instantArtworkResolver';
import { formatDurationClock } from '../../utils/localMediaLibrary';
import { parseTrackEntities } from '../../utils/trackMetadataParser';

interface YTPlayerInstance {
  destroy?: () => void;
  loadVideoById?: (videoId: string) => void;
  playVideo?: () => void;
  pauseVideo?: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED?: number;
    PLAYING?: number;
    PAUSED?: number;
    BUFFERING?: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    const prevReady = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      resolve(window.YT && typeof window.YT.Player === 'function' ? window.YT : null);
    }, 9000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // ignore prior callbacks
        }
      }
      resolve(window.YT || null);
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export interface MusicVideoPlayerModalProps {
  track: Track;
  queue: Track[];
  onSelectTrack: (track: Track) => void;
  onClose: () => void;
  onPauseBackgroundMusic?: () => void;
}

export const MusicVideoPlayerModal: React.FC<MusicVideoPlayerModalProps> = ({
  track,
  queue,
  onSelectTrack,
  onClose,
  onPauseBackgroundMusic,
}) => {
  const playerHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const [playerReady, setPlayerReady] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  const currentIndex = useMemo(
    () => queue.findIndex((t) => t.id === track.id),
    [queue, track.id]
  );

  const prevTrack = useMemo(() => {
    if (currentIndex > 0) return queue[currentIndex - 1] || null;
    return null;
  }, [queue, currentIndex]);

  const nextTrack = useMemo(() => {
    if (currentIndex >= 0 && currentIndex < queue.length - 1) {
      return queue[currentIndex + 1] || null;
    }
    if (queue.length > 1 && queue[0]?.id !== track.id) {
      return queue[0];
    }
    return null;
  }, [queue, currentIndex, track.id]);

  const nextTrackRef = useRef<Track | null>(nextTrack);
  nextTrackRef.current = nextTrack;
  const onSelectTrackRef = useRef(onSelectTrack);
  onSelectTrackRef.current = onSelectTrack;

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownSec(null);
  }, []);

  const startAutoplayCountdown = useCallback(() => {
    const target = nextTrackRef.current;
    if (!target) return;
    cancelCountdown();
    setCountdownSec(5);
    countdownTimerRef.current = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (countdownTimerRef.current) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          const latestNext = nextTrackRef.current;
          if (latestNext) {
            onSelectTrackRef.current(latestNext);
          }
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }, [cancelCountdown]);

  // Pause audio-only engine when embedded music video opens so streams don't overlap
  useEffect(() => {
    onPauseBackgroundMusic?.();
  }, [track.id, onPauseBackgroundMusic]);

  // Initialize official YouTube IFrame Player API
  useEffect(() => {
    let cancelled = false;
    cancelCountdown();
    setEmbedError(null);
    setPlayerReady(false);

    const videoId = (track.youtubeId || '').trim();
    if (!videoId) {
      setEmbedError('This catalog item does not have a valid YouTube video ID.');
      return;
    }

    // If YT player already exists on the same host, load the next video directly
    if (ytPlayerRef.current?.loadVideoById) {
      try {
        ytPlayerRef.current.loadVideoById(videoId);
        setPlayerReady(true);
        return;
      } catch {
        // Fallback to recreating the player
      }
    }

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !playerHostRef.current) return;
      if (!YT || typeof YT.Player !== 'function') {
        setEmbedError('Unable to load the YouTube player API. Check your internet connection and retry.');
        return;
      }

      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }

      const mountTarget = document.createElement('div');
      mountTarget.className = 'w-full h-full';
      playerHostRef.current.innerHTML = '';
      playerHostRef.current.appendChild(mountTarget);

      try {
        ytPlayerRef.current = new YT.Player(mountTarget, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (cancelled) return;
              setPlayerReady(true);
              try {
                ev.target.playVideo?.();
              } catch {
                // Autoplay gesture policy handled cleanly by iframe controls
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const endedCode = YT.PlayerState?.ENDED ?? 0;
              if (ev.data === endedCode) {
                startAutoplayCountdown();
              }
            },
            onError: () => {
              if (cancelled) return;
              setEmbedError(
                'This music video could not be played in the embedded YouTube player.'
              );
            },
          },
        });
      } catch {
        setEmbedError('Unable to initialize the embedded YouTube player.');
      }
    });

    return () => {
      cancelled = true;
      cancelCountdown();
    };
  }, [track.id, track.youtubeId, cancelCountdown, startAutoplayCountdown]);

  // Destroy player cleanly when modal unmounts
  useEffect(() => {
    return () => {
      cancelCountdown();
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [cancelCountdown]);

  // Escape key closes modal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const parsed = useMemo(() => parseTrackEntities(track), [track]);
  const upNextList = useMemo(() => {
    if (queue.length <= 1) return [];
    const idx = currentIndex >= 0 ? currentIndex : 0;
    const ahead = queue.slice(idx + 1, idx + 10);
    if (ahead.length < 6 && idx > 0) {
      return [...ahead, ...queue.slice(0, Math.min(idx, 6 - ahead.length))];
    }
    return ahead;
  }, [queue, currentIndex]);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[#090611] text-white flex flex-col overflow-hidden"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Music video player: ${parsed.cleanTitle || track.title}`}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-pink-400">
            Music Video · YouTube Player
          </div>
          <h2 className="text-sm sm:text-base font-extrabold truncate">
            {parsed.cleanTitle || track.title}
          </h2>
          <p className="text-xs text-white/60 truncate">
            {parsed.displayArtistLine || track.artist}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer transition"
          aria-label="Close music video player"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4 max-w-5xl w-full mx-auto">
        {/* 16:9 Embedded Official YouTube IFrame Player */}
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl">
          <div ref={playerHostRef} className="w-full h-full" />

          {!playerReady && !embedError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/60">
              <div className="w-9 h-9 rounded-full border-2 border-white/20 border-t-pink-400 animate-spin" />
            </div>
          )}

          {embedError && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/90 p-5 text-center">
              <div className="max-w-sm space-y-3">
                <AlertCircle className="w-8 h-8 text-pink-400 mx-auto" />
                <p className="text-xs text-white/80 leading-relaxed">{embedError}</p>
                {nextTrack && (
                  <button
                    type="button"
                    onClick={() => onSelectTrack(nextTrack)}
                    className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Skip to Next Video
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 5-second Up Next Autoplay Countdown Overlay */}
          {countdownSec !== null && nextTrack && (
            <div className="absolute inset-0 z-20 bg-black/82 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="max-w-sm w-full rounded-2xl bg-[#161024] border border-purple-400/35 p-4 space-y-3 text-center shadow-2xl">
                <div className="text-[11px] font-bold uppercase tracking-wider text-pink-400">
                  Up next in {countdownSec}s
                </div>
                <div className="flex items-center gap-3 text-left rounded-xl bg-white/5 p-2">
                  <img
                    src={getInstantArtwork(nextTrack)}
                    alt={nextTrack.title}
                    className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-zinc-900"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {nextTrack.title}
                    </div>
                    <div className="text-[11px] text-white/60 truncate">
                      {nextTrack.artist}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      cancelCountdown();
                      onSelectTrack(nextTrack);
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    Play Now
                  </button>
                  <button
                    type="button"
                    onClick={cancelCountdown}
                    className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Transport Bar: Previous · Honest Policy Notice · Next */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!prevTrack}
              onClick={() => prevTrack && onSelectTrack(prevTrack)}
              className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/18 disabled:opacity-35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <SkipBack className="w-4 h-4" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={!nextTrack}
              onClick={() => nextTrack && onSelectTrack(nextTrack)}
              className="min-h-[44px] px-4 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 disabled:opacity-35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition"
            >
              <span>Next</span>
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="inline-flex items-center gap-1.5 text-[11px] text-white/60">
            <Info className="w-3.5 h-3.5 text-purple-300 shrink-0" />
            <span>
              Background or screen-off playback is unsupported for embedded YouTube videos.
            </span>
          </div>
        </div>

        {/* Related Up Next Queue */}
        {upNextList.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
              <ListVideo className="w-4 h-4 text-pink-400" />
              <span>Up Next Related Videos</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {upNextList.map((item) => {
                const itemParsed = parseTrackEntities(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTrack(item)}
                    className="min-h-[64px] rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 p-2 flex items-center gap-3 text-left cursor-pointer transition"
                  >
                    <div className="relative w-24 aspect-video rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                      <img
                        src={getInstantArtwork(item)}
                        alt={itemParsed.cleanTitle || item.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white">
                        {formatDurationClock(item.durationSeconds || 210)}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        {itemParsed.cleanTitle || item.title}
                      </div>
                      <div className="text-[11px] text-white/60 truncate mt-0.5">
                        {itemParsed.displayArtistLine || item.artist}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
