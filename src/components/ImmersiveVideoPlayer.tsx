import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  AudioLines,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  Music,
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
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  LocalMediaItem,
  formatDurationClock,
  formatFileSize,
  formatResolutionLabel,
  getSessionPlaybackUrl,
  readVideoPlaybackPrefs,
  saveVideoPlaybackPrefs,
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

interface ExternalSubtitleSource {
  id: string;
  label: string;
  language?: string;
  format?: 'vtt' | 'srt';
  url: string;
}

interface ImmersiveVideoPlayerProps {
  item: LocalMediaItem;
  thumbnailUrl?: string;
  nextVideoTitle?: string;
  nextVideoFolder?: string;
  nextVideoThumbnail?: string;
  streamUrlOverride?: string | null;
  externalSubtitleUrls?: ExternalSubtitleSource[];
  attributionNotice?: string;
  onClose: () => void;
  onProgress: (itemId: string, posSec: number, durationSec: number, markPlayed?: boolean) => void;
  onNext?: () => void;
  onPrev?: () => void;
  onAttachMissingFile?: (item: LocalMediaItem, file: File) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const ASPECT_OPTIONS: Array<{ id: AspectRatioMode; label: string; shortLabel: string }> = [
  { id: 'fit', label: 'Fit to Screen', shortLabel: 'Fit' },
  { id: 'cover', label: 'Fill / Crop', shortLabel: 'Fill' },
  { id: 'stretch', label: 'Stretch', shortLabel: 'Stretch' },
  { id: 'original', label: 'Original Size', shortLabel: '1:1' },
  { id: '16:9', label: '16:9', shortLabel: '16:9' },
  { id: '4:3', label: '4:3', shortLabel: '4:3' },
];
const SUB_COLORS = ['#FFFFFF', '#FFE066', '#72EFDD', '#F472B6', '#C4B5FD'];

export const ImmersiveVideoPlayer: React.FC<ImmersiveVideoPlayerProps> = ({
  item,
  thumbnailUrl,
  nextVideoTitle,
  nextVideoFolder,
  nextVideoThumbnail,
  streamUrlOverride,
  externalSubtitleUrls,
  attributionNotice,
  onClose,
  onProgress,
  onNext,
  onPrev,
  onAttachMissingFile,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const relinkInputRef = useRef<HTMLInputElement>(null);

  const hideTimerRef = useRef<number | null>(null);
  const unlockHideTimerRef = useRef<number | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const resumeBannerTimerRef = useRef<number | null>(null);
  const upNextTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const hasRestoredPosRef = useRef(false);
  const lastSavedPosRef = useRef(0);
  const isSeekingRef = useRef(false);
  const prefsHydratedIdRef = useRef<string | null>(null);
  const resumeOverridePosRef = useRef<number | null>(null);

  // Latest-value refs to avoid stale closures in timers / unmount cleanup
  const onProgressRef = useRef(onProgress);
  const onNextRef = useRef(onNext);
  const currentTimeRef = useRef(item.playbackPosSec || 0);
  const durationRef = useRef(item.durationSec || 0);
  const isPlayingRef = useRef(false);
  const activeSheetRef = useRef<'none' | 'settings' | 'subtitles' | 'tracks'>('none');
  const lockedRef = useRef(false);

  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    onNextRef.current = onNext;
  }, [onNext]);

  // Gesture state ref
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

