import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ListMusic,
  Loader2,
  Music2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import { SafeCoverImage } from '../SafeCoverImage';
import { AnimatedEqualizerIcon } from '../AnimatedEqualizerIcon';
import { parseTrackEntities } from '../../utils/trackMetadataParser';
import { getCanonicalTrackKey } from '../../playback/trackKey';
import {
  TrackLyricsPayload,
  fetchTrackLyrics,
  findActiveSyncedLineIndex,
  getCachedTrackLyrics,
} from '../../services/lyricsService';

export type HeroSheetMode = 'queue' | 'all' | null;

interface QueueAllSongsSheetProps {
  mode: HeroSheetMode;
  initialQueueTab?: 'up-next' | 'lyrics';
  onClose: () => void;
  onSwitchMode: (mode: Exclude<HeroSheetMode, null>) => void;
  activeQueue: Track[];
  allTracks: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  currentTime: number;
  isPlaying: boolean;
  accentColor: string;
  onSelectQueueIndex: (index: number) => void;
  onSelectLibraryTrack: (track: Track, list: Track[]) => void;
  onSeek: (timeSeconds: number) => void;
}

function formatDuration(secs?: number): string {
  const safe =
    typeof secs === 'number' && Number.isFinite(secs) && secs > 0 ? secs : 0;
  if (safe <= 0) return '—';
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const CHUNK_STEP = 40;

/**
 * Separated Frosted Bottom Sheet for:
 * 1) Up Next Queue (strictly tracks AFTER currentIndex, NO search bar) + Synced Lyrics tab
 * 2) All Songs (full searchable library starting from Track 01)
 *
 * Performance: zero backdrop-filter blur on sliding sheet or list rows for locked 60fps Android WebView rendering.
 */
export const QueueAllSongsSheet: React.FC<QueueAllSongsSheetProps> = memo(
  ({
    mode,
    initialQueueTab = 'up-next',
    onClose,
    onSwitchMode,
    activeQueue,
    allTracks,
    currentIndex,
    currentTrack,
    currentTime,
    isPlaying,
    accentColor,
    onSelectQueueIndex,
    onSelectLibraryTrack,
    onSeek,
  }) => {
    const [queueTab, setQueueTab] = useState<'up-next' | 'lyrics'>(initialQueueTab);
    const [searchQuery, setSearchQuery] = useState('');
    const [visibleCount, setVisibleCount] = useState(CHUNK_STEP);
    const [lyricsPayload, setLyricsPayload] = useState<TrackLyricsPayload | null>(
      null
    );
    const [isLyricsLoading, setIsLyricsLoading] = useState(false);
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const activeLyricRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
      if (mode === 'queue') {
        setQueueTab(initialQueueTab);
      } else if (mode === 'all') {
        setVisibleCount(CHUNK_STEP);
        window.setTimeout(() => searchInputRef.current?.focus(), 180);
      }
    }, [initialQueueTab, mode]);

    // Load lyrics lazily when Synced Lyrics tab is open
    useEffect(() => {
      if (mode !== 'queue' || queueTab !== 'lyrics' || !currentTrack) return;
      const cached = getCachedTrackLyrics(currentTrack);
      if (cached) {
        setLyricsPayload(cached);
        if (
          cached.source === 'lrclib-synced' ||
          cached.source === 'lrclib-plain' ||
          cached.source === 'unavailable'
        ) {
          setIsLyricsLoading(false);
          return;
        }
      }
      let cancelled = false;
      setIsLyricsLoading(true);
      void fetchTrackLyrics(currentTrack, { forceRefresh: false })
        .then((payload) => {
          if (!cancelled) setLyricsPayload(payload);
        })
        .finally(() => {
          if (!cancelled) setIsLyricsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }, [currentTrack, mode, queueTab]);

    // Upcoming tracks ONLY — strictly starting AFTER currentIndex (no wrap duplicates, no search)
    const upcomingTracks = useMemo(() => {
      if (activeQueue.length === 0) return [];
      const safeIdx = Math.max(0, Math.min(currentIndex, activeQueue.length - 1));
      const out: Array<{ track: Track; queueIndex: number }> = [];
      for (let i = safeIdx + 1; i < activeQueue.length; i += 1) {
        out.push({ track: activeQueue[i], queueIndex: i });
      }
      return out;
    }, [activeQueue, currentIndex]);

    // All Songs full library starting at Track 01 (with real-time title/artist filter)
    const fullLibrary = useMemo(
      () => (allTracks.length > 0 ? allTracks : activeQueue),
      [activeQueue, allTracks]
    );

    const filteredAllSongs = useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return fullLibrary.map((track, idx) => ({ track, originalIndex: idx }));
      const matches: Array<{ track: Track; originalIndex: number }> = [];
      for (let i = 0; i < fullLibrary.length; i += 1) {
        const t = fullLibrary[i];
        const parsed = parseTrackEntities(t);
        const hay = `${t.title} ${parsed.cleanTitle} ${t.artist} ${parsed.displayArtistLine}`.toLowerCase();
        if (hay.includes(q)) {
          matches.push({ track: t, originalIndex: i });
        }
      }
      return matches;
    }, [fullLibrary, searchQuery]);

    const activeLyricIndex = useMemo(() => {
      if (!lyricsPayload || lyricsPayload.syncedLines.length === 0) return -1;
      return findActiveSyncedLineIndex(lyricsPayload.syncedLines, currentTime);
    }, [currentTime, lyricsPayload]);

    useEffect(() => {
      if (mode === 'queue' && queueTab === 'lyrics' && activeLyricRef.current) {
        activeLyricRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      }
    }, [activeLyricIndex, mode, queueTab]);

    const renderedAll = filteredAllSongs.slice(0, visibleCount);
    const renderedUpcoming = upcomingTracks.slice(0, visibleCount);

    return (
      <AnimatePresence>
        {mode && (
          <div className="fixed inset-0 z-[92] flex items-end justify-center pointer-events-auto">
            {/* Backdrop */}
            <motion.div
              key="hero-sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/52"
            />

            {/* Crisp Translucent Sheet Shell (zero backdrop-filter blur during slide animation) */}
            <motion.div
              key={`hero-sheet-${mode}`}
              role="dialog"
              aria-modal="true"
              aria-label={mode === 'queue' ? 'Up Next Queue and Lyrics' : 'All Songs Library'}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.82 }}
              style={{
                backgroundColor: 'var(--bg-canvas)',
                paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
                transform: 'translateZ(0)',
              }}
              className="relative z-10 w-full max-w-lg max-h-[82dvh] rounded-t-[16px] border-t border-x border-[var(--border-hairline)] flex flex-col overflow-hidden will-change-transform"
            >
              {/* Drag Handle */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-[var(--text-secondary)]/35" />
              </div>

              {/* Sheet Header */}
              <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] shrink-0">
                {mode === 'queue' ? (
                  <div className="flex items-center gap-1 p-0.5 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                    <button
                      type="button"
                      onClick={() => setQueueTab('up-next')}
                      style={
                        queueTab === 'up-next'
                          ? { backgroundColor: accentColor, color: '#080A09' }
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        queueTab === 'up-next'
                          ? ''
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Up Next ({upcomingTracks.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setQueueTab('lyrics')}
                      style={
                        queueTab === 'lyrics'
                          ? { backgroundColor: accentColor, color: '#080A09' }
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-[6px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                        queueTab === 'lyrics'
                          ? ''
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Synced Lyrics</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <Music2 className="w-4 h-4 shrink-0" style={{ color: accentColor }} />
                    <div className="min-w-0">
                      <h3 className="font-display text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)] truncate leading-tight">
                        All Songs
                      </h3>
                      <p className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                        {filteredAllSongs.length} / {fullLibrary.length}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {mode === 'queue' ? (
                    <button
                      type="button"
                      onClick={() => onSwitchMode('all')}
                      className="h-8 px-2.5 rounded-[6px] text-[11px] font-semibold bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] cursor-pointer whitespace-nowrap"
                    >
                      All Songs
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSwitchMode('queue')}
                      className="h-8 px-2.5 rounded-[6px] text-[11px] font-semibold bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] cursor-pointer whitespace-nowrap"
                    >
                      Up Next
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close sheet"
                    className="w-8 h-8 rounded-[6px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Search Bar — ONLY in All Songs mode (NEVER in Up Next Queue) */}
              {mode === 'all' && (
                <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] shrink-0">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-[8px] bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus-within:border-[var(--accent)]">
                    <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setVisibleCount(CHUNK_STEP);
                      }}
                      placeholder="Search title or artist..."
                      aria-label="Search all songs"
                      className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="p-0.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Scrollable Sheet Body — zero blur on list items for locked 60fps */}
              <div
                style={{ WebkitOverflowScrolling: 'touch' }}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-2.5 overscroll-contain touch-pan-y"
              >
                {mode === 'queue' && queueTab === 'up-next' && (
                  <>
                    {renderedUpcoming.length === 0 ? (
                      <div className="py-12 flex flex-col items-center justify-center text-center gap-2">
                        <ListMusic className="w-8 h-8 text-[var(--text-muted)]/60" />
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          You’re at the end of the queue
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Tap All Songs to jump anywhere in your library.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {renderedUpcoming.map(({ track, queueIndex }) => {
                          const parsed = parseTrackEntities(track);
                          const title = parsed.cleanTitle || track.title;
                          const artist = parsed.displayArtistLine || track.artist;
                          return (
                            <button
                              key={`up-next-${track.id}-${queueIndex}`}
                              type="button"
                              onClick={() => {
                                onSelectQueueIndex(queueIndex);
                                onClose();
                              }}
                              className="w-full min-h-[58px] px-2 py-2 flex items-center gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer [content-visibility:auto] [contain-intrinsic-size:0_60px]"
                            >
                              <span className="w-6 shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)] text-center">
                                {String(queueIndex + 1).padStart(2, '0')}
                              </span>
                              <SafeCoverImage
                                trackId={track.id}
                                trackKey={getCanonicalTrackKey(track)}
                                videoId={track.youtubeId}
                                src={track.thumbnailUrl}
                                title={title}
                                artist={parsed.primaryArtist}
                                durationSeconds={track.durationSeconds}
                                alt={title}
                                variant="tile"
                                loading="lazy"
                                className="w-11 h-11 rounded-[6px] overflow-hidden shrink-0 bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                                imgClassName="w-full h-full object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[13.5px] font-bold text-[var(--text-primary)] truncate leading-snug">
                                  {title}
                                </p>
                                <p className="text-[11.5px] text-[var(--text-secondary)] truncate leading-snug">
                                  {artist}
                                </p>
                              </div>
                              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] shrink-0">
                                {formatDuration(track.durationSeconds)}
                              </span>
                            </button>
                          );
                        })}

                        {upcomingTracks.length > visibleCount && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((c) => c + CHUNK_STEP)}
                            className="w-full py-2.5 mt-1 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-elevated)] cursor-pointer"
                          >
                            Load more ({upcomingTracks.length - visibleCount} remaining)
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {mode === 'queue' && queueTab === 'lyrics' && (
                  <div className="px-2 py-2 space-y-2">
                    {isLyricsLoading ? (
                      <div className="py-12 flex flex-col items-center gap-2 text-[var(--text-muted)]">
                        <Loader2 className="w-5 h-5 animate-spin" style={{ color: accentColor }} />
                        <span className="text-xs font-medium">Loading synced lyrics...</span>
                      </div>
                    ) : lyricsPayload && lyricsPayload.syncedLines.length > 0 ? (
                      lyricsPayload.syncedLines.map((line, i) => {
                        const isActive = i === activeLyricIndex;
                        return (
                          <button
                            key={`lyric-${i}-${line.timeSec}`}
                            ref={isActive ? activeLyricRef : undefined}
                            type="button"
                            onClick={() => onSeek(line.timeSec)}
                            style={isActive ? { color: accentColor } : undefined}
                            className={`w-full text-left px-3 py-1.5 rounded-xl transition-all duration-150 cursor-pointer ${
                              isActive
                                ? 'text-[17px] font-bold bg-[var(--bg-elevated)]'
                                : 'text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {line.text || '♪'}
                          </button>
                        );
                      })
                    ) : lyricsPayload && lyricsPayload.plainLines.length > 0 ? (
                      lyricsPayload.plainLines.map((line, i) => (
                        <p
                          key={`plain-${i}`}
                          className="px-3 py-1 text-[14px] text-[var(--text-secondary)] leading-relaxed"
                        >
                          {line}
                        </p>
                      ))
                    ) : (
                      <div className="py-12 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          No synced lyrics found for this track
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Enjoy the music — lyrics appear automatically when available.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {mode === 'all' && (
                  <>
                    {renderedAll.length === 0 ? (
                      <div className="py-12 text-center space-y-1">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          No matching songs
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Try a different title or artist name.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-hairline)]">
                        {renderedAll.map(({ track, originalIndex }) => {
                          const isCurrent = currentTrack?.id === track.id;
                          const parsed = parseTrackEntities(track);
                          const title = parsed.cleanTitle || track.title;
                          const artist = parsed.displayArtistLine || track.artist;

                          return (
                            <button
                              key={`all-song-${track.id}-${originalIndex}`}
                              type="button"
                              onClick={() => {
                                const queueIndex = activeQueue.findIndex(
                                  (q) => q.id === track.id
                                );
                                if (queueIndex >= 0 && allTracks.length === 0) {
                                  onSelectQueueIndex(queueIndex);
                                } else {
                                  onSelectLibraryTrack(track, fullLibrary);
                                }
                                onClose();
                              }}
                              style={
                                isCurrent
                                  ? { backgroundColor: 'var(--bg-active-card)' }
                                  : undefined
                              }
                              className="w-full min-h-[58px] px-2 py-2 flex items-center gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer [content-visibility:auto] [contain-intrinsic-size:0_60px]"
                            >
                              <div className="w-6 shrink-0 flex items-center justify-center">
                                {isCurrent ? (
                                  <AnimatedEqualizerIcon
                                    isPlaying={isPlaying}
                                    size="sm"
                                    barClassName="bg-[var(--accent)]"
                                  />
                                ) : (
                                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                                    {String(originalIndex + 1).padStart(2, '0')}
                                  </span>
                                )}
                              </div>
                              <SafeCoverImage
                                trackId={track.id}
                                trackKey={getCanonicalTrackKey(track)}
                                videoId={track.youtubeId}
                                src={track.thumbnailUrl}
                                title={title}
                                artist={parsed.primaryArtist}
                                durationSeconds={track.durationSeconds}
                                alt={title}
                                variant="tile"
                                loading="lazy"
                                className="w-11 h-11 rounded-[6px] overflow-hidden shrink-0 bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                                imgClassName="w-full h-full object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  style={isCurrent ? { color: accentColor } : undefined}
                                  className="text-[13.5px] font-bold text-[var(--text-primary)] truncate leading-snug"
                                >
                                  {title}
                                </p>
                                <p className="text-[11.5px] text-[var(--text-secondary)] truncate leading-snug">
                                  {artist}
                                </p>
                              </div>
                              <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] shrink-0">
                                {formatDuration(track.durationSeconds)}
                              </span>
                            </button>
                          );
                        })}

                        {filteredAllSongs.length > visibleCount && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((c) => c + CHUNK_STEP)}
                            className="w-full py-2.5 mt-1 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-elevated)] cursor-pointer"
                          >
                            Load more ({filteredAllSongs.length - visibleCount} remaining)
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  }
);

QueueAllSongsSheet.displayName = 'QueueAllSongsSheet';
