import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Gauge,
  Headphones,
  ListEnd,
  ListPlus,
  Loader2,
  Moon,
  Plus,
  Radio,
  Share2,
  Sliders,
  Sparkles,
  User,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import {
  EQ_PRESET_OPTIONS,
  EqualizerPreset,
} from '../utils/audioEqualizer';
import { getInstantArtwork } from '../utils/instantArtworkResolver';

export type { EqualizerPreset };
export type SleepTimerMode = 'off' | number | 'end-of-song';

export interface UserPlaylistSummary {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
}

interface PlayerOptionsSheetProps {
  isOpen: boolean;
  isDark: boolean;
  track: Track;
  isFavorite: boolean;
  isOfflineCached: boolean;
  customPlaylists: UserPlaylistSummary[];
  sleepTimerMode: SleepTimerMode;
  sleepTimeRemainingSec: number | null;
  playbackRate: number;
  audioQuality: '96kbps' | '192kbps' | '320kbps';
  eqPreset: EqualizerPreset;
  onClose: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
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
  onOpenEqualizer?: () => void;
  backgroundPlayEnabled?: boolean;
  onToggleBackgroundPlay?: () => void;
  dynamicAccentSolid?: string;
  dynamicAccentOnSolid?: string;
  dynamicAccentText?: string;
  moreLikeTracks?: Track[];
  onPlaySimilarTrack?: (track: Track, queue: Track[]) => void;
}

