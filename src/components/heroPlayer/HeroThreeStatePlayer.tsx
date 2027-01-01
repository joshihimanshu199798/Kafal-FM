import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AudioLines,
  ChevronRight,
  Gauge,
  Heart,
  Languages,
  ListMusic,
  Loader2,
  Maximize2,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import { SafeCoverImage } from '../SafeCoverImage';
import { parseTrackEntities } from '../../utils/trackMetadataParser';
import {
  getPlaybackProgressSnapshot,
  updatePlaybackProgress,
  usePlaybackProgress,
} from '../../utils/playbackProgressStore';
import { extractCleanYouTubeId } from '../../utils/artworkFallback';
import { isValidYouTubeVideoId } from '../../services/youtubeFallback';
import { useDynamicTrackTheme } from '../../utils/artworkAmbientGlow';
import { useAccentTheme } from '../../utils/accentTheme';
import { EqualizerPreset } from '../../utils/audioEqualizer';
import { SleepTimerMode } from '../PlayerOptionsSheet';
import { audioEngine } from '../../playback/audioEngine';
import { getCanonicalTrackKey } from '../../playback/trackKey';
import { mediaSessionService } from '../../services/mediaSessionService';
import {
  LyricsDisplayScript,
  TrackLyricsPayload,
  convertDevanagariToGurmukhi,
  convertGurmukhiToDevanagari,
  detectLyricsScript,
  fetchTrackLyrics,
  findActiveSyncedLineIndex,
  getCachedTrackLyrics,
  getLyricsLanguageBadge,
  hasNonLatinScript,
  transliterateToRomanPhonetics,
} from '../../services/lyricsService';
import { FullBleedHeroArtwork } from './FullBleedHeroArtwork';
import {
  NowPlayingVideoEmbed,
  type NowPlayingVideoHandle,
} from './NowPlayingVideoEmbed';
import { HeroSheetMode, QueueAllSongsSheet } from './QueueAllSongsSheet';

const TRACK_LOAD_DEBOUNCE_MS = 120;

export type HeroPlayerState = 'collapsed' | 'peek' | 'expanded';

