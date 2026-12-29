import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Disc3,
  FolderPlus,
  GripVertical,
  ListEnd,
  ListMusic,
  ListPlus,
  Loader2,
  MoreVertical,
  Music2,
  Search,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import { SafeCoverImage } from '../SafeCoverImage';
import { AnimatedEqualizerIcon } from '../AnimatedEqualizerIcon';
import { parseTrackEntities } from '../../utils/trackMetadataParser';
import { getCanonicalTrackKey } from '../../playback/trackKey';
import { LibraryAlbum, autoGroupTracksIntoAlbums } from '../../db/libraryDb';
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
  // Local-first queue & album callbacks (optional for backward compatibility)
  onReorderQueue?: (fromIndex: number, toIndex: number) => void;
  onRemoveQueueIndex?: (queueIndex: number) => void;
  onPlayNextTracks?: (tracks: Track[]) => void;
  onAddTracksToQueue?: (tracks: Track[]) => void;
  onSaveQueueAsAlbum?: (tracks: Track[]) => void;
  onAddToAlbum?: (tracks: Track[]) => void;
  onOpenAlbumDetail?: (album: LibraryAlbum, tracks: Track[]) => void;
}

function formatDuration(secs?: number): string {
  const safe =
    typeof secs === 'number' && Number.isFinite(secs) && secs > 0 ? secs : 0;
  if (safe <= 0) return '—';
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

const CHUNK_STEP = 45;

/**
 * Unified Up Next / All Songs Sheet (100% local-first, zero blur on scrolling rows):
 * - Up Next: drag/reorder handles, swipe-to-remove, Save Queue as Album, batch mode.
 * - All Songs: 100ms debounced local search grouped by Top Match / Songs / Albums / Artists.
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
    onReorderQueue,
    onRemoveQueueIndex,
    onPlayNextTracks,
    onAddTracksToQueue,
    onSaveQueueAsAlbum,
    onAddToAlbum,
    onOpenAlbumDetail,
  }) => {
    const [queueTab, setQueueTab] = useState<'up-next' | 'lyrics'>(initialQueueTab);
    const [rawSearchQuery, setRawSearchQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [visibleCount, setVisibleCount] = useState(CHUNK_STEP);
    const [lyricsPayload, setLyricsPayload] = useState<TrackLyricsPayload | null>(null);
    const [isLyricsLoading, setIsLyricsLoading] = useState(false);

    // Batch selection & row quick menu state
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);
    const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
    const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
    const [dragDeltaY, setDragDeltaY] = useState<number>(0);

    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const activeLyricRef = useRef<HTMLButtonElement | null>(null);
    const longPressTimerRef = useRef<number | null>(null);
    const swipeStartRef = useRef<{ x: number; y: number; queueIndex: number } | null>(null);
    const pointerDragRef = useRef<{
      active: boolean;
      fromIdx: number;
      overIdx: number;
      startY: number;
      rowHeight: number;
      pointerId: number;
    } | null>(null);
    const [swipedRowIdx, setSwipedRowIdx] = useState<number | null>(null);
    const isBatchMode = selectedKeys.size > 0;

    // 100ms debounced local search
    useEffect(() => {
      const timer = window.setTimeout(() => {
        setDebouncedQuery(rawSearchQuery.trim().toLowerCase());
      }, 100);
      return () => window.clearTimeout(timer);
    }, [rawSearchQuery]);

    useEffect(() => {
      setSelectedKeys(new Set());
      setOpenMenuId(null);
      setSwipedRowIdx(null);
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

    const toggleSelectKey = useCallback((key: string) => {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    }, []);

    const startLongPress = useCallback((key: string) => {
      if (longPressTimerRef.current !== null) window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        setSelectedKeys((prev) => new Set(prev).add(key));
      }, 420);
    }, []);

    const cancelLongPress = useCallback(() => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }, []);

    // Upcoming tracks ONLY — strictly starting AFTER currentIndex
    const upcomingTracks = useMemo(() => {
      if (activeQueue.length === 0) return [];
      const safeIdx = Math.max(0, Math.min(currentIndex, activeQueue.length - 1));
      const out: Array<{ track: Track; queueIndex: number }> = [];
      for (let i = safeIdx + 1; i < activeQueue.length; i += 1) {
        out.push({ track: activeQueue[i], queueIndex: i });
      }
      return out;
    }, [activeQueue, currentIndex]);

    const fullLibrary = useMemo(
      () => (allTracks.length > 0 ? allTracks : activeQueue),
      [activeQueue, allTracks]
    );

    const localAlbums = useMemo(
      () => (mode === 'all' && debouncedQuery ? autoGroupTracksIntoAlbums(fullLibrary) : []),
      [debouncedQuery, fullLibrary, mode]
    );

    // Grouped local search results (Top Match / Songs / Albums / Artists)
    const searchGroups = useMemo(() => {
      if (!debouncedQuery) {
        return {
          topMatch: null as Track | null,
          songs: fullLibrary.map((track, idx) => ({ track, originalIndex: idx })),
          albums: [] as Array<{ album: LibraryAlbum; tracks: Track[] }>,
          artists: [] as Array<{ name: string; tracks: Track[] }>,
        };
      }

      const songs: Array<{ track: Track; originalIndex: number }> = [];
      const artistMap = new Map<string, Track[]>();
      const trackByKey = new Map<string, Track>();

      for (let i = 0; i < fullLibrary.length; i += 1) {
        const t = fullLibrary[i];
        trackByKey.set(getCanonicalTrackKey(t), t);
        const parsed = parseTrackEntities(t);
        const title = (parsed.cleanTitle || t.title).toLowerCase();
        const artist = (parsed.displayArtistLine || t.artist).toLowerCase();
        const hay = `${t.title} ${title} ${t.artist} ${artist} ${t.albumTitle || ''}`.toLowerCase();
        if (hay.includes(debouncedQuery)) {
          songs.push({ track: t, originalIndex: i });
        }
        const primary = parsed.primaryArtist || t.artist;
        if (primary.toLowerCase().includes(debouncedQuery)) {
          const list = artistMap.get(primary) || [];
          list.push(t);
          artistMap.set(primary, list);
        }
      }

      const albums = localAlbums
        .filter((alb) =>
          `${alb.title} ${alb.artist}`.toLowerCase().includes(debouncedQuery)
        )
        .slice(0, 6)
        .map((album) => ({
          album,
          tracks: album.trackKeys
            .map((k) => trackByKey.get(k))
            .filter((t): t is Track => Boolean(t)),
        }));

      const artists = Array.from(artistMap.entries())
        .slice(0, 6)
        .map(([name, tracks]) => ({ name, tracks }));

      const exactTitle = songs.find(
        (s) => (parseTrackEntities(s.track).cleanTitle || s.track.title).toLowerCase() === debouncedQuery
      );
      const topMatch = exactTitle?.track || songs[0]?.track || null;

      return { topMatch, songs, albums, artists };
    }, [debouncedQuery, fullLibrary, localAlbums]);

    const activeLyricIndex = useMemo(() => {
      if (!lyricsPayload || lyricsPayload.syncedLines.length === 0) return -1;
      return findActiveSyncedLineIndex(lyricsPayload.syncedLines, currentTime);
    }, [currentTime, lyricsPayload]);

    useEffect(() => {
      if (mode === 'queue' && queueTab === 'lyrics' && activeLyricRef.current) {
        activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, [activeLyricIndex, mode, queueTab]);

    const selectedTracks = useMemo(() => {
      if (selectedKeys.size === 0) return [];
      const pool = mode === 'queue' ? activeQueue : fullLibrary;
      const seen = new Set<string>();
      const out: Track[] = [];
      for (const t of pool) {
        const k = getCanonicalTrackKey(t);
        if (selectedKeys.has(k) && !seen.has(k)) {
          seen.add(k);
          out.push(t);
        }
      }
      return out;
    }, [activeQueue, fullLibrary, mode, selectedKeys]);

    const renderedAll = searchGroups.songs.slice(0, visibleCount);
    const renderedUpcoming = upcomingTracks.slice(0, visibleCount);

    const handleBatchRemoveQueue = () => {
      if (!onRemoveQueueIndex) return;
      // Remove from highest index downward so indices stay valid
      const indices: number[] = [];
      upcomingTracks.forEach(({ track, queueIndex }) => {
        if (selectedKeys.has(getCanonicalTrackKey(track))) {
          indices.push(queueIndex);
        }
      });
      indices.sort((a, b) => b - a).forEach((idx) => onRemoveQueueIndex(idx));
      setSelectedKeys(new Set());
    };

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
              transition={{ duration: 0.18 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/55"
            />

            {/* Zero-blur unblurred sheet surface (--bg-surface-solid) */}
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
                backgroundColor: 'var(--bg-surface-solid)',
                paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
                transform: 'translateZ(0)',
              }}
              className="relative z-10 w-full max-w-lg max-h-[84dvh] rounded-t-[20px] border-t border-x border-[var(--border-glass)] flex flex-col overflow-hidden will-change-transform"
            >
              {/* Drag Handle */}
              <div className="pt-2.5 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1 rounded-full bg-[var(--text-secondary)]/35" />
              </div>

              {/* Sheet Header */}
              <div className="px-4 pt-1 pb-3 flex items-center justify-between gap-2 border-b border-[var(--border-glass)] shrink-0">
                {mode === 'queue' ? (
                  <div className="flex items-center gap-1 p-0.5 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-glass)]">
                    <button
                      type="button"
                      onClick={() => setQueueTab('up-next')}
                      style={
                        queueTab === 'up-next'
                          ? { backgroundColor: accentColor, color: 'var(--accent-on-solid, #080A09)' }
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
                          ? { backgroundColor: accentColor, color: 'var(--accent-on-solid, #080A09)' }
                          : undefined
                      }
                      className={`px-3 py-1.5 rounded-[8px] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1 ${
                        queueTab === 'lyrics'
                          ? ''
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Lyrics</span>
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
                        {searchGroups.songs.length} / {fullLibrary.length}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-1.5 shrink-0">
                  {mode === 'queue' && queueTab === 'up-next' && onSaveQueueAsAlbum && activeQueue.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onSaveQueueAsAlbum(activeQueue)}
                      aria-label="Save queue as album"
                      title="Save Queue as Album"
                      className="h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1.5 text-[11px] font-bold bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-glass)] hover:border-[var(--accent)]/50 cursor-pointer whitespace-nowrap active:scale-95 transition-transform"
                    >
                      <FolderPlus className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                      <span>Save Album</span>
                    </button>
                  )}

                  {mode === 'queue' ? (
                    <button
                      type="button"
                      onClick={() => onSwitchMode('all')}
                      className="h-8 px-2.5 rounded-[8px] text-[11px] font-semibold bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-glass)] cursor-pointer whitespace-nowrap"
                    >
                      All Songs
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSwitchMode('queue')}
                      className="h-8 px-2.5 rounded-[8px] text-[11px] font-semibold bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-glass)] cursor-pointer whitespace-nowrap"
                    >
                      Up Next
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close sheet"
                    className="w-8 h-8 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer active:scale-95"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Search Bar — Debounced 100ms Local Search (All Songs) */}
              {mode === 'all' && (
                <div className="px-4 py-2.5 border-b border-[var(--border-glass)] shrink-0">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--border-glass)] focus-within:border-[var(--accent)]">
                    <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={rawSearchQuery}
                      onChange={(e) => {
                        setRawSearchQuery(e.target.value);
                        setVisibleCount(CHUNK_STEP);
                      }}
                      placeholder="Search songs, albums, artists..."
                      aria-label="Search library"
                      className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    {rawSearchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setRawSearchQuery('');
                          setDebouncedQuery('');
                        }}
                        aria-label="Clear search"
                        className="p-0.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Scrollable Sheet Body — unblurred rows for locked 60fps */}
              <div
                style={{ WebkitOverflowScrolling: 'touch' }}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-2.5 overscroll-contain touch-pan-y"
              >
                {/* UP NEXT QUEUE TAB */}
                {mode === 'queue' && queueTab === 'up-next' && (
                  <>
                    {renderedUpcoming.length === 0 ? (
                      <div className="py-12 flex flex-col items-center justify-center text-center gap-2">
                        <ListMusic className="w-8 h-8 text-[var(--text-muted)]/60" />
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          You’re at the end of the queue
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          Tap All Songs to add tracks or create a local album.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border-glass)]">
                        <div className="pb-2 mb-1 flex items-center justify-between px-2">
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                            Drag handle to reorder · Swipe left to remove
                          </span>
                        </div>
                        {renderedUpcoming.map(({ track, queueIndex }, localPos) => {
                          const tk = getCanonicalTrackKey(track);
                          const isSelected = selectedKeys.has(tk);
                          const parsed = parseTrackEntities(track);
                          const title = parsed.cleanTitle || track.title;
                          const artist = parsed.displayArtistLine || track.artist;
                          const rowMenuId = `q-${tk}-${queueIndex}`;
                          const isSwiped = swipedRowIdx === queueIndex;

                          const isDraggingThis = dragFromIdx === queueIndex;
                          const isDropTarget =
                            dragFromIdx !== null &&
                            dragFromIdx !== queueIndex &&
                            dragOverIdx === queueIndex;
                          const minQueueIdx = renderedUpcoming[0]?.queueIndex ?? queueIndex;
                          const maxQueueIdx =
                            renderedUpcoming[renderedUpcoming.length - 1]?.queueIndex ?? queueIndex;

                          return (
                            <div
                              key={rowMenuId}
                              onPointerDown={(e) => {
                                if ((e.target as HTMLElement | null)?.closest('[data-queue-drag-handle="true"]')) {
                                  return;
                                }
                                swipeStartRef.current = { x: e.clientX, y: e.clientY, queueIndex };
                                startLongPress(tk);
                              }}
                              onPointerMove={(e) => {
                                if (pointerDragRef.current?.active) return;
                                const st = swipeStartRef.current;
                                if (!st || st.queueIndex !== queueIndex) return;
                                const dx = e.clientX - st.x;
                                const dy = e.clientY - st.y;
                                if (Math.abs(dy) > 10 || Math.abs(dx) > 10) cancelLongPress();
                                if (dx < -48 && Math.abs(dx) > Math.abs(dy) * 1.4 && onRemoveQueueIndex) {
                                  setSwipedRowIdx(queueIndex);
                                } else if (dx > 28 && isSwiped) {
                                  setSwipedRowIdx(null);
                                }
                              }}
                              onPointerUp={() => {
                                swipeStartRef.current = null;
                                cancelLongPress();
                              }}
                              onPointerCancel={() => {
                                swipeStartRef.current = null;
                                cancelLongPress();
                              }}
                              style={{
                                backgroundColor: isDraggingThis
                                  ? 'var(--bg-active-card)'
                                  : isSelected
                                    ? 'var(--bg-active-card)'
                                    : undefined,
                                transform: isDraggingThis
                                  ? `translate3d(0, ${dragDeltaY}px, 0) scale(1.015)`
                                  : undefined,
                                zIndex: isDraggingThis ? 30 : undefined,
                                borderColor: isDropTarget ? accentColor : undefined,
                              }}
                              className={`relative min-h-[60px] px-1.5 py-2 flex items-center gap-2 rounded-xl will-change-transform ${
                                isDraggingThis
                                  ? 'shadow-xl ring-1 ring-[var(--accent)]/60 opacity-95'
                                  : isDropTarget
                                    ? 'border-t-2 transition-colors'
                                    : 'transition-transform'
                              }`}
                            >
                              {/* Touch-friendly Pointer Drag Handle or Batch Checkbox */}
                              {isBatchMode ? (
                                <button
                                  type="button"
                                  onClick={() => toggleSelectKey(tk)}
                                  aria-label={`Select ${title}`}
                                  style={
                                    isSelected
                                      ? {
                                          backgroundColor: accentColor,
                                          borderColor: accentColor,
                                          color: 'var(--accent-on-solid, #080A09)',
                                        }
                                      : undefined
                                  }
                                  className="w-5 h-5 rounded-md border border-[var(--border-glass)] flex items-center justify-center shrink-0 cursor-pointer"
                                >
                                  {isSelected && <Check className="w-3.5 h-3.5" />}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  data-queue-drag-handle="true"
                                  disabled={!onReorderQueue}
                                  aria-label={`Drag to reorder ${title}`}
                                  style={{ touchAction: 'none' }}
                                  onPointerDown={(e) => {
                                    if (!onReorderQueue) return;
                                    e.stopPropagation();
                                    cancelLongPress();
                                    const rowEl = e.currentTarget.parentElement;
                                    const rowHeight = Math.max(52, rowEl?.getBoundingClientRect().height || 60);
                                    try {
                                      e.currentTarget.setPointerCapture(e.pointerId);
                                    } catch {
                                      // ignore
                                    }
                                    pointerDragRef.current = {
                                      active: true,
                                      fromIdx: queueIndex,
                                      overIdx: queueIndex,
                                      startY: e.clientY,
                                      rowHeight,
                                      pointerId: e.pointerId,
                                    };
                                    setDragFromIdx(queueIndex);
                                    setDragOverIdx(queueIndex);
                                    setDragDeltaY(0);
                                  }}
                                  onPointerMove={(e) => {
                                    const d = pointerDragRef.current;
                                    if (!d || !d.active || d.pointerId !== e.pointerId) return;
                                    e.stopPropagation();
                                    const dy = e.clientY - d.startY;
                                    const stepShift = Math.round(dy / d.rowHeight);
                                    const nextOver = Math.max(
                                      minQueueIdx,
                                      Math.min(maxQueueIdx, d.fromIdx + stepShift)
                                    );
                                    d.overIdx = nextOver;
                                    setDragDeltaY(dy);
                                    setDragOverIdx(nextOver);
                                  }}
                                  onPointerUp={(e) => {
                                    const d = pointerDragRef.current;
                                    if (!d || d.pointerId !== e.pointerId) return;
                                    e.stopPropagation();
                                    try {
                                      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                                        e.currentTarget.releasePointerCapture(e.pointerId);
                                      }
                                    } catch {
                                      // ignore
                                    }
                                    const from = d.fromIdx;
                                    const to = d.overIdx;
                                    pointerDragRef.current = null;
                                    setDragFromIdx(null);
                                    setDragOverIdx(null);
                                    setDragDeltaY(0);
                                    if (onReorderQueue && from !== to) {
                                      onReorderQueue(from, to);
                                    }
                                  }}
                                  onPointerCancel={(e) => {
                                    const d = pointerDragRef.current;
                                    if (!d || d.pointerId !== e.pointerId) return;
                                    pointerDragRef.current = null;
                                    setDragFromIdx(null);
                                    setDragOverIdx(null);
                                    setDragDeltaY(0);
                                  }}
                                  className="w-7 h-9 -ml-1 shrink-0 flex items-center justify-center text-[var(--text-secondary)]/70 hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing disabled:opacity-30 touch-none"
                                >
                                  <GripVertical className="w-4 h-4 pointer-events-none" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  if (isBatchMode) {
                                    toggleSelectKey(tk);
                                    return;
                                  }
                                  if (isSwiped) {
                                    setSwipedRowIdx(null);
                                    return;
                                  }
                                  onSelectQueueIndex(queueIndex);
                                  onClose();
                                }}
                                className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                              >
                                <SafeCoverImage
                                  trackId={track.id}
                                  trackKey={tk}
                                  videoId={track.youtubeId}
                                  src={track.thumbnailUrl}
                                  title={title}
                                  artist={parsed.primaryArtist}
                                  durationSeconds={track.durationSeconds}
                                  alt={title}
                                  variant="tile"
                                  loading="lazy"
                                  className="w-10 h-10 rounded-[8px] overflow-hidden shrink-0 border border-[var(--border-glass)]"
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
                              </button>

                              {/* Swipe-revealed Remove action or compact reorder controls */}
                              {isSwiped && onRemoveQueueIndex ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onRemoveQueueIndex(queueIndex);
                                    setSwipedRowIdx(null);
                                  }}
                                  className="h-8 px-3 rounded-lg bg-rose-500 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                                >
                                  Remove
                                </button>
                              ) : !isBatchMode ? (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {onReorderQueue && localPos > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => onReorderQueue(queueIndex, queueIndex - 1)}
                                      aria-label={`Move ${title} up`}
                                      className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {onReorderQueue && localPos < renderedUpcoming.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() => onReorderQueue(queueIndex, queueIndex + 1)}
                                      aria-label={`Move ${title} down`}
                                      className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                    >
                                      <ArrowDown className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOpenMenuId((prev) => (prev === rowMenuId ? null : rowMenuId))
                                    }
                                    aria-label={`Options for ${title}`}
                                    className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                  >
                                    <MoreVertical className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : null}

                              {openMenuId === rowMenuId && (
                                <div
                                  style={{ backgroundColor: 'var(--bg-surface-solid)' }}
                                  className="absolute right-2 top-12 z-30 w-44 rounded-2xl border border-[var(--border-glass)] p-1.5 shadow-xl space-y-0.5"
                                >
                                  {onPlayNextTracks && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onPlayNextTracks([track]);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                    >
                                      <ListEnd className="w-3.5 h-3.5" style={{ color: accentColor }} />
                                      <span>Play Next</span>
                                    </button>
                                  )}
                                  {onAddToAlbum && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onAddToAlbum([track]);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                    >
                                      <FolderPlus className="w-3.5 h-3.5" />
                                      <span>Add to Album</span>
                                    </button>
                                  )}
                                  {onRemoveQueueIndex && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onRemoveQueueIndex(queueIndex);
                                        setOpenMenuId(null);
                                      }}
                                      className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Remove</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {upcomingTracks.length > visibleCount && (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((c) => c + CHUNK_STEP)}
                            className="w-full py-2.5 mt-1 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-canvas)] cursor-pointer"
                          >
                            Load more ({upcomingTracks.length - visibleCount} remaining)
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {/* QUICK SYNCED LYRICS TAB */}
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
                            className={`w-full text-left px-3 py-1.5 rounded-xl transition-all duration-150 cursor-pointer leading-relaxed ${
                              isActive
                                ? 'text-[17px] font-bold bg-[var(--bg-canvas)]'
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

                {/* ALL SONGS TAB (Grouped Local Search: Top Match / Songs / Albums / Artists) */}
                {mode === 'all' && (
                  <div className="space-y-4">
                    {/* Top Match Card */}
                    {debouncedQuery && searchGroups.topMatch && (
                      <div className="space-y-1.5">
                        <p className="px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                          Top Match
                        </p>
                        {(() => {
                          const tm = searchGroups.topMatch;
                          const parsed = parseTrackEntities(tm);
                          const title = parsed.cleanTitle || tm.title;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLibraryTrack(tm, fullLibrary);
                                onClose();
                              }}
                              style={{ backgroundColor: 'var(--bg-active-card)' }}
                              className="w-full p-2.5 rounded-2xl border border-[var(--border-glass)] flex items-center gap-3 text-left cursor-pointer"
                            >
                              <SafeCoverImage
                                trackId={tm.id}
                                trackKey={getCanonicalTrackKey(tm)}
                                videoId={tm.youtubeId}
                                src={tm.thumbnailUrl}
                                title={title}
                                artist={parsed.primaryArtist}
                                durationSeconds={tm.durationSeconds}
                                alt={title}
                                variant="tile"
                                className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-[var(--border-glass)]"
                                imgClassName="w-full h-full object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[14.5px] font-extrabold text-[var(--text-primary)] truncate">
                                  {title}
                                </p>
                                <p className="text-[12px] text-[var(--text-secondary)] truncate">
                                  {parsed.displayArtistLine || tm.artist}
                                </p>
                              </div>
                              <span className="h-7 px-2.5 rounded-full bg-[var(--bg-surface-solid)] text-[10.5px] font-bold text-[var(--text-primary)] flex items-center shrink-0">
                                Play
                              </span>
                            </button>
                          );
                        })()}
                      </div>
                    )}

                    {/* Albums Group */}
                    {debouncedQuery && searchGroups.albums.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                          Albums
                        </p>
                        <div className="divide-y divide-[var(--border-glass)]">
                          {searchGroups.albums.map(({ album, tracks: albTracks }) => (
                            <button
                              key={album.albumId}
                              type="button"
                              onClick={() => {
                                if (onOpenAlbumDetail) {
                                  onOpenAlbumDetail(album, albTracks);
                                  onClose();
                                } else if (albTracks[0]) {
                                  onSelectLibraryTrack(albTracks[0], albTracks);
                                  onClose();
                                }
                              }}
                              className="w-full px-2 py-2 flex items-center gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                            >
                              <div className="w-10 h-10 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-glass)] flex items-center justify-center shrink-0">
                                <Disc3 className="w-5 h-5" style={{ color: accentColor }} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                                  {album.title}
                                </p>
                                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                  {album.artist} · {albTracks.length} songs
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Artists Group */}
                    {debouncedQuery && searchGroups.artists.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                          Artists
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-2">
                          {searchGroups.artists.map((ar) => (
                            <button
                              key={ar.name}
                              type="button"
                              onClick={() => {
                                if (ar.tracks[0]) {
                                  onSelectLibraryTrack(ar.tracks[0], ar.tracks);
                                  onClose();
                                }
                              }}
                              className="h-8 px-3 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-glass)] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                            >
                              <User className="w-3 h-3 text-[var(--text-secondary)]" />
                              <span>{ar.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Songs Group */}
                    <div className="space-y-1">
                      {debouncedQuery && (
                        <p className="px-2 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                          Songs ({searchGroups.songs.length})
                        </p>
                      )}
                      {renderedAll.length === 0 ? (
                        <div className="py-12 text-center space-y-1">
                          <p className="text-sm font-semibold text-[var(--text-primary)]">
                            No matching songs
                          </p>
                          <p className="text-xs text-[var(--text-muted)]">
                            Try a different title, album, or artist name.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[var(--border-glass)]">
                          {renderedAll.map(({ track, originalIndex }) => {
                            const tk = getCanonicalTrackKey(track);
                            const isCurrent = currentTrack?.id === track.id;
                            const isSelected = selectedKeys.has(tk);
                            const parsed = parseTrackEntities(track);
                            const title = parsed.cleanTitle || track.title;
                            const artist = parsed.displayArtistLine || track.artist;
                            const rowMenuId = `a-${tk}-${originalIndex}`;

                            return (
                              <div
                                key={rowMenuId}
                                onPointerDown={() => startLongPress(tk)}
                                onPointerUp={cancelLongPress}
                                onPointerLeave={cancelLongPress}
                                onPointerCancel={cancelLongPress}
                                style={
                                  isCurrent || isSelected
                                    ? { backgroundColor: 'var(--bg-active-card)' }
                                    : undefined
                                }
                                className="relative min-h-[58px] px-2 py-2 flex items-center gap-2.5 rounded-xl [content-visibility:auto] [contain-intrinsic-size:0_60px]"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isBatchMode) {
                                      toggleSelectKey(tk);
                                      return;
                                    }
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
                                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                                >
                                  <div className="w-6 shrink-0 flex items-center justify-center">
                                    {isBatchMode ? (
                                      <span
                                        style={
                                          isSelected
                                            ? {
                                                backgroundColor: accentColor,
                                                borderColor: accentColor,
                                                color: 'var(--accent-on-solid, #080A09)',
                                              }
                                            : undefined
                                        }
                                        className="w-5 h-5 rounded-md border border-[var(--border-glass)] flex items-center justify-center"
                                      >
                                        {isSelected && <Check className="w-3.5 h-3.5" />}
                                      </span>
                                    ) : isCurrent ? (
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
                                    trackKey={tk}
                                    videoId={track.youtubeId}
                                    src={track.thumbnailUrl}
                                    title={title}
                                    artist={parsed.primaryArtist}
                                    durationSeconds={track.durationSeconds}
                                    alt={title}
                                    variant="tile"
                                    loading="lazy"
                                    className="w-11 h-11 rounded-[8px] overflow-hidden shrink-0 border border-[var(--border-glass)]"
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
                                </button>

                                {!isBatchMode && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] hidden sm:inline">
                                      {formatDuration(track.durationSeconds)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenMenuId((prev) =>
                                          prev === rowMenuId ? null : rowMenuId
                                        )
                                      }
                                      aria-label={`More actions for ${title}`}
                                      className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                    >
                                      <MoreVertical className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                )}

                                {openMenuId === rowMenuId && (
                                  <div
                                    style={{ backgroundColor: 'var(--bg-surface-solid)' }}
                                    className="absolute right-2 top-12 z-30 w-44 rounded-2xl border border-[var(--border-glass)] p-1.5 shadow-xl space-y-0.5"
                                  >
                                    {onPlayNextTracks && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onPlayNextTracks([track]);
                                          setOpenMenuId(null);
                                        }}
                                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <ListEnd className="w-3.5 h-3.5" style={{ color: accentColor }} />
                                        <span>Play Next</span>
                                      </button>
                                    )}
                                    {onAddTracksToQueue && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onAddTracksToQueue([track]);
                                          setOpenMenuId(null);
                                        }}
                                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <ListPlus className="w-3.5 h-3.5" />
                                        <span>Add to Queue</span>
                                      </button>
                                    )}
                                    {onAddToAlbum && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onAddToAlbum([track]);
                                          setOpenMenuId(null);
                                        }}
                                        className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                                      >
                                        <FolderPlus className="w-3.5 h-3.5" />
                                        <span>Add to Album</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {searchGroups.songs.length > visibleCount && (
                            <button
                              type="button"
                              onClick={() => setVisibleCount((c) => c + CHUNK_STEP)}
                              className="w-full py-2.5 mt-1 rounded-xl text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-canvas)] cursor-pointer"
                            >
                              Load more ({searchGroups.songs.length - visibleCount} remaining)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Multi-Select Batch Action Bar */}
              {isBatchMode && (
                <div
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                  className="border-t border-[var(--border-glass)] px-3 py-2.5 flex items-center justify-between gap-2 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedKeys(new Set())}
                    className="text-xs font-bold text-[var(--text-secondary)] px-1 cursor-pointer"
                  >
                    Cancel ({selectedKeys.size})
                  </button>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {onPlayNextTracks && (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayNextTracks(selectedTracks);
                          setSelectedKeys(new Set());
                        }}
                        className="h-8 px-2.5 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                      >
                        Play Next
                      </button>
                    )}
                    {onAddTracksToQueue && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddTracksToQueue(selectedTracks);
                          setSelectedKeys(new Set());
                        }}
                        className="h-8 px-2.5 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                      >
                        Queue
                      </button>
                    )}
                    {onAddToAlbum && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddToAlbum(selectedTracks);
                          setSelectedKeys(new Set());
                        }}
                        style={{
                          backgroundColor: accentColor,
                          color: 'var(--accent-on-solid, #080A09)',
                        }}
                        className="h-8 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        Add to Album
                      </button>
                    )}
                    {mode === 'queue' && onRemoveQueueIndex && (
                      <button
                        type="button"
                        onClick={handleBatchRemoveQueue}
                        className="h-8 px-2.5 rounded-full bg-rose-500/15 text-rose-500 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    );
  }
);

QueueAllSongsSheet.displayName = 'QueueAllSongsSheet';
