import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Lock,
  Unlock,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SlidersHorizontal,
  Subtitles,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
  AlertCircle,
  Upload,
  ZoomIn,
  Music,
  AudioLines,
} from 'lucide-react';
import {
  LocalMediaItem,
  formatDurationClock,
  formatFileSize,
  formatResolutionLabel,
  getSessionPlaybackUrl,
} from '../utils/localMediaLibrary';
import {
  SubtitleStyleSettings,
  SubtitleTrackData,
  getActiveSubtitleCue,
  loadSubtitleStyle,
  parseSubtitleFile,
  saveSubtitleStyle,
} from '../utils/subtitleParser';

type AspectRatioMode = 'fit' | 'cover' | 'stretch' | 'original' | '16:9' | '4:3';

interface AudioTrackLike {
  id: string;
  label: string;
  language: string;
  enabled: boolean;
}

interface ImmersiveVideoPlayerProps {
  item: LocalMediaItem;
  onClose: () => void;
  onProgress: (itemId: string, posSec: number, durationSec: number, markPlayed?: boolean) => void;
  onNext?: () => void;
  onPrev?: () => void;
  onAttachMissingFile?: (item: LocalMediaItem, file: File) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const ASPECT_OPTIONS: Array<{ id: AspectRatioMode; label: string }> = [
  { id: 'fit', label: 'Fit' },
  { id: 'cover', label: 'Fill / Crop' },
  { id: 'stretch', label: 'Stretch' },
  { id: 'original', label: 'Original' },
  { id: '16:9', label: '16:9' },
  { id: '4:3', label: '4:3' },
];
const SUB_COLORS = ['#FFFFFF', '#FFE066', '#72EFDD', '#F472B6', '#C4B5FD'];

export const ImmersiveVideoPlayer: React.FC<ImmersiveVideoPlayerProps> = ({
  item,
  onClose,
  onProgress,
  onNext,
  onPrev,
  onAttachMissingFile,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  // Gesture state refs
  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    mode: 'none' | 'brightness' | 'volume' | 'seek';
    startVal: number;
    previewSeek: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    mode: 'none',
    startVal: 0,
    previewSeek: 0,
  });

  const mediaUrl = useMemo(() => getSessionPlaybackUrl(item), [item]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(item.playbackPosSec || 0);
  const [duration, setDuration] = useState(item.durationSec || 0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [brightness, setBrightness] = useState(1); // 0.35..1.4
  const [speed, setSpeed] = useState(1);
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>('fit');
  const [zoom, setZoom] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [backgroundAudio, setBackgroundAudio] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  // Panels
  const [activeSheet, setActiveSheet] = useState<'none' | 'settings' | 'subtitles' | 'tracks'>('none');

  // Subtitles
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrackData[]>([]);
  const [activeSubTrackId, setActiveSubTrackId] = useState<string | null>(null);
  const [subStyle, setSubStyle] = useState<SubtitleStyleSettings>(() => loadSubtitleStyle());

  // Embedded audio tracks (only populated when browser exposes audioTracks API)
  const [audioTracks, setAudioTracks] = useState<AudioTrackLike[]>([]);

  // Sleep timer
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  // Gesture HUD overlay
  const [hudOverlay, setHudOverlay] = useState<{
    type: 'brightness' | 'volume' | 'seek' | 'skip-back' | 'skip-fwd' | 'resume';
    label: string;
    pct?: number;
  } | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const hasRestoredPosRef = useRef(false);
  const lastSavedPosRef = useRef(0);

  const showHud = (
    type: 'brightness' | 'volume' | 'seek' | 'skip-back' | 'skip-fwd' | 'resume',
    label: string,
    pct?: number,
    autoClearMs = 950
  ) => {
    setHudOverlay({ type, label, pct });
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    if (autoClearMs > 0) {
      hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), autoClearMs);
    }
  };

