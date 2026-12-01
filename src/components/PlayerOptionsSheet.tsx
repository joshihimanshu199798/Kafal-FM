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
  X,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';

export type SleepTimerMode = 'off' | 15 | 30 | 45 | 60 | 'end-of-song';
export type EqualizerPreset =
  | 'Balanced'
  | 'Vocal Clarity'
  | 'Warm Bass'
  | 'Acoustic';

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
  backgroundPlayEnabled?: boolean;
  onToggleBackgroundPlay?: () => void;
  dynamicAccentSolid?: string;
  dynamicAccentOnSolid?: string;
  dynamicAccentText?: string;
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
  backgroundPlayEnabled = true,
  onToggleBackgroundPlay,
  dynamicAccentSolid,
  dynamicAccentOnSolid,
  dynamicAccentText,
}) => {
  const [subView, setSubView] = useState<SheetSubView>('main');
  const [newPlaylistName, setNewPlaylistName] = useState('');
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

  // Theme tokens bound to Alpine Snow (Light) vs Midnight Ridge (Dark)
  const t = isDark
    ? {
        sheetBg: 'bg-[#151E26] text-[#F2F7FA] border-t border-white/[0.10]',
        cardBg: 'bg-[#1D2833] border border-white/[0.09]',
        subtleBg: 'bg-[#0D1318]/85 border border-white/[0.09]',
        rowHover: 'hover:bg-white/[0.06] active:bg-white/[0.09]',
        divider: 'divide-y divide-white/[0.08]',
        primaryText: 'text-[#F2F7FA]',
        secondaryText: 'text-[#A6BCCB]',
        handle: 'bg-[#A6BCCB]/35',
        pillInactive:
          'bg-[#0D1318]/80 text-[#A6BCCB] border border-white/[0.09] hover:text-[#F2F7FA]',
        pillActive:
          'bg-[#E07A47] text-[#0D1318] border border-[#E07A47] shadow-[0_4px_14px_rgba(224,122,71,0.35)]',
        accentText: 'text-[#38BDF8]',
        accentBgSoft: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35',
        inputCls:
          'bg-[#0D1318] border border-white/[0.14] text-[#F2F7FA] placeholder:text-[#849DAE]',
      }
    : {
        sheetBg: 'bg-[#F3F7FA] text-[#0D1B24] border-t border-[#0D1B24]/10',
        cardBg:
          'bg-white border border-[#0D1B24]/10 shadow-[0_2px_10px_rgba(13,27,36,0.05)]',
        subtleBg: 'bg-[#E7F0F5] border border-[#0D1B24]/08',
        rowHover: 'hover:bg-[#0D1B24]/[0.03] active:bg-[#0D1B24]/[0.06]',
        divider: 'divide-y divide-[#0D1B24]/08',
        primaryText: 'text-[#0D1B24]',
        secondaryText: 'text-[#415868]',
        handle: 'bg-[#0D1B24]/20',
        pillInactive:
          'bg-[#E7F0F5] text-[#415868] border border-[#0D1B24]/08 hover:text-[#0D1B24]',
        pillActive:
          'bg-[#C2592B] text-white border border-[#C2592B] shadow-[0_4px_14px_rgba(194,89,43,0.28)]',
        accentText: 'text-[#C86D3B]',
        accentBgSoft: 'bg-[#C86D3B]/12 text-[#C86D3B] border-[#C86D3B]/30',
        inputCls:
          'bg-[#FAFAFA] border border-[#E6E2DC] text-[#1A1D21] placeholder:text-[#646B73]/70',
      };

  const accentHex = dynamicAccentText || dynamicAccentSolid || (isDark ? '#D97B48' : '#C86D3B');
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
      {/* THREE-DOT (⋮) MATERIAL 3 MODAL BOTTOM SHEET                         */}
      {/* =================================================================== */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Track options for ${track.title}`}
          className="fixed inset-0 z-[60] flex items-end justify-center"
        >
          {/* Backdrop Dim */}
          <div
            onClick={onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity duration-200"
          />

          {/* Bottom Sheet Container (24px top radius) */}
          <div
            style={{
              transform: `translate3d(0, ${dragOffsetY}px, 0)`,
              paddingBottom:
                'max(1.25rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem))',
            }}
            className={`relative z-10 w-full max-w-lg rounded-t-3xl max-h-[86dvh] flex flex-col shadow-2xl overflow-hidden ${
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
            <div className="px-4 pb-3 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={track.title}
                  artist={track.artist}
                  className={`w-12 h-12 rounded-xl shrink-0 ${
                    isDark
                      ? 'border border-white/[0.1]'
                      : 'border border-[#E6E2DC]'
                  }`}
                  imgClassName="w-full h-full object-cover object-center"
                />
                <div className="min-w-0 flex-1">
                  <h3
                    className={`text-sm font-bold truncate leading-snug ${t.primaryText}`}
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
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                style={{
                  color: isFavorite ? accentHex : undefined,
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
            <div className="flex-1 overflow-y-auto px-4 pb-2 space-y-3">
              {/* SUB-VIEW: ADD TO PLAYLIST CHECKLIST + CREATOR */}
              {subView === 'playlists' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold py-1.5 px-2.5 rounded-full cursor-pointer ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`text-xs font-bold ${t.primaryText}`}>
                      Add to Playlist
                    </span>
                    <span className="w-14" />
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
                    className={`rounded-2xl p-2.5 flex items-center gap-2 ${t.cardBg}`}
                  >
                    <input
                      type="text"
                      value={newPlaylistName}
                      onChange={(e) => setNewPlaylistName(e.target.value)}
                      placeholder="New playlist name..."
                      className={`flex-1 min-w-0 px-3 py-2 rounded-xl text-xs font-medium focus:outline-none ${t.inputCls}`}
                    />
                    <button
                      type="submit"
                      disabled={!newPlaylistName.trim()}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-45 ${t.pillActive}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create</span>
                    </button>
                  </form>

                  {/* Existing Playlists Checklist */}
                  <div className={`rounded-2xl overflow-hidden ${t.cardBg} ${t.divider}`}>
                    {customPlaylists.length === 0 ? (
                      <div className="p-5 text-center space-y-1">
                        <p className={`text-xs font-semibold ${t.primaryText}`}>
                          No custom playlists yet
                        </p>
                        <p className={`text-[11px] ${t.secondaryText}`}>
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
                            className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                          >
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs font-bold truncate ${t.primaryText}`}
                              >
                                {pl.name}
                              </p>
                              <p className={`text-[11px] ${t.secondaryText}`}>
                                {pl.trackIds.length} songs
                              </p>
                            </div>
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                checked
                                  ? t.pillActive
                                  : `border ${
                                      isDark
                                        ? 'border-white/20'
                                        : 'border-[#E6E2DC]'
                                    }`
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
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold py-1.5 px-2.5 rounded-full cursor-pointer ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`text-xs font-bold ${t.primaryText}`}>
                      Share Track
                    </span>
                    <span className="w-14" />
                  </div>

                  <div className={`rounded-2xl p-4 space-y-3 ${t.cardBg}`}>
                    <div className="flex items-center gap-3">
                      <TrackArtwork
                        trackId={track.id}
                        videoId={track.youtubeId}
                        thumbnailUrl={track.thumbnailUrl}
                        region={track.region}
                        alt={track.title}
                        artist={track.artist}
                        className="w-14 h-14 rounded-2xl shrink-0"
                        imgClassName="w-full h-full object-cover object-center"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[10.5px] font-bold uppercase tracking-wider ${t.accentText}`}
                        >
                          Kafal FM Share Card
                        </p>
                        <p className={`text-sm font-bold truncate ${t.primaryText}`}>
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
                      className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.98] ${t.pillActive}`}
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
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setSubView('main')}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold py-1.5 px-2.5 rounded-full cursor-pointer ${t.cardBg} ${t.primaryText}`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back</span>
                    </button>
                    <span className={`text-xs font-bold ${t.primaryText}`}>
                      Song Credits &amp; BPM
                    </span>
                    <span className="w-14" />
                  </div>

                  <div className={`rounded-2xl p-4 space-y-3.5 ${t.cardBg}`}>
                    <div className="grid grid-cols-3 gap-2">
                      <div className={`p-2.5 rounded-xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10px] ${t.secondaryText}`}>Tempo</p>
                        <p className={`text-xs font-bold tabular-nums mt-0.5 ${t.primaryText}`}>
                          {track.musicology?.bpm || 108} BPM
                        </p>
                      </div>
                      <div className={`p-2.5 rounded-xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10px] ${t.secondaryText}`}>Time Sig</p>
                        <p className={`text-xs font-bold truncate mt-0.5 ${t.primaryText}`}>
                          {track.musicology?.taal || '4/4'}
                        </p>
                      </div>
                      <div className={`p-2.5 rounded-xl text-center ${t.subtleBg}`}>
                        <p className={`text-[10px] ${t.secondaryText}`}>Year</p>
                        <p className={`text-xs font-bold tabular-nums mt-0.5 ${t.primaryText}`}>
                          {track.releaseYear || '2025'}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className={`p-2.5 rounded-xl ${t.subtleBg}`}>
                        <p className={`text-[10px] ${t.secondaryText}`}>Lead Artist</p>
                        <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                          {track.credits?.leadSingers || track.artist}
                        </p>
                      </div>
                      <div className={`p-2.5 rounded-xl ${t.subtleBg}`}>
                        <p className={`text-[10px] ${t.secondaryText}`}>Style / Genre</p>
                        <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                          {track.folkForm || track.region}
                        </p>
                      </div>
                      {track.credits?.lyricist && (
                        <div className={`p-2.5 rounded-xl ${t.subtleBg}`}>
                          <p className={`text-[10px] ${t.secondaryText}`}>Lyricist</p>
                          <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                            {track.credits.lyricist}
                          </p>
                        </div>
                      )}
                      {(track.credits?.composer || track.credits?.label) && (
                        <div className={`p-2.5 rounded-xl ${t.subtleBg}`}>
                          <p className={`text-[10px] ${t.secondaryText}`}>Composer / Label</p>
                          <p className={`font-semibold truncate mt-0.5 ${t.primaryText}`}>
                            {[track.credits?.composer, track.credits?.label]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>

                    {track.instruments && track.instruments.length > 0 && (
                      <div className="space-y-1.5">
                        <p className={`text-[10.5px] font-bold uppercase tracking-wider ${t.secondaryText}`}>
                          Instrumentation
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {track.instruments.map((inst) => (
                            <span
                              key={inst}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${t.subtleBg} ${t.primaryText}`}
                            >
                              {inst}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* MAIN VIEW: ALL 13 OPTIONS */}
              {subView === 'main' && (
                <>
                  {/* SECTION 1: Queue & Library Actions */}
                  <div className={`rounded-2xl overflow-hidden ${t.cardBg} ${t.divider}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onPlayNext();
                        onClose();
                      }}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ListPlus className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Play Next
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onAddToQueue();
                        onClose();
                      }}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ListEnd className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Add to Queue
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubView('playlists')}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Plus className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Add to Playlist
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    <button
                      type="button"
                      onClick={handleTriggerDownload}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      {downloadPhase === 'downloading' ? (
                        <Loader2
                          className={`w-4 h-4 shrink-0 animate-spin ${t.accentText}`}
                        />
                      ) : downloadPhase === 'done' ? (
                        <Check className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                      ) : (
                        <Download
                          className={`w-4 h-4 shrink-0 ${t.secondaryText}`}
                        />
                      )}
                      <span
                        className={`text-xs font-semibold flex-1 ${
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
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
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
                  <div className={`rounded-2xl overflow-hidden ${t.cardBg} ${t.divider}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onStartTrackRadio();
                        onClose();
                      }}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Radio className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Start Track Radio
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoToArtist();
                      }}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <User className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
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
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Disc3 className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Go to Album
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>
                  </div>

                  {/* SECTION 3: Audio & Playback Settings (Inline Selectors) */}
                  <div className={`rounded-2xl overflow-hidden ${t.cardBg} ${t.divider}`}>
                    {/* Background Play Toggle */}
                    {onToggleBackgroundPlay && (
                      <button
                        type="button"
                        onClick={onToggleBackgroundPlay}
                        className={`w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Headphones
                            className={`w-4 h-4 shrink-0 ${
                              backgroundPlayEnabled ? t.accentText : t.secondaryText
                            }`}
                          />
                          <div className="min-w-0">
                            <p className={`text-xs font-semibold ${t.primaryText}`}>
                              Background Play
                            </p>
                            <p className={`text-[11px] truncate ${t.secondaryText}`}>
                              Keep playing when minimized or screen locked
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 border transition-colors ${
                            backgroundPlayEnabled ? t.pillActive : t.pillInactive
                          }`}
                        >
                          {backgroundPlayEnabled ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {/* 9. Sleep Timer (Expandable inline pills + live countdown badge) */}
                    <div className="px-4 py-3 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => setSleepExpanded((prev) => !prev)}
                        className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <Moon
                            className={`w-4 h-4 shrink-0 ${
                              sleepBadgeLabel ? t.accentText : t.secondaryText
                            }`}
                          />
                          <span className={`text-xs font-semibold ${t.primaryText}`}>
                            Sleep Timer
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {sleepBadgeLabel && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums border ${t.accentBgSoft}`}
                            >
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
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {(
                            [
                              { id: 'off', label: 'Off' },
                              { id: 15, label: '15m' },
                              { id: 30, label: '30m' },
                              { id: 45, label: '45m' },
                              { id: 60, label: '60m' },
                              { id: 'end-of-song', label: 'End of Song' },
                            ] as const
                          ).map((opt) => {
                            const active = sleepTimerMode === opt.id;
                            return (
                              <button
                                key={String(opt.id)}
                                type="button"
                                onClick={() => onSelectSleepTimer(opt.id)}
                                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                                  active ? t.pillActive : t.pillInactive
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 10. Playback Speed */}
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <Gauge className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                        <span className={`text-xs font-semibold ${t.primaryText}`}>
                          Playback Speed
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[0.8, 1.0, 1.25, 1.5].map((rate) => {
                          const active = Math.abs(playbackRate - rate) < 0.02;
                          return (
                            <button
                              key={rate}
                              type="button"
                              onClick={() => onSelectPlaybackRate(rate)}
                              className={`py-1.5 rounded-full text-[11px] font-bold tabular-nums cursor-pointer transition-all ${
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
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <Sparkles className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                        <span className={`text-xs font-semibold ${t.primaryText}`}>
                          Audio Quality
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectAudioQuality('192kbps')}
                          className={`py-1.5 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                            !qualityIsLossless ? t.pillActive : t.pillInactive
                          }`}
                        >
                          Standard
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectAudioQuality('320kbps')}
                          className={`py-1.5 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
                            qualityIsLossless ? t.pillActive : t.pillInactive
                          }`}
                        >
                          High Lossless
                        </button>
                      </div>
                    </div>

                    {/* 12. Equalizer Preset */}
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <Sliders className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                        <span className={`text-xs font-semibold ${t.primaryText}`}>
                          Equalizer Preset
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            'Balanced',
                            'Vocal Clarity',
                            'Warm Bass',
                            'Acoustic',
                          ] as const
                        ).map((preset) => {
                          const active = eqPreset === preset;
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => onSelectEqPreset(preset)}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer transition-all ${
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
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Share2 className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Share Track
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

                    {/* 14. Song Credits & BPM */}
                    <button
                      type="button"
                      onClick={() => setSubView('credits')}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <Activity className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        Song Credits &amp; BPM
                      </span>
                      <span className={`text-[11px] font-bold tabular-nums ${t.secondaryText}`}>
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
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <ExternalLink className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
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