export interface HeroThreeStatePlayerProps {
  currentTrack: Track | null;
  activeQueue: Track[];
  allTracks: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isFavorite: boolean;
  isShuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  volume: number;
  isMuted: boolean;
  sleepTimerMode: SleepTimerMode;
  sleepTimeRemainingSec?: number | null;
  isSleepFadingOut?: boolean;
  playbackRate: number;
  eqPreset: EqualizerPreset;
  isDark: boolean;
  isExpandedControlled: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onPlayPause: () => void;
  onSetPlaying?: (playing: boolean) => void;
  onNotify?: (message: string) => void;
  onNextTrack: () => void;
  onPreviousTrack: () => void;
  onSeek: (timeSeconds: number) => void;
  onSelectQueueIndex: (index: number) => void;
  onSelectLibraryTrack: (track: Track, list: Track[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onToggleShuffle: () => void;
  onCycleRepeatMode: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleMute: () => void;
  onSelectSleepTimer: (mode: SleepTimerMode) => void;
  onSelectPlaybackRate: (rate: number) => void;
  onSelectEqPreset: (preset: EqualizerPreset) => void;
  onOpenVersionPicker: (track: Track) => void;
  sourceQualityLabel?: string;
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueIndex?: (queueIndex: number) => void;
  onPlayNextTracks?: (tracks: Track[]) => void;
  onAddTracksToQueue?: (tracks: Track[]) => void;
  onSaveQueueAsAlbum?: (tracks: Track[]) => void;
  onAddToAlbum?: (tracks: Track[]) => void;
}

const SLEEP_CYCLE: SleepTimerMode[] = ['off', 15, 30, 'end-of-song'];
const SPEED_CYCLE = [1, 1.25, 1.5, 0.8];
const EQ_CYCLE: Array<{ preset: EqualizerPreset; label: string }> = [
  { preset: 'Flat', label: 'Flat' },
  { preset: 'Bass Boost', label: 'Bass' },
  { preset: 'Vocal Clarity', label: 'Vocal' },
  { preset: 'Acoustic', label: 'Studio' },
];

function getSleepLabel(mode: SleepTimerMode, remainingSec?: number | null): string {
  if (mode === 'off') return 'Off';
  if (mode === 'end-of-song') return 'End of track';
  if (typeof remainingSec === 'number' && Number.isFinite(remainingSec) && remainingSec > 0) {
    const mins = Math.floor(remainingSec / 60);
    const secs = Math.floor(remainingSec % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
  return `${mode}m`;
}

function getEqShortLabel(preset: EqualizerPreset): string {
  const found = EQ_CYCLE.find((item) => item.preset === preset);
  if (found) return found.label;
  if (preset === 'Midnight Chill') return 'Chill';
  return preset === 'Custom' ? 'Custom' : 'Flat';
}

function formatClock(secs: number): string {
  const safe = Number.isFinite(secs) && secs > 0 ? secs : 0;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatTrackDuration(secs?: number): string {
  const safe = typeof secs === 'number' && Number.isFinite(secs) && secs > 0 ? secs : 0;
  return safe > 0 ? formatClock(safe) : '—';
}

/* ==========================================================================
   ISOLATED PROGRESS LEAF COMPONENTS (Zero Hero/Artwork re-renders on tick!)
   ========================================================================== */

const CollapsedProgressHairline: React.FC<{
  trackId: string;
  trackDurationSeconds?: number;
  accentColor: string;
}> = memo(({ trackId, trackDurationSeconds, accentColor }) => {
  const progress = usePlaybackProgress(true);
  const isCurrent = !progress.trackId || progress.trackId === trackId;
  const fullDur =
    typeof trackDurationSeconds === 'number' && trackDurationSeconds >= 45
      ? trackDurationSeconds
      : 0;
  const rawDur = isCurrent ? progress.duration : fullDur || 240;
  const dur = rawDur > 0 && !(rawDur <= 35 && fullDur >= 45) ? rawDur : fullDur || 240;
  const cur = isCurrent ? Math.max(0, progress.currentTime) : 0;
  const ratio = Math.min(1, Math.max(0, dur > 0 ? cur / dur : 0));

  return (
    <div
      aria-hidden="true"
      className="w-full h-[2px] bg-[var(--border-hairline)] overflow-hidden pointer-events-none"
    >
      <div
        style={{
          transform: `scaleX(${ratio})`,
          backgroundColor: accentColor,
        }}
        className="w-full h-full origin-left will-change-transform"
      />
    </div>
  );
});
CollapsedProgressHairline.displayName = 'CollapsedProgressHairline';

const MiniPlayerTimeReadout: React.FC<{
  trackId: string;
  trackDurationSeconds?: number;
}> = memo(({ trackId, trackDurationSeconds }) => {
  const progress = usePlaybackProgress(true);
  const isCurrent = !progress.trackId || progress.trackId === trackId;
  const fullDur =
    typeof trackDurationSeconds === 'number' && trackDurationSeconds >= 45
      ? trackDurationSeconds
      : 0;
  const rawDur = isCurrent ? progress.duration : fullDur || 0;
  const dur = rawDur > 0 && !(rawDur <= 35 && fullDur >= 45) ? rawDur : fullDur;
  const cur = isCurrent ? Math.max(0, progress.currentTime) : 0;
  const rem = dur > 0 ? Math.max(0, dur - cur) : 0;

  return (
    <span className="font-mono text-[10px] font-medium tabular-nums text-[var(--text-secondary)] shrink-0 whitespace-nowrap select-none">
      {formatClock(cur)}
      {dur > 0 ? ` / -${formatClock(rem)}` : ''}
    </span>
  );
});
MiniPlayerTimeReadout.displayName = 'MiniPlayerTimeReadout';

const PlayPauseOrSpinner: React.FC<{
  trackId: string;
  isPlaying: boolean;
  isVideoMode?: boolean;
  className: string;
  playClassName?: string;
}> = memo(({ trackId, isPlaying, isVideoMode = false, className, playClassName }) => {
  const progress = usePlaybackProgress(true);
  const isTrackMatch = !progress.trackId || !trackId || progress.trackId === trackId;
  const showSpinner = isPlaying && !isVideoMode && isTrackMatch && progress.isBuffering;

  if (showSpinner) {
    return <Loader2 aria-hidden="true" className={`${className} animate-spin`} />;
  }
  if (isPlaying) {
    return <Pause className={`${className} fill-current`} />;
  }
  return <Play className={`${className} fill-current ${playClassName ?? 'ml-0.5'}`} />;
});
PlayPauseOrSpinner.displayName = 'PlayPauseOrSpinner';

const IsolatedSeekSlider: React.FC<{
  trackId: string;
  fallbackDuration?: number;
  accentColor: string;
  onSeek: (timeSeconds: number) => void;
}> = memo(({ trackId, fallbackDuration = 240, accentColor, onSeek }) => {
  const progress = usePlaybackProgress(true);
  const isTrackMatch = !progress.trackId || progress.trackId === trackId;
  const rawDur = isTrackMatch ? progress.duration : fallbackDuration;
  const safeDur = rawDur > 0 ? rawDur : fallbackDuration > 0 ? fallbackDuration : 240;
  const currentTime = isTrackMatch ? Math.max(0, progress.currentTime) : 0;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLSpanElement | null>(null);
  const curLabelRef = useRef<HTMLSpanElement | null>(null);
  const draggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingRatioRef = useRef(0);
  const safeDurRef = useRef(safeDur);
  safeDurRef.current = safeDur;

  const applyVisualRatio = useCallback((ratio: number) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    const pct = clamped * 100;
    if (fillRef.current) fillRef.current.style.width = `${pct}%`;
    if (thumbRef.current) thumbRef.current.style.left = `${pct}%`;
    if (curLabelRef.current) {
      curLabelRef.current.textContent = formatClock(clamped * safeDurRef.current);
    }
  }, []);

  useEffect(() => {
    if (!draggingRef.current) {
      applyVisualRatio(safeDur > 0 ? currentTime / safeDur : 0);
    }
  }, [applyVisualRatio, currentTime, safeDur]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const resolvePct = useCallback((clientX: number) => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    return Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    draggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pendingRatioRef.current = resolvePct(e.clientX);
    applyVisualRatio(pendingRatioRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pendingRatioRef.current = resolvePct(e.clientX);
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        applyVisualRatio(pendingRatioRef.current);
      });
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    const pct = resolvePct(e.clientX);
    const dur = safeDurRef.current;
    const safeMax = dur > 1.5 ? dur - 0.8 : dur;
    const finalTime = Math.min(safeMax, pct * dur);
    try {
      if (pointerIdRef.current !== null && e.currentTarget.hasPointerCapture?.(pointerIdRef.current)) {
        e.currentTarget.releasePointerCapture(pointerIdRef.current);
      }
    } catch {
      // ignore
    } finally {
      draggingRef.current = false;
      pointerIdRef.current = null;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      applyVisualRatio(dur > 0 ? finalTime / dur : 0);
      if (commit) onSeek(finalTime);
    }
  };

  const initialRatio = Math.min(1, Math.max(0, safeDur > 0 ? currentTime / safeDur : 0));

  return (
    <div className="w-full space-y-1.5 select-none">
      <div className="flex items-center justify-between font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
        <span ref={curLabelRef}>{formatClock(currentTime)}</span>
        <span>{formatClock(safeDur)}</span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        aria-label="Seek playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDur)}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishDrag(e, true)}
        onPointerCancel={(e) => finishDrag(e, false)}
        onLostPointerCapture={(e) => finishDrag(e, false)}
        style={{ touchAction: 'none' }}
        className="relative h-6 flex items-center cursor-pointer touch-none"
      >
        <div className="w-full h-[4px] rounded-full bg-[var(--scrubber-track)] overflow-hidden pointer-events-none">
          <div
            ref={fillRef}
            className="h-full rounded-full"
            style={{
              width: `${initialRatio * 100}%`,
              backgroundColor: accentColor,
            }}
          />
        </div>
        <span
          ref={thumbRef}
          aria-hidden="true"
          style={{
            left: `${initialRatio * 100}%`,
            backgroundColor: accentColor,
            transform: 'translate(-50%, -50%)',
          }}
          className="absolute top-1/2 w-3.5 h-3.5 rounded-full pointer-events-none"
        />
      </div>
    </div>
  );
});
IsolatedSeekSlider.displayName = 'IsolatedSeekSlider';

/* ==========================================================================
   FULL-SCREEN SYNCED LYRICS OVERLAY (Opens ONLY when Lyrics option clicked)
   ========================================================================== */

const LYRIC_FONT_SCALES = [
  { key: 'sm', label: 'A-', active: 'text-[22px] sm:text-[26px]', idle: 'text-[17px] sm:text-[19px]', plain: 'text-[17px] sm:text-[19px]' },
  { key: 'md', label: 'A', active: 'text-[26px] sm:text-[31px]', idle: 'text-[20px] sm:text-[22px]', plain: 'text-[20px] sm:text-[22px]' },
  { key: 'lg', label: 'A+', active: 'text-[30px] sm:text-[36px]', idle: 'text-[23px] sm:text-[25px]', plain: 'text-[23px] sm:text-[25px]' },
] as const;

const FullScreenLyricsOverlay: React.FC<{
  track: Track;
  isPlaying: boolean;
  isDark: boolean;
  accentGlowRgb: string;
  accentColor: string;
  accentOnSolid: string;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeek: (timeSeconds: number) => void;
}> = memo(
  ({
    track,
    isPlaying,
    isDark,
    accentGlowRgb,
    accentColor,
    accentOnSolid,
    onClose,
    onTogglePlay,
    onPrevTrack,
    onNextTrack,
    onSeek,
  }) => {
    const progress = usePlaybackProgress(true);
    const currentTime = !progress.trackId || progress.trackId === track.id ? progress.currentTime : 0;
    const parsed = useMemo(() => parseTrackEntities(track), [track]);
    const displayTitle = parsed.cleanTitle || track.title;
    const displayArtist = parsed.displayArtistLine || track.artist;

    const [payload, setPayload] = useState<TrackLyricsPayload | null>(() =>
      getCachedTrackLyrics(track)
    );
    const [loading, setLoading] = useState(false);
    const [scriptMode, setScriptMode] = useState<LyricsDisplayScript>('original');
    const [showMeaning, setShowMeaning] = useState(true);
    const [fontScaleIdx, setFontScaleIdx] = useState(1);
    const [isUserScrolling, setIsUserScrolling] = useState(false);
    const [showSyncSlider, setShowSyncSlider] = useState(false);

    const lyricsOffsetKey = useMemo(() => getCanonicalTrackKey(track), [track]);
    const [lyricsOffsetSec, setLyricsOffsetSec] = useState<number>(() => {
      try {
        const raw = localStorage.getItem('kafal_lyrics_offset_v1');
        if (!raw) return 0;
        const map = JSON.parse(raw) as Record<string, number>;
        const val = map[getCanonicalTrackKey(track)];
        return typeof val === 'number' && Number.isFinite(val)
          ? Math.max(-5, Math.min(5, val))
          : 0;
      } catch {
        return 0;
      }
    });

    const updateLyricsOffset = useCallback(
      (nextVal: number) => {
        const clamped = Math.round(Math.max(-5, Math.min(5, nextVal)) * 4) / 4;
        setLyricsOffsetSec(clamped);
        try {
          const raw = localStorage.getItem('kafal_lyrics_offset_v1');
          const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
          if (clamped === 0) {
            delete map[lyricsOffsetKey];
          } else {
            map[lyricsOffsetKey] = clamped;
          }
          localStorage.setItem('kafal_lyrics_offset_v1', JSON.stringify(map));
        } catch {
          // ignore storage errors
        }
      },
      [lyricsOffsetKey]
    );

    useEffect(() => {
      try {
        const raw = localStorage.getItem('kafal_lyrics_offset_v1');
        const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
        const val = map[lyricsOffsetKey];
        setLyricsOffsetSec(
          typeof val === 'number' && Number.isFinite(val)
            ? Math.max(-5, Math.min(5, val))
            : 0
        );
      } catch {
        setLyricsOffsetSec(0);
      }
    }, [lyricsOffsetKey]);

    const scrollBoxRef = useRef<HTMLDivElement | null>(null);
    const activeLineRef = useRef<HTMLButtonElement | null>(null);
    const resumeAutoScrollTimerRef = useRef<number | null>(null);

    const loadLyrics = useCallback(
      (forceRefresh: boolean) => {
        let cancelled = false;
        setLoading(true);
        void fetchTrackLyrics(track, { forceRefresh })
          .then((res) => {
            if (!cancelled) setPayload(res);
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
        return () => {
          cancelled = true;
        };
      },
      [track]
    );

    useEffect(() => {
      setScriptMode('original');
      setIsUserScrolling(false);
      const cached = getCachedTrackLyrics(track);
      if (cached) {
        setPayload(cached);
        if (
          cached.source === 'lrclib-synced' ||
          cached.source === 'lrclib-plain' ||
          cached.source === 'unavailable'
        ) {
          setLoading(false);
          return;
        }
      }
      return loadLyrics(false);
    }, [loadLyrics, track]);

    useEffect(() => {
      return () => {
        if (resumeAutoScrollTimerRef.current !== null) {
          window.clearTimeout(resumeAutoScrollTimerRef.current);
        }
      };
    }, []);

    const sourceLines = useMemo(() => {
      if (!payload) return [];
      return payload.syncedLines.length > 0
        ? payload.syncedLines.map((l) => l.text)
        : payload.plainLines;
    }, [payload]);

    const detectedScript = useMemo(() => {
      if (!payload) return 'unknown';
      return payload.detectedScript && payload.detectedScript !== 'unknown'
        ? payload.detectedScript
        : detectLyricsScript(sourceLines);
    }, [payload, sourceLines]);

    const languageBadge = useMemo(
      () => getLyricsLanguageBadge(payload, track.languageLabel),
      [payload, track.languageLabel]
    );

    const hasRomanOption = useMemo(() => {
      if (!payload) return false;
      if (payload.romanizedLines && payload.romanizedLines.length > 0) {
        return detectedScript !== 'latin';
      }
      return sourceLines.some((l) => hasNonLatinScript(l));
    }, [detectedScript, payload, sourceLines]);

    const hasDevanagariToggle = detectedScript === 'gurmukhi';
    const hasGurmukhiToggle = detectedScript === 'devanagari';
    const hasMeaningOption = Boolean(payload?.meaningLines && payload.meaningLines.length > 0);
    const hasSyncedLines = Boolean(payload && payload.syncedLines.length > 0);
    const hasScriptToolbar =
      hasRomanOption || hasDevanagariToggle || hasGurmukhiToggle || hasMeaningOption || hasSyncedLines;

    const formatDisplayLine = useCallback(
      (rawLine: string, idx: number): { primary: string; secondary?: string; isIndic: boolean } => {
        if (!rawLine) return { primary: '♪', isIndic: false };
        if (scriptMode === 'roman') {
          const roman =
            payload?.romanizedLines?.[idx] || transliterateToRomanPhonetics(rawLine);
          const isChanged = roman.trim().toLowerCase() !== rawLine.trim().toLowerCase();
          return {
            primary: roman || rawLine,
            secondary: isChanged ? rawLine : undefined,
            isIndic: false,
          };
        }
        if (scriptMode === 'devanagari' && detectedScript === 'gurmukhi') {
          return {
            primary: convertGurmukhiToDevanagari(rawLine),
            secondary: rawLine,
            isIndic: true,
          };
        }
        if (scriptMode === 'gurmukhi' && detectedScript === 'devanagari') {
          return {
            primary: convertDevanagariToGurmukhi(rawLine),
            secondary: rawLine,
            isIndic: true,
          };
        }
        const origIndic = hasNonLatinScript(rawLine);
        const romanHint =
          origIndic && payload?.romanizedLines?.[idx]
            ? payload.romanizedLines[idx]
            : undefined;
        return {
          primary: rawLine,
          secondary:
            romanHint && romanHint.trim().toLowerCase() !== rawLine.trim().toLowerCase()
              ? romanHint
              : undefined,
          isIndic: origIndic,
        };
      },
      [detectedScript, payload?.romanizedLines, scriptMode]
    );

    const activeIdx = useMemo(() => {
      if (!payload || payload.syncedLines.length === 0) return -1;
      return findActiveSyncedLineIndex(payload.syncedLines, currentTime + lyricsOffsetSec);
    }, [currentTime, lyricsOffsetSec, payload]);

    const scrollToActive = useCallback((behavior: ScrollBehavior = 'smooth') => {
      if (activeLineRef.current) {
        activeLineRef.current.scrollIntoView({
          behavior,
          block: 'center',
        });
      }
    }, []);

    useEffect(() => {
      if (!isUserScrolling && activeLineRef.current) {
        scrollToActive('smooth');
      }
    }, [activeIdx, isUserScrolling, scrollToActive]);

    const pauseAutoScrollBriefly = useCallback(() => {
      setIsUserScrolling(true);
      if (resumeAutoScrollTimerRef.current !== null) {
        window.clearTimeout(resumeAutoScrollTimerRef.current);
      }
      resumeAutoScrollTimerRef.current = window.setTimeout(() => {
        setIsUserScrolling(false);
        resumeAutoScrollTimerRef.current = null;
      }, 4500);
    }, []);

    const scale = LYRIC_FONT_SCALES[fontScaleIdx];
    const lineHeightCls =
      scriptMode !== 'roman' && detectedScript !== 'latin' && detectedScript !== 'unknown'
        ? 'leading-[1.52]'
        : 'leading-[1.3]';

    return (
      <motion.div
        key="fullscreen-lyrics-overlay"
        data-testid="fullscreen-lyrics-view"
        role="dialog"
        aria-modal="true"
        aria-label={`Lyrics for ${displayTitle}`}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        style={{
          backgroundColor: 'var(--bg-canvas)',
          height: '100dvh',
          maxHeight: '100dvh',
        }}
        className="fixed inset-0 z-[95] flex flex-col overflow-hidden pointer-events-auto"
      >
        {/* Subtle Artwork Tint Wash (inside lyrics view only) */}
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(115% 55% at 50% 0%, rgba(${accentGlowRgb}, ${isDark ? 0.22 : 0.12}) 0%, transparent 72%)`,
          }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Header */}
        <header
          style={{ paddingTop: 'max(14px, env(safe-area-inset-top, 0px))' }}
          className="relative z-10 px-4 pb-3 flex flex-col gap-2.5 border-b border-[var(--border-hairline)] shrink-0"
        >
          <div className="flex items-center gap-3">
            <SafeCoverImage
              trackId={track.id}
              trackKey={getCanonicalTrackKey(track)}
              videoId={track.youtubeId}
              src={track.thumbnailUrl}
              title={displayTitle}
              artist={parsed.primaryArtist}
              durationSeconds={track.durationSeconds}
              alt={displayTitle}
              variant="tile"
              loading="eager"
              className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[var(--border-hairline)]"
              imgClassName="w-full h-full object-cover"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)] truncate leading-tight">
                {displayTitle}
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)] truncate leading-tight mt-0.5">
                {displayArtist}
                <span className="mx-1.5 opacity-45">·</span>
                <span style={{ color: 'var(--accent-text)' }} className="font-semibold">
                  {languageBadge}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFontScaleIdx((prev) => (prev + 1) % LYRIC_FONT_SCALES.length)}
              aria-label="Change lyrics text size"
              className="h-9 px-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center font-mono text-[11px] font-bold text-[var(--text-primary)] cursor-pointer active:scale-92 shrink-0"
            >
              {scale.label}
            </button>
            <button
              type="button"
              onClick={() => loadLyrics(true)}
              disabled={loading}
              aria-label="Refresh lyrics"
              className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer active:scale-92 disabled:opacity-50 shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              data-testid="close-fullscreen-lyrics-btn"
              onClick={onClose}
              aria-label="Close full-screen lyrics"
              className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92 shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Language / Script Switcher Bar */}
          {hasScriptToolbar && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <Languages className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0 mr-0.5" />
              <button
                type="button"
                onClick={() => setScriptMode('original')}
                style={
                  scriptMode === 'original'
                    ? { backgroundColor: accentColor, color: accentOnSolid }
                    : undefined
                }
                className={`h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                  scriptMode === 'original'
                    ? ''
                    : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                }`}
              >
                Original
              </button>
              {hasRomanOption && (
                <button
                  type="button"
                  onClick={() => setScriptMode('roman')}
                  style={
                    scriptMode === 'roman'
                      ? { backgroundColor: accentColor, color: accentOnSolid }
                      : undefined
                  }
                  className={`h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                    scriptMode === 'roman'
                      ? ''
                      : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  }`}
                >
                  Roman
                </button>
              )}
              {hasDevanagariToggle && (
                <button
                  type="button"
                  onClick={() => setScriptMode('devanagari')}
                  style={
                    scriptMode === 'devanagari'
                      ? { backgroundColor: accentColor, color: accentOnSolid }
                      : undefined
                  }
                  className={`h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                    scriptMode === 'devanagari'
                      ? ''
                      : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  }`}
                >
                  हिन्दी
                </button>
              )}
              {hasGurmukhiToggle && (
                <button
                  type="button"
                  onClick={() => setScriptMode('gurmukhi')}
                  style={
                    scriptMode === 'gurmukhi'
                      ? { backgroundColor: accentColor, color: accentOnSolid }
                      : undefined
                  }
                  className={`h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                    scriptMode === 'gurmukhi'
                      ? ''
                      : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]'
                  }`}
                >
                  ਪੰਜਾਬੀ
                </button>
              )}
              {hasMeaningOption && (
                <button
                  type="button"
                  onClick={() => setShowMeaning((v) => !v)}
                  style={
                    showMeaning
                      ? { borderColor: accentColor, color: 'var(--accent-text)' }
                      : undefined
                  }
                  className="h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] shrink-0"
                >
                  Meaning
                </button>
              )}
              {hasSyncedLines && (
                <button
                  type="button"
                  onClick={() => setShowSyncSlider((v) => !v)}
                  style={
                    showSyncSlider || lyricsOffsetSec !== 0
                      ? { borderColor: accentColor, color: 'var(--accent-text)' }
                      : undefined
                  }
                  className="h-7 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap cursor-pointer bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] shrink-0 font-mono tabular-nums"
                >
                  {lyricsOffsetSec === 0
                    ? 'Sync'
                    : `Sync ${lyricsOffsetSec > 0 ? '+' : ''}${lyricsOffsetSec.toFixed(2)}s`}
                </button>
              )}
            </div>
          )}

          {/* Per-Track Lyrics Timing Offset Slider */}
          {showSyncSlider && hasSyncedLines && (
            <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[var(--text-primary)]">
                  Lyrics Timing Offset
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold tabular-nums text-[var(--accent-text)]">
                    {lyricsOffsetSec > 0 ? '+' : ''}
                    {lyricsOffsetSec.toFixed(2)}s
                  </span>
                  {lyricsOffsetSec !== 0 && (
                    <button
                      type="button"
                      onClick={() => updateLyricsOffset(0)}
                      className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateLyricsOffset(lyricsOffsetSec - 0.5)}
                  className="h-7 px-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono text-[11px] font-bold text-[var(--text-primary)] cursor-pointer active:scale-95 shrink-0"
                >
                  -0.5s
                </button>
                <input
                  type="range"
                  min={-5}
                  max={5}
                  step={0.25}
                  value={lyricsOffsetSec}
                  onChange={(e) => updateLyricsOffset(Number(e.target.value))}
                  aria-label="Adjust synced lyrics timing offset in seconds"
                  className="flex-1 accent-[var(--accent)] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => updateLyricsOffset(lyricsOffsetSec + 0.5)}
                  className="h-7 px-2 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] font-mono text-[11px] font-bold text-[var(--text-primary)] cursor-pointer active:scale-95 shrink-0"
                >
                  +0.5s
                </button>
              </div>
              <p className="text-[10.5px] text-[var(--text-secondary)]">
                Move right if lyrics feel late, left if they appear too early. Saved per song.
              </p>
            </div>
          )}
        </header>

        {/* Scrollable Full-Screen Lyrics Body */}
        <div
          ref={scrollBoxRef}
          onTouchMove={pauseAutoScrollBriefly}
          onWheel={pauseAutoScrollBriefly}
          style={{ WebkitOverflowScrolling: 'touch' }}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-5 py-7 overscroll-contain touch-pan-y"
        >
          <div className="max-w-lg mx-auto space-y-5 pb-16">
            {loading && !payload ? (
              <div className="py-20 flex flex-col items-center gap-3 text-[var(--text-secondary)]">
                <Loader2 className="w-6 h-6 animate-spin" style={{ color: accentColor }} />
                <span className="text-sm font-medium">Finding synced lyrics...</span>
              </div>
            ) : payload && payload.syncedLines.length > 0 ? (
              payload.syncedLines.map((line, i) => {
                const isActive = i === activeIdx;
                const isPast = activeIdx >= 0 && i < activeIdx;
                const formatted = formatDisplayLine(line.text, i);
                const meaningLine = showMeaning ? payload.meaningLines?.[i] : undefined;
                return (
                  <button
                    key={`fs-lyric-${i}-${line.timeSec}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    onClick={() => {
                      setIsUserScrolling(false);
                      onSeek(Math.max(0, line.timeSec - lyricsOffsetSec));
                    }}
                    style={isActive ? { color: accentColor } : undefined}
                    className={`w-full text-left transition-all duration-150 cursor-pointer space-y-1 ${
                      isActive
                        ? `${scale.active} ${lineHeightCls} font-extrabold tracking-[-0.015em]`
                        : `${scale.idle} ${lineHeightCls} font-bold ${
                            isPast
                              ? 'text-[var(--text-secondary)]/45 hover:text-[var(--text-primary)]'
                              : 'text-[var(--text-primary)]/52 hover:text-[var(--text-primary)]'
                          }`
                    }`}
                  >
                    <span className="block">{formatted.primary}</span>
                    {formatted.secondary && (
                      <span
                        className={`block text-[14px] sm:text-[15px] font-medium leading-snug ${
                          isActive
                            ? 'text-[var(--text-primary)]/80'
                            : 'text-[var(--text-secondary)]/45'
                        }`}
                      >
                        {formatted.secondary}
                      </span>
                    )}
                    {meaningLine && (
                      <span className="block text-[13px] font-normal italic leading-snug text-[var(--text-secondary)]/75">
                        {meaningLine}
                      </span>
                    )}
                  </button>
                );
              })
            ) : payload && payload.plainLines.length > 0 ? (
              payload.plainLines.map((line, i) => {
                const formatted = formatDisplayLine(line, i);
                const meaningLine = showMeaning ? payload.meaningLines?.[i] : undefined;
                return (
                  <div key={`fs-plain-${i}`} className="space-y-1">
                    <p
                      className={`${scale.plain} ${lineHeightCls} font-semibold text-[var(--text-primary)]/90`}
                    >
                      {formatted.primary}
                    </p>
                    {formatted.secondary && (
                      <p className="text-[14px] font-medium text-[var(--text-secondary)]/70 leading-snug">
                        {formatted.secondary}
                      </p>
                    )}
                    {meaningLine && (
                      <p className="text-[13px] italic text-[var(--text-secondary)]/65 leading-snug">
                        {meaningLine}
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="py-24 text-center space-y-3">
                <Sparkles className="w-8 h-8 mx-auto text-[var(--text-secondary)]/60" />
                <p className="text-base font-bold text-[var(--text-primary)]">
                  No lyrics found yet
                </p>
                <p className="text-sm text-[var(--text-secondary)] max-w-xs mx-auto">
                  Tap retry to search again across synced English, Hindi, Punjabi, and regional lyrics.
                </p>
                <button
                  type="button"
                  onClick={() => loadLyrics(true)}
                  disabled={loading}
                  style={{ backgroundColor: accentColor, color: accentOnSolid }}
                  className="mt-2 h-10 px-5 rounded-full inline-flex items-center gap-2 text-xs font-bold cursor-pointer active:scale-95 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'Searching...' : 'Search again'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Floating Sync Chip when user manually scrolls */}
        {isUserScrolling && activeIdx >= 0 && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[132px] z-20 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setIsUserScrolling(false);
                if (resumeAutoScrollTimerRef.current !== null) {
                  window.clearTimeout(resumeAutoScrollTimerRef.current);
                  resumeAutoScrollTimerRef.current = null;
                }
                scrollToActive('smooth');
              }}
              style={{ backgroundColor: accentColor, color: accentOnSolid }}
              className="pointer-events-auto h-8 px-4 rounded-full text-xs font-bold shadow-lg cursor-pointer active:scale-95"
            >
              Sync to playing
            </button>
          </div>
        )}

        {/* Bottom Compact Mini Transport */}
        <div
          style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
          className="relative z-10 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 pt-2 shrink-0"
        >
          <div className="max-w-lg mx-auto space-y-2">
            <IsolatedSeekSlider
              trackId={track.id}
              fallbackDuration={track.durationSeconds}
              accentColor={accentColor}
              onSeek={onSeek}
            />
            <div className="flex items-center justify-center gap-6">
              <button
                type="button"
                onClick={onPrevTrack}
                aria-label="Previous track"
                className="w-11 h-11 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92"
              >
                <SkipBack className="w-5 h-5 fill-current" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                style={{ backgroundColor: accentColor, color: accentOnSolid }}
                className="w-16 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-94"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                onClick={onNextTrack}
                aria-label="Next track"
                className="w-11 h-11 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92"
              >
                <SkipForward className="w-5 h-5 fill-current" />
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    );
  }
);
FullScreenLyricsOverlay.displayName = 'FullScreenLyricsOverlay';