  const mediaUrl = useMemo(
    () => (streamUrlOverride ? streamUrlOverride : getSessionPlaybackUrl(item)),
    [streamUrlOverride, item]
  );
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  const initialVideoPrefs = useMemo(() => readVideoPlaybackPrefs(item.id), [item.id]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(item.playbackPosSec || 0);
  const [duration, setDuration] = useState(item.durationSec || 0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [brightness, setBrightness] = useState(1); // 0.35..1.4
  const [speed, setSpeed] = useState(() => initialVideoPrefs?.speed ?? 1);
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>(
    () => initialVideoPrefs?.aspectMode ?? 'fit'
  );
  const [zoom, setZoom] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [unlockVisible, setUnlockVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [backgroundAudio, setBackgroundAudio] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [decodeDiagnostics, setDecodeDiagnostics] = useState<{
    code: number | null;
    codeName: string;
    detail: string;
    mimeType: string;
    container: string;
    codecLabel: string;
    canPlayType: string;
  } | null>(null);
  const [resumeBannerSec, setResumeBannerSec] = useState<number | null>(null);
  const [upNextCountdownSec, setUpNextCountdownSec] = useState<number | null>(null);
  const [scrubPreviewSec, setScrubPreviewSec] = useState<number | null>(null);

  // Panels
  const [activeSheet, setActiveSheet] = useState<'none' | 'settings' | 'subtitles' | 'tracks'>('none');

  // Subtitles
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrackData[]>([]);
  const [activeSubTrackId, setActiveSubTrackId] = useState<string | null>(null);
  const [subStyle, setSubStyle] = useState<SubtitleStyleSettings>(() => {
    const base = loadSubtitleStyle();
    if (typeof initialVideoPrefs?.subtitleEnabled === 'boolean') {
      return { ...base, enabled: initialVideoPrefs.subtitleEnabled };
    }
    return base;
  });

  // Auto-load external subtitle URLs (e.g. from free movie archives) into existing subtitle engine
  const externalSubsKey = useMemo(
    () => (externalSubtitleUrls || []).map((s) => `${s.id}:${s.url}`).join('|'),
    [externalSubtitleUrls]
  );

  useEffect(() => {
    if (!externalSubtitleUrls || externalSubtitleUrls.length === 0) return;
    let canceled = false;
    (async () => {
      const loaded: SubtitleTrackData[] = [];
      for (const sub of externalSubtitleUrls.slice(0, 6)) {
        try {
          const resp = await fetch(sub.url);
          if (!resp.ok || canceled) continue;
          const text = await resp.text();
          if (!text.trim() || canceled) continue;
          const fileName = `${sub.label || sub.language || 'Subtitle'}.${sub.format || 'vtt'}`;
          const parsed = parseSubtitleFile(fileName, text);
          if (parsed.cues.length > 0) {
            loaded.push({
              ...parsed,
              id: `ext_${sub.id}`,
              name: sub.label || parsed.name,
            });
          }
        } catch {
          // Silently skip unavailable external subtitle track
        }
      }
      if (canceled || loaded.length === 0) return;
      setSubtitleTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const fresh = loaded.filter((t) => !existingIds.has(t.id));
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
      setActiveSubTrackId((prev) => prev || loaded[0].id);
    })();
    return () => {
      canceled = true;
    };
  }, [externalSubsKey, item.id]);

  // Embedded audio tracks
  const [audioTracks, setAudioTracks] = useState<AudioTrackLike[]>([]);

  // Sleep timer
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  // Gesture / Action HUD
  const [hudOverlay, setHudOverlay] = useState<{
    type: 'brightness' | 'volume' | 'seek' | 'skip-back' | 'skip-fwd' | 'info' | 'lock';
    label: string;
    pct?: number;
  } | null>(null);

  // Keep refs synced
  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);
  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    activeSheetRef.current = activeSheet;
  }, [activeSheet]);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  // Measure actual video stage size for pixel-accurate 16:9 / 4:3 sizing
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const showHud = useCallback(
    (
      type: 'brightness' | 'volume' | 'seek' | 'skip-back' | 'skip-fwd' | 'info' | 'lock',
      label: string,
      pct?: number,
      autoClearMs = 1000
    ) => {
      setHudOverlay({ type, label, pct });
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      if (autoClearMs > 0) {
        hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), autoClearMs);
      }
    },
    []
  );

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHideControls = useCallback(
    (delayMs = 3400) => {
      clearHideTimer();
      setControlsVisible(true);
      if (
        !lockedRef.current &&
        activeSheetRef.current === 'none' &&
        isPlayingRef.current &&
        !isSeekingRef.current
      ) {
        hideTimerRef.current = window.setTimeout(() => {
          if (!lockedRef.current && activeSheetRef.current === 'none' && !isSeekingRef.current) {
            setControlsVisible(false);
          }
        }, delayMs);
      }
    },
    [clearHideTimer]
  );

  const flashUnlockButton = useCallback(() => {
    setUnlockVisible(true);
    if (unlockHideTimerRef.current) window.clearTimeout(unlockHideTimerRef.current);
    unlockHideTimerRef.current = window.setTimeout(() => {
      if (lockedRef.current) setUnlockVisible(false);
    }, 3500);
  }, []);

  const handleLock = useCallback(() => {
    clearHideTimer();
    lockedRef.current = true;
    setLocked(true);
    setActiveSheet('none');
    setControlsVisible(false);
    flashUnlockButton();
    showHud('lock', 'Screen locked — tap to unlock', undefined, 1200);
  }, [clearHideTimer, flashUnlockButton, showHud]);

  const handleUnlock = useCallback(() => {
    if (unlockHideTimerRef.current) window.clearTimeout(unlockHideTimerRef.current);
    lockedRef.current = false;
    setLocked(false);
    setUnlockVisible(true);
    setControlsVisible(true);
    showHud('lock', 'Controls unlocked', undefined, 900);
    hideTimerRef.current = window.setTimeout(() => {
      if (!lockedRef.current && activeSheetRef.current === 'none' && isPlayingRef.current && !isSeekingRef.current) {
        setControlsVisible(false);
      }
    }, 3400);
  }, [showHud]);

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

  const cancelUpNextCountdown = useCallback(() => {
    if (upNextTimerRef.current) {
      window.clearInterval(upNextTimerRef.current);
      upNextTimerRef.current = null;
    }
    setUpNextCountdownSec(null);
  }, []);

  const startUpNextCountdown = useCallback(() => {
    if (!onNextRef.current) return;
    cancelUpNextCountdown();
    setUpNextCountdownSec(5);
    upNextTimerRef.current = window.setInterval(() => {
      setUpNextCountdownSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (upNextTimerRef.current) {
            window.clearInterval(upNextTimerRef.current);
            upNextTimerRef.current = null;
          }
          onNextRef.current?.();
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  }, [cancelUpNextCountdown]);

  const handleStartOver = useCallback(() => {
    const v = videoRef.current;
    cancelUpNextCountdown();
    setResumeBannerSec(null);
    resumeOverridePosRef.current = 0;
    if (v) {
      v.currentTime = 0;
      if (v.paused) {
        void v.play().catch(() => {});
      }
    }
    setCurrentTime(0);
    lastSavedPosRef.current = 0;
    onProgressRef.current(item.id, 0, durationRef.current);
    showHud('info', 'Restarted from 0:00', undefined, 1100);
    scheduleHideControls();
  }, [cancelUpNextCountdown, item.id, scheduleHideControls, showHud]);

  // Reset restore state & hydrate per-video prefs ONLY when switching to a different video item
  useEffect(() => {
    hasRestoredPosRef.current = false;
    resumeOverridePosRef.current = null;
    lastSavedPosRef.current = 0;
    prefsHydratedIdRef.current = null;
    cancelUpNextCountdown();
    setResumeBannerSec(null);
    setScrubPreviewSec(null);
    setIsBuffering(false);
    setDecodeError(null);
    setCurrentTime(item.playbackPosSec || 0);
    setDuration(item.durationSec || 0);
    setControlsVisible(true);
    setLocked(false);
    setActiveSheet('none');

    const prefs = readVideoPlaybackPrefs(item.id);
    setSpeed(prefs?.speed ?? 1);
    setAspectMode(prefs?.aspectMode ?? 'fit');
    if (typeof prefs?.subtitleEnabled === 'boolean') {
      const enabledFlag = prefs.subtitleEnabled;
      setSubStyle((prev) => ({ ...prev, enabled: enabledFlag }));
    }
    if (prefs?.subtitleTrackName) {
      const matched = subtitleTracks.find((t) => t.name === prefs.subtitleTrackName);
      if (matched) setActiveSubTrackId(matched.id);
    }
    prefsHydratedIdRef.current = item.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  // Save per-video speed, aspectMode, and subtitle preference whenever changed after hydration
  useEffect(() => {
    if (prefsHydratedIdRef.current !== item.id) return;
    const activeName = subtitleTracks.find((t) => t.id === activeSubTrackId)?.name ?? null;
    saveVideoPlaybackPrefs(item.id, {
      speed,
      aspectMode,
      subtitleEnabled: subStyle.enabled,
      subtitleTrackName: activeName,
    });
  }, [item.id, speed, aspectMode, subStyle.enabled, activeSubTrackId, subtitleTracks]);

  // Flush final playback progress ONLY on unmount or switching video ID
  useEffect(() => {
    const activeId = item.id;
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (unlockHideTimerRef.current) window.clearTimeout(unlockHideTimerRef.current);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      if (resumeBannerTimerRef.current) window.clearTimeout(resumeBannerTimerRef.current);
      if (upNextTimerRef.current) window.clearInterval(upNextTimerRef.current);
      onProgressRef.current(activeId, currentTimeRef.current, durationRef.current);
    };
  }, [item.id]);

  // Fullscreen change listener (standard + webkit)
  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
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
        showHud('info', 'Sleep timer paused playback');
      } else {
        setSleepMinutesLeft(Math.ceil(rem / 60000));
      }
    };
    tick();
    const id = window.setInterval(tick, 10000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, showHud]);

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

  // Keep controls shown when paused or when a drawer is open
  useEffect(() => {
    if (locked) {
      clearHideTimer();
      return;
    }
    if (!isPlaying || activeSheet !== 'none') {
      clearHideTimer();
      setControlsVisible(true);
    } else {
      scheduleHideControls(3200);
    }
  }, [isPlaying, activeSheet, locked, clearHideTimer, scheduleHideControls]);

  const skipBy = useCallback(
    (deltaSec: number) => {
      const v = videoRef.current;
      if (!v) return;
      const maxD = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : durationRef.current;
      const next = Math.max(0, Math.min(maxD || 0, v.currentTime + deltaSec));
      v.currentTime = next;
      setCurrentTime(next);
      showHud(deltaSec < 0 ? 'skip-back' : 'skip-fwd', `${deltaSec > 0 ? '+' : ''}${deltaSec}s`);
      scheduleHideControls();
    },
    [showHud, scheduleHideControls]
  );

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || !mediaUrl) return;
    if (v.paused) {
      void v.play().catch(() => {
        setDecodeError('Playback could not start. This browser may not support the file codec.');
      });
      scheduleHideControls();
    } else {
      v.pause();
      clearHideTimer();
      setControlsVisible(true);
    }
  }, [mediaUrl, scheduleHideControls, clearHideTimer]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (!el) return;
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
        try {
          (screen.orientation as ScreenOrientation & { unlock?: () => void }).unlock?.();
        } catch {
          // ignore
        }
        showHud('info', 'Exited fullscreen');
      } else {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        } else {
          showHud('info', 'Fullscreen not supported on this device');
          return;
        }
        try {
          await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
        } catch {
          // orientation lock unsupported on desktop / portrait WebViews
        }
      }
    } catch {
      showHud('info', 'Fullscreen was blocked by browser');
    }
    scheduleHideControls();
  }, [showHud, scheduleHideControls]);

  const cycleAspectRatio = useCallback(() => {
    setAspectMode((prev) => {
      const idx = ASPECT_OPTIONS.findIndex((a) => a.id === prev);
      const next = ASPECT_OPTIONS[(idx + 1) % ASPECT_OPTIONS.length];
      showHud('info', `Aspect: ${next.label}`);
      return next.id;
    });
    scheduleHideControls();
  }, [showHud, scheduleHideControls]);

  const selectAspectRatio = useCallback(
    (mode: AspectRatioMode) => {
      setAspectMode(mode);
      const meta = ASPECT_OPTIONS.find((a) => a.id === mode);
      showHud('info', `Aspect: ${meta?.label || mode}`);
    },
    [showHud]
  );

  const togglePip = useCallback(async () => {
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
        showHud('info', 'PiP is not supported in this browser');
      }
    } catch {
      showHud('info', 'Picture-in-Picture unavailable');
    }
    scheduleHideControls();
  }, [showHud, scheduleHideControls]);

  // Keyboard shortcuts (desktop / external keyboard)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        if (lockedRef.current) handleUnlock();
        else handleLock();
        return;
      }
      if (lockedRef.current) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        skipBy(-10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        skipBy(10);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setVolume((v) => {
          const next = Math.min(1, Math.round((v + 0.05) * 100) / 100);
          showHud('volume', `Volume ${Math.round(next * 100)}%`, Math.round(next * 100));
          return next;
        });
        setIsMuted(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => {
          const next = Math.max(0, Math.round((v - 0.05) * 100) / 100);
          showHud('volume', `Volume ${Math.round(next * 100)}%`, Math.round(next * 100));
          return next;
        });
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'Escape' && activeSheetRef.current !== 'none') {
        setActiveSheet('none');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleLock, handleUnlock, togglePlay, skipBy, showHud, toggleFullscreen]);

  // Media Session API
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
  }, [item.title, item.folder, onNext, onPrev, skipBy]);

  const handleSeekChange = (val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = val;
    setCurrentTime(val);
    scheduleHideControls();
  };

  const handleImportSubtitle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSubtitleFile(file.name, text);
      if (parsed.cues.length === 0) {
        showHud('info', 'No subtitle cues found in file');
        return;
      }
      setSubtitleTracks((prev) => [...prev, parsed]);
      setActiveSubTrackId(parsed.id);
      setSubStyle((prev) => ({ ...prev, enabled: true }));
      showHud('info', `Loaded ${parsed.cues.length} cues (${parsed.format.toUpperCase()})`);
    } catch {
      showHud('info', 'Could not read subtitle file');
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
      next.push({
        id: t.id,
        label: t.label || `Track ${i + 1}`,
        language: t.language || '',
        enabled: t.enabled,
      });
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

  // Exact pixel-accurate aspect ratio calculation for Fit / Fill / Stretch / Original / 16:9 / 4:3
  const videoStyle = useMemo<React.CSSProperties>(() => {
    let objectFit: React.CSSProperties['objectFit'] = 'contain';
    let width: string = '100%';
    let height: string = '100%';
    let maxWidth: string | undefined = '100%';
    let maxHeight: string | undefined = '100%';

    if (aspectMode === 'fit') {
      objectFit = 'contain';
    } else if (aspectMode === 'cover') {
      objectFit = 'cover';
    } else if (aspectMode === 'stretch') {
      objectFit = 'fill';
    } else if (aspectMode === 'original') {
      objectFit = 'none';
      width = 'auto';
      height = 'auto';
      maxWidth = 'none';
      maxHeight = 'none';
    } else if (aspectMode === '16:9' || aspectMode === '4:3') {
      const targetRatio = aspectMode === '16:9' ? 16 / 9 : 4 / 3;
      const stageRatio = stageSize.width / Math.max(1, stageSize.height);
      if (stageRatio > targetRatio) {
        const h = stageSize.height;
        width = `${Math.round(h * targetRatio)}px`;
        height = `${Math.round(h)}px`;
      } else {
        const w = stageSize.width;
        width = `${Math.round(w)}px`;
        height = `${Math.round(w / targetRatio)}px`;
      }
      objectFit = 'fill';
    }

    return {
      objectFit,
      width,
      height,
      maxWidth,
      maxHeight,
      transform: zoom !== 1 ? `scale(${zoom})` : undefined,
      transformOrigin: 'center center',
      filter: brightness !== 1 ? `brightness(${brightness.toFixed(2)})` : undefined,
      transition: 'transform 140ms ease-out',
      pointerEvents: 'none',
    };
  }, [aspectMode, stageSize.width, stageSize.height, zoom, brightness]);

  // Isolated bare-surface gesture handlers (never receive events from controls/drawers!)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    if (locked) {
      flashUnlockButton();
      return;
    }
    if (activeSheet !== 'none') {
      setActiveSheet('none');
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if unsupported
    }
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
      if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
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
    if (!g.active || g.pointerId !== e.pointerId) return;
    gestureRef.current.active = false;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (g.mode === 'seek' && videoRef.current) {
      videoRef.current.currentTime = g.previewSeek;
      setCurrentTime(g.previewSeek);
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), 550);
      return;
    }

    if (g.mode === 'brightness' || g.mode === 'volume') {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = window.setTimeout(() => setHudOverlay(null), 650);
      return;
    }

    // Single tap / double tap on bare video surface
    const now = Date.now();
    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'left' | 'right' = e.clientX < rect.left + rect.width * 0.5 ? 'left' : 'right';

    if (
      lastTapRef.current &&
      now - lastTapRef.current.time < 280 &&
      lastTapRef.current.side === side
    ) {
      skipBy(side === 'left' ? -10 : 10);
      lastTapRef.current = null;
      return;
    }
    lastTapRef.current = { time: now, side };

    if (controlsVisible) {
      clearHideTimer();
      setControlsVisible(false);
    } else {
      scheduleHideControls();
    }
  };

  const resLabel = formatResolutionLabel(item.width, item.height);
  const currentAspectOption =
    ASPECT_OPTIONS.find((a) => a.id === aspectMode) || ASPECT_OPTIONS[0];

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[1200] bg-black text-white select-none overflow-hidden"
    >
      {/* Hidden subtitle & relink pickers */}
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

      {/* LAYER 0: Video Rendering Surface */}
      <div
        ref={stageRef}
        className="absolute inset-0 flex items-center justify-center overflow-hidden bg-black"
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
              v.playbackRate = speed;
              v.volume = volume;
              v.muted = isMuted;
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
              const targetResume =
                resumeOverridePosRef.current !== null
                  ? resumeOverridePosRef.current
                  : item.playbackPosSec;
              if (
                !hasRestoredPosRef.current &&
                targetResume > 0.5 &&
                (dur === 0 || targetResume < dur - 1.5)
              ) {
                v.currentTime = targetResume;
                setCurrentTime(targetResume);
                setResumeBannerSec(targetResume);
                if (resumeBannerTimerRef.current) {
                  window.clearTimeout(resumeBannerTimerRef.current);
                }
                resumeBannerTimerRef.current = window.setTimeout(() => {
                  setResumeBannerSec(null);
                }, 6500);
              }
              hasRestoredPosRef.current = true;
            }}
            onWaiting={() => setIsBuffering(true)}
            onStalled={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onPlaying={() => {
              setIsBuffering(false);
              setIsPlaying(true);
              setDecodeError(null);
              cancelUpNextCountdown();
            }}
            onSeeked={() => setIsBuffering(false)}
            onPlay={() => {
              setIsPlaying(true);
              setDecodeError(null);
              cancelUpNextCountdown();
            }}
            onPause={() => {
              setIsPlaying(false);
              if (videoRef.current) {
                onProgressRef.current(
                  item.id,
                  videoRef.current.currentTime,
                  videoRef.current.duration || durationRef.current
                );
              }
            }}
            onTimeUpdate={(e) => {
              if (isSeekingRef.current) return;
              const t = e.currentTarget.currentTime;
              setCurrentTime(t);
              if (Math.abs(t - lastSavedPosRef.current) >= 4) {
                lastSavedPosRef.current = t;
                onProgressRef.current(
                  item.id,
                  t,
                  e.currentTarget.duration || durationRef.current
                );
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              setIsBuffering(false);
              onProgressRef.current(item.id, durationRef.current, durationRef.current, true);
              if (onNextRef.current) {
                startUpNextCountdown();
              }
            }}
            onError={() => {
              setIsBuffering(false);
              const v = videoRef.current;
              const code = v?.error?.code ?? null;
              const codeMap: Record<number, string> = {
                1: 'MEDIA_ERR_ABORTED',
                2: 'MEDIA_ERR_NETWORK',
                3: 'MEDIA_ERR_DECODE',
                4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
              };
              const codeName = (code && codeMap[code]) || 'MEDIA_ERR_UNKNOWN';
              const detail = v?.error?.message?.trim() || 'No detailed message reported by the browser media engine.';
              const mime = item.mimeType || 'unknown';
              const ext = (item.extension || 'unknown').toUpperCase();
              const codec = item.codecLabel || ext;
              let capability = 'unknown';
              try {
                capability = v && mime !== 'unknown' ? v.canPlayType(mime) || 'unsupported (empty)' : 'unknown';
              } catch {
                capability = 'probe failed';
              }
              setDecodeDiagnostics({
                code,
                codeName,
                detail,
                mimeType: mime,
                container: ext,
                codecLabel: codec,
                canPlayType: capability,
              });
              setDecodeError(
                code === 2
                  ? 'Playback stopped because the stream could not be fetched over the network.'
                  : code === 4
                    ? `This browser engine does not support the ${ext} container or MIME type (${mime}).`
                    : `This browser engine could not decode ${codec} inside this ${ext} file.`
              );
            }}
          />
        ) : null}
      </div>

      {/* LAYER 1: Isolated Touch / Mouse Gesture Surface (SIBLING of all buttons & drawers!) */}
      {mediaUrl && !decodeError && (
        <div
          className="absolute inset-0 z-10 touch-none"
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={() => {
            gestureRef.current.active = false;
          }}
        />
      )}

      {/* Buffering Spinner Overlay */}
      {isBuffering && mediaUrl && !decodeError && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center shadow-xl">
            <div className="w-6 h-6 rounded-full border-2 border-white/25 border-t-pink-400 animate-spin" />
          </div>
        </div>
      )}

      {/* Resume + Start Over Toast Pill */}
      {resumeBannerSec !== null && mediaUrl && !decodeError && !locked && (
        <div
          className="absolute left-3 right-3 sm:left-auto sm:right-4 z-40 flex items-center justify-center sm:justify-end pointer-events-none"
          style={{ top: 'max(4.5rem, calc(env(safe-area-inset-top, 0px) + 3.75rem))' }}
        >
          <div className="pointer-events-auto inline-flex items-center gap-2.5 pl-3.5 pr-2 py-1 rounded-full bg-zinc-950/90 backdrop-blur-md border border-purple-400/40 shadow-xl text-xs">
            <span className="text-white/90 font-semibold">
              Resumed at {formatDurationClock(resumeBannerSec)}
            </span>
            <button
              type="button"
              onClick={handleStartOver}
              className="min-h-[36px] px-3 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-[11px] font-bold cursor-pointer"
            >
              Start over
            </button>
            <button
              type="button"
              onClick={() => setResumeBannerSec(null)}
              className="min-w-[36px] min-h-[36px] rounded-full text-white/60 hover:text-white flex items-center justify-center cursor-pointer"
              aria-label="Dismiss resume notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Same-Folder Autoplay Countdown Overlay */}
      {upNextCountdownSec !== null && onNext && !decodeError && (
        <div className="absolute inset-0 z-40 bg-black/78 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-3xl bg-[#140F20] border border-purple-400/35 p-5 space-y-3.5 text-center shadow-2xl">
            <div className="text-[11px] font-bold uppercase tracking-wider text-pink-400">
              Up next in {upNextCountdownSec}s
            </div>
            <div className="flex items-center gap-3 text-left rounded-2xl bg-white/5 p-2.5">
              {nextVideoThumbnail ? (
                <img
                  src={nextVideoThumbnail}
                  alt={nextVideoTitle || 'Next video'}
                  className="w-20 aspect-video rounded-lg object-cover shrink-0 bg-zinc-900"
                />
              ) : (
                <div className="w-20 aspect-video rounded-lg bg-gradient-to-br from-purple-900/60 to-pink-900/50 flex items-center justify-center shrink-0">
                  <Play className="w-5 h-5 text-white/60" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {nextVideoTitle || 'Next Video'}
                </div>
                {nextVideoFolder && (
                  <div className="text-[11px] text-white/60 truncate">
                    Folder: {nextVideoFolder}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  cancelUpNextCountdown();
                  onNext();
                }}
                className="min-h-[44px] px-5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Play Now
              </button>
              <button
                type="button"
                onClick={cancelUpNextCountdown}
                className="min-h-[44px] px-4 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Missing File Relink Prompt */}
      {!mediaUrl && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black px-6">
          <div className="max-w-sm text-center space-y-4">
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
                onClick={() => relinkInputRef.current?.click()}
                className="min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white shadow-lg cursor-pointer"
              >
                Locate File
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 rounded-full bg-white/10 text-xs font-semibold text-white/85 cursor-pointer"
              >
                Back
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Decode Error Overlay with Real Diagnostics */}
      {decodeError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/88 px-6">
          <div className="max-w-md w-full rounded-2xl bg-zinc-900/95 border border-pink-500/35 p-5 text-center space-y-3 shadow-2xl">
            <AlertCircle className="w-8 h-8 text-pink-400 mx-auto" />
            <h4 className="text-sm font-bold text-white">Decoder Unavailable</h4>
            <p className="text-xs text-white/75 leading-relaxed">{decodeError}</p>
            {decodeDiagnostics && (
              <div className="rounded-xl bg-black/55 border border-white/10 p-3 text-left text-[11px] font-mono text-white/70 space-y-1">
                <div>
                  <span className="text-white/40">Error:</span>{' '}
                  <span className="text-pink-300">
                    {decodeDiagnostics.codeName}
                    {decodeDiagnostics.code !== null ? ` (${decodeDiagnostics.code})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-white/40">Container / Codec:</span>{' '}
                  {decodeDiagnostics.container} · {decodeDiagnostics.codecLabel}
                </div>
                <div>
                  <span className="text-white/40">MIME:</span> {decodeDiagnostics.mimeType}
                </div>
                <div>
                  <span className="text-white/40">Browser canPlayType:</span>{' '}
                  {decodeDiagnostics.canPlayType}
                </div>
                {decodeDiagnostics.detail && (
                  <div className="text-white/55 break-words pt-0.5">
                    {decodeDiagnostics.detail}
                  </div>
                )}
              </div>
            )}
            <p className="text-[11px] text-white/50 leading-relaxed">
              MP4 (H.264/AAC) and WebM (VP9/Opus) play reliably in web browsers. MKV, AVI, FLV, AC3, and DTS require a native Android Media3 ExoPlayer build.
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              {decodeDiagnostics?.code === 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    resumeOverridePosRef.current = currentTimeRef.current;
                    hasRestoredPosRef.current = false;
                    setDecodeError(null);
                    setDecodeDiagnostics(null);
                    setIsBuffering(true);
                    if (v) {
                      v.load();
                      void v.play().catch(() => {
                        setIsBuffering(false);
                        setDecodeError(
                          `Network retry failed for ${item.codecLabel || item.extension.toUpperCase()}.`
                        );
                      });
                    }
                  }}
                  className="min-h-[44px] px-5 py-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white cursor-pointer"
                >
                  Retry Network
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                Close Player
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Synchronized Subtitle Overlay */}
      {activeCue && (
        <div
          className="pointer-events-none absolute left-4 right-4 flex justify-center z-20"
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

      {/* Gesture / Status HUD */}
      {hudOverlay && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
          <div className="rounded-2xl bg-black/78 backdrop-blur-md border border-white/15 px-5 py-3 flex flex-col items-center gap-2 min-w-[150px] shadow-2xl">
            {hudOverlay.type === 'brightness' && <Sun className="w-5 h-5 text-amber-300" />}
            {hudOverlay.type === 'volume' && <Volume2 className="w-5 h-5 text-pink-300" />}
            {hudOverlay.type === 'skip-back' && <RotateCcw className="w-5 h-5 text-purple-300" />}
            {hudOverlay.type === 'skip-fwd' && <RotateCw className="w-5 h-5 text-purple-300" />}
            {hudOverlay.type === 'lock' && (
              locked ? <Lock className="w-5 h-5 text-purple-300" /> : <Unlock className="w-5 h-5 text-pink-300" />
            )}
            <span className="text-xs font-bold tracking-wide text-white text-center">{hudOverlay.label}</span>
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

      {/* Floating Unlock Button when Screen is Locked */}
      {locked && unlockVisible && (
        <button
          type="button"
          onClick={handleUnlock}
          className="absolute top-[max(1.25rem,env(safe-area-inset-top))] left-5 z-50 px-4 py-2.5 rounded-full bg-black/80 hover:bg-purple-600/80 border border-purple-400/60 flex items-center gap-2 text-purple-100 text-xs font-bold backdrop-blur-md shadow-xl cursor-pointer transition"
          aria-label="Unlock controls"
        >
          <Lock className="w-4 h-4 text-pink-400" />
          <span>Unlock</span>
        </button>
      )}

      {/* LAYER 2: Interactive Chrome (Top / Center / Bottom — OUTSIDE gesture stage!) */}
      {!locked && controlsVisible && !decodeError && mediaUrl && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between bg-gradient-to-b from-black/80 via-transparent to-black/85">
          {/* Top Bar */}
          <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 sm:px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center shrink-0 cursor-pointer transition"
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

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => subInputRef.current?.click()}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
                title="Load external subtitles (.srt, .vtt, .ass, .ssa)"
                aria-label="Load external subtitles"
              >
                <Subtitles className={`w-4 h-4 ${activeSubTrack ? 'text-pink-400' : 'text-white/90'}`} />
              </button>
              <button
                type="button"
                onClick={() => setActiveSheet((s) => (s === 'subtitles' ? 'none' : 'subtitles'))}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
                title="Subtitle settings"
                aria-label="Subtitle settings"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void togglePip()}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
                title="Picture in Picture"
                aria-label="Picture in Picture"
              >
                <PictureInPicture2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLock}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-purple-600/50 active:scale-95 flex items-center justify-center cursor-pointer transition"
                title="Lock screen controls"
                aria-label="Lock screen controls"
              >
                <Unlock className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSheet((s) => (s === 'settings' ? 'none' : 'settings'))}
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
                title="Player settings"
                aria-label="Player settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center Transport Controls */}
          <div className="pointer-events-auto self-center flex items-center justify-center gap-7 sm:gap-9">
            <button
              type="button"
              onClick={() => skipBy(-10)}
              className="w-12 h-12 rounded-full bg-black/50 border border-white/15 backdrop-blur-sm flex items-center justify-center hover:bg-white/15 active:scale-95 cursor-pointer transition"
              aria-label="Back 10 seconds"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              className="w-16 h-16 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center shadow-[0_0_30px_rgba(168,85,247,0.5)] hover:scale-105 active:scale-95 cursor-pointer transition"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-7 h-7 fill-white" /> : <Play className="w-7 h-7 fill-white ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => skipBy(10)}
              className="w-12 h-12 rounded-full bg-black/50 border border-white/15 backdrop-blur-sm flex items-center justify-center hover:bg-white/15 active:scale-95 cursor-pointer transition"
              aria-label="Forward 10 seconds"
            >
              <RotateCw className="w-5 h-5" />
            </button>
          </div>

          {/* Bottom Bar */}
          <div className="pointer-events-auto px-3 sm:px-4 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-3 space-y-2.5">
            {/* Seek Bar + Floating Thumbnail Preview While Dragging */}
            <div className="relative flex items-center gap-3">
              {scrubPreviewSec !== null && duration > 0 && (
                <div
                  className="pointer-events-none absolute -top-24 -translate-x-1/2 rounded-xl overflow-hidden bg-zinc-950/95 border border-purple-400/50 shadow-2xl p-1 flex flex-col items-center gap-1"
                  style={{
                    left: `clamp(56px, ${(scrubPreviewSec / Math.max(1, duration)) * 100}%, calc(100% - 56px))`,
                  }}
                >
                  {thumbnailUrl ? (
                    <img
                      src={thumbnailUrl}
                      alt={item.title}
                      className="w-24 aspect-video rounded-lg object-cover bg-zinc-900"
                    />
                  ) : (
                    <div className="w-24 aspect-video rounded-lg bg-gradient-to-br from-purple-900/60 to-pink-900/50" />
                  )}
                  <span className="text-[10.5px] font-mono font-bold text-white tabular-nums">
                    {formatDurationClock(scrubPreviewSec)}
                  </span>
                </div>
              )}

              <span className="text-[11px] font-mono text-white/85 w-11 text-right tabular-nums">
                {formatDurationClock(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={Math.min(currentTime, duration || 1)}
                onPointerDown={() => {
                  isSeekingRef.current = true;
                  setScrubPreviewSec(currentTime);
                  clearHideTimer();
                }}
                onPointerUp={() => {
                  isSeekingRef.current = false;
                  setScrubPreviewSec(null);
                  scheduleHideControls();
                }}
                onPointerCancel={() => {
                  isSeekingRef.current = false;
                  setScrubPreviewSec(null);
                }}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setScrubPreviewSec(val);
                  handleSeekChange(val);
                }}
                className="flex-1 h-2 accent-pink-500 cursor-pointer"
                aria-label="Seek video"
              />
              <span className="text-[11px] font-mono text-white/65 w-11 tabular-nums">
                {formatDurationClock(duration)}
              </span>
            </div>

            {/* Bottom Action Buttons */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setIsMuted((m) => {
                      const next = !m;
                      showHud('volume', next ? 'Muted' : `Volume ${Math.round(volume * 100)}%`);
                      return next;
                    });
                    scheduleHideControls();
                  }}
                  className="min-h-[44px] px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center gap-1.5 cursor-pointer transition"
                  aria-label="Toggle mute"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-pink-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span className="text-[11px] font-semibold tabular-nums">
                    {isMuted ? 'Muted' : `${Math.round(volume * 100)}%`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSheet((s) => (s === 'settings' ? 'none' : 'settings'))}
                  className="min-h-[44px] px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-[11px] font-semibold cursor-pointer transition"
                  aria-label="Playback speed"
                >
                  {speed}x
                </button>

                <button
                  type="button"
                  onClick={cycleAspectRatio}
                  className="min-h-[44px] px-3 py-1.5 rounded-full bg-purple-600/35 hover:bg-purple-600/55 border border-purple-400/40 active:scale-95 text-[11px] font-semibold cursor-pointer transition"
                  title={`Current: ${currentAspectOption.label} (tap to cycle)`}
                  aria-label="Cycle screen fit and aspect ratio"
                >
                  {currentAspectOption.shortLabel}
                </button>

                {currentTime > 3 && (
                  <button
                    type="button"
                    onClick={handleStartOver}
                    className="min-h-[44px] px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 text-[11px] font-semibold cursor-pointer transition"
                  >
                    Start over
                  </button>
                )}

                {audioTracks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setActiveSheet('tracks')}
                    className="min-h-[44px] px-3 py-1.5 rounded-full bg-purple-500/25 border border-purple-400/40 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <AudioLines className="w-3 h-3" />
                    Tracks
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onNext && (
                  <button
                    type="button"
                    onClick={onNext}
                    className="min-h-[44px] px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
                  aria-label="Toggle fullscreen"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LAYER 4: Settings Drawer (SIBLING of gesture stage — scrolling & sliders work smoothly!) */}
      {activeSheet === 'settings' && (
        <div className="absolute right-0 top-0 bottom-0 z-50 w-[305px] max-w-[90vw] bg-zinc-950/96 backdrop-blur-xl border-l border-white/10 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Settings className="w-4 h-4 text-purple-400" />
              Video Settings
            </h3>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Aspect Ratio / Screen Fit */}
          <div className="space-y-2">
            <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">
              Screen Fit / Aspect Ratio
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectAspectRatio(opt.id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                    aspectMode === opt.id
                      ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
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
              <div className="flex items-center gap-2">
                <span className="font-mono text-white">{zoom.toFixed(2)}x</span>
                {zoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-full accent-purple-500 cursor-pointer"
            />
          </div>

          {/* Playback Speed */}
          <div className="space-y-2">
            <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">
              Playback Speed
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {SPEED_OPTIONS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => {
                    setSpeed(sp);
                    showHud('info', `Speed: ${sp}x`);
                  }}
                  className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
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

          {/* Brightness */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-white/75">
                <Sun className="w-3.5 h-3.5 text-amber-300" /> Brightness
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-white">
                  {Math.round(((brightness - 0.35) / 1.05) * 100)}%
                </span>
                {brightness !== 1 && (
                  <button
                    type="button"
                    onClick={() => setBrightness(1)}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={0.35}
              max={1.4}
              step={0.02}
              value={brightness}
              onChange={(e) => setBrightness(parseFloat(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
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
              className={`w-10 h-6 rounded-full p-0.5 cursor-pointer transition ${
                backgroundAudio ? 'bg-pink-500' : 'bg-white/20'
              }`}
              aria-label="Toggle background audio"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  backgroundAudio ? 'translate-x-4' : ''
                }`}
              />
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
                    showHud('info', m === 0 ? 'Sleep timer off' : `Sleep timer: ${m}m`);
                  }}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    m === 0 && !sleepEndAt
                      ? 'bg-purple-600 text-white'
                      : 'bg-white/8 text-white/75 hover:bg-white/15'
                  }`}
                >
                  {m === 0 ? 'Off' : `${m}m`}
                </button>
              ))}
            </div>
          </div>

          {attributionNotice && (
            <div className="text-[11px] text-white/65 leading-relaxed pt-2 border-t border-white/10">
              {attributionNotice}
            </div>
          )}

          <div className="text-[10px] text-white/45 leading-relaxed pt-2 border-t border-white/10">
            Gestures: drag left side for brightness, right side for volume, horizontally to seek, double-tap left/right to skip ±10s. Keys: Space, Arrows, F, L, M.
          </div>
        </div>
      )}

      {/* Subtitles Drawer */}
      {activeSheet === 'subtitles' && (
        <div className="absolute right-0 top-0 bottom-0 z-50 w-[310px] max-w-[90vw] bg-zinc-950/96 backdrop-blur-xl border-l border-white/10 p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] overflow-y-auto space-y-4 shadow-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Subtitles className="w-4 h-4 text-pink-400" />
              Subtitles (SRT / VTT / ASS)
            </h3>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              aria-label="Close subtitles"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => subInputRef.current?.click()}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-purple-600/85 to-pink-500/85 hover:from-purple-600 hover:to-pink-500 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Attach Subtitle File
          </button>

          <div className="flex items-center justify-between rounded-xl bg-white/6 px-3 py-2">
            <span className="text-xs font-semibold">Show Subtitles</span>
            <button
              type="button"
              onClick={() => setSubStyle((s) => ({ ...s, enabled: !s.enabled }))}
              className={`w-10 h-6 rounded-full p-0.5 cursor-pointer transition ${
                subStyle.enabled ? 'bg-pink-500' : 'bg-white/20'
              }`}
              aria-label="Toggle subtitles"
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  subStyle.enabled ? 'translate-x-4' : ''
                }`}
              />
            </button>
          </div>

          {subtitleTracks.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">
                Loaded Tracks
              </span>
              {subtitleTracks.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setActiveSubTrackId(tr.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between cursor-pointer ${
                    activeSubTrackId === tr.id
                      ? 'bg-purple-600/35 border border-purple-400/50'
                      : 'bg-white/6'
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
              <span className="font-mono">
                {subStyle.delaySec > 0 ? `+${subStyle.delaySec.toFixed(1)}` : subStyle.delaySec.toFixed(1)}s
              </span>
            </div>
            <input
              type="range"
              min={-10}
              max={10}
              step={0.1}
              value={subStyle.delaySec}
              onChange={(e) => setSubStyle((s) => ({ ...s, delaySec: parseFloat(e.target.value) }))}
              className="w-full accent-pink-500 cursor-pointer"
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
              className="w-full accent-purple-500 cursor-pointer"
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
              className="w-full accent-purple-500 cursor-pointer"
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
              className="w-full accent-pink-500 cursor-pointer"
            />
          </div>

          {/* Color */}
          <div className="space-y-2">
            <span className="text-[11px] uppercase tracking-wider text-white/50 font-semibold">
              Text Color
            </span>
            <div className="flex items-center gap-2.5">
              {SUB_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSubStyle((s) => ({ ...s, color: hex }))}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer transition ${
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
        <div className="absolute right-0 top-0 bottom-0 z-50 w-[280px] max-w-[85vw] bg-zinc-950/96 backdrop-blur-xl border-l border-white/10 p-4 pt-[max(1rem,env(safe-area-inset-top))] space-y-3 shadow-2xl">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <AudioLines className="w-4 h-4 text-purple-400" />
              Audio Tracks
            </h3>
            <button
              type="button"
              onClick={() => setActiveSheet('none')}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              aria-label="Close audio tracks"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {audioTracks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectEmbeddedAudioTrack(t.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                t.enabled
                  ? 'bg-purple-600/35 border border-purple-400/50 text-white'
                  : 'bg-white/6 text-white/75'
              }`}
            >
              {t.label} {t.language ? `(${t.language.toUpperCase()})` : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
