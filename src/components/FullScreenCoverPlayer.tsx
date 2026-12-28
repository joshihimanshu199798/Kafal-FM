import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import {
  EqualizerPreset,
  PlayerOptionsSheet,
  SleepTimerMode,
  UserPlaylistSummary,
} from './PlayerOptionsSheet';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { usePlaybackProgress } from '../utils/playbackProgressStore';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';
import { AmbientBackdropGlow, ArtworkReactiveHalo } from './AmbientCoverGlow';
import { useAudioEngine } from '../playback/useAudioEngine';
import { getCanonicalTrackKey } from '../playback/trackKey';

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
  currentTime?: number;
  duration?: number;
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
  moreLikeTracks?: Track[];
  onPlaySimilarTrack?: (track: Track, queue: Track[]) => void;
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
  currentTime: propCurrentTime,
  duration: propDuration,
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
  moreLikeTracks = [],
  onPlaySimilarTrack,
}) => {
  const [coverLoaded, setCoverLoaded] = useState(false);
  const [coverIsWidescreen, setCoverIsWidescreen] = useState<boolean>(false);
  const [dragTime, setDragTime] = useState<number | null>(null);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const dynamicTheme = useDynamicTrackTheme(track, isDark);
  const playbackEngine = useAudioEngine();
  const activeTrackKey = getCanonicalTrackKey(track);
  const showEngineError = Boolean(
    playbackEngine.errorMessage &&
      (!playbackEngine.trackKey || playbackEngine.trackKey === activeTrackKey)
  );
  const parsedTrack = parseTrackEntities(track);
  const displayTitle = parsedTrack.cleanTitle || track.title;
  const displayArtist = parsedTrack.primaryArtist || track.artist;

  useEffect(() => {
    setCoverLoaded(false);
    setCoverIsWidescreen(false);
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

  const progress = usePlaybackProgress();
  const isSameTrackProgress =
    !progress.trackId || progress.trackId === track.id;
  const currentTime =
    typeof propCurrentTime === 'number'
      ? propCurrentTime
      : isSameTrackProgress
        ? progress.currentTime
        : 0;
  const duration =
    typeof propDuration === 'number'
      ? propDuration
      : isSameTrackProgress
        ? progress.duration
        : track.durationSeconds || 240;

  const fullTrackDuration =
    typeof track.durationSeconds === 'number' && track.durationSeconds >= 45
      ? track.durationSeconds
      : 0;
  const effectiveDuration = Math.max(
    duration > 0 && !(duration <= 35 && fullTrackDuration >= 45)
      ? duration
      : fullTrackDuration || 240,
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

  // White (Light) & Obsidian Pulse (Dark) Tokens
  const accentHex = isDark ? '#FF3B5C' : '#E11D48';

  const topPillStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: 'rgba(20, 20, 23, 0.72)',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        color: '#FFFFFF',
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.85)',
        borderColor: 'rgba(9, 9, 11, 0.08)',
        color: '#09090B',
      };

  const adaptiveScrimStyle: React.CSSProperties = isDark
    ? {
        background:
          'linear-gradient(180deg, rgba(9, 9, 11, 0.45) 0%, rgba(9, 9, 11, 0.25) 38%, rgba(9, 9, 11, 0.80) 68%, #09090B 90%, #09090B 100%)',
      }
    : {
        background:
          'linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.30) 38%, rgba(255, 255, 255, 0.86) 68%, #FFFFFF 90%, #FFFFFF 100%)',
      };

  const mainCardStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: 'rgba(20, 20, 23, 0.78)',
        borderColor: 'rgba(255, 255, 255, 0.06)',
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.6)',
      }
    : {
        backgroundColor: 'rgba(255, 255, 255, 0.88)',
        borderColor: 'rgba(9, 9, 11, 0.08)',
        boxShadow: '0 16px 40px rgba(9, 9, 11, 0.10)',
      };

  const secondaryCardStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#141417',
        borderColor: 'rgba(255, 255, 255, 0.06)',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
      }
    : {
        backgroundColor: '#F7F7F8',
        borderColor: 'rgba(9, 9, 11, 0.08)',
        boxShadow: '0 8px 22px rgba(9, 9, 11, 0.06)',
      };

  const heroArtFrameStyle: React.CSSProperties = isDark
    ? {
        backgroundColor: '#141417',
        borderColor: 'rgba(255, 255, 255, 0.08)',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
      }
    : {
        backgroundColor: '#FFFFFF',
        borderColor: 'rgba(9, 9, 11, 0.08)',
        boxShadow: '0 24px 54px rgba(9, 9, 11, 0.18)',
      };

  const primaryTextColor = isDark ? '#FFFFFF' : '#09090B';
  const secondaryTextColor = isDark ? '#A1A1AA' : '#52525B';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Now playing: ${track.title} by ${track.artist}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        backgroundColor: isDark ? '#09090B' : '#FFFFFF',
      }}
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-hidden animate-fade-in-up"
    >
      {/* Full-Bleed Diffused Atmospheric Backdrop + Primary-Palette Ambient Glow */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        <SafeCoverImage
          trackId={track.id}
          videoId={track.youtubeId}
          src={track.thumbnailUrl}
          title={displayTitle}
          artist={displayArtist}
          alt=""
          variant="backdrop"
          loading="eager"
          enableRecovery={false}
          className={`w-full h-full blur-3xl scale-125 ${
            isDark ? 'opacity-35' : 'opacity-38'
          }`}
          imgClassName="w-full h-full object-cover object-center"
        />

        {/* Animated Track-Palette Ambient Glow Orbs */}
        <AmbientBackdropGlow
          dynamicTheme={dynamicTheme}
          isDark={isDark}
          isPlaying={isPlaying}
          isVisible={true}
          bpm={track.musicology?.bpm}
        />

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

      {/* Prominent Centered Hero Album Art Stage */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-md mx-auto px-5 py-4 flex items-center justify-center">
        <div
          className={`relative flex items-center justify-center ${
            coverIsWidescreen
              ? 'w-full aspect-video max-h-full'
              : 'aspect-square w-full max-w-[min(82vw,320px)] max-h-full'
          }`}
        >
          <ArtworkReactiveHalo
            dynamicTheme={dynamicTheme}
            isDark={isDark}
            isPlaying={isPlaying}
            isVisible={true}
            shape="rounded"
            bpm={track.musicology?.bpm}
          />
          <div
            style={{
              ...heroArtFrameStyle,
              boxShadow: isDark
                ? `0 22px 54px rgba(0, 0, 0, 0.62), 0 0 40px -6px ${dynamicTheme.artworkGlow}`
                : `0 20px 48px rgba(15, 23, 42, 0.16), 0 0 34px -6px ${dynamicTheme.artworkGlow}`,
            }}
            className={`relative w-full h-full overflow-hidden rounded-3xl border transition-transform duration-300 ease-out ${
              isPlaying ? 'scale-100' : 'scale-[0.97]'
            }`}
          >
          <motion.div
            key={track.id}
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
            className="w-full h-full will-change-transform"
          >
            <SafeCoverImage
              trackId={track.id}
              videoId={track.youtubeId}
              src={track.thumbnailUrl}
              title={displayTitle}
              artist={displayArtist}
              alt={`${track.title} album artwork`}
              variant="hero"
              loading="eager"
              onImageLoaded={(info) => {
                setCoverLoaded(true);
                setCoverIsWidescreen(info.isWidescreen);
              }}
              className="w-full h-full rounded-3xl"
              imgClassName="w-full h-full object-cover object-center"
            />
          </motion.div>
          </div>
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

          {showEngineError && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#FF3B5C]/12 text-[#FF3B5C] text-xs font-semibold">
              <span className="truncate">{playbackEngine.errorMessage}</span>
              <button
                type="button"
                onClick={() => void playbackEngine.retryCurrent()}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#FF3B5C] text-white text-[11px] font-bold cursor-pointer active:scale-95"
              >
                Retry
              </button>
            </div>
          )}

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
                boxShadow: '0 10px 28px rgba(255, 59, 92, 0.48)',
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
            <SafeCoverImage
              trackId={
                sourceContext.artworkVideoId === track.youtubeId
                  ? track.id
                  : undefined
              }
              videoId={sourceContext.artworkVideoId || track.youtubeId}
              src={sourceContext.artworkUrl || track.thumbnailUrl}
              title={sourceContext.title}
              artist={track.artist}
              alt={sourceContext.title}
              variant="tile"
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

        {/* More like {song} — Spotify-style similar songs carousel right inside Media Player */}
        {moreLikeTracks.length > 0 && onPlaySimilarTrack && (
          <section aria-label={`More like ${track.title}`} className="w-full pt-2 space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <p
                style={{ color: primaryTextColor }}
                className="text-xs font-bold tracking-tight truncate"
              >
                More like {track.title}
              </p>
              <button
                type="button"
                onClick={onStartTrackRadio}
                style={{ color: secondaryTextColor }}
                className="text-[11px] font-semibold hover:underline whitespace-nowrap cursor-pointer"
              >
                Song radio
              </button>
            </div>
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x pb-1">
              {moreLikeTracks.slice(0, 8).map((sim) => (
                <button
                  key={`player-sim-${sim.id}`}
                  type="button"
                  onClick={() => onPlaySimilarTrack(sim, [track, ...moreLikeTracks])}
                  className="w-[84px] shrink-0 snap-start text-left cursor-pointer group"
                >
                  <div className="aspect-square w-full rounded-xl overflow-hidden bg-black/15">
                    <SafeCoverImage
                      trackId={sim.id}
                      videoId={sim.youtubeId}
                      src={sim.thumbnailUrl}
                      title={sim.title}
                      artist={sim.artist}
                      alt={sim.title}
                      loading="lazy"
                      variant="tile"
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <p
                    style={{ color: primaryTextColor }}
                    className="text-[11px] font-semibold truncate mt-1 leading-tight"
                  >
                    {sim.title}
                  </p>
                  <p
                    style={{ color: secondaryTextColor }}
                    className="text-[10px] truncate leading-tight"
                  >
                    {sim.artist}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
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
        moreLikeTracks={moreLikeTracks}
        onPlaySimilarTrack={onPlaySimilarTrack}
      />
    </div>
  );
};