const IsolatedQueueSheet: React.FC<{
  mode: HeroSheetMode;
  initialQueueTab: 'up-next' | 'lyrics';
  onClose: () => void;
  onSwitchMode: (mode: Exclude<HeroSheetMode, null>) => void;
  activeQueue: Track[];
  allTracks: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  accentColor: string;
  onSelectQueueIndex: (index: number) => void;
  onSelectLibraryTrack: (track: Track, list: Track[]) => void;
  onSeek: (timeSeconds: number) => void;
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueIndex?: (queueIndex: number) => void;
  onPlayNextTracks?: (tracks: Track[]) => void;
  onAddTracksToQueue?: (tracks: Track[]) => void;
  onSaveQueueAsAlbum?: (tracks: Track[]) => void;
  onAddToAlbum?: (tracks: Track[]) => void;
}> = memo((props) => {
  const progress = usePlaybackProgress(Boolean(props.mode));
  const currentTime =
    props.currentTrack && (!progress.trackId || progress.trackId === props.currentTrack.id)
      ? Math.max(0, progress.currentTime)
      : 0;
  return <QueueAllSongsSheet {...props} currentTime={currentTime} />;
});
IsolatedQueueSheet.displayName = 'IsolatedQueueSheet';

/* ==========================================================================
   MAIN 3-STATE PLAYER
   ========================================================================== */