  const resetHideTimer = (keepOpen = false) => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    if (!keepOpen && activeSheet === 'none' && !locked && isPlaying) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3400);
    }
  };

  useEffect(() => {
    saveSubtitleStyle(subStyle);
  }, [subStyle]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.volume = Math.max(0, Math.min(1, volume));
      v.muted = isMuted;
    }
  }, [volume, isMuted]);

  // Reset restore state when switching videos
  useEffect(() => {
    hasRestoredPosRef.current = false;
    lastSavedPosRef.current = 0;
    setDecodeError(null);
    setCurrentTime(item.playbackPosSec || 0);
    setDuration(item.durationSec || 0);
  }, [item.id, item.durationSec, item.playbackPosSec]);

  // Fullscreen change listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Sleep timer tick
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepMinutesLeft(null);
      return;
    }
    const tick = () => {
      const rem = sleepEndAt - Date.now();
      if (rem <= 0) {
        videoRef.current?.pause();
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        showHud('resume', 'Sleep timer paused playback');
      } else {
        setSleepMinutesLeft(Math.ceil(rem / 60000));
      }
    };
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, [sleepEndAt]);

  // Handle tab visibility when background audio is OFF
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && !backgroundAudio && videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [backgroundAudio]);

  // Media Session API for lock-screen controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title,
        artist: item.folder || 'Kafal Media Player',
        album: 'Local Video',
      });
      navigator.mediaSession.setActionHandler('play', () => void videoRef.current?.play());
      navigator.mediaSession.setActionHandler('pause', () => videoRef.current?.pause());
      navigator.mediaSession.setActionHandler('seekbackward', () => skipBy(-10));
      navigator.mediaSession.setActionHandler('seekforward', () => skipBy(10));
      if (onPrev) navigator.mediaSession.setActionHandler('previoustrack', onPrev);
      if (onNext) navigator.mediaSession.setActionHandler('nexttrack', onNext);
    } catch {
      // ignore unsupported handlers
    }
    return () => {
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.setActionHandler('play', null);
          navigator.mediaSession.setActionHandler('pause', null);
          navigator.mediaSession.setActionHandler('seekbackward', null);
          navigator.mediaSession.setActionHandler('seekforward', null);
          navigator.mediaSession.setActionHandler('previoustrack', null);
          navigator.mediaSession.setActionHandler('nexttrack', null);
        } catch {
          // ignore
        }
      }
    };
  }, [item.title, item.folder, onNext, onPrev]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      const v = videoRef.current;
      if (v) {
        onProgress(item.id, v.currentTime || 0, v.duration || duration);
      }
    };
  }, [item.id, duration, onProgress]);

  // Auto-hide when playing starts
  useEffect(() => {
    if (isPlaying && activeSheet === 'none' && !locked) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
    } else {
      setControlsVisible(true);
    }
  }, [isPlaying, activeSheet, locked]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || !mediaUrl) return;
    if (v.paused) {
      void v.play().catch(() => {
        setDecodeError('Playback could not start. This browser may not support the file codec.');
      });
    } else {
      v.pause();
    }
    resetHideTimer();
  };

  const skipBy = (deltaSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    const maxD = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : duration;
    const next = Math.max(0, Math.min(maxD || 0, v.currentTime + deltaSec));
    v.currentTime = next;
    setCurrentTime(next);
    showHud(deltaSec < 0 ? 'skip-back' : 'skip-fwd', `${deltaSec > 0 ? '+' : ''}${deltaSec}s`);
  };

  const handleSeekChange = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = val;
    setCurrentTime(val);
    resetHideTimer();
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.();
        } catch {
          // ignore
        }
      } else {
        await el.requestFullscreen();
        try {
          await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
        } catch {
          // orientation lock unsupported on desktop
        }
      }
    } catch {
      // fullscreen blocked
    }
  };

  const togglePip = async () => {
    const v = videoRef.current as (HTMLVideoElement & {
      requestPictureInPicture?: () => Promise<PictureInPictureWindow>;
    }) | null;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof v.requestPictureInPicture === 'function') {
        await v.requestPictureInPicture();
      } else {
        showHud('resume', 'PiP is not supported in this browser');
      }
    } catch {
      showHud('resume', 'Picture-in-Picture unavailable');
    }
  };

  const handleImportSubtitle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSubtitleFile(file.name, text);
      if (parsed.cues.length === 0) {
        showHud('resume', 'No subtitle cues found in file');
        return;
      }
      setSubtitleTracks((prev) => [...prev, parsed]);
      setActiveSubTrackId(parsed.id);
      setSubStyle((prev) => ({ ...prev, enabled: true }));
      showHud('resume', `Loaded ${parsed.cues.length} cues (${parsed.format.toUpperCase()})`);
    } catch {
      showHud('resume', 'Could not read subtitle file');
    }
  };

  const selectEmbeddedAudioTrack = (trackId: string) => {
    const v = videoRef.current as (HTMLVideoElement & {
      audioTracks?: ArrayLike<AudioTrackLike>;
    }) | null;
    if (!v?.audioTracks) return;
    const next: AudioTrackLike[] = [];
    for (let i = 0; i < v.audioTracks.length; i++) {
      const t = v.audioTracks[i];
      t.enabled = t.id === trackId;
      next.push({ id: t.id, label: t.label || `Track ${i + 1}`, language: t.language || '', enabled: t.enabled });
    }
    setAudioTracks(next);
  };

  const activeSubTrack = useMemo(
    () => subtitleTracks.find((t) => t.id === activeSubTrackId) || null,
    [subtitleTracks, activeSubTrackId]
  );

  const activeCue = useMemo(() => {
    if (!subStyle.enabled || !activeSubTrack) return null;
    return getActiveSubtitleCue(activeSubTrack.cues, currentTime, subStyle.delaySec);
  }, [subStyle.enabled, subStyle.delaySec, activeSubTrack, currentTime]);

  const videoStyle = useMemo<React.CSSProperties>(() => {
    let objectFit: React.CSSProperties['objectFit'] = 'contain';
    let aspectRatio: string | undefined;
    let width = '100%';
    let height = '100%';

    if (aspectMode === 'cover') objectFit = 'cover';
    else if (aspectMode === 'stretch') objectFit = 'fill';
    else if (aspectMode === 'original') {
      objectFit = 'none';
    } else if (aspectMode === '16:9') {
      objectFit = 'fill';
      aspectRatio = '16 / 9';
      height = 'auto';
    } else if (aspectMode === '4:3') {
      objectFit = 'fill';
      aspectRatio = '4 / 3';
      height = 'auto';
    }

    return {
      objectFit,
      aspectRatio,
      width,
      height,
      maxWidth: aspectMode === 'original' ? 'none' : '100%',
      maxHeight: aspectMode === 'original' ? 'none' : '100%',
      transform: zoom !== 1 ? `scale(${zoom})` : undefined,
      filter: brightness !== 1 ? `brightness(${brightness.toFixed(2)})` : undefined,
      transition: 'transform 140ms ease-out',
    };
  }, [aspectMode, zoom, brightness]);

  // Pointer/Touch gesture handlers on the video stage
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeSheet !== 'none' || locked || e.button > 0) return;
    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      mode: 'none',
      startVal: 0,
      previewSeek: currentTime,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || g.pointerId !== e.pointerId || locked) return;

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    const rect = e.currentTarget.getBoundingClientRect();

    if (g.mode === 'none') {
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        g.mode = 'seek';
        g.startVal = currentTime;
      } else if (g.startX < rect.left + rect.width * 0.5) {
        g.mode = 'brightness';
        g.startVal = brightness;
      } else {
        g.mode = 'volume';
        g.startVal = isMuted ? 0 : volume;
      }
    }

    if (g.mode === 'brightness') {
      const next = Math.max(0.35, Math.min(1.4, g.startVal - dy / 220));
      setBrightness(next);
      const pct = Math.round(((next - 0.35) / 1.05) * 100);
      showHud('brightness', `Brightness ${pct}%`, pct, 0);
    } else if (g.mode === 'volume') {
      const next = Math.max(0, Math.min(1, g.startVal - dy / 200));
      setVolume(next);
      if (next > 0 && isMuted) setIsMuted(false);
      const pct = Math.round(next * 100);
      showHud('volume', `Volume ${pct}%`, pct, 0);
    } else if (g.mode === 'seek' && duration > 0) {
      const deltaSec = (dx / rect.width) * Math.min(duration, 180);
      const target = Math.max(0, Math.min(duration, g.startVal + deltaSec));
      g.previewSeek = target;
      const diff = Math.round(target - g.startVal);
      showHud(
        'seek',
        `${formatDurationClock(target)} (${diff >= 0 ? '+' : ''}${diff}s)`,
        (target / duration) * 100,
        0
      );
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active) return;
    gestureRef.current.active = false;

    if (g.mode === 'seek' && videoRef.current) {
      videoRef.current.currentTime = g.previewSeek;
      setCurrentTime(g.previewSeek);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), 500);
      return;
    }

    if (g.mode === 'brightness' || g.mode === 'volume') {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), 600);
      return;
    }

    // Tap / Double-tap detection
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'left' | 'right' = e.clientX < rect.left + rect.width * 0.5 ? 'left' : 'right';

    if (!locked && lastTapRef.current && now - lastTapRef.current.time < 280 && lastTapRef.current.side === side) {
      skipBy(side === 'left' ? -10 : 10);
      lastTapRef.current = null;
      return;
    }
    lastTapRef.current = { time: now, side };

    if (activeSheet !== 'none') {
      setActiveSheet('none');
      return;
    }

    if (controlsVisible) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      setControlsVisible(false);
    } else {
      resetHideTimer();
    }
  };

  const resLabel = formatResolutionLabel(item.width, item.height);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[1200] bg-black text-white flex flex-col select-none overflow-hidden"
    >
      {/* Hidden subtitle & relink file pickers */}
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa,text/vtt,text/plain"
        className="hidden"
        onChange={handleImportSubtitle}
      />
      <input
        ref={relinkInputRef}
        type="file"
        accept="video/*,.mkv,.avi,.mov,.flv,.mpeg,.mpg,.ts,.3gp,.m4v,.wmv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && onAttachMissingFile) onAttachMissingFile(item, f);
        }}
      />

      {/* Video Stage */}
      <div
        className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden touch-none"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={() => {
          gestureRef.current.active = false;
        }}
      >
        {mediaUrl ? (
          <video
            ref={videoRef}
            src={mediaUrl}
            playsInline
            autoPlay
            style={videoStyle}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget as HTMLVideoElement & {
                audioTracks?: ArrayLike<AudioTrackLike>;
              };
              const dur = Number.isFinite(v.duration) ? v.duration : 0;
              setDuration(dur);
              if (v.audioTracks && v.audioTracks.length > 0) {
                const tracks: AudioTrackLike[] = [];
                for (let i = 0; i < v.audioTracks.length; i++) {
                  const t = v.audioTracks[i];
                  tracks.push({
                    id: t.id || String(i),
                    label: t.label || `Track ${i + 1}`,
                    language: t.language || '',
                    enabled: Boolean(t.enabled),
                  });
                }
                setAudioTracks(tracks);
              }
              if (!hasRestoredPosRef.current && item.playbackPosSec > 3 && dur > 8 && item.playbackPosSec < dur - 5) {
                v.currentTime = item.playbackPosSec;
                setCurrentTime(item.playbackPosSec);
                showHud('resume', `Resumed from ${formatDurationClock(item.playbackPosSec)}`, undefined, 1600);
              }
              hasRestoredPosRef.current = true;
            }}
            onPlay={() => {
              setIsPlaying(true);
              setDecodeError(null);
            }}
            onPause={() => {
              setIsPlaying(false);
              if (videoRef.current) {
                onProgress(item.id, videoRef.current.currentTime, videoRef.current.duration || duration);
              }
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (Math.abs(t - lastSavedPosRef.current) >= 4) {
                lastSavedPosRef.current = t;
                onProgress(item.id, t, e.currentTarget.duration || duration);
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              onProgress(item.id, duration, duration, true);
              if (onNext) onNext();
            }}
            onError={() => {
              setDecodeError(
                `This browser engine cannot natively decode ${item.codecLabel || item.extension.toUpperCase()} video/audio inside this file. MP4 (H.264/AAC) and WebM (VP9/Opus) have the widest web playback support; MKV/AVI/DTS/FLV require native Android ExoPlayer/FFmpeg.`
              );
            }}
          />
        ) : (
          <div className="max-w-sm px-6 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-purple-500/15 border border-purple-400/30 flex items-center justify-center">
              <Upload className="w-7 h-7 text-purple-300" />
            </div>
            <h3 className="text-lg font-bold">Re-select file to play</h3>
            <p className="text-xs text-white/65 leading-relaxed">
              For browser security, local video handles reset after refreshing the app. Re-select{' '}
              <span className="text-white font-medium">{item.fileName}</span> to resume from{' '}
              {formatDurationClock(item.playbackPosSec)}.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  relinkInputRef.current?.click();
                }}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white shadow-lg"
              >
                Locate File
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="px-4 py-2 rounded-full bg-white/10 text-xs font-semibold text-white/85"
              >
                Back
              </button>
            </div>
          </div>
        )}

        {/* Decode Error Overlay */}
        {decodeError && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 px-6">
            <div className="max-w-md rounded-2xl bg-zinc-900/95 border border-pink-500/30 p-5 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-pink-400 mx-auto" />
              <h4 className="text-sm font-bold text-white">Decoder Unavailable</h4>
              <p className="text-xs text-white/70 leading-relaxed">{decodeError}</p>
              <button
                type="button"
                onClick={onClose}
                className="mt-1 px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                Close Player
              </button>
            </div>
          </div>
        )}

        {/* Synchronized Subtitle Overlay */}
        {activeCue && (
          <div
            className="pointer-events-none absolute left-4 right-4 flex justify-center z-10"
            style={{ bottom: `${subStyle.bottomOffsetPct}%` }}
          >
            <div
              className="px-3 py-1 rounded-lg text-center whitespace-pre-line font-semibold leading-snug max-w-[90%]"
              style={{
                fontSize: `${subStyle.fontSizePx}px`,
                color: subStyle.color,
                backgroundColor: `rgba(0, 0, 0, ${subStyle.bgOpacity})`,
                textShadow: '0 1px 3px rgba(0,0,0,0.9)',
              }}
            >
              {activeCue.text}
            </div>
          </div>
        )}

        {/* Gesture HUD */}
        {hudOverlay && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
            <div className="rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 px-5 py-3 flex flex-col items-center gap-2 min-w-[140px]">
              {hudOverlay.type === 'brightness' && <Sun className="w-5 h-5 text-amber-300" />}
              {hudOverlay.type === 'volume' && <Volume2 className="w-5 h-5 text-pink-300" />}
              {hudOverlay.type === 'skip-back' && <RotateCcw className="w-5 h-5 text-purple-300" />}
              {hudOverlay.type === 'skip-fwd' && <RotateCw className="w-5 h-5 text-purple-300" />}
              <span className="text-xs font-bold tracking-wide text-white">{hudOverlay.label}</span>
              {typeof hudOverlay.pct === 'number' && (
                <div className="w-28 h-1.5 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
                    style={{ width: `${Math.max(0, Math.min(100, hudOverlay.pct))}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Minimal Lock Toggle when Locked */}
        {locked && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLocked(false);
              resetHideTimer();
            }}
            className="absolute top-5 left-5 z-40 w-11 h-11 rounded-full bg-black/70 border border-purple-400/50 flex items-center justify-center text-purple-200 backdrop-blur-md"
            aria-label="Unlock controls"
          >
            <Lock className="w-5 h-5" />
          </button>
        )}

        {/* Controls Chrome */}
        {!locked && controlsVisible && (
          <div
            className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between bg-gradient-to-b from-black/80 via-transparent to-black/85 transition-opacity"
          >
            {/* Top Bar */}
            <div
              className="pointer-events-auto flex items-center justify-between gap-2 px-4 pt-4 pb-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold truncate leading-tight">{item.title}</h2>
                  <p className="text-[11px] text-white/65 truncate">
                    {resLabel ? `${resLabel} · ` : ''}
                    {item.codecLabel} · {formatFileSize(item.size)}
                    {sleepMinutesLeft ? ` · Sleep ${sleepMinutesLeft}m` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => subInputRef.current?.click()}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Load external subtitles (.srt, .vtt, .ass, .ssa)"
                >
                  <Subtitles className={`w-4 h-4 ${activeSubTrack ? 'text-pink-400' : 'text-white/85'}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSheet((s) => (s === 'subtitles' ? 'none' : 'subtitles'))}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Subtitle settings"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePip}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Picture in Picture"
                >
                  <PictureInPicture2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocked(true);
                    setActiveSheet('none');
                  }}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Lock screen controls"
                >
                  <Unlock className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSheet((s) => (s === 'settings' ? 'none' : 'settings'))}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  title="Player settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center Transport Controls */}
            {mediaUrl && !decodeError && (
              <div
                className="pointer-events-auto flex items-center justify-center gap-8"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => skipBy(-10)}
                  className="w-12 h-12 rounded-full bg-black/45 border border-white/15 backdrop-blur-sm flex items-center justify-center hover:bg-white/15 transition"
                  aria-label="Back 10 seconds"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-[0_0_30px_rgba(168,85,247,0.5)] hover:scale-105 transition"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-7 h-7 fill-white" /> : <Play className="w-7 h-7 fill-white ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => skipBy(10)}
                  className="w-12 h-12 rounded-full bg-black/45 border border-white/15 backdrop-blur-sm flex items-center justify-center hover:bg-white/15 transition"
                  aria-label="Forward 10 seconds"
                >
                  <RotateCw className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Bottom Bar */}
            <div
              className="pointer-events-auto px-4 pb-5 pt-3 space-y-2.5"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Seek Bar */}
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono text-white/80 w-11 text-right">
                  {formatDurationClock(currentTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={duration || 1}
                  step={0.1}
                  value={Math.min(currentTime, duration || 1)}
                  onChange={(e) => handleSeekChange(parseFloat(e.target.value))}
                  className="flex-1 h-1.5 accent-pink-500 cursor-pointer"
                />
                <span className="text-[11px] font-mono text-white/65 w-11">
                  {formatDurationClock(duration)}
                </span>
              </div>

              {/* Bottom Actions */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 flex items-center gap-1.5"
                  >
                    {isMuted || volume === 0 ? <VolumeX className="w-3.5 h-3.5 text-pink-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span className="text-[11px] font-semibold">{isMuted ? 'Muted' : `${Math.round(volume * 100)}%`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSheet((s) => (s === 'settings' ? 'none' : 'settings'))}
                    className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                  >
                    {speed}x
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = ASPECT_OPTIONS.findIndex((a) => a.id === aspectMode);
                      setAspectMode(ASPECT_OPTIONS[(idx + 1) % ASPECT_OPTIONS.length].id);
                      resetHideTimer();
                    }}
                    className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                  >
                    {ASPECT_OPTIONS.find((a) => a.id === aspectMode)?.label}
                  </button>
                  {audioTracks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveSheet('tracks')}
                      className="px-2.5 py-1.5 rounded-full bg-purple-500/25 border border-purple-400/40 text-[11px] font-semibold flex items-center gap-1"
                    >
                      <AudioLines className="w-3 h-3" />
                      Tracks
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {onNext && (
                    <button
                      type="button"
                      onClick={onNext}
                      className="px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 flex items-center gap-1 text-[11px] font-semibold"
                    >
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                    aria-label="Toggle fullscreen"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Settings Drawer */}
        {activeSheet === 'settings' && (
          <div
            className="absolute right-0 top-0 bottom-0 z-40 w-[300px] max-w-[88vw] bg-zinc-950/95 backdrop-blur-xl border-l border-white/10 p-4 overflow-y-auto space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-400" />
                Video Settings
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Playback Speed */}
            <div className="space-y-2">
              <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">Playback Speed</span>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpeed(sp)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                      speed === sp
                        ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                        : 'bg-white/8 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio */}
            <div className="space-y-2">
              <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">Aspect Ratio</span>
              <div className="grid grid-cols-2 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspectMode(opt.id)}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition ${
                      aspectMode === opt.id
                        ? 'bg-purple-600 text-white'
                        : 'bg-white/8 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Zoom */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-white/75">
                  <ZoomIn className="w-3.5 h-3.5 text-pink-400" /> Zoom
                </span>
                <span className="font-mono text-white">{zoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-purple-500"
              />
            </div>

            {/* Brightness */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-white/75">
                  <Sun className="w-3.5 h-3.5 text-amber-300" /> Brightness
                </span>
                <span className="font-mono text-white">{Math.round(((brightness - 0.35) / 1.05) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.4}
                step={0.02}
                value={brightness}
                onChange={(e) => setBrightness(parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            {/* Background Audio Mode */}
            <div className="flex items-center justify-between rounded-xl bg-white/6 border border-white/10 p-3">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-purple-300" />
                <div>
                  <div className="text-xs font-semibold">Background Audio</div>
                  <div className="text-[10px] text-white/50">Keep playing when tab hidden</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBackgroundAudio((b) => !b)}
                className={`w-10 h-6 rounded-full p-0.5 transition ${backgroundAudio ? 'bg-pink-500' : 'bg-white/20'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${backgroundAudio ? 'translate-x-4' : ''}`} />
              </button>
            </div>

            {/* Sleep Timer */}
            <div className="space-y-2">
              <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" /> Sleep Timer
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 15, 30, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setSleepEndAt(m === 0 ? null : Date.now() + m * 60000);
                      showHud('resume', m === 0 ? 'Sleep timer off' : `Sleep timer: ${m}m`);
                    }}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                      (m === 0 && !sleepEndAt) ? 'bg-white/20 text-white' : 'bg-white/8 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    {m === 0 ? 'Off' : `${m}m`}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-[10px] text-white/45 leading-relaxed pt-1 border-t border-white/10">
              Gestures: drag left side for brightness, right side for volume, horizontally to seek, double-tap left/right to skip ±10s.
            </div>
          </div>
        )}

        {/* Subtitles Drawer */}
        {activeSheet === 'subtitles' && (
          <div
            className="absolute right-0 top-0 bottom-0 z-40 w-[310px] max-w-[90vw] bg-zinc-950/95 backdrop-blur-xl border-l border-white/10 p-4 overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Subtitles className="w-4 h-4 text-pink-400" />
                Subtitles (SRT / VTT / ASS)
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => subInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600/80 to-pink-500/80 hover:from-purple-600 hover:to-pink-500 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" /> Attach Subtitle File
            </button>

            <div className="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
              <span className="text-xs font-semibold">Show Subtitles</span>
              <button
                type="button"
                onClick={() => setSubStyle((s) => ({ ...s, enabled: !s.enabled }))}
                className={`w-10 h-6 rounded-full p-0.5 transition ${subStyle.enabled ? 'bg-pink-500' : 'bg-white/20'}`}
              >
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${subStyle.enabled ? 'translate-x-4' : ''}`} />
              </button>
            </div>

            {subtitleTracks.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">Loaded Tracks</span>
                {subtitleTracks.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => setActiveSubTrackId(tr.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between ${
                      activeSubTrackId === tr.id ? 'bg-purple-600/35 border border-purple-400/50' : 'bg-white/6'
                    }`}
                  >
                    <span className="truncate">{tr.name}</span>
                    <span className="text-[10px] text-white/60 ml-2 uppercase">{tr.format}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Delay */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/75">Sync Delay</span>
                <span className="font-mono">{subStyle.delaySec > 0 ? `+${subStyle.delaySec.toFixed(1)}` : subStyle.delaySec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={-10}
                max={10}
                step={0.1}
                value={subStyle.delaySec}
                onChange={(e) => setSubStyle((s) => ({ ...s, delaySec: parseFloat(e.target.value) }))}
                className="w-full accent-pink-500"
              />
            </div>

            {/* Font Size */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/75">Font Size</span>
                <span className="font-mono">{subStyle.fontSizePx}px</span>
              </div>
              <input
                type="range"
                min={12}
                max={34}
                step={1}
                value={subStyle.fontSizePx}
                onChange={(e) => setSubStyle((s) => ({ ...s, fontSizePx: parseInt(e.target.value, 10) }))}
                className="w-full accent-purple-500"
              />
            </div>

            {/* Background Opacity */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/75">Background Opacity</span>
                <span className="font-mono">{Math.round(subStyle.bgOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.95}
                step={0.05}
                value={subStyle.bgOpacity}
                onChange={(e) => setSubStyle((s) => ({ ...s, bgOpacity: parseFloat(e.target.value) }))}
                className="w-full accent-purple-500"
              />
            </div>

            {/* Vertical Position */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white/75">Bottom Position</span>
                <span className="font-mono">{subStyle.bottomOffsetPct}%</span>
              </div>
              <input
                type="range"
                min={4}
                max={45}
                step={1}
                value={subStyle.bottomOffsetPct}
                onChange={(e) => setSubStyle((s) => ({ ...s, bottomOffsetPct: parseInt(e.target.value, 10) }))}
                className="w-full accent-pink-500"
              />
            </div>

            {/* Color */}
            <div className="space-y-2">
              <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">Text Color</span>
              <div className="flex items-center gap-2.5">
                {SUB_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setSubStyle((s) => ({ ...s, color: hex }))}
                    className={`w-7 h-7 rounded-full border-2 transition ${
                      subStyle.color === hex ? 'border-pink-400 scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Subtitle color ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Audio Tracks Drawer */}
        {activeSheet === 'tracks' && (
          <div
            className="absolute right-0 top-0 bottom-0 z-40 w-[280px] max-w-[85vw] bg-zinc-950/95 backdrop-blur-xl border-l border-white/10 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <AudioLines className="w-4 h-4 text-purple-400" />
                Audio Tracks
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet('none')}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {audioTracks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectEmbeddedAudioTrack(t.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold ${
                  t.enabled ? 'bg-purple-600/35 border border-purple-400/50 text-white' : 'bg-white/6 text-white/75'
                }`}
              >
                {t.label} {t.language ? `(${t.language.toUpperCase()})` : ''}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