type SheetSubView = 'main' | 'playlists' | 'share' | 'credits';

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const PlayerOptionsSheet: React.FC<PlayerOptionsSheetProps> = ({
  isOpen,
  isDark,
  track,
  isFavorite,
  isOfflineCached,
  customPlaylists,
  sleepTimerMode,
  sleepTimeRemainingSec,
  playbackRate,
  audioQuality,
  eqPreset,
  onClose,
  onToggleFavorite,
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
  onOpenEqualizer,
  backgroundPlayEnabled = true,
  onToggleBackgroundPlay,
  dynamicAccentSolid,
  dynamicAccentOnSolid,
  dynamicAccentText,
  moreLikeTracks = [],
  onPlaySimilarTrack,
}) => {
  const [subView, setSubView] = useState<SheetSubView>('main');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [customSleepMinutes, setCustomSleepMinutes] = useState('');
  const [downloadPhase, setDownloadPhase] = useState<
    'idle' | 'downloading' | 'done'
  >(isOfflineCached ? 'done' : 'idle');
  const [sleepExpanded, setSleepExpanded] = useState(
    sleepTimerMode !== 'off'
  );
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const dragStartYRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setDownloadPhase(isOfflineCached ? 'done' : 'idle');
  }, [isOfflineCached, track.id]);

  useEffect(() => {
    if (!isOpen) {
      setSubView('main');
      setDragOffsetY(0);
      setIsDraggingSheet(false);
      setShareCopied(false);
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (downloadTimerRef.current) {
        window.clearTimeout(downloadTimerRef.current);
      }
    };
  }, []);

  // Dismiss cleanly on Escape key or browser Back
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (subView !== 'main') {
          setSubView('main');
        } else {
          onClose();
        }
      }
    };

    const handlePopState = () => {
      if (isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, subView, onClose]);

  const handleTriggerDownload = () => {
    if (downloadPhase === 'downloading') return;
    if (downloadPhase === 'done' && isOfflineCached) {
      Promise.resolve(onDownloadOffline()).catch(() => {});
      return;
    }
    setDownloadPhase('downloading');
    if (downloadTimerRef.current) {
      window.clearTimeout(downloadTimerRef.current);
    }
    downloadTimerRef.current = window.setTimeout(() => {
      Promise.resolve(onDownloadOffline())
        .then(() => {
          setDownloadPhase('done');
        })
        .catch(() => {
          setDownloadPhase(isOfflineCached ? 'done' : 'idle');
        });
    }, 550);
  };

  const handleDragStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    dragStartYRef.current = e.touches[0].clientY;
    setIsDraggingSheet(true);
  };

  const handleDragMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null || e.touches.length !== 1) return;
    const dy = e.touches[0].clientY - dragStartYRef.current;
    if (dy > 0) {
      setDragOffsetY(dy);
    }
  };

  const handleDragEnd = () => {
    if (dragStartYRef.current === null) return;
    const finalDy = dragOffsetY;
    dragStartYRef.current = null;
    setIsDraggingSheet(false);
    if (finalDy > 90) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  // Theme tokens bound to White (Light) & Obsidian Pulse (Dark)
  const t = useMemo(
    () =>
      isDark
        ? {
            sheetBg:
              'bg-[#141417] text-white border-t sm:border border-white/[0.08]',
            cardBg:
              'bg-[#1C1C21]/70 border border-white/[0.06]',
            subtleBg:
              'bg-[#1C1C21] border border-white/[0.06]',
            rowHover:
              'hover:bg-white/[0.05] active:bg-white/[0.08]',
            divider: 'divide-y divide-white/[0.06]',
            primaryText: 'text-white',
            secondaryText: 'text-[#A1A1AA]',
            handle: 'bg-white/20',
            pillInactive:
              'bg-[#1C1C21] text-[#A1A1AA] border border-white/[0.06] hover:text-white hover:border-white/15',
            pillActive:
              'bg-[#FF3B5C] text-white border border-transparent shadow-[0_8px_20px_-6px_rgba(255,59,92,0.45)]',
            accentText: 'text-[#FF3B5C]',
            accentBgSoft:
              'bg-[#FF3B5C]/14 text-[#FF3B5C] border-[#FF3B5C]/30',
            inputCls:
              'bg-[#09090B] border border-white/[0.08] text-white placeholder:text-[#71717A] focus:border-[#FF3B5C]',
          }
        : {
            sheetBg:
              'bg-white text-[#09090B] border-t sm:border border-black/[0.08]',
            cardBg:
              'bg-[#F7F7F8] border border-black/[0.06]',
            subtleBg:
              'bg-[#EFEFF1] border border-black/[0.06]',
            rowHover:
              'hover:bg-black/[0.04] active:bg-black/[0.07]',
            divider: 'divide-y divide-black/[0.06]',
            primaryText: 'text-[#09090B]',
            secondaryText: 'text-[#52525B]',
            handle: 'bg-black/15',
            pillInactive:
              'bg-[#EFEFF1] text-[#52525B] border border-black/[0.06] hover:text-[#09090B] hover:border-black/15',
            pillActive:
              'bg-[#FF3B5C] text-white border border-transparent shadow-[0_8px_20px_-6px_rgba(255,59,92,0.38)]',
            accentText: 'text-[#E11D48]',
            accentBgSoft:
              'bg-[#FF3B5C]/10 text-[#E11D48] border-[#FF3B5C]/25',
            inputCls:
              'bg-[#F7F7F8] border border-black/[0.10] text-[#09090B] placeholder:text-[#71717A] focus:border-[#FF3B5C]',
          },
    [isDark]
  );

  const accentHex = dynamicAccentText || dynamicAccentSolid || '#FF3B5C';
  const activeSolidStyle: React.CSSProperties | undefined = dynamicAccentSolid
    ? {
        backgroundColor: dynamicAccentSolid,
        borderColor: dynamicAccentSolid,
        color: dynamicAccentOnSolid || '#FFFFFF',
      }
    : undefined;
  const qualityIsLossless = audioQuality === '320kbps';

  const sleepBadgeLabel = useMemo(() => {
    if (sleepTimerMode === 'off') return null;
    if (sleepTimerMode === 'end-of-song') return 'End of Song';
    if (sleepTimeRemainingSec !== null) {
      return formatCountdown(sleepTimeRemainingSec);
    }
    return `${sleepTimerMode}m`;
  }, [sleepTimerMode, sleepTimeRemainingSec]);

  if (!isOpen) return null;

  return (
    <>
      {/* =================================================================== */}
      {/* FLOATING ISLAND CAPSULE TRACK OPTIONS BOTTOM SHEET                  */}
      {/* =================================================================== */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Track options for ${track.title}`}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          {/* Backdrop Dim */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-xs transition-opacity duration-200"
          />

          {/* Bottom Sheet Container (Floating Island Capsule geometry) */}
          <div
            style={{
              transform: `translate3d(0, ${dragOffsetY}px, 0)`,
              boxShadow: 'var(--capsule-shadow)',
              paddingBottom:
                'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))',
            }}
            className={`relative z-10 w-full max-w-lg rounded-t-[30px] sm:rounded-[28px] max-h-[88dvh] flex flex-col overflow-hidden ${
              isDraggingSheet
                ? ''
                : 'transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] animate-fade-in-up'
            } ${t.sheetBg}`}
          >
            {/* Swipe-Down Drag Handle Pill */}
            <div
              onTouchStart={handleDragStart}
              onTouchMove={handleDragMove}
              onTouchEnd={handleDragEnd}
              onTouchCancel={handleDragEnd}
              className="w-full pt-3 pb-2 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none shrink-0"
            >
              <span className={`w-10 h-1.5 rounded-full ${t.handle}`} />
            </div>

            {/* Track Summary Header (48px Cover + Title + Artist + Favorite) */}
            <div className="px-4 sm:px-5 pb-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={track.title}
                  artist={track.artist}
                  className="w-12 h-12 rounded-2xl shrink-0 border border-[var(--border-hairline)]"
                  imgClassName="w-full h-full object-cover object-center"
                />
                <div className="min-w-0 flex-1">
                  <h3
                    className={`font-display text-sm sm:text-[15px] font-bold truncate leading-snug ${t.primaryText}`}
                  >
                    {track.title}
                  </h3>
                  <p
                    className={`text-xs truncate leading-snug mt-0.5 ${t.secondaryText}`}
                  >
                    {track.artist}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleFavorite}
                aria-label={
                  isFavorite ? 'Remove from favorites' : 'Save to favorites'
                }
                aria-pressed={isFavorite}
                className="w-11 h-11 rounded-full border border-[var(--border-hairline)] flex items-center justify-center shrink-0 cursor-pointer kafal-press transition-colors"
                style={{
                  color: isFavorite ? 'var(--accent-secondary)' : accentHex,
                  backgroundColor: isFavorite
                    ? 'color-mix(in srgb, var(--accent-secondary) 14%, var(--bg-card))'
                    : 'var(--bg-card)',
                  borderColor: isFavorite
                    ? 'color-mix(in srgb, var(--accent-secondary) 38%, transparent)'
                    : 'var(--border-hairline)',
                }}
              >
                <PulsingHeartIcon
                  key={track.id}
                  isLiked={isFavorite}
                  className={`w-5 h-5 ${isFavorite ? '' : t.secondaryText}`}
                />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 pt-3.5 pb-4 space-y-3.5">
              {/* SUB-VIEW: ADD TO PLAYLIST CHECKLIST + CREATOR */}
              {subView === 'playlists' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold py-2 px-3.5 rounded-full cursor-pointer kafal-press ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`font-display text-xs sm:text-sm font-bold ${t.primaryText}`}>
                      Add to Playlist
                    </span>
                    <span className="w-16" aria-hidden="true" />
                  </div>

                  {/* + New Playlist Creator */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const trimmed = newPlaylistName.trim();
                      if (!trimmed) return;
                      onCreatePlaylist(trimmed);
                      setNewPlaylistName('');
                    }}
                    className={`rounded-[22px] p-2.5 flex items-center gap-2 ${t.cardBg}`}
                  >
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="New playlist name..."
                      className={`flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-medium focus:outline-none transition-colors ${t.inputCls}`}
                    />
                    <button
                      type="submit"
                      disabled={!newPlaylistName.trim()}
                      className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press disabled:opacity-45 transition-all ${t.pillActive}`}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Create</span>
                    </button>
                  </form>

                  {/* Existing Playlists Checklist */}
                  <div className={`rounded-[22px] overflow-hidden ${t.cardBg} ${t.divider}`}>
                    {customPlaylists.length === 0 ? (
                      <div className="p-6 text-center space-y-1">
                        <p className={`text-xs font-semibold ${t.primaryText}`}>
                          No custom playlists yet
                        </p>
                        <p className={`text-[11.5px] ${t.secondaryText}`}>
                          Create your first playlist above to save &ldquo;{track.title}&rdquo;.
                        </p>
                      </div>
                    ) : (
                      customPlaylists.map((pl) => {
                        const checked = pl.trackIds.includes(track.id);
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => onToggleTrackInPlaylist(pl.id)}
                            className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                          >
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-[13px] font-bold truncate ${t.primaryText}`}
                              >
                                {pl.name}
                              </p>
                              <p className={`text-[11.5px] kafal-tabular ${t.secondaryText}`}>
                                {pl.trackIds.length} songs
                              </p>
                            </div>
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? t.pillActive
                                  : 'border border-[var(--border-ink)] bg-[var(--bg-elevated)]/60'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" />}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* SUB-VIEW: SHARE TRACK PREVIEW */}
              {subView === 'share' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold py-2 px-3.5 rounded-full cursor-pointer kafal-press ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`font-display text-xs sm:text-sm font-bold ${t.primaryText}`}>
                      Share Track
                    </span>
                    <span className="w-16" aria-hidden="true" />
                  </div>

                  <div className={`rounded-[22px] p-4 space-y-3.5 ${t.cardBg}`}>
                    <div className="flex items-center gap-3">
                      <TrackArtwork
                        trackId={track.id}
                        videoId={track.youtubeId}
                        thumbnailUrl={track.thumbnailUrl}
                        region={track.region}
                        alt={track.title}
                        artist={track.artist}
                        className="w-14 h-14 rounded-2xl shrink-0 border border-[var(--border-hairline)]"
                        imgClassName="w-full h-full object-cover object-center"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[11px] font-bold tracking-tight ${t.accentText}`}
                        >
                          Kafal FM Share Card
                        </p>
                        <p className={`font-display text-sm font-bold truncate mt-0.5 ${t.primaryText}`}>
                          {track.title}
                        </p>
                        <p className={`text-xs truncate ${t.secondaryText}`}>
                          {track.artist}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        Promise.resolve(onShareTrack())
                          .then((copied) => {
                            if (copied) setShareCopied(true);
                          })
                          .catch(() => {});
                      }}
                      style={activeSolidStyle}
                      className={`w-full min-h-[44px] py-2.5 px-4 rounded-full text-xs font-bold flex items-center justify-center gap-2 cursor-pointer kafal-press transition-all ${t.pillActive}`}
                    >
                      {shareCopied ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>Copy Share Link &amp; Details</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-VIEW: SONG CREDITS & BPM */}
              {subView === 'credits' && (
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold py-2 px-3.5 rounded-full cursor-pointer kafal-press ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`font-display text-xs sm:text-sm font-bold ${t.primaryText}`}>
                      Song Credits &amp; BPM
                    </span>
                    <span className="w-16" aria-hidden="true" />
                  </div>

                  <div className={`rounded-[22px] p-4 space-y-3.5 ${t.cardBg}`}>
                    <div className="grid grid-cols-3 gap-2">
                      <div className={`p-3 rounded-2xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Tempo</p>
                        <p className={`text-xs font-bold kafal-tabular mt-0.5 ${t.primaryText}`}>
                          {track.musicology?.bpm || 108} BPM
                        </p>
                      </div>
                      <div className={`p-3 rounded-2xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Time Sig</p>
                        <p className={`text-xs font-bold truncate mt-0.5 ${t.primaryText}`}>
                          {track.musicology?.taal || '4/4'}
                        </p>
                      </div>
                      <div className={`p-3 rounded-2xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Year</p>
                        <p className={`text-xs font-bold kafal-tabular mt-0.5 ${t.primaryText}`}>
                          {track.releaseYear || '2025'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className={`p-3 rounded-2xl ${t.subtleBg}`}>
                        <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Lead Artist</p>
                        <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                          {track.credits?.leadSingers || track.artist}
                        </p>
                      </div>
                      <div className={`p-3 rounded-2xl ${t.subtleBg}`}>
                        <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Style / Genre</p>
                        <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                          {track.folkForm || track.region}
                        </p>
                      </div>
                      {track.credits?.lyricist && (
                        <div className={`p-3 rounded-2xl ${t.subtleBg}`}>
                          <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Lyricist</p>
                          <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                            {track.credits.lyricist}
                          </p>
                        </div>
                      )}
                      {(track.credits?.composer || track.credits?.label) && (
                        <div className={`p-3 rounded-2xl ${t.subtleBg}`}>
                          <p className={`text-[10.5px] font-medium ${t.secondaryText}`}>Composer / Label</p>
                          <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                            {[track.credits?.composer, track.credits?.label]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>

                    {track.instruments && track.instruments.length > 0 && (
                      <div className="space-y-1.5 pt-0.5">
                        <p className={`text-[11px] font-bold ${t.secondaryText}`}>
                          Instrumentation
                        </p>
                        <p className={`text-xs leading-relaxed ${t.primaryText}`}>
                          {track.instruments.join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MAIN VIEW: ALL OPTIONS */}
              {subView === 'main' && (
                <>
                  {/* SECTION 1: Queue & Library Actions */}
                  <div className={`rounded-[22px] overflow-hidden ${t.cardBg} ${t.divider}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayNext();
                        onClose();
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ListPlus className={`w-[18px] h-[18px] shrink-0 ${t.accentText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Play Next
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onAddToQueue();
                        onClose();
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ListEnd className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Add to Queue
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubView('playlists')}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Plus className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Add to Playlist
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    <button
                      type="button"
                      onClick={handleTriggerDownload}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      {downloadPhase === 'downloading' ? (
                        <Loader2
                          className={`w-[18px] h-[18px] shrink-0 animate-spin ${t.accentText}`}
                        />
                      ) : downloadPhase === 'done' ? (
                        <Check className={`w-[18px] h-[18px] shrink-0 ${t.accentText}`} />
                      ) : (
                        <Download
                          className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`}
                        />
                      )}
                      <span
                        className={`text-[13px] font-semibold flex-1 ${
                          downloadPhase === 'done' ? t.accentText : t.primaryText
                        }`}
                      >
                        {downloadPhase === 'downloading'
                          ? 'Downloading...'
                          : downloadPhase === 'done'
                            ? 'Downloaded ✓'
                            : 'Download Offline'}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full border shrink-0 ${
                          downloadPhase === 'done'
                            ? t.accentBgSoft
                            : t.pillInactive
                        }`}
                      >
                        {downloadPhase === 'downloading'
                          ? 'Saving'
                          : downloadPhase === 'done'
                            ? 'Saved'
                            : 'Download'}
                      </span>
                    </button>
                  </div>

                  {/* SECTION 2: Discovery & Artist */}
                  <div className={`rounded-[22px] overflow-hidden ${t.cardBg} ${t.divider}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onStartTrackRadio();
                        onClose();
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Radio className="w-[18px] h-[18px] shrink-0 text-[var(--accent-secondary)]" />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        More like {track.title} · Song Radio
                      </span>
                    </button>

                    {moreLikeTracks.length > 0 && onPlaySimilarTrack && (
                      <div className="px-4 py-3 space-y-2">
                        <p className={`text-[11px] font-bold uppercase tracking-wider ${t.secondaryText}`}>
                          More like {track.title}
                        </p>
                        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
                          {moreLikeTracks.slice(0, 6).map((sim) => (
                            <button
                              key={`sheet-sim-${sim.id}`}
                              type="button"
                              onClick={() => {
                                onPlaySimilarTrack(sim, [track, ...moreLikeTracks]);
                                onClose();
                              }}
                              className="w-[92px] shrink-0 text-left cursor-pointer group"
                            >
                              <div className="aspect-square w-full rounded-xl overflow-hidden bg-black/15">
                                <img
                                  src={getInstantArtwork(sim)}
                                  alt={sim.title}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                />
                              </div>
                              <p className={`text-[11px] font-semibold truncate mt-1 ${t.primaryText}`}>
                                {sim.title}
                              </p>
                              <p className={`text-[10px] truncate ${t.secondaryText}`}>
                                {sim.artist}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToArtist();
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <User className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Go to Artist
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToAlbum();
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Disc3 className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Go to Album
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>
                  </div>

                  {/* SECTION 3: Audio & Playback Settings (Inline Selectors) */}
                  <div className={`rounded-[22px] overflow-hidden ${t.cardBg} ${t.divider}`}>
                    {/* Background Play Toggle */}
                    {onToggleBackgroundPlay && (
                      <button
                        type="button"
                        onClick={onToggleBackgroundPlay}
                        aria-pressed={backgroundPlayEnabled}
                        className={`w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Headphones
                            className={`w-[18px] h-[18px] shrink-0 ${
                              backgroundPlayEnabled ? t.accentText : t.secondaryText
                            }`}
                          />
                          <div className="min-w-0">
                            <p className={`text-[13px] font-semibold ${t.primaryText}`}>
                              Background Play
                            </p>
                            <p className={`text-[11.5px] truncate ${t.secondaryText}`}>
                              Keep playing when minimized or screen locked
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
                            backgroundPlayEnabled ? t.pillActive : t.pillInactive
                          }`}
                        >
                          {backgroundPlayEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {/* 9. Sleep Timer (Expandable inline pills + live countdown badge) */}
                    <div className="px-4 py-2.5 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setSleepExpanded((prev) => !prev)}
                        aria-expanded={sleepExpanded}
                        className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <Moon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              sleepBadgeLabel
                                ? 'text-[var(--accent-secondary)]'
                                : t.secondaryText
                            }`}
                          />
                          <span className={`text-[13px] font-semibold ${t.primaryText}`}>
                            Sleep Timer
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {sleepBadgeLabel && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold kafal-tabular border bg-[var(--accent-secondary)]/12 text-[var(--accent-secondary)] border-[var(--accent-secondary)]/30">
                              {sleepBadgeLabel}
                            </span>
                          )}
                          <ChevronRight
                            className={`w-4 h-4 transition-transform ${
                              sleepExpanded ? 'rotate-90' : ''
                            } ${t.secondaryText}`}
                          />
                        </div>
                      </button>

                      {sleepExpanded && (
                        <div className="space-y-2.5 pb-1.5">
                          <div className="grid grid-cols-3 gap-2">
                            {(
                              [
                                { id: 'off', label: 'Off' },
                                { id: 15, label: '15m' },
                                { id: 30, label: '30m' },
                                { id: 45, label: '45m' },
                                { id: 60, label: '60m' },
                                { id: 'end-of-song', label: 'End of Track' },
                              ] as const
                            ).map((opt) => {
                              const active = sleepTimerMode === opt.id;
                              return (
                                <button
                                  key={String(opt.id)}
                                  type="button"
                                  onClick={() => onSelectSleepTimer(opt.id)}
                                  className={`min-h-[44px] px-2.5 py-2 rounded-full text-[11.5px] font-bold cursor-pointer kafal-press transition-all truncate ${
                                    active ? t.pillActive : t.pillInactive
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const mins = Math.round(Number(customSleepMinutes));
                              if (!Number.isFinite(mins) || mins < 1 || mins > 240) {
                                return;
                              }
                              onSelectSleepTimer(mins);
                              setCustomSleepMinutes('');
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="number"
                              min={1}
                              max={240}
                              inputMode="numeric"
                              value={customSleepMinutes}
                              onChange={(e) => setCustomSleepMinutes(e.target.value)}
                              placeholder="Custom min (1-240)"
                              aria-label="Custom sleep timer minutes"
                              className={`flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-xs font-medium kafal-tabular focus:outline-none transition-colors ${t.inputCls}`}
                            />
                            <button
                              type="submit"
                              disabled={!customSleepMinutes.trim()}
                              className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs font-bold cursor-pointer kafal-press disabled:opacity-45 shrink-0 ${t.pillActive}`}
                            >
                              Set
                            </button>
                          </form>
                        </div>
                      )}
                    </div>

                    {/* 10. Playback Speed */}
                    <div className="px-4 py-3.5 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <Gauge className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                        <span className={`text-[13px] font-semibold ${t.primaryText}`}>
                          Playback Speed
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {[0.8, 1.0, 1.25, 1.5].map((rate) => {
                          const active = Math.abs(playbackRate - rate) < 0.02;
                          return (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => onSelectPlaybackRate(rate)}
                              className={`min-h-[44px] py-2 rounded-full text-xs font-bold kafal-tabular cursor-pointer kafal-press transition-all ${
                                active ? t.pillActive : t.pillInactive
                              }`}
                            >
                              {rate === 1 ? '1.0x' : `${rate}x`}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 11. Audio Quality */}
                    <div className="px-4 py-3.5 space-y-2.5">
                      <div className="flex items-center gap-3">
                        <Sparkles className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                        <span className={`text-[13px] font-semibold ${t.primaryText}`}>
                          Audio Quality
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectAudioQuality('192kbps')}
                          className={`min-h-[44px] py-2 px-3 rounded-full text-xs font-bold cursor-pointer kafal-press transition-all ${
                            !qualityIsLossless ? t.pillActive : t.pillInactive
                          }`}
                        >
                          Standard
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectAudioQuality('320kbps')}
                          className={`min-h-[44px] py-2 px-3 rounded-full text-xs font-bold cursor-pointer kafal-press transition-all ${
                            qualityIsLossless ? t.pillActive : t.pillInactive
                          }`}
                        >
                          High Lossless
                        </button>
                      </div>
                    </div>

                    {/* 12. Equalizer Preset & 5-Band EQ Modal */}
                    <div className="px-4 py-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <Sliders className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                          <span className={`text-[13px] font-semibold truncate ${t.primaryText}`}>
                            Equalizer &amp; Audio FX
                          </span>
                        </div>
                        {onOpenEqualizer && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenEqualizer();
                            }}
                            className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-bold border cursor-pointer kafal-press whitespace-nowrap shrink-0 ${t.accentBgSoft}`}
                          >
                            5-Band EQ
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {EQ_PRESET_OPTIONS.map((preset) => {
                          const active = eqPreset === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => onSelectEqPreset(preset)}
                              className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer kafal-press transition-all whitespace-nowrap ${
                                active ? t.pillActive : t.pillInactive
                              }`}
                            >
                              {preset}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* 13. Share Track */}
                    <button
                      type="button"
                      onClick={() => {
                        Promise.resolve(onShareTrack())
                          .then((copied) => {
                            if (copied) setShareCopied(true);
                          })
                          .catch(() => {});
                        setSubView('share');
                      }}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Share2 className={`w-[18px] h-[18px] shrink-0 ${t.secondaryText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Share Track
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    {/* 14. Song Credits & BPM */}
                    <button
                      type="button"
                      onClick={() => setSubView('credits')}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Activity className={`w-[18px] h-[18px] shrink-0 ${t.accentText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Song Credits &amp; BPM
                      </span>
                      <span className={`text-[11.5px] font-bold kafal-tabular ${t.secondaryText}`}>
                        {track.musicology?.bpm || 108} BPM
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    {/* 15. Open Original Source */}
                    <a
                      href={
                        track.sourceUrl && /^https?:\/\//i.test(track.sourceUrl.trim())
                          ? track.sourceUrl.trim()
                          : track.youtubeId
                            ? `https://www.youtube.com/watch?v=${encodeURIComponent(track.youtubeId)}`
                            : `https://www.youtube.com/results?search_query=${encodeURIComponent(
                                `${track.title} ${track.artist}`
                              )}`
                      }
                      target="_blank"
                      rel="noopener"
                      referrerPolicy="strict-origin-when-cross-origin"
                      onClick={onClose}
                      className={`w-full min-h-[48px] px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ExternalLink className={`w-[18px] h-[18px] shrink-0 ${t.accentText}`} />
                      <span className={`text-[13px] font-semibold flex-1 ${t.primaryText}`}>
                        Open Original Source
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </a>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