export const HeroThreeStatePlayer: React.FC<HeroThreeStatePlayerProps> = memo(
  ({
    currentTrack,
    activeQueue,
    allTracks,
    currentIndex,
    isPlaying,
    isFavorite,
    isShuffle,
    repeatMode,
    sleepTimerMode,
    sleepTimeRemainingSec = null,
    isSleepFadingOut = false,
    playbackRate,
    eqPreset,
    isDark,
    isExpandedControlled,
    onExpandedChange,
    onPlayPause,
    onSetPlaying,
    onNotify,
    onNextTrack,
    onPreviousTrack,
    onSeek,
    onSelectQueueIndex,
    onSelectLibraryTrack,
    onToggleFavorite,
    onToggleShuffle,
    onCycleRepeatMode,
    onSelectSleepTimer,
    onSelectPlaybackRate,
    onSelectEqPreset,
    onOpenVersionPicker,
    sourceQualityLabel = 'Audio · HQ',
    onReorderQueue,
    onRemoveQueueIndex,
    onPlayNextTracks,
    onAddTracksToQueue,
    onSaveQueueAsAlbum,
    onAddToAlbum,
  }) => {
    const [playerState, setPlayerState] = useState<HeroPlayerState>(
      isExpandedControlled ? 'expanded' : 'collapsed'
    );
    const [sheetMode, setSheetMode] = useState<HeroSheetMode>(null);
    const [queueInitialTab, setQueueInitialTab] = useState<'up-next' | 'lyrics'>('up-next');
    const [isOptionsOpen, setIsOptionsOpen] = useState(false);
    const [isFullLyricsOpen, setIsFullLyricsOpen] = useState(false);
    const [mediaMode, setMediaMode] = useState<'audio' | 'video'>('audio');
    const [videoStartSec, setVideoStartSec] = useState<number>(0);
    const [videoAutoPlay, setVideoAutoPlay] = useState<boolean>(true);
    const [videoIsPlaying, setVideoIsPlaying] = useState<boolean>(false);
    const [videoSessionId, setVideoSessionId] = useState<number>(0);
    const [videoNotice, setVideoNotice] = useState<string | null>(null);
    const [videoRetryAvailable, setVideoRetryAvailable] = useState<boolean>(false);

    const { accentOnSolid } = useAccentTheme();
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const videoHandleRef = useRef<NowPlayingVideoHandle | null>(null);
    const lastVideoTimeRef = useRef<number>(0);
    const savedAudioSongTimeRef = useRef<number>(0);
    const resumeAudioOnFallbackRef = useRef<boolean>(false);
    const videoNoticeTimerRef = useRef<number | null>(null);
    const mediaModeRef = useRef<'audio' | 'video'>('audio');
    const videoIsPlayingRef = useRef<boolean>(false);
    const videoOffsetRef = useRef<number>(0);
    const videoModeSeqRef = useRef<number>(0);
    const prevVideoTrackIdRef = useRef<string | null>(null);
    mediaModeRef.current = mediaMode;
    videoIsPlayingRef.current = videoIsPlaying;

    useEffect(() => {
      setPlayerState((prev) => {
        if (isExpandedControlled) return 'expanded';
        return prev === 'expanded' ? 'collapsed' : prev;
      });
    }, [isExpandedControlled]);

    useEffect(() => {
      if (playerState === 'expanded' && scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      if (playerState !== 'expanded' && mediaModeRef.current === 'video') {
        const pausedAt = videoHandleRef.current?.getCurrentTime?.() ?? lastVideoTimeRef.current;
        lastVideoTimeRef.current = pausedAt;
        setVideoStartSec(pausedAt);
        setVideoAutoPlay(false);
        videoHandleRef.current?.pause?.();
        setVideoIsPlaying(false);
      }
    }, [playerState]);

    const goToState = useCallback(
      (next: HeroPlayerState) => {
        if (next !== 'expanded' && mediaModeRef.current === 'video') {
          const pausedAt = videoHandleRef.current?.getCurrentTime?.() ?? lastVideoTimeRef.current;
          lastVideoTimeRef.current = pausedAt;
          setVideoStartSec(pausedAt);
          setVideoAutoPlay(false);
          videoHandleRef.current?.pause?.();
          setVideoIsPlaying(false);
        }
        setPlayerState(next);
        onExpandedChange(next === 'expanded');
        if (next !== 'expanded') {
          setSheetMode(null);
          setIsOptionsOpen(false);
          setIsFullLyricsOpen(false);
        }
      },
      [onExpandedChange]
    );

    const [optimisticIndex, setOptimisticIndex] = useState<number | null>(null);
    const [optimisticPlaying, setOptimisticPlaying] = useState<boolean | null>(null);

    const safeQueue = useMemo(
      () => (activeQueue.length > 0 ? activeQueue : currentTrack ? [currentTrack] : []),
      [activeQueue, currentTrack]
    );

    const propSafeIndex = useMemo(() => {
      if (safeQueue.length === 0) return 0;
      if (currentIndex >= 0 && currentIndex < safeQueue.length) return currentIndex;
      if (currentTrack) {
        const hit = safeQueue.findIndex((t) => t.id === currentTrack.id);
        if (hit >= 0) return hit;
      }
      return 0;
    }, [currentIndex, currentTrack, safeQueue]);

    const safeIndex = useMemo(() => {
      if (safeQueue.length === 0) return 0;
      if (optimisticIndex !== null && optimisticIndex >= 0 && optimisticIndex < safeQueue.length) {
        return optimisticIndex;
      }
      return propSafeIndex;
    }, [optimisticIndex, propSafeIndex, safeQueue.length]);

    const displayTrack = useMemo(
      () => safeQueue[safeIndex] ?? currentTrack,
      [currentTrack, safeIndex, safeQueue]
    );
    const validTrackVideoId = useMemo(() => {
      const raw = displayTrack?.youtubeVideoId?.trim() || '';
      if (!raw) return '';
      const cleaned = extractCleanYouTubeId(raw);
      return isValidYouTubeVideoId(cleaned) ? cleaned : '';
    }, [displayTrack?.youtubeVideoId]);
    const videoOffsetSec = useMemo(() => {
      const raw = displayTrack?.videoOffset;
      return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
    }, [displayTrack?.videoOffset]);
    videoOffsetRef.current = videoOffsetSec;

    const effectiveIsPlaying =
      mediaMode === 'video'
        ? videoIsPlaying
        : optimisticPlaying !== null
          ? optimisticPlaying
          : isPlaying;

    const audioEngineRef = useRef(audioEngine);
    const queueRef = useRef(safeQueue);
    const indexRef = useRef(safeIndex);
    const isPlayingRef = useRef(effectiveIsPlaying);
    const requestSeqRef = useRef(0);
    const loadDebounceTimerRef = useRef<number | null>(null);
    const optimisticPlayTimerRef = useRef<number | null>(null);
    const optimisticIdxTimerRef = useRef<number | null>(null);

    queueRef.current = safeQueue;
    indexRef.current = safeIndex;
    isPlayingRef.current = effectiveIsPlaying;

    const onPlayPauseRef = useRef(onPlayPause);
    const onSetPlayingRef = useRef(onSetPlaying);
    const onNotifyRef = useRef(onNotify);
    const onNextTrackRef = useRef(onNextTrack);
    const onPreviousTrackRef = useRef(onPreviousTrack);
    const onSeekRef = useRef(onSeek);
    const onSelectQueueIndexRef = useRef(onSelectQueueIndex);
    const onSelectLibraryTrackRef = useRef(onSelectLibraryTrack);
    const onToggleFavoriteRef = useRef(onToggleFavorite);
    const onToggleShuffleRef = useRef(onToggleShuffle);
    const onCycleRepeatModeRef = useRef(onCycleRepeatMode);
    const onOpenVersionPickerRef = useRef(onOpenVersionPicker);
    onPlayPauseRef.current = onPlayPause;
    onSetPlayingRef.current = onSetPlaying;
    onNotifyRef.current = onNotify;
    onNextTrackRef.current = onNextTrack;
    onPreviousTrackRef.current = onPreviousTrack;
    onSeekRef.current = onSeek;
    onSelectQueueIndexRef.current = onSelectQueueIndex;
    onSelectLibraryTrackRef.current = onSelectLibraryTrack;
    onToggleFavoriteRef.current = onToggleFavorite;
    onToggleShuffleRef.current = onToggleShuffle;
    onCycleRepeatModeRef.current = onCycleRepeatMode;
    onOpenVersionPickerRef.current = onOpenVersionPicker;

    useEffect(() => {
      if (optimisticPlaying !== null && isPlaying === optimisticPlaying) {
        setOptimisticPlaying(null);
        if (optimisticPlayTimerRef.current !== null) {
          window.clearTimeout(optimisticPlayTimerRef.current);
          optimisticPlayTimerRef.current = null;
        }
      }
    }, [isPlaying, optimisticPlaying]);

    useEffect(() => {
      if (optimisticIndex !== null && propSafeIndex === optimisticIndex) {
        setOptimisticIndex(null);
        if (optimisticIdxTimerRef.current !== null) {
          window.clearTimeout(optimisticIdxTimerRef.current);
          optimisticIdxTimerRef.current = null;
        }
      }
    }, [optimisticIndex, propSafeIndex]);

    useEffect(() => {
      return () => {
        if (loadDebounceTimerRef.current !== null) window.clearTimeout(loadDebounceTimerRef.current);
        if (optimisticPlayTimerRef.current !== null) window.clearTimeout(optimisticPlayTimerRef.current);
        if (optimisticIdxTimerRef.current !== null) window.clearTimeout(optimisticIdxTimerRef.current);
        if (videoNoticeTimerRef.current !== null) window.clearTimeout(videoNoticeTimerRef.current);
      };
    }, []);

    // Strictly prevent audio and video from ever playing simultaneously
    useEffect(() => {
      if (mediaMode === 'video' && isPlaying) {
        onSetPlayingRef.current?.(false);
        try {
          void Promise.resolve(audioEngineRef.current?.pause?.()).catch(() => {});
        } catch {
          // ignore
        }
      }
    }, [mediaMode, isPlaying]);

    // Stop video and reset to Audio mode whenever the active track changes
    useEffect(() => {
      const nextId = displayTrack?.id ?? null;
      if (prevVideoTrackIdRef.current !== null && prevVideoTrackIdRef.current !== nextId) {
        videoModeSeqRef.current += 1;
        if (mediaModeRef.current === 'video') {
          videoHandleRef.current?.stop?.();
          setVideoIsPlaying(false);
          setMediaMode('audio');
        }
        setVideoStartSec(0);
        setVideoAutoPlay(true);
        setVideoNotice(null);
        setVideoRetryAvailable(false);
        if (videoNoticeTimerRef.current !== null) {
          window.clearTimeout(videoNoticeTimerRef.current);
          videoNoticeTimerRef.current = null;
        }
        lastVideoTimeRef.current = 0;
        savedAudioSongTimeRef.current = 0;
        resumeAudioOnFallbackRef.current = false;
      }
      prevVideoTrackIdRef.current = nextId;
    }, [displayTrack?.id]);

    const dismissVideoNotice = useCallback(() => {
      setVideoNotice(null);
      setVideoRetryAvailable(false);
      if (videoNoticeTimerRef.current !== null) {
        window.clearTimeout(videoNoticeTimerRef.current);
        videoNoticeTimerRef.current = null;
      }
    }, []);

    const showVideoNotice = useCallback((message: string, allowRetry = false) => {
      setVideoNotice(message);
      setVideoRetryAvailable(allowRetry);
      onNotifyRef.current?.(message);
      if (videoNoticeTimerRef.current !== null) {
        window.clearTimeout(videoNoticeTimerRef.current);
      }
      videoNoticeTimerRef.current = window.setTimeout(() => {
        setVideoNotice(null);
        setVideoRetryAvailable(false);
        videoNoticeTimerRef.current = null;
      }, allowRetry ? 8000 : 3600);
    }, []);

    const exitVideoMode = useCallback(
      (options?: {
        resumeAudio?: boolean;
        fallbackMessage?: string;
        allowRetry?: boolean;
      }) => {
        videoModeSeqRef.current += 1;
        const track = queueRef.current[indexRef.current];
        const fallbackDur =
          track && typeof track.durationSeconds === 'number' && track.durationSeconds > 0
            ? track.durationSeconds
            : getPlaybackProgressSnapshot().duration || 240;
        const measuredVideoTime =
          videoHandleRef.current?.getCurrentTime?.() ?? lastVideoTimeRef.current;
        videoHandleRef.current?.stop?.();

        const rawMatched = options?.fallbackMessage
          ? Math.max(
              savedAudioSongTimeRef.current,
              Math.max(0, measuredVideoTime - videoOffsetRef.current)
            )
          : Math.max(0, measuredVideoTime - videoOffsetRef.current);
        const matchedSongTime =
          fallbackDur > 0 ? Math.min(fallbackDur, rawMatched) : rawMatched;

        const shouldResume =
          options?.resumeAudio !== undefined
            ? options.resumeAudio
            : videoIsPlayingRef.current;

        setVideoIsPlaying(false);
        setMediaMode('audio');
        setVideoAutoPlay(true);

        try {
          onSeekRef.current(matchedSongTime);
        } catch {
          // ignore
        }
        if (track) {
          updatePlaybackProgress(matchedSongTime, fallbackDur, track.id);
        }

        if (shouldResume) {
          onSetPlayingRef.current?.(true);
        } else {
          onSetPlayingRef.current?.(false);
        }

        if (options?.fallbackMessage) {
          showVideoNotice(options.fallbackMessage, Boolean(options.allowRetry));
        }
      },
      [showVideoNotice]
    );

    const handleChangeMediaMode = useCallback(
      (nextMode: 'audio' | 'video') => {
        if (nextMode === mediaModeRef.current) return;
        const track = queueRef.current[indexRef.current];
        if (nextMode === 'video') {
          if (!track || !validTrackVideoId) return;
          dismissVideoNotice();
          const snap = getPlaybackProgressSnapshot();
          const currentSongTime =
            !snap.trackId || snap.trackId === track.id
              ? Math.max(0, snap.currentTime)
              : 0;
          const startVideoAt = Math.max(0, currentSongTime + videoOffsetRef.current);
          savedAudioSongTimeRef.current = currentSongTime;
          resumeAudioOnFallbackRef.current = Boolean(isPlayingRef.current);
          lastVideoTimeRef.current = startVideoAt;

          // Pause audio player strictly before launching YouTube video
          onSetPlayingRef.current?.(false);
          try {
            void Promise.resolve(audioEngineRef.current?.pause?.()).catch(() => {});
          } catch {
            // ignore
          }

          const nextSeq = ++videoModeSeqRef.current;
          setVideoSessionId(nextSeq);
          setVideoStartSec(startVideoAt);
          setVideoAutoPlay(true);
          setVideoIsPlaying(true);
          setMediaMode('video');
        } else {
          exitVideoMode();
        }
      },
      [dismissVideoNotice, exitVideoMode, validTrackVideoId]
    );

    const handleVideoTimeUpdate = useCallback(
      (videoTimeSec: number, videoDurationSec: number) => {
        if (mediaModeRef.current !== 'video') return;
        lastVideoTimeRef.current = videoTimeSec;
        const track = queueRef.current[indexRef.current];
        if (!track) return;
        const trackDur =
          typeof track.durationSeconds === 'number' && track.durationSeconds > 0
            ? track.durationSeconds
            : Math.max(0, videoDurationSec - videoOffsetRef.current);
        const rawSongTime = Math.max(0, videoTimeSec - videoOffsetRef.current);
        const clampedSongTime =
          trackDur > 0 ? Math.min(trackDur, rawSongTime) : rawSongTime;
        updatePlaybackProgress(
          clampedSongTime,
          trackDur > 0 ? trackDur : 240,
          track.id
        );
      },
      []
    );

    const handleVideoStateChange = useCallback(
      (state: 'playing' | 'paused' | 'buffering' | 'ended') => {
        if (mediaModeRef.current !== 'video') return;
        if (state === 'playing') {
          // Extra safeguard: ensure audio is always paused whenever video plays
          onSetPlayingRef.current?.(false);
          try {
            void Promise.resolve(audioEngineRef.current?.pause?.()).catch(() => {});
          } catch {
            // ignore
          }
          setVideoIsPlaying(true);
          void Promise.resolve(
            mediaSessionService.setPlaybackState({ playbackState: 'playing' })
          ).catch(() => {});
        } else if (state === 'paused') {
          setVideoIsPlaying(false);
          void Promise.resolve(
            mediaSessionService.setPlaybackState({ playbackState: 'paused' })
          ).catch(() => {});
        } else if (state === 'ended') {
          setVideoIsPlaying(false);
          if (repeatMode === 'one') {
            const restartVideoAt = Math.max(0, videoOffsetRef.current);
            lastVideoTimeRef.current = restartVideoAt;
            videoHandleRef.current?.seekTo?.(restartVideoAt);
            videoHandleRef.current?.play?.();
            setVideoIsPlaying(true);
          } else {
            exitVideoMode({ resumeAudio: true });
            onNextTrackRef.current();
          }
        }
      },
      [exitVideoMode, repeatMode]
    );

    const handleVideoError = useCallback(
      (reason: string, kind: 'error' | 'timeout' = 'error') => {
        if (mediaModeRef.current !== 'video') return;
        if (import.meta.env.DEV) {
          console.warn('[KafalVideo] YouTube Video mode failed:', reason);
        }
        exitVideoMode({
          resumeAudio: resumeAudioOnFallbackRef.current || videoIsPlayingRef.current,
          fallbackMessage:
            kind === 'timeout'
              ? "Video didn't start — back to audio"
              : 'Video unavailable — back to audio',
          allowRetry: Boolean(validTrackVideoId),
        });
      },
      [exitVideoMode, validTrackVideoId]
    );

    const dynamicTheme = useDynamicTrackTheme(displayTrack, isDark);
    const accentColor = 'var(--accent)';
    const accentGlowRgb = dynamicTheme.glowPrimaryRgb || '100, 116, 139';

    const safeCall = useCallback((label: string, fn: () => unknown) => {
      const seq = ++requestSeqRef.current;
      try {
        const result = fn();
        if (result && typeof (result as Promise<unknown>).then === 'function') {
          (result as Promise<unknown>).catch((err) => {
            if (import.meta.env.DEV) {
              console.warn(`[KafalUI] Async ${label} failed (#${seq}):`, err);
            }
          });
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn(`[KafalUI] Sync ${label} failed (#${seq}):`, err);
        }
      }
    }, []);

    const togglePlay = useCallback(() => {
      if (mediaModeRef.current === 'video') {
        const nextPlaying = !videoIsPlayingRef.current;
        videoIsPlayingRef.current = nextPlaying;
        setVideoIsPlaying(nextPlaying);
        if (nextPlaying) {
          videoHandleRef.current?.play?.();
        } else {
          videoHandleRef.current?.pause?.();
        }
        try {
          void Promise.resolve(
            mediaSessionService.setPlaybackState({
              playbackState: nextPlaying ? 'playing' : 'paused',
            })
          ).catch(() => {});
        } catch {
          // ignore
        }
        return;
      }

      const engine = audioEngineRef.current;
      const seq = ++requestSeqRef.current;
      const nextPlaying = !isPlayingRef.current;

      isPlayingRef.current = nextPlaying;
      setOptimisticPlaying(nextPlaying);

      if (optimisticPlayTimerRef.current !== null) {
        window.clearTimeout(optimisticPlayTimerRef.current);
      }
      optimisticPlayTimerRef.current = window.setTimeout(() => {
        if (requestSeqRef.current === seq) {
          setOptimisticPlaying(null);
        }
        optimisticPlayTimerRef.current = null;
      }, 900);

      try {
        onPlayPauseRef.current();
      } catch {
        // ignore
      }

      try {
        if (!nextPlaying) {
          void Promise.resolve(engine?.pause?.()).catch(() => {});
        } else {
          const snap = engine?.getSnapshot?.();
          const activeTrack = queueRef.current[indexRef.current];
          if (
            snap &&
            snap.status === 'paused' &&
            activeTrack &&
            snap.currentTrack?.id === activeTrack.id
          ) {
            void Promise.resolve(engine.resume()).catch(() => {});
          }
        }
      } catch {
        // ignore
      }

      try {
        void Promise.resolve(
          mediaSessionService.setPlaybackState({
            playbackState: nextPlaying ? 'playing' : 'paused',
          })
        ).catch(() => {});
      } catch {
        // ignore
      }
    }, []);

    const scheduleTrackSelection = useCallback(
      (targetIndex: number, debounceMs = TRACK_LOAD_DEBOUNCE_MS) => {
        const q = queueRef.current;
        if (q.length === 0) return;
        const wrapped = ((targetIndex % q.length) + q.length) % q.length;
        const seq = ++requestSeqRef.current;

        indexRef.current = wrapped;
        setOptimisticIndex(wrapped);

        if (loadDebounceTimerRef.current !== null) {
          window.clearTimeout(loadDebounceTimerRef.current);
          loadDebounceTimerRef.current = null;
        }

        const commitLoad = () => {
          if (seq !== requestSeqRef.current) return;
          const liveQ = queueRef.current;
          const targetTrack = liveQ[wrapped];
          if (targetTrack) {
            try {
              audioEngineRef.current?.beginTrackSelection?.(targetTrack, liveQ);
            } catch {
              // ignore
            }
          }
          try {
            onSelectQueueIndexRef.current(wrapped);
          } catch {
            // ignore
          }
          if (optimisticIdxTimerRef.current !== null) {
            window.clearTimeout(optimisticIdxTimerRef.current);
          }
          optimisticIdxTimerRef.current = window.setTimeout(() => {
            if (seq === requestSeqRef.current) {
              setOptimisticIndex(null);
            }
            optimisticIdxTimerRef.current = null;
          }, 900);
        };

        if (debounceMs <= 0) {
          commitLoad();
        } else {
          loadDebounceTimerRef.current = window.setTimeout(() => {
            loadDebounceTimerRef.current = null;
            commitLoad();
          }, debounceMs);
        }
      },
      []
    );

    const handleStepTrack = useCallback(
      (delta: number, debounceMs = TRACK_LOAD_DEBOUNCE_MS) => {
        const q = queueRef.current;
        if (q.length <= 1) {
          safeCall(delta >= 0 ? 'nextTrack' : 'prevTrack', () =>
            delta >= 0 ? onNextTrackRef.current() : onPreviousTrackRef.current()
          );
          return;
        }
        scheduleTrackSelection(indexRef.current + delta, debounceMs);
      },
      [safeCall, scheduleTrackSelection]
    );

    const safeNextTrack = useCallback(() => handleStepTrack(1, TRACK_LOAD_DEBOUNCE_MS), [handleStepTrack]);
    const safePrevTrack = useCallback(() => handleStepTrack(-1, TRACK_LOAD_DEBOUNCE_MS), [handleStepTrack]);
    const safeSeek = useCallback(
      (t: number) => {
        if (mediaModeRef.current === 'video') {
          const track = queueRef.current[indexRef.current];
          const dur =
            track && typeof track.durationSeconds === 'number' && track.durationSeconds > 0
              ? track.durationSeconds
              : getPlaybackProgressSnapshot().duration || 240;
          const clampedSongTime = Math.max(0, Math.min(dur, t));
          const targetVideoTime = Math.max(0, clampedSongTime + videoOffsetRef.current);
          lastVideoTimeRef.current = targetVideoTime;
          videoHandleRef.current?.seekTo?.(targetVideoTime);
          if (track) {
            updatePlaybackProgress(clampedSongTime, dur, track.id);
          }
          return;
        }
        safeCall('seek', () => onSeekRef.current(t));
      },
      [safeCall]
    );
    const safeSelectQueueIndexImmediate = useCallback(
      (idx: number) => scheduleTrackSelection(idx, 0),
      [scheduleTrackSelection]
    );
    const safeSelectLibraryTrack = useCallback(
      (track: Track, list: Track[]) =>
        safeCall('selectLibraryTrack', () => onSelectLibraryTrackRef.current(track, list)),
      [safeCall]
    );
    const safeToggleFavorite = useCallback(
      (trackId: string) => safeCall('toggleFavorite', () => onToggleFavoriteRef.current(trackId)),
      [safeCall]
    );
    const safeToggleShuffle = useCallback(() => safeCall('toggleShuffle', () => onToggleShuffleRef.current()), [safeCall]);
    const safeCycleRepeat = useCallback(() => safeCall('cycleRepeat', () => onCycleRepeatModeRef.current()), [safeCall]);
    const safeOpenVersionPicker = useCallback(
      (track: Track) => safeCall('openVersionPicker', () => onOpenVersionPickerRef.current(track)),
      [safeCall]
    );

    const handleSeekBy = useCallback(
      (deltaSeconds: number) => {
        const snap = getPlaybackProgressSnapshot();
        const dur = snap.duration > 0 ? snap.duration : queueRef.current[indexRef.current]?.durationSeconds || 240;
        const cur = Math.max(0, snap.currentTime);
        const safeMax = dur > 1.5 ? dur - 0.8 : dur;
        safeSeek(Math.max(0, Math.min(safeMax, cur + deltaSeconds)));
      },
      [safeSeek]
    );

    const handleCycleSleep = useCallback(() => {
      const idx = SLEEP_CYCLE.indexOf(sleepTimerMode);
      safeCall('sleepTimer', () => onSelectSleepTimer(SLEEP_CYCLE[(idx + 1) % SLEEP_CYCLE.length]));
    }, [onSelectSleepTimer, safeCall, sleepTimerMode]);

    const handleCycleSpeed = useCallback(() => {
      const idx = SPEED_CYCLE.findIndex((r) => Math.abs(r - playbackRate) < 0.01);
      safeCall('playbackRate', () => onSelectPlaybackRate(SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length]));
    }, [onSelectPlaybackRate, playbackRate, safeCall]);

    const handleCycleEq = useCallback(() => {
      const idx = EQ_CYCLE.findIndex((e) => e.preset === eqPreset);
      safeCall('eqPreset', () => onSelectEqPreset(EQ_CYCLE[(idx + 1) % EQ_CYCLE.length].preset));
    }, [eqPreset, onSelectEqPreset, safeCall]);

    // Collapsed Mini-Player Capsule ref + rAF swipe gesture
    const capOuterRef = useRef<HTMLDivElement | null>(null);
    const capInnerRef = useRef<HTMLDivElement | null>(null);
    const capRafRef = useRef<number | null>(null);
    const capOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const capGestureRef = useRef<{
      active: boolean;
      startX: number;
      startY: number;
      axis: 'none' | 'x' | 'y';
      didSwipe: boolean;
    }>({ active: false, startX: 0, startY: 0, axis: 'none', didSwipe: false });

    const applyCapTransform = useCallback((x: number, y: number, snap: boolean) => {
      const transition = snap ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      if (capOuterRef.current) {
        capOuterRef.current.style.transition = transition;
        capOuterRef.current.style.transform = `translate3d(0, ${y}px, 0)`;
      }
      if (capInnerRef.current) {
        capInnerRef.current.style.transition = transition;
        capInnerRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
      }
    }, []);

    const resetCapSpring = useCallback(() => {
      capOffsetRef.current.x = 0;
      capOffsetRef.current.y = 0;
      if (capRafRef.current !== null) cancelAnimationFrame(capRafRef.current);
      capRafRef.current = requestAnimationFrame(() => {
        capRafRef.current = null;
        applyCapTransform(0, 0, true);
      });
    }, [applyCapTransform]);

    const handleCapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      capGestureRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        axis: 'none',
        didSwipe: false,
      };
    };

    const handleCapPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const g = capGestureRef.current;
      if (!g.active) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (g.axis === 'none') {
        if (Math.abs(dx) > 9 && Math.abs(dx) >= Math.abs(dy)) g.axis = 'x';
        else if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx)) g.axis = 'y';
      }
      if (g.axis === 'x') {
        g.didSwipe = true;
        capOffsetRef.current.x = Math.max(-72, Math.min(72, dx * 0.55));
        capOffsetRef.current.y = 0;
      } else if (g.axis === 'y' && dy < 0) {
        g.didSwipe = true;
        capOffsetRef.current.x = 0;
        capOffsetRef.current.y = Math.max(-44, dy * 0.5);
      } else {
        return;
      }
      if (capRafRef.current === null) {
        capRafRef.current = requestAnimationFrame(() => {
          capRafRef.current = null;
          applyCapTransform(capOffsetRef.current.x, capOffsetRef.current.y, false);
        });
      }
    };

    const handleCapPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
      const g = capGestureRef.current;
      if (!g.active) return;
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      try {
        resetCapSpring();
        if (Math.abs(dy) > Math.abs(dx) && dy < -26) {
          g.didSwipe = true;
          goToState(dy < -90 ? 'expanded' : 'peek');
        } else if (Math.abs(dx) > Math.abs(dy)) {
          if (dx < -42) {
            g.didSwipe = true;
            safeNextTrack();
          } else if (dx > 42) {
            g.didSwipe = true;
            safePrevTrack();
          }
        }
      } finally {
        g.active = false;
        g.axis = 'none';
        window.setTimeout(() => {
          capGestureRef.current.didSwipe = false;
        }, 0);
      }
    };

    const peekSheetRef = useRef<HTMLDivElement | null>(null);
    const peekRafRef = useRef<number | null>(null);
    const peekDragOffsetRef = useRef(0);
    const peekDragStartYRef = useRef<number | null>(null);

    const expandedSheetRef = useRef<HTMLElement | null>(null);
    const expandedRafRef = useRef<number | null>(null);
    const expandedDragOffsetRef = useRef(0);
    const expandedGestureRef = useRef<{
      active: boolean;
      startX: number;
      startY: number;
      startAt: number;
      axis: 'none' | 'y' | 'ignore';
    }>({ active: false, startX: 0, startY: 0, startAt: 0, axis: 'none' });

    const applyPeekOffset = useCallback((dy: number, snap: boolean) => {
      if (!peekSheetRef.current) return;
      peekSheetRef.current.style.transition = snap
        ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
      peekSheetRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    }, []);

    const applyExpandedOffset = useCallback((dy: number, snap: boolean) => {
      const el = expandedSheetRef.current;
      if (!el) return;
      el.style.transition = snap
        ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease'
        : 'none';
      el.style.transform = `translate3d(0, ${Math.max(0, dy)}px, 0)`;
      el.style.opacity = String(Math.max(0.72, 1 - Math.max(0, dy) / 560));
    }, []);

    const handleExpandedTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          'button, input, select, iframe, [role="slider"], [data-testid="now-playing-youtube-video"]'
        )
      ) {
        return;
      }
      const touch = e.touches[0];
      if (!touch) return;
      const scroller = scrollContainerRef.current;
      if (scroller && scroller.scrollTop > 2) return;
      expandedGestureRef.current = {
        active: true,
        startX: touch.clientX,
        startY: touch.clientY,
        startAt: Date.now(),
        axis: 'none',
      };
      expandedDragOffsetRef.current = 0;
    }, []);

    const handleExpandedTouchMove = useCallback(
      (e: React.TouchEvent<HTMLElement>) => {
        const g = expandedGestureRef.current;
        if (!g.active || g.axis === 'ignore') return;
        const touch = e.touches[0];
        if (!touch) return;
        const scroller = scrollContainerRef.current;
        if (scroller && scroller.scrollTop > 2) {
          g.axis = 'ignore';
          expandedDragOffsetRef.current = 0;
          applyExpandedOffset(0, true);
          return;
        }
        const dx = touch.clientX - g.startX;
        const dy = touch.clientY - g.startY;
        if (g.axis === 'none') {
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
            g.axis = 'ignore';
            return;
          }
          if (dy < -8) {
            g.axis = 'ignore';
            return;
          }
          if (dy > 14 && dy > Math.abs(dx) * 1.25) {
            g.axis = 'y';
          }
        }
        if (g.axis === 'y' && dy > 0) {
          expandedDragOffsetRef.current = Math.min(260, dy * 0.85);
          if (expandedRafRef.current === null) {
            expandedRafRef.current = requestAnimationFrame(() => {
              expandedRafRef.current = null;
              applyExpandedOffset(expandedDragOffsetRef.current, false);
            });
          }
        }
      },
      [applyExpandedOffset]
    );

    const handleExpandedTouchEnd = useCallback(
      (e: React.TouchEvent<HTMLElement>) => {
        const g = expandedGestureRef.current;
        if (!g.active) return;
        const touch = e.changedTouches[0];
        const dy = touch ? touch.clientY - g.startY : expandedDragOffsetRef.current;
        const elapsed = Math.max(1, Date.now() - g.startAt);
        const velocity = dy / elapsed;
        const shouldClose = g.axis === 'y' && (dy > 96 || (dy > 52 && velocity > 0.45));
        g.active = false;
        g.axis = 'none';
        expandedDragOffsetRef.current = 0;
        if (expandedRafRef.current !== null) {
          cancelAnimationFrame(expandedRafRef.current);
          expandedRafRef.current = null;
        }
        if (shouldClose) {
          applyExpandedOffset(0, false);
          goToState('collapsed');
        } else {
          applyExpandedOffset(0, true);
        }
      },
      [applyExpandedOffset, goToState]
    );

    useEffect(() => {
      return () => {
        if (capRafRef.current !== null) cancelAnimationFrame(capRafRef.current);
        if (peekRafRef.current !== null) cancelAnimationFrame(peekRafRef.current);
        if (expandedRafRef.current !== null) cancelAnimationFrame(expandedRafRef.current);
      };
    }, []);

    const upcomingInline = useMemo(() => {
      const out: Array<{ track: Track; queueIndex: number }> = [];
      for (let i = safeIndex + 1; i < Math.min(safeQueue.length, safeIndex + 13); i += 1) {
        out.push({ track: safeQueue[i], queueIndex: i });
      }
      return out;
    }, [safeIndex, safeQueue]);

    if (!displayTrack) return null;

    const displayTrackKey = getCanonicalTrackKey(displayTrack);
    const parsedCurrent = parseTrackEntities(displayTrack);
    const displayTitle = parsedCurrent.cleanTitle || displayTrack.title;
    const displayArtist = parsedCurrent.displayArtistLine || displayTrack.artist;
    const displaySubtitle = displayTrack.languageLabel
      ? `${displayTrack.languageLabel.toLowerCase()} · ${parsedCurrent.primaryArtist || displayArtist}`
      : displayArtist;

    const nextTrackItem = safeQueue[safeIndex + 1] ?? null;
    const nextTrackParsed = nextTrackItem ? parseTrackEntities(nextTrackItem) : null;
    const nextTrackTitle = nextTrackItem
      ? nextTrackParsed?.cleanTitle || nextTrackItem.title
      : '';

    return (
      <>
        {/* STATE A — COLLAPSED FLOATING CAPSULE */}
        <AnimatePresence initial={false}>
          {playerState === 'collapsed' && (
            <motion.div
              key="hero-state-collapsed"
              ref={capOuterRef}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onPointerDown={handleCapPointerDown}
              onPointerMove={handleCapPointerMove}
              onPointerUp={handleCapPointerEnd}
              onPointerCancel={() => {
                capGestureRef.current.active = false;
                capGestureRef.current.axis = 'none';
                resetCapSpring();
              }}
              onLostPointerCapture={() => {
                capGestureRef.current.active = false;
                capGestureRef.current.axis = 'none';
                resetCapSpring();
              }}
              style={{ transform: 'translate3d(0, 0, 0)' }}
              className="kafal-dock-frosted relative pointer-events-auto w-full sm:max-w-[520px] sm:mx-auto rounded-2xl border overflow-hidden select-none touch-pan-y will-change-transform"
            >
              <CollapsedProgressHairline
                trackId={displayTrack.id}
                trackDurationSeconds={displayTrack.durationSeconds}
                accentColor={accentColor}
              />

              <div
                ref={capInnerRef}
                style={{ transform: 'translate3d(0, 0, 0)' }}
                className="px-3 h-[56px] flex items-center gap-2.5 will-change-transform"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (capGestureRef.current.didSwipe) {
                      capGestureRef.current.didSwipe = false;
                      return;
                    }
                    goToState('expanded');
                  }}
                  aria-label={`Open full player for ${displayTitle}`}
                  className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <SafeCoverImage
                    key={displayTrack.id}
                    trackId={displayTrack.id}
                    trackKey={displayTrackKey}
                    videoId={displayTrack.youtubeId}
                    src={displayTrack.thumbnailUrl}
                    title={displayTitle}
                    artist={parsedCurrent.primaryArtist}
                    durationSeconds={displayTrack.durationSeconds}
                    alt={displayTitle}
                    variant="tile"
                    loading="eager"
                    className="w-[40px] h-[40px] rounded-xl overflow-hidden shrink-0 bg-[var(--bg-canvas)] border border-[var(--border-hairline)]"
                    imgClassName="w-full h-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[13.5px] font-bold tracking-[-0.015em] text-[var(--text-primary)] truncate leading-tight">
                      {displayTitle}
                    </p>
                    <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                      <p className="text-[11px] text-[var(--text-secondary)] truncate leading-tight">
                        {displayArtist}
                      </p>
                      <span className="text-[10px] text-[var(--text-secondary)]/40 shrink-0" aria-hidden="true">·</span>
                      <MiniPlayerTimeReadout
                        trackId={displayTrack.id}
                        trackDurationSeconds={displayTrack.durationSeconds}
                      />
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="hero-mini-all-songs-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSheetMode('all');
                  }}
                  aria-label="Open All Songs library"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer active:scale-92 transition-transform shrink-0"
                >
                  <ListMusic className="w-[18px] h-[18px]" />
                </button>

                <button
                  type="button"
                  data-testid="hero-mini-play-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  aria-label={effectiveIsPlaying ? 'Pause' : 'Play'}
                  style={{ backgroundColor: accentColor, color: accentOnSolid }}
                  className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-92 transition-transform"
                >
                  <PlayPauseOrSpinner
                    trackId={displayTrack?.id || ''}
                    isPlaying={effectiveIsPlaying}
                    isVideoMode={mediaMode === 'video'}
                    className="w-4 h-4"
                  />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* PORTALED OVERLAYS */}
        {typeof document !== 'undefined' &&
          createPortal(
            <>
              {/* STATE B — HALF PEEK DRAWER */}
              <AnimatePresence>
                {playerState === 'peek' && (
                  <div
                    data-testid="hero-peek-player"
                    className="fixed inset-0 z-[70] flex items-end justify-center pointer-events-auto"
                  >
                    <motion.div
                      key="hero-peek-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      onClick={() => goToState('collapsed')}
                      className="fixed inset-0 bg-black/56 pointer-events-auto"
                    />

                    <motion.div
                      key="hero-state-peek"
                      ref={peekSheetRef}
                      role="dialog"
                      aria-label="Quick Player Drawer"
                      initial={{ y: '100%' }}
                      animate={{ y: 0 }}
                      exit={{ y: '100%' }}
                      transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.82 }}
                      style={{
                        paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
                        transform: 'translate3d(0, 0, 0)',
                      }}
                      className="relative z-10 pointer-events-auto w-full max-w-lg bg-[var(--bg-canvas)] rounded-t-[28px] border-t border-x border-[var(--border-hairline)] px-4 pt-2 flex flex-col gap-3.5 overflow-hidden will-change-transform"
                    >
                      <div
                        onPointerDown={(e) => {
                          peekDragStartYRef.current = e.clientY;
                          peekDragOffsetRef.current = 0;
                        }}
                        onPointerMove={(e) => {
                          const startY = peekDragStartYRef.current;
                          if (startY === null) return;
                          const dy = Math.max(-44, Math.min(120, e.clientY - startY));
                          peekDragOffsetRef.current = dy;
                          if (peekRafRef.current === null) {
                            peekRafRef.current = requestAnimationFrame(() => {
                              peekRafRef.current = null;
                              applyPeekOffset(peekDragOffsetRef.current, false);
                            });
                          }
                        }}
                        onPointerUp={(e) => {
                          const startY = peekDragStartYRef.current;
                          try {
                            if (startY === null) return;
                            const dy = e.clientY - startY;
                            if (dy < -28) goToState('expanded');
                            else if (dy > 28) goToState('collapsed');
                          } finally {
                            peekDragStartYRef.current = null;
                            peekDragOffsetRef.current = 0;
                            applyPeekOffset(0, true);
                          }
                        }}
                        onPointerCancel={() => {
                          peekDragStartYRef.current = null;
                          peekDragOffsetRef.current = 0;
                          applyPeekOffset(0, true);
                        }}
                        onLostPointerCapture={() => {
                          peekDragStartYRef.current = null;
                          peekDragOffsetRef.current = 0;
                          applyPeekOffset(0, true);
                        }}
                        className="py-1.5 flex justify-center cursor-grab touch-none"
                      >
                        <span className="w-10 h-1 rounded-full bg-[var(--text-secondary)]/35" />
                      </div>

                      <div className="flex items-center gap-3">
                        <SafeCoverImage
                          trackId={displayTrack.id}
                          trackKey={displayTrackKey}
                          videoId={displayTrack.youtubeId}
                          src={displayTrack.thumbnailUrl}
                          title={displayTitle}
                          artist={parsedCurrent.primaryArtist}
                          durationSeconds={displayTrack.durationSeconds}
                          alt={displayTitle}
                          variant="tile"
                          loading="eager"
                          className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[var(--border-hairline)]"
                          imgClassName="w-full h-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="font-display text-[16px] font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate leading-tight">
                            {displayTitle}
                          </h2>
                          <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                            {displaySubtitle}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => goToState('expanded')}
                          className="h-8 px-3 rounded-full text-[11px] font-semibold bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
                        >
                          Expand
                        </button>
                      </div>

                      <IsolatedSeekSlider
                        trackId={displayTrack.id}
                        fallbackDuration={displayTrack.durationSeconds}
                        accentColor={accentColor}
                        onSeek={safeSeek}
                      />

                      <div className="flex items-center justify-center gap-4">
                        <button
                          type="button"
                          onClick={safePrevTrack}
                          aria-label="Previous track"
                          className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92"
                        >
                          <SkipBack className="w-5 h-5 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={togglePlay}
                          aria-label={effectiveIsPlaying ? 'Pause' : 'Play'}
                          style={{ backgroundColor: accentColor, color: accentOnSolid }}
                          className="w-16 h-11 rounded-full flex items-center justify-center cursor-pointer active:scale-94"
                        >
                          <PlayPauseOrSpinner
                            trackId={displayTrack?.id || ''}
                            isPlaying={effectiveIsPlaying}
                            isVideoMode={mediaMode === 'video'}
                            className="w-5 h-5"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={safeNextTrack}
                          aria-label="Next track"
                          className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92"
                        >
                          <SkipForward className="w-5 h-5 fill-current" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setQueueInitialTab('up-next');
                          setSheetMode('queue');
                        }}
                        className="w-full h-11 px-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99]"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] shrink-0">
                            Up Next
                          </span>
                          <span className="text-[12.5px] font-semibold text-[var(--text-primary)] truncate">
                            {nextTrackTitle || 'End of queue'}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                      </button>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>

              {/* STATE C — EXPANDED PLAYER (Crisp Full Art + Snug Card + Lyrics Button) */}
              <AnimatePresence>
                {playerState === 'expanded' && (
                  <motion.aside
                    key="hero-state-expanded"
                    ref={expandedSheetRef}
                    data-testid="hero-expanded-player"
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Now playing: ${displayTitle}`}
                    onTouchStart={handleExpandedTouchStart}
                    onTouchMove={handleExpandedTouchMove}
                    onTouchEnd={handleExpandedTouchEnd}
                    onTouchCancel={() => {
                      expandedGestureRef.current.active = false;
                      expandedGestureRef.current.axis = 'none';
                      expandedDragOffsetRef.current = 0;
                      applyExpandedOffset(0, true);
                    }}
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 400, damping: 38, mass: 0.85 }}
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      height: '100dvh',
                      maxHeight: '100dvh',
                      transform: 'translateZ(0)',
                    }}
                    className="fixed inset-0 z-[80] overflow-hidden pointer-events-auto will-change-transform"
                  >
                    {/* Subtle Artwork Tint Wash (inside expanded player only) */}
                    <div
                      aria-hidden="true"
                      style={{
                        background: `radial-gradient(115% 55% at 50% 0%, rgba(${accentGlowRgb}, ${isDark ? 0.22 : 0.12}) 0%, transparent 70%)`,
                      }}
                      className="pointer-events-none absolute inset-0 z-0"
                    />

                    {/* Native Smooth Scroll Container */}
                    <div
                      ref={scrollContainerRef}
                      style={{ WebkitOverflowScrolling: 'touch' }}
                      className="relative z-10 w-full h-full overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y"
                    >
                      {/* Screen 1: Huge Full Cover Art + Control Card + Lyrics Button (ZERO black gap!) */}
                      <div className="h-[100dvh] min-h-[580px] flex flex-col gap-3 pb-3">
                        <FullBleedHeroArtwork
                          track={displayTrack}
                          queueLength={safeQueue.length}
                          isDark={isDark}
                          accentGlowRgb={accentGlowRgb}
                          hasVideo={Boolean(validTrackVideoId)}
                          mediaMode={mediaMode}
                          onChangeMediaMode={handleChangeMediaMode}
                          videoSlot={
                            validTrackVideoId && mediaMode === 'video' ? (
                              <NowPlayingVideoEmbed
                                ref={videoHandleRef}
                                videoId={validTrackVideoId}
                                sessionId={videoSessionId}
                                startSeconds={videoStartSec}
                                autoPlay={videoAutoPlay}
                                isVisible={playerState === 'expanded'}
                                onTimeUpdate={handleVideoTimeUpdate}
                                onStateChange={handleVideoStateChange}
                                onError={handleVideoError}
                              />
                            ) : null
                          }
                          onCollapse={() => goToState('collapsed')}
                          onOpenOptions={() => setIsOptionsOpen(true)}
                          onPrevTrack={safePrevTrack}
                          onNextTrack={safeNextTrack}
                          onSeekBy={handleSeekBy}
                          onTogglePlay={togglePlay}
                        />

                        {videoNotice && (
                          <div className="w-full max-w-xl mx-auto px-3 sm:px-4 shrink-0">
                            <div
                              role="status"
                              aria-live="polite"
                              data-testid="hero-video-fallback-notice"
                              className="px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-between gap-2"
                            >
                              <p className="text-[11.5px] font-semibold text-[var(--text-primary)] truncate min-w-0">
                                {videoNotice}
                              </p>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {videoRetryAvailable && validTrackVideoId && (
                                  <button
                                    type="button"
                                    data-testid="hero-video-retry-btn"
                                    onClick={() => handleChangeMediaMode('video')}
                                    className="min-h-[26px] px-2.5 rounded-lg bg-[var(--accent)] text-white text-[11px] font-bold cursor-pointer active:scale-95 whitespace-nowrap"
                                  >
                                    Retry
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={dismissVideoNotice}
                                  aria-label="Dismiss video notice"
                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="w-full max-w-xl mx-auto px-3 sm:px-4 flex flex-col gap-2.5 shrink-0">
                          {/* Control Card */}
                          <div className="w-full rounded-[24px] bg-[var(--bg-surface)]/95 border border-[var(--border-hairline)] px-4 py-4 flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                data-testid="hero-like-btn"
                                onClick={() => safeToggleFavorite(displayTrack.id)}
                                aria-label={isFavorite ? 'Unlike song' : 'Like song'}
                                style={isFavorite ? { color: accentColor } : undefined}
                                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-transform cursor-pointer shrink-0"
                              >
                                <Heart className={`w-5 h-5 ${isFavorite ? 'fill-current' : ''}`} />
                              </button>

                              <div className="min-w-0 flex-1 text-center">
                                <h1
                                  data-testid="hero-track-title"
                                  className="font-display text-[21px] sm:text-[23px] font-extrabold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)] truncate"
                                >
                                  {displayTitle}
                                </h1>
                                <p className="text-[13px] font-medium text-[var(--text-secondary)] truncate mt-0.5">
                                  {displaySubtitle}
                                </p>
                              </div>

                              <button
                                type="button"
                                data-testid="hero-queue-btn"
                                onClick={() => {
                                  setQueueInitialTab('up-next');
                                  setSheetMode('queue');
                                }}
                                aria-label="Open Up Next queue"
                                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-transform cursor-pointer shrink-0"
                              >
                                <ListMusic className="w-5 h-5" />
                              </button>
                            </div>

                            <IsolatedSeekSlider
                              trackId={displayTrack.id}
                              fallbackDuration={displayTrack.durationSeconds}
                              accentColor={accentColor}
                              onSeek={safeSeek}
                            />

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <button
                                type="button"
                                data-testid="hero-shuffle-btn"
                                onClick={safeToggleShuffle}
                                aria-label="Toggle shuffle"
                                style={isShuffle ? { color: accentColor } : undefined}
                                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-transform cursor-pointer shrink-0"
                              >
                                <Shuffle className="w-[18px] h-[18px]" />
                              </button>

                              <button
                                type="button"
                                data-testid="hero-prev-btn"
                                onClick={safePrevTrack}
                                aria-label="Previous track"
                                className="w-12 h-12 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] active:scale-92 transition-transform cursor-pointer shrink-0"
                              >
                                <SkipBack className="w-5 h-5 fill-current" />
                              </button>

                              <button
                                type="button"
                                data-testid="hero-play-btn"
                                onClick={togglePlay}
                                aria-label={effectiveIsPlaying ? 'Pause playback' : 'Resume playback'}
                                style={{ backgroundColor: accentColor, color: accentOnSolid }}
                                className="h-12 min-w-[74px] px-6 rounded-full flex items-center justify-center active:scale-94 transition-transform cursor-pointer shrink-0"
                              >
                                <PlayPauseOrSpinner
                                  trackId={displayTrack?.id || ''}
                                  isPlaying={effectiveIsPlaying}
                                  isVideoMode={mediaMode === 'video'}
                                  className="w-5 h-5"
                                />
                              </button>

                              <button
                                type="button"
                                data-testid="hero-next-btn"
                                onClick={safeNextTrack}
                                aria-label="Next track"
                                className="w-12 h-12 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] active:scale-92 transition-transform cursor-pointer shrink-0"
                              >
                                <SkipForward className="w-5 h-5 fill-current" />
                              </button>

                              <button
                                type="button"
                                data-testid="hero-repeat-btn"
                                onClick={safeCycleRepeat}
                                aria-label={`Repeat mode: ${repeatMode}`}
                                style={repeatMode !== 'off' ? { color: accentColor } : undefined}
                                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-transform cursor-pointer shrink-0"
                              >
                                {repeatMode === 'one' ? (
                                  <Repeat1 className="w-[18px] h-[18px]" />
                                ) : (
                                  <Repeat className="w-[18px] h-[18px]" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Lyrics Button — Opens Full-Screen Lyrics View on click */}
                          <button
                            type="button"
                            data-testid="hero-lyrics-bar-btn"
                            onClick={() => setIsFullLyricsOpen(true)}
                            className="w-full h-14 px-5 rounded-[18px] bg-[var(--bg-surface)]/95 border border-[var(--border-hairline)] flex items-center justify-between text-left hover:border-[var(--accent)]/40 active:scale-[0.99] transition-colors cursor-pointer shrink-0"
                          >
                            <span className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                              Lyrics
                            </span>
                            <span className="w-8 h-8 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)]">
                              <Maximize2 className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Below the Fold: Controls & Up Next (NO inline full lyrics card!) */}
                      <div
                        style={{ paddingBottom: 'max(28px, env(safe-area-inset-bottom, 0px))' }}
                        className="w-full max-w-lg mx-auto px-3.5 pt-1 flex flex-col gap-3"
                      >
                        {/* Quick Playback Controls Strip */}
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={handleCycleSleep}
                            className={`h-12 rounded-2xl bg-[var(--bg-surface)] border flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer active:scale-95 ${
                              isSleepFadingOut
                                ? 'border-[var(--accent)] animate-pulse'
                                : sleepTimerMode !== 'off'
                                  ? 'border-[var(--accent)]/45'
                                  : 'border-[var(--border-hairline)]'
                            }`}
                          >
                            <Moon
                              className="w-3.5 h-3.5 shrink-0"
                              style={{ color: sleepTimerMode !== 'off' ? accentColor : 'var(--text-secondary)' }}
                            />
                            <span className="font-mono tabular-nums">
                              {getSleepLabel(sleepTimerMode, sleepTimeRemainingSec)}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={handleCycleSpeed}
                            className="h-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer active:scale-95"
                          >
                            <Gauge
                              className="w-3.5 h-3.5"
                              style={{ color: playbackRate !== 1 ? accentColor : 'var(--text-secondary)' }}
                            />
                            <span className="font-mono tabular-nums">
                              {playbackRate === 1.25 ? '1.25×' : `${playbackRate.toFixed(1)}×`}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={handleCycleEq}
                            className="h-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer active:scale-95"
                          >
                            <SlidersHorizontal
                              className="w-3.5 h-3.5"
                              style={{ color: eqPreset !== 'Flat' ? accentColor : 'var(--text-secondary)' }}
                            />
                            <span>{getEqShortLabel(eqPreset)}</span>
                          </button>
                        </div>

                        {/* Inline Up Next Queue Section */}
                        <section className="w-full rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                              Up Next
                            </h2>
                            <button
                              type="button"
                              onClick={() => setSheetMode('all')}
                              className="h-7 px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              All Songs
                            </button>
                          </div>

                          {upcomingInline.length === 0 ? (
                            <p className="text-xs text-[var(--text-secondary)] py-2">
                              End of queue — tap All Songs to keep listening.
                            </p>
                          ) : (
                            <div className="divide-y divide-[var(--border-hairline)]">
                              {upcomingInline.map(({ track: qt, queueIndex }) => {
                                const p = parseTrackEntities(qt);
                                const qTitle = p.cleanTitle || qt.title;
                                const qArtist = p.displayArtistLine || qt.artist;
                                return (
                                  <button
                                    key={`inline-q-${qt.id}-${queueIndex}`}
                                    type="button"
                                    onClick={() => safeSelectQueueIndexImmediate(queueIndex)}
                                    className="w-full py-2 flex items-center gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer rounded-lg px-1"
                                  >
                                    <SafeCoverImage
                                      trackId={qt.id}
                                      trackKey={getCanonicalTrackKey(qt)}
                                      videoId={qt.youtubeId}
                                      src={qt.thumbnailUrl}
                                      title={qTitle}
                                      artist={p.primaryArtist}
                                      durationSeconds={qt.durationSeconds}
                                      alt={qTitle}
                                      variant="tile"
                                      loading="lazy"
                                      className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-[var(--border-hairline)]"
                                      imgClassName="w-full h-full object-cover"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                                        {qTitle}
                                      </p>
                                      <p className="text-[11.5px] text-[var(--text-secondary)] truncate">
                                        {qArtist}
                                      </p>
                                    </div>
                                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] shrink-0">
                                      {formatTrackDuration(qt.durationSeconds)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </section>

                        {/* Switch Audio Version Button */}
                        <button
                          type="button"
                          onClick={() => safeOpenVersionPicker(displayTrack)}
                          className="w-full h-12 px-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-between text-left cursor-pointer active:scale-[0.99]"
                        >
                          <span className="flex items-center gap-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
                            <AudioLines className="w-4 h-4" style={{ color: accentColor }} />
                            <span>Wrong version? Switch · {sourceQualityLabel}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                        </button>
                      </div>
                    </div>
                  </motion.aside>
                )}
              </AnimatePresence>

              {/* FULL-SCREEN SYNCED LYRICS VIEW (Triggered only when user clicks Lyrics) */}
              <AnimatePresence>
                {isFullLyricsOpen && playerState === 'expanded' && (
                  <FullScreenLyricsOverlay
                    track={displayTrack}
                    isPlaying={effectiveIsPlaying}
                    isDark={isDark}
                    accentGlowRgb={accentGlowRgb}
                    accentColor={accentColor}
                    accentOnSolid={accentOnSolid}
                    onClose={() => setIsFullLyricsOpen(false)}
                    onTogglePlay={togglePlay}
                    onPrevTrack={safePrevTrack}
                    onNextTrack={safeNextTrack}
                    onSeek={safeSeek}
                  />
                )}
              </AnimatePresence>

              {/* Compact Options Sheet triggered by (...) button */}
              <AnimatePresence>
                {isOptionsOpen && playerState === 'expanded' && (
                  <div className="fixed inset-0 z-[88] flex items-end justify-center pointer-events-auto">
                    <motion.div
                      key="hero-options-backdrop"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      onClick={() => setIsOptionsOpen(false)}
                      className="fixed inset-0 bg-black/52"
                    />
                    <motion.div
                      key="hero-options-sheet"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Player options"
                      initial={{ y: '100%' }}
                      animate={{ y: 0 }}
                      exit={{ y: '100%' }}
                      transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                      style={{ paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
                      className="relative z-10 w-full max-w-lg rounded-t-[24px] bg-[var(--bg-surface)] border-t border-x border-[var(--border-hairline)] px-4 pt-3 space-y-3"
                    >
                      <div className="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
                        <span className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                          Playback Options
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsOptionsOpen(false)}
                          aria-label="Close options"
                          className="w-8 h-8 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={handleCycleSleep}
                          className="h-14 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Moon
                            className="w-4 h-4"
                            style={{ color: sleepTimerMode !== 'off' ? accentColor : 'var(--text-secondary)' }}
                          />
                          <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                            {getSleepLabel(sleepTimerMode, sleepTimeRemainingSec)}
                            {isSleepFadingOut ? ' · fading' : ''}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleCycleSpeed}
                          className="h-14 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Gauge
                            className="w-4 h-4"
                            style={{ color: playbackRate !== 1 ? accentColor : 'var(--text-secondary)' }}
                          />
                          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)]">
                            {playbackRate === 1.25 ? '1.25×' : `${playbackRate.toFixed(1)}×`}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={handleCycleEq}
                          className="h-14 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <SlidersHorizontal
                            className="w-4 h-4"
                            style={{ color: eqPreset !== 'Flat' ? accentColor : 'var(--text-secondary)' }}
                          />
                          <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                            {getEqShortLabel(eqPreset)}
                          </span>
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsOptionsOpen(false);
                            safeOpenVersionPicker(displayTrack);
                          }}
                          className="w-full h-12 px-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                            <AudioLines className="w-4 h-4" style={{ color: accentColor }} />
                            <span>Switch Version · {sourceQualityLabel}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setIsOptionsOpen(false);
                            setSheetMode('all');
                          }}
                          className="w-full h-12 px-4 rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-hairline)] flex items-center justify-between text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                            <ListMusic className="w-4 h-4" style={{ color: accentColor }} />
                            <span>All Songs ({allTracks.length || safeQueue.length})</span>
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--text-secondary)]" />
                        </button>
                      </div>
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>

              {/* Isolated Queue / All Songs Sheet */}
              <IsolatedQueueSheet
                mode={sheetMode}
                initialQueueTab={queueInitialTab}
                onClose={() => setSheetMode(null)}
                onSwitchMode={(next) => setSheetMode(next)}
                activeQueue={safeQueue}
                allTracks={allTracks}
                currentIndex={safeIndex}
                currentTrack={displayTrack}
                isPlaying={effectiveIsPlaying}
                accentColor={accentColor}
                onSelectQueueIndex={safeSelectQueueIndexImmediate}
                onSelectLibraryTrack={safeSelectLibraryTrack}
                onSeek={safeSeek}
                onReorderQueue={onReorderQueue}
                onRemoveQueueIndex={onRemoveQueueIndex}
                onPlayNextTracks={onPlayNextTracks}
                onAddTracksToQueue={onAddTracksToQueue}
                onSaveQueueAsAlbum={onSaveQueueAsAlbum}
                onAddToAlbum={onAddToAlbum}
              />
            </>,
            document.body
          )}
      </>
    );
  }
);

HeroThreeStatePlayer.displayName = 'HeroThreeStatePlayer';
