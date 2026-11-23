import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Disc3,
  Download,
  FileText,
  Gauge,
  Headphones,
  Heart,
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

export type SleepTimerMode = 'off' | 15 | 30 | 45 | 'end-of-song';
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
}

type SheetSubView = 'main' | 'playlists' | 'share';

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
}) => {
  const [subView, setSubView] = useState<SheetSubView>('main');
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [downloadPhase, setDownloadPhase] = useState<
    'idle' | 'downloading' | 'done'
  >(isOfflineCached ? 'done' : 'idle');
  const [sleepExpanded, setSleepExpanded] = useState(
    sleepTimerMode !== 'off'
  );
  const [lyricsOpen, setLyricsOpen] = useState(false);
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
    if (!isOpen && !lyricsOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (lyricsOpen) {
          setLyricsOpen(false);
        } else if (subView !== 'main') {
          setSubView('main');
        } else {
          onClose();
        }
      }
    };

    const handlePopState = () => {
      if (lyricsOpen) {
        setLyricsOpen(false);
      } else if (isOpen) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, lyricsOpen, subView, onClose]);

  const cleanedLyrics = useMemo(() => {
    const isBoilerplate = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (/ai enrich lyrics/i.test(trimmed)) return true;
      if (trimmed.toLowerCase() === track.title.trim().toLowerCase()) return true;
      if (
        track.artist &&
        trimmed.toLowerCase().startsWith(track.artist.trim().toLowerCase()) &&
        trimmed.length < track.artist.length + 28
      ) {
        return true;
      }
      if (
        track.culturalNote &&
        trimmed.toLowerCase() === track.culturalNote.trim().toLowerCase()
      ) {
        return true;
      }
      return false;
    };

    const romanized = (track.lyrics?.romanized || []).filter(
      (l) => !isBoilerplate(l)
    );
    const meaning = (track.lyrics?.meaning || []).filter(
      (l) => !isBoilerplate(l) && !/cultural folk classic/i.test(l)
    );
    const devanagari = (track.lyrics?.devanagari || []).filter(
      (l) => !isBoilerplate(l)
    );

    const maxLen = Math.max(romanized.length, devanagari.length);
    const stanzas: Array<{
      primary: string;
      secondary?: string;
      meaning?: string;
    }> = [];
    for (let i = 0; i < maxLen; i += 1) {
      const primary = romanized[i] || devanagari[i] || '';
      if (!primary) continue;
      stanzas.push({
        primary,
        secondary:
          romanized[i] &&
          devanagari[i] &&
          devanagari[i].trim() !== romanized[i].trim()
            ? devanagari[i]
            : undefined,
        meaning: meaning[i] || undefined,
      });
    }
    return stanzas;
  }, [track]);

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
        sheetBg: 'bg-[#161D24] text-[#F2F4F7] border-t border-white/[0.1]',
        cardBg: 'bg-[#1B232C] border border-white/[0.08]',
        subtleBg: 'bg-[#0F1419]/80 border border-white/[0.08]',
        rowHover: 'hover:bg-white/[0.05] active:bg-white/[0.08]',
        divider: 'divide-y divide-white/[0.07]',
        primaryText: 'text-[#F2F4F7]',
        secondaryText: 'text-[#9BA4B0]',
        handle: 'bg-white/25',
        pillInactive:
          'bg-[#0F1419]/75 text-[#9BA4B0] border border-white/[0.08] hover:text-[#F2F4F7]',
        pillActive:
          'bg-[#D97B48] text-white border border-[#D97B48] shadow-[0_4px_14px_rgba(217,123,72,0.35)]',
        accentText: 'text-[#D97B48]',
        accentBgSoft: 'bg-[#D97B48]/15 text-[#D97B48] border-[#D97B48]/35',
        inputCls:
          'bg-[#0F1419] border border-white/[0.12] text-[#F2F4F7] placeholder:text-[#9BA4B0]/60',
        lyricsBackdrop: 'bg-[#0F1419]/[0.96] text-[#F2F4F7]',
      }
    : {
        sheetBg: 'bg-[#F3F1EE] text-[#1A1D21] border-t border-[#E6E2DC]',
        cardBg:
          'bg-white border border-[#E6E2DC] shadow-[0_2px_10px_rgba(15,23,42,0.04)]',
        subtleBg: 'bg-[#FAFAFA] border border-[#E6E2DC]',
        rowHover: 'hover:bg-slate-900/[0.03] active:bg-slate-900/[0.06]',
        divider: 'divide-y divide-[#E6E2DC]/80',
        primaryText: 'text-[#1A1D21]',
        secondaryText: 'text-[#646B73]',
        handle: 'bg-[#1A1D21]/20',
        pillInactive:
          'bg-[#FAFAFA] text-[#646B73] border border-[#E6E2DC] hover:text-[#1A1D21]',
        pillActive:
          'bg-[#C86D3B] text-white border border-[#C86D3B] shadow-[0_4px_14px_rgba(200,109,59,0.28)]',
        accentText: 'text-[#C86D3B]',
        accentBgSoft: 'bg-[#C86D3B]/12 text-[#C86D3B] border-[#C86D3B]/30',
        inputCls:
          'bg-[#FAFAFA] border border-[#E6E2DC] text-[#1A1D21] placeholder:text-[#646B73]/70',
        lyricsBackdrop: 'bg-[#FAFAFA]/[0.97] text-[#1A1D21]',
      };

  const accentHex = isDark ? '#D97B48' : '#C86D3B';
  const qualityIsLossless = audioQuality === '320kbps';

  const sleepBadgeLabel = useMemo(() => {
    if (sleepTimerMode === 'off') return null;
    if (sleepTimerMode === 'end-of-song') return 'End of Song';
    if (sleepTimeRemainingSec !== null) {
      return formatCountdown(sleepTimeRemainingSec);
    }
    return `${sleepTimerMode}m`;
  }, [sleepTimerMode, sleepTimeRemainingSec]);

  if (!isOpen && !lyricsOpen) return null;

  return (
    <>
      {/* =================================================================== */}
      {/* THEMED SCROLLABLE LYRICS OVERLAY OVER PLAYER                        */}
      {/* =================================================================== */}
      {lyricsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Lyrics for ${track.title}`}
          className={`fixed inset-0 z-[70] flex flex-col backdrop-blur-2xl transition-colors duration-200 animate-fade-in-up ${t.lyricsBackdrop}`}
        >
          <header
            className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 ${
              isDark ? 'border-white/[0.08]' : 'border-[#E6E2DC]'
            }`}
            style={{
              paddingTop:
                'max(0.875rem, calc(env(safe-area-inset-top, 0px) + 0.5rem))',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <TrackArtwork
                trackId={track.id}
                videoId={track.youtubeId}
                thumbnailUrl={track.thumbnailUrl}
                region={track.region}
                alt={track.title}
                artist={track.artist}
                className="w-10 h-10 rounded-xl shrink-0"
                imgClassName="w-full h-full object-cover object-center"
              />
              <div className="min-w-0">
                <p
                  className={`text-[11px] font-bold uppercase tracking-wider ${t.accentText}`}
                >
                  Lyrics
                </p>
                <h3 className={`text-sm font-bold truncate ${t.primaryText}`}>
                  {track.title} ·{' '}
                  <span className={`font-medium ${t.secondaryText}`}>
                    {track.artist}
                  </span>
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLyricsOpen(false)}
              aria-label="Close lyrics"
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform ${t.cardBg} ${t.primaryText}`}
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          <div
            className="flex-1 overflow-y-auto px-5 py-6 max-w-xl w-full mx-auto space-y-5"
            style={{
              paddingBottom:
                'max(2rem, calc(env(safe-area-inset-bottom, 0px) + 1.5rem))',
            }}
          >
            {cleanedLyrics.length > 0 ? (
              cleanedLyrics.map((line, index) => (
                <div
                  key={index}
                  className={`p-4 rounded-2xl ${t.cardBg} space-y-1.5`}
                >
                  <p
                    className={`text-base sm:text-lg font-bold leading-relaxed ${t.primaryText}`}
                  >
                    {line.primary}
                  </p>
                  {line.secondary && (
                    <p
                      className={`text-sm font-medium leading-relaxed ${t.accentText}`}
                    >
                      {line.secondary}
                    </p>
                  )}
                  {line.meaning && (
                    <p className={`text-xs leading-relaxed pt-0.5 ${t.secondaryText}`}>
                      {line.meaning}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <div className={`p-6 rounded-3xl text-center space-y-3 ${t.cardBg}`}>
                <FileText className={`w-8 h-8 mx-auto ${t.accentText}`} />
                <div className="space-y-1">
                  <p className={`text-sm font-bold ${t.primaryText}`}>
                    Lyrics unavailable for this recording
                  </p>
                  {track.culturalNote && (
                    <p className={`text-xs leading-relaxed ${t.secondaryText}`}>
                      {track.culturalNote}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
                <Heart
                  className={`w-5 h-5 ${
                    isFavorite ? 'fill-current' : t.secondaryText
                  }`}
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

                  {/* SECTION 2: Discovery & Lyrics */}
                  <div className={`rounded-2xl overflow-hidden ${t.cardBg} ${t.divider}`}>
                    <button
                      type="button"
                      onClick={() => setLyricsOpen(true)}
                      className={`w-full px-4 py-3 flex items-center gap-3 text-left cursor-pointer transition-colors ${t.rowHover}`}
                    >
                      <FileText className={`w-4 h-4 shrink-0 ${t.accentText}`} />
                      <span className={`text-xs font-semibold flex-1 ${t.primaryText}`}>
                        View Lyrics
                      </span>
                      <ChevronRight className={`w-4 h-4 shrink-0 ${t.secondaryText}`} />
                    </button>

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
