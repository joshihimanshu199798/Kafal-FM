import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Mountain,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import {
  EqualizerPreset,
  PlayerOptionsSheet,
  SleepTimerMode,
  UserPlaylistSummary,
} from './PlayerOptionsSheet';
import {
  cacheThumbnailUrlLocally,
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from '../utils/offlineCache';
import { resolvePlayableYouTubeVideo } from '../utils/smartSearch';
import {
  buildArtworkCandidateChain,
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  isYouTubeThumbnailUrl,
} from '../utils/artworkFallback';

export interface PlayerSourceContext {
  caption: string; // e.g. 'From playlist' | 'From album' | 'From collection'
  title: string;
  artworkVideoId?: string;
  artworkUrl?: string;
}

interface FullScreenCoverPlayerProps {
  isDark: boolean;
  track: Track;
  isPlaying: boolean;
  isShuffle: boolean;
  isLoop: boolean;
  isFavorite: boolean;
  isOfflineCached: boolean;
  currentTime: number;
  duration: number;
  sourceContext: PlayerSourceContext;
  customPlaylists: UserPlaylistSummary[];
  sleepTimerMode: SleepTimerMode;
  sleepTimeRemainingSec: number | null;
  playbackRate: number;
  audioQuality: '96kbps' | '192kbps' | '320kbps';
  eqPreset: EqualizerPreset;
  onMinimize: () => void;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onToggleShuffle: () => void;
  onToggleLoop: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onSeek: (newTimeSeconds: number) => void;
  onOpenSourceCollection: () => void;
  onPlayNext: () => void;
  onAddToQueue: () => void;
  onToggleTrackInPlaylist: (playlistId: string) => void;
  onCreatePlaylist: (name: string) => void;
  onDownloadOffline: () => Promise<void> | void;
  onStartTrackRadio: () => void;
  onGoToArtist: () => void;
  onGoToAlbum: () => void;
  onSelectSleepTimer: (mode: SleepTimerMode) => void;
  onSelectPlaybackRate: (rate: number) => void;
  onSelectAudioQuality: (quality: '192kbps' | '320kbps') => void;
  onSelectEqPreset: (preset: EqualizerPreset) => void;
  onShareTrack: () => Promise<boolean> | boolean;
}

function formatElapsedTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const totalSec = Math.floor(sec);
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatRemainingTime(elapsed: number, total: number): string {
  const remaining = Math.max(0, Math.ceil(total - elapsed));
  const mins = Math.floor(remaining / 60);
  const rem = remaining % 60;
  return `-${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

export const FullScreenCoverPlayer: React.FC<FullScreenCoverPlayerProps> = ({
  isDark,
  track,
  isPlaying,
  isShuffle,
  isLoop,
  isFavorite,
  isOfflineCached,
  currentTime,
  duration,
  sourceContext,
  customPlaylists,
  sleepTimerMode,
  sleepTimeRemainingSec,
  playbackRate,
  audioQuality,
  eqPreset,
  onMinimize,
  onPlayPause,
  onNext,
  onPrev,
  onToggleShuffle,
  onToggleLoop,
  onToggleFavorite,
  onSeek,
  onOpenSourceCollection,
  onPlayNext,
  onAddToQueue,
  onToggleTrackInPlaylist,
  onCreatePlaylist,
  onDownloadOffline,
  onStartTrackRadio,
  onGoToArtist,
  onGoToAlbum,
  onSelectSleepTimer,
  onSelectPlaybackRate,
  onSelectAudioQuality,
  onSelectEqPreset,
  onShareTrack,
}) => {
  const [cachedBlobUrl, setCachedBlobUrl] = useState<string | null>(() =>
    getCachedThumbnailBlobUrl(track.id)
  );
  const [blobFailed, setBlobFailed] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [recoveredVideoId, setRecoveredVideoId] = useState<string | null>(null);
  const [attemptedRecovery, setAttemptedRecovery] = useState(false);
  const [regionalFailed, setRegionalFailed] = useState(false);
  const [coverLoaded, setCoverLoaded] = useState(false);
  const [coverIsWidescreen, setCoverIsWidescreen] = useState<boolean>(true);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const regionalFallback = useMemo(
    () => getRegionalFallbackArtwork(track.region),
    [track.region]
  );

  useEffect(() => {
    setCachedBlobUrl(getCachedThumbnailBlobUrl(track.id));
    setBlobFailed(false);
    return subscribeThumbnailBlobUpdates(() => {
      const next = getCachedThumbnailBlobUrl(track.id);
      setCachedBlobUrl(next);
      if (next) setBlobFailed(false);
    });
  }, [track.id]);

  // Reset image fallback chain when track changes
  useEffect(() => {
    setCandidateIndex(0);
    setRecoveredVideoId(null);
    setAttemptedRecovery(false);
    setRegionalFailed(false);
    setCoverLoaded(false);
    setCoverIsWidescreen(true);
    setDragTime(null);
  }, [track.id, track.youtubeId, track.thumbnailUrl]);

  // Escape key minimizes back to mini player when options sheet is closed
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isOptionsOpen) {
        onMinimize();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onMinimize, isOptionsOpen]);

  const coverCandidates = useMemo(
    () =>
      buildArtworkCandidateChain({
        cachedBlobUrl,
        blobFailed,
        thumbnailUrl: track.thumbnailUrl,
        videoId: track.youtubeId,
        recoveredVideoId,
        preferHighRes: true,
      }),
    [cachedBlobUrl, blobFailed, track.thumbnailUrl, track.youtubeId, recoveredVideoId]
  );

  const activeCandidate =
    candidateIndex < coverCandidates.length
      ? coverCandidates[candidateIndex]
      : null;

  // Automatically recover playable YouTube thumbnail if all direct + proxy candidates fail
  useEffect(() => {
    if (
      activeCandidate ||
      attemptedRecovery ||
      !track.title ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }
    setAttemptedRecovery(true);
    const cleanId = extractCleanYouTubeId(track.youtubeId);
    resolvePlayableYouTubeVideo({
      videoId: cleanId,
      title: track.title,
      artist: track.artist,
      excludeIds: cleanId ? [cleanId] : [],
    })
      .then((res) => {
        const nextId = extractCleanYouTubeId(res.playableVideoId);
        if (nextId && nextId !== cleanId) {
          setRecoveredVideoId(nextId);
          setCandidateIndex(0);
          setCoverLoaded(false);
        }
      })
      .catch(() => {});
  }, [activeCandidate, attemptedRecovery, track.youtubeId, track.title, track.artist]);

  const useRegionalFallback = !activeCandidate && !regionalFailed;
  const activeCoverSrc = activeCandidate
    ? activeCandidate.src
    : useRegionalFallback
      ? regionalFallback.imageSrc
      : null;

  const effectiveDuration = Math.max(
    duration > 0 ? duration : track.durationSeconds || 240,
    1
  );
  const shownTime = Math.min(
    effectiveDuration,
    Math.max(0, dragTime !== null ? dragTime : currentTime)
  );
  const progressPct = Math.min(
    100,
    Math.max(0, (shownTime / effectiveDuration) * 100)
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isOptionsOpen || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-player-controls]')) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const dy = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (dy > 80) {
      onMinimize();
    }
  };

  // Dual-Theme Tokens: Alpine Snow (Light) vs Midnight Ridge (Dark)
  const accentHex = isDark ? '#D97B48' : '#C86D3B';

  const topPillStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: 'rgba(27, 35, 44, 0.72)',
        borderColor: 'rgba(255, 255, 255, 0.12)',
        color: '#F2F4F7',
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        borderColor: '#E6E2DC',
        color: '#1E242B',
      };

  const adaptiveScrimStyle: React.CSSProperties = isDark
    ? {
        background:
          'linear-gradient(180deg, rgba(15, 20, 25, 0.55) 0%, rgba(15, 20, 25, 0.28) 38%, rgba(15, 20, 25, 0.78) 68%, #0F1419 88%, #161D24 100%)',
      }
    : {
        background:
          'linear-gradient(180deg, rgba(250, 250, 250, 0.52) 0%, rgba(250, 250, 250, 0.24) 38%, rgba(250, 250, 250, 0.82) 68%, #FAFAFA 88%, #F3F1EE 100%)',
      };

  const mainCardStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#1B232C',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        boxShadow: '0 16px 44px rgba(0, 0, 0, 0.55)',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: '#E6E2DC',
        boxShadow: '0 12px 36px rgba(15, 23, 42, 0.09)',
      };

  const secondaryCardStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#1B232C',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: '#E6E2DC',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
      };

  const heroArtFrameStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#1B232C',
        borderColor: 'rgba(255, 255, 255, 0.12)',
        boxShadow: '0 22px 54px rgba(0, 0, 0, 0.62)',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: '#E6E2DC',
        boxShadow: '0 20px 48px rgba(15, 23, 42, 0.16)',
      };

  const primaryTextColor = isDark ? '#F2F4F7' : '#1A1D21';
  const secondaryTextColor = isDark ? '#9BA4B0' : '#646B73';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing: ${track.title} by ${track.artist}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        backgroundColor: isDark ? '#0F1419' : '#FAFAFA',
      }}
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden animate-fade-in-up"
    >
      {/* Full-Bleed Diffused Atmospheric Backdrop & Adaptive Theme Scrim */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        {activeCoverSrc ? (
          <img
            src={activeCoverSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover object-center blur-3xl scale-125 ${
              isDark ? 'opacity-45' : 'opacity-50'
            }`}
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: isDark
                ? 'linear-gradient(160deg, #1B232C 0%, #0F1419 60%, #161D24 100%)'
                : 'linear-gradient(160deg, #E6E2DC 0%, #FAFAFA 60%, #F3F1EE 100%)',
            }}
          />
        )}

        {/* Adaptive Vertical Gradient Scrim */}
        <div className="absolute inset-0" style={adaptiveScrimStyle} />
      </div>

      {/* Symmetrical Top Bar: Collapse (⌄) Left & Three-Dot (⋮) Right on Same Baseline */}
      <header
        className="relative z-10 w-full max-w-md mx-auto px-4 flex items-center justify-between shrink-0"
        style={{
          paddingTop: 'max(1rem, calc(env(safe-area-inset-top, 0px) + 0.75rem))',
        }}
      >
        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize player"
          style={topPillStyle}
          className="w-10 h-10 rounded-full backdrop-blur-md border shadow-sm flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setIsOptionsOpen(true)}
          aria-label="Track options"
          style={topPillStyle}
          className="w-10 h-10 rounded-full backdrop-blur-md border shadow-sm flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
      </header>

      {/* Prominent Centered Uncropped Hero Album Art Stage */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-md mx-auto px-5 py-4 flex items-center justify-center">
        <div
          style={heroArtFrameStyle}
          className={`relative overflow-hidden rounded-3xl border transition-transform duration-300 ease-out ${
            isPlaying ? 'scale-100' : 'scale-[0.97]'
          } ${
            coverIsWidescreen
              ? 'w-full aspect-video max-h-full'
              : 'aspect-square w-full max-w-[min(82vw,320px)] max-h-full'
          }`}
        >
          {activeCoverSrc && !coverLoaded && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 bg-gradient-to-br ${regionalFallback.gradientClass} opacity-40 animate-pulse`}
            />
          )}
          {activeCoverSrc ? (
            <motion.img
              key={track.id}
              src={activeCoverSrc}
              alt={`${track.title} album artwork`}
              referrerPolicy="no-referrer"
              initial={{ scale: 1, x: '0%', y: '0%' }}
              animate={
                isPlaying && coverLoaded && !prefersReducedMotion
                  ? {
                      scale: [1, 1.09, 1.045, 1.11, 1],
                      x: ['0%', '-1.6%', '1.3%', '-0.9%', '0%'],
                      y: ['0%', '-1.1%', '1.1%', '-1.4%', '0%'],
                    }
                  : {
                      scale: 1,
                      x: '0%',
                      y: '0%',
                    }
              }
              transition={
                isPlaying && coverLoaded && !prefersReducedMotion
                  ? {
                      duration: 28,
                      ease: 'easeInOut',
                      repeat: Infinity,
                      repeatType: 'mirror',
                    }
                  : {
                      duration: 0.9,
                      ease: [0.22, 1, 0.36, 1],
                    }
              }
              onError={() => {
                setCoverLoaded(false);
                if (activeCandidate) {
                  if (activeCandidate.kind === 'blob') {
                    setBlobFailed(true);
                  } else {
                    setCandidateIndex((i) => i + 1);
                  }
                } else if (useRegionalFallback) {
                  setRegionalFailed(true);
                }
              }}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (
                  activeCandidate &&
                  activeCandidate.kind !== 'blob' &&
                  isYouTubeThumbnailUrl(activeCandidate.src) &&
                  img.naturalWidth <= 120 &&
                  img.naturalHeight <= 90
                ) {
                  setCoverLoaded(false);
                  setCandidateIndex((i) => i + 1);
                  return;
                }
                setCoverLoaded(true);
                if (
                  activeCandidate &&
                  activeCandidate.kind !== 'blob' &&
                  activeCandidate.cacheSourceUrl
                ) {
                  void cacheThumbnailUrlLocally(
                    track.id,
                    activeCandidate.cacheSourceUrl
                  );
                }
                const isYt = isYouTubeThumbnailUrl(activeCoverSrc);
                const ratio =
                  img.naturalHeight > 0
                    ? img.naturalWidth / img.naturalHeight
                    : 1.77;
                setCoverIsWidescreen(isYt || ratio >= 1.22);
              }}
              className={`w-full h-full object-cover object-center transition-opacity duration-300 will-change-transform ${
                coverLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : (
            <div
              className={`w-full h-full bg-gradient-to-br ${regionalFallback.gradientClass} flex flex-col items-center justify-center gap-2 p-6 text-white`}
            >
              <Mountain className="w-16 h-16 opacity-85" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Control Stack */}
      <div
        data-player-controls="true"
        className="relative z-10 max-w-md mx-auto w-full px-4 flex flex-col gap-3 shrink-0"
        style={{
          paddingBottom:
            'max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))',
        }}
      >
        {/* Main Playback Card (24px / rounded-3xl corners) */}
        <div
          style={mainCardStyle}
          className="rounded-3xl border p-5 space-y-4 transition-colors duration-200"
        >
          {/* Top Header Row: Track Title & Artist + Heart Toggle */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2
                style={{ color: primaryTextColor }}
                className="text-lg font-bold truncate leading-snug"
              >
                {track.title}
              </h2>
              <p
                style={{ color: secondaryTextColor }}
                className="text-sm truncate leading-snug mt-0.5"
              >
                {track.artist}
              </p>
            </div>

            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={
                isFavorite ? 'Remove from favorites' : 'Save to favorites'
              }
              style={{
                color: isFavorite ? accentHex : secondaryTextColor,
              }}
              className="w-10 h-10 -mr-1.5 -mt-1 rounded-full flex items-center justify-center shrink-0 transition-colors active:scale-90 cursor-pointer"
            >
              <PulsingHeartIcon
                key={track.id}
                isLiked={isFavorite}
                className="w-5 h-5"
              />
            </button>
          </div>

          {/* Scrubber Row: Precision Track + Thumb + Tabular Timestamps */}
          <div className="space-y-1.5">
            <div className="relative h-6 flex items-center select-none">
              <div
                className="w-full h-1.5 rounded-full overflow-hidden pointer-events-none"
                style={{
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.14)'
                    : 'rgba(26, 29, 33, 0.12)',
                }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: accentHex,
                  }}
                />
              </div>

              <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white shadow-sm transition-transform ${
                  dragTime !== null ? 'scale-115' : ''
                }`}
                style={{
                  left: `${progressPct}%`,
                  border: `2px solid ${accentHex}`,
                }}
              />

              <input
                type="range"
                aria-label="Seek track position"
                min={0}
                max={effectiveDuration}
                step={0.5}
                value={shownTime}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setDragTime(next);
                  onSeek(next);
                }}
                onMouseUp={() => setDragTime(null)}
                onTouchEnd={() => setDragTime(null)}
                onBlur={() => setDragTime(null)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
            </div>

            <div
              style={{ color: secondaryTextColor }}
              className="flex items-center justify-between text-xs tabular-nums font-medium"
            >
              <span>{formatElapsedTime(shownTime)}</span>
              <span>{formatRemainingTime(shownTime, effectiveDuration)}</span>
            </div>
          </div>

          {/* Transport Controls Row: 5 Balanced Buttons */}
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={isShuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={isShuffle}
              style={{
                color: isShuffle ? accentHex : secondaryTextColor,
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-90 cursor-pointer"
            >
              <Shuffle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              style={{ color: primaryTextColor }}
              className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-slate-900/[0.05]'
              }`}
            >
              <SkipBack className="w-6 h-6 fill-current" />
            </button>

            <button
              type="button"
              onClick={onPlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              style={{
                backgroundColor: accentHex,
                boxShadow: isDark
                  ? '0 8px 26px rgba(217, 123, 72, 0.45)'
                  : '0 8px 22px rgba(200, 109, 59, 0.34)',
              }}
              className="w-14 h-14 rounded-full text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="w-6 h-6 fill-current" />
              ) : (
                <Play className="w-6 h-6 fill-current ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              style={{ color: primaryTextColor }}
              className={`w-11 h-11 rounded-full flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-slate-900/[0.05]'
              }`}
            >
              <SkipForward className="w-6 h-6 fill-current" />
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              aria-label={isLoop ? 'Disable repeat' : 'Enable repeat'}
              aria-pressed={isLoop}
              style={{
                color: isLoop ? accentHex : secondaryTextColor,
              }}
              className="w-10 h-10 rounded-full flex items-center justify-center transition-colors active:scale-90 cursor-pointer"
            >
              {isLoop ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Secondary Source / Album Card (24px / rounded-3xl corners) */}
        <button
          type="button"
          onClick={onOpenSourceCollection}
          style={secondaryCardStyle}
          className="rounded-3xl border px-4 py-3 flex items-center justify-between gap-3 w-full text-left active:scale-[0.99] transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <TrackArtwork
              trackId={
                sourceContext.artworkVideoId === track.youtubeId
                  ? track.id
                  : undefined
              }
              videoId={sourceContext.artworkVideoId || track.youtubeId}
              thumbnailUrl={sourceContext.artworkUrl || track.thumbnailUrl}
              region={track.region}
              alt={sourceContext.title}
              artist={track.artist}
              className={`w-10 h-10 rounded-full shrink-0 ${
                isDark
                  ? 'border border-white/[0.1]'
                  : 'border border-[#E6E2DC]'
              }`}
              imgClassName="w-full h-full object-cover object-center"
            />

            <div className="min-w-0 flex-1">
              <p
                style={{ color: secondaryTextColor }}
                className="text-[11px] truncate leading-tight"
              >
                {sourceContext.caption}
              </p>
              <p
                style={{ color: primaryTextColor }}
                className="text-sm font-semibold truncate leading-snug mt-0.5"
              >
                {sourceContext.title}
              </p>
            </div>
          </div>

          <ChevronRight
            style={{ color: secondaryTextColor }}
            className="w-4 h-4 shrink-0"
          />
        </button>
      </div>

      {/* Three-Dot (⋮) Interactive Bottom Sheet & Lyrics Overlay */}
      <PlayerOptionsSheet
        isOpen={isOptionsOpen}
        isDark={isDark}
        track={track}
        isFavorite={isFavorite}
        isOfflineCached={isOfflineCached}
        customPlaylists={customPlaylists}
        sleepTimerMode={sleepTimerMode}
        sleepTimeRemainingSec={sleepTimeRemainingSec}
        playbackRate={playbackRate}
        audioQuality={audioQuality}
        eqPreset={eqPreset}
        onClose={() => setIsOptionsOpen(false)}
        onToggleFavorite={onToggleFavorite}
        onPlayNext={onPlayNext}
        onAddToQueue={onAddToQueue}
        onToggleTrackInPlaylist={onToggleTrackInPlaylist}
        onCreatePlaylist={onCreatePlaylist}
        onDownloadOffline={onDownloadOffline}
        onStartTrackRadio={onStartTrackRadio}
        onGoToArtist={onGoToArtist}
        onGoToAlbum={onGoToAlbum}
        onSelectSleepTimer={onSelectSleepTimer}
        onSelectPlaybackRate={onSelectPlaybackRate}
        onSelectAudioQuality={onSelectAudioQuality}
        onSelectEqPreset={onSelectEqPreset}
        onShareTrack={onShareTrack}
      />
    </div>
  );
};
