import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  Disc3,
  Flame,
  FolderPlus,
  Globe,
  ListEnd,
  ListPlus,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Track } from '../../data/tracks';
import {
  LibraryAlbum,
  buildAlbumMosaicUrls,
  computeSmartAutoAlbums,
  readLocalPlayCounts,
} from '../../db/libraryDb';
import { getCanonicalTrackKey } from '../../playback/trackKey';
import { parseTrackEntities } from '../../utils/trackMetadataParser';
import { SafeCoverImage } from '../SafeCoverImage';
import { AnimatedEqualizerIcon } from '../AnimatedEqualizerIcon';

/* ==========================================================================
   1. 2x2 COVER MOSAIC (Zero blur, pure GPU images)
   ========================================================================== */

export const AlbumMosaicCover: React.FC<{
  urls?: string[];
  fallbackUrl?: string;
  alt: string;
  className?: string;
}> = memo(({ urls, fallbackUrl, alt, className = 'w-14 h-14 rounded-xl' }) => {
  const unique = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const u of urls || []) {
      const clean = (u || '').trim();
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length === 4) break;
    }
    return out;
  }, [urls]);

  if (unique.length >= 4) {
    return (
      <div
        className={`grid grid-cols-2 grid-rows-2 gap-[1px] overflow-hidden bg-[var(--border-glass)] border border-[var(--border-glass)] shrink-0 ${className}`}
      >
        {unique.slice(0, 4).map((src, i) => (
          <img
            key={`${src}-${i}`}
            src={src}
            alt={i === 0 ? alt : ''}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ))}
      </div>
    );
  }

  const single = unique[0] || fallbackUrl || '';
  return (
    <div
      className={`overflow-hidden bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] flex items-center justify-center shrink-0 ${className}`}
    >
      {single ? (
        <img
          src={single}
          alt={alt}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover"
        />
      ) : (
        <Disc3 className="w-6 h-6 text-[var(--text-secondary)]/60" />
      )}
    </div>
  );
});
AlbumMosaicCover.displayName = 'AlbumMosaicCover';

/* ==========================================================================
   2. ZERO-API CREATE ALBUM / PLAYLIST SHEET (with 2x2 Mosaic Preview)
   ========================================================================== */

export const CreateLocalAlbumSheet: React.FC<{
  open: boolean;
  initialTracks: Track[];
  suggestedTitle?: string;
  defaultLanguage?: string;
  existingAlbums?: LibraryAlbum[];
  onClose: () => void;
  onCreateAlbum: (payload: {
    title: string;
    language: string;
    tracks: Track[];
    mosaicUrls: string[];
  }) => void;
  onAddToExistingAlbum?: (albumId: string, tracks: Track[]) => void;
}> = memo(
  ({
    open,
    initialTracks,
    suggestedTitle,
    defaultLanguage = 'All',
    existingAlbums = [],
    onClose,
    onCreateAlbum,
    onAddToExistingAlbum,
  }) => {
    const autoTitle = useMemo(() => {
      if (suggestedTitle) return suggestedTitle;
      const first = initialTracks[0];
      if (!first) return 'My Kafal Mix';
      const parsed = parseTrackEntities(first);
      return initialTracks.length === 1
        ? `${parsed.cleanTitle || first.title} Mix`
        : `${parsed.primaryArtist || 'Kafal'} Session`;
    }, [initialTracks, suggestedTitle]);

    const [title, setTitle] = useState(autoTitle);
    const [language, setLanguage] = useState(defaultLanguage);

    useEffect(() => {
      if (open) {
        setTitle(autoTitle);
        setLanguage(defaultLanguage);
      }
    }, [autoTitle, defaultLanguage, open]);

    const mosaicUrls = useMemo(
      () => buildAlbumMosaicUrls(initialTracks),
      [initialTracks]
    );

    const customOnly = useMemo(
      () => existingAlbums.filter((a) => a.isCustom && !a.isSmart),
      [existingAlbums]
    );

    if (typeof document === 'undefined') return null;

    return createPortal(
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[98] flex items-end justify-center pointer-events-auto">
            <motion.div
              key="create-alb-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onClose}
              className="fixed inset-0 bg-black/55"
            />

            <motion.div
              key="create-alb-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Create or Add to Album"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              style={{
                backgroundColor: 'var(--bg-surface-solid)',
                paddingBottom: 'calc(18px + env(safe-area-inset-bottom, 0px))',
              }}
              className="relative z-10 w-full max-w-lg rounded-t-[24px] border-t border-x border-[var(--border-glass)] px-4 pt-3 space-y-4 max-h-[86dvh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-2 border-b border-[var(--border-glass)]">
                <div className="flex items-center gap-2">
                  <FolderPlus className="w-4.5 h-4.5" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)]">
                    {initialTracks.length > 1
                      ? `Save ${initialTracks.length} Songs to Album`
                      : 'Create / Add to Album'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close album sheet"
                  className="w-8 h-8 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-glass)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Mosaic Preview + Auto-Suggested Title */}
              <div className="flex items-center gap-3.5">
                <AlbumMosaicCover
                  urls={mosaicUrls}
                  fallbackUrl={initialTracks[0]?.thumbnailUrl}
                  alt={title || 'New album cover'}
                  className="w-20 h-20 rounded-2xl"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Album or playlist name"
                    className="w-full h-10 px-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)] shrink-0">
                      Language
                    </span>
                    <input
                      type="text"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      placeholder="All, Hindi, Punjabi..."
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const cleanTitle = title.trim() || autoTitle;
                  onCreateAlbum({
                    title: cleanTitle,
                    language: language.trim() || 'All',
                    tracks: initialTracks,
                    mosaicUrls,
                  });
                  onClose();
                }}
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-on-solid, #080A09)',
                }}
                className="w-full h-11 rounded-full flex items-center justify-center gap-2 text-sm font-bold cursor-pointer active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                <span>Create Album ({initialTracks.length} {initialTracks.length === 1 ? 'song' : 'songs'})</span>
              </button>

              {customOnly.length > 0 && onAddToExistingAlbum && (
                <div className="space-y-2 pt-1">
                  <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                    Or Add to Existing
                  </p>
                  <div className="divide-y divide-[var(--border-glass)] rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-canvas)]/70 overflow-hidden">
                    {customOnly.slice(0, 8).map((alb) => (
                      <button
                        key={alb.albumId}
                        type="button"
                        onClick={() => {
                          onAddToExistingAlbum(alb.albumId, initialTracks);
                          onClose();
                        }}
                        className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04] cursor-pointer"
                      >
                        <AlbumMosaicCover
                          urls={alb.mosaicUrls}
                          fallbackUrl={alb.artworkUrl}
                          alt={alb.title}
                          className="w-10 h-10 rounded-lg"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                            {alb.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">
                            {alb.trackKeys.length} songs · {alb.language}
                          </p>
                        </div>
                        <ListPlus className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body
    );
  }
);
CreateLocalAlbumSheet.displayName = 'CreateLocalAlbumSheet';

/* ==========================================================================
   3. SMART AUTO-ALBUMS STRIP (Local-First: Fresh Drops, Heavy Rotation, Langs)
   ========================================================================== */

export const SmartAutoAlbumsStrip: React.FC<{
  tracks: Track[];
  allTracksForResolve?: Track[];
  customAlbums?: LibraryAlbum[];
  selectedLanguages: string[];
  playEventTick?: number;
  onOpenAlbum: (album: LibraryAlbum, resolvedTracks: Track[]) => void;
  onCreateNewAlbum?: () => void;
}> = memo(({ tracks, allTracksForResolve, customAlbums = [], selectedLanguages, playEventTick = 0, onOpenAlbum, onCreateNewAlbum }) => {
  const [includeAllLanguages, setIncludeAllLanguages] = useState(false);

  const trackByKey = useMemo(() => {
    const m = new Map<string, Track>();
    for (const t of allTracksForResolve || tracks) {
      m.set(getCanonicalTrackKey(t), t);
    }
    for (const t of tracks) {
      m.set(getCanonicalTrackKey(t), t);
    }
    return m;
  }, [allTracksForResolve, tracks]);

  const smart = useMemo(() => {
    const counts = readLocalPlayCounts();
    return computeSmartAutoAlbums(
      tracks,
      counts,
      selectedLanguages,
      includeAllLanguages
    );
    // playEventTick forces local Heavy Rotation refresh after playback starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, selectedLanguages, includeAllLanguages, playEventTick]);

  const cards = useMemo(() => {
    const out: LibraryAlbum[] = [];
    for (const c of customAlbums) {
      if (c.isCustom) out.push(c);
    }
    if (smart.heavyRotation) out.push(smart.heavyRotation);
    out.push(...smart.freshDrops);
    out.push(...smart.languageCollections);
    return out;
  }, [customAlbums, smart]);

  if (cards.length === 0) return null;

  const resolveAlbumTracks = (album: LibraryAlbum): Track[] => {
    const out: Track[] = [];
    for (const k of album.trackKeys) {
      const hit = trackByKey.get(k);
      if (hit) out.push(hit);
    }
    return out;
  };

  return (
    <section className="w-full space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <h2 className="font-display text-[15px] font-bold text-[var(--text-primary)] truncate">
            Smart Collections
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIncludeAllLanguages((v) => !v)}
            style={
              includeAllLanguages
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-on-solid, #080A09)' }
                : undefined
            }
            className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer whitespace-nowrap border ${
              includeAllLanguages
                ? 'border-transparent'
                : 'bg-[var(--bg-surface-solid)] border-[var(--border-glass)] text-[var(--text-secondary)]'
            }`}
          >
            <Globe className="w-3 h-3" />
            <span>{includeAllLanguages ? 'All Languages' : 'My Languages'}</span>
          </button>

          {onCreateNewAlbum && (
            <button
              type="button"
              onClick={onCreateNewAlbum}
              aria-label="Create album"
              className="h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-bold bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] text-[var(--text-primary)] cursor-pointer active:scale-95"
            >
              <Plus className="w-3 h-3" />
              <span>New</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 px-1">
        {cards.map((alb) => (
          <button
            key={alb.albumId}
            type="button"
            onClick={() => onOpenAlbum(alb, resolveAlbumTracks(alb))}
            className="w-[144px] shrink-0 text-left space-y-2 p-2 rounded-2xl bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] hover:border-[var(--accent)]/45 cursor-pointer active:scale-[0.98] transition-colors"
          >
            <div className="relative">
              <AlbumMosaicCover
                urls={alb.mosaicUrls}
                fallbackUrl={alb.artworkUrl}
                alt={alb.title}
                className="w-full aspect-square rounded-xl"
              />
              {alb.isCustom ? (
                <span className="absolute top-1.5 left-1.5 h-5 px-1.5 rounded-md bg-black/70 text-[10px] font-bold text-white inline-flex items-center gap-1">
                  My Album
                </span>
              ) : alb.smartKind === 'heavy-rotation' ? (
                <span className="absolute top-1.5 left-1.5 h-5 px-1.5 rounded-md bg-black/70 text-[10px] font-bold text-white inline-flex items-center gap-1">
                  <Flame className="w-2.5 h-2.5 text-amber-400" />
                  Top
                </span>
              ) : null}
            </div>
            <div className="min-w-0 px-0.5">
              <p className="text-[12.5px] font-bold text-[var(--text-primary)] truncate leading-tight">
                {alb.title}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                {[
                  `${alb.trackKeys.length} ${alb.trackKeys.length === 1 ? 'song' : 'songs'}`,
                  alb.language,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
});
SmartAutoAlbumsStrip.displayName = 'SmartAutoAlbumsStrip';

/* ==========================================================================
   4. ALBUM DETAIL OVERLAY (Half-Screen Header + Sticky Play/Shuffle + Batch)
   ========================================================================== */

export const LocalAlbumDetailOverlay: React.FC<{
  album: LibraryAlbum | null;
  tracks: Track[];
  allCandidateTracks?: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayAlbum: (startIndex: number, queue: Track[], shuffle?: boolean) => void;
  onPlayNext: (tracks: Track[]) => void;
  onAddToQueue: (tracks: Track[]) => void;
  onAddToAlbum: (tracks: Track[]) => void;
  onAddTracksDirect?: (albumId: string, tracks: Track[]) => void;
  onRemoveTracksFromAlbum?: (albumId: string, trackKeys: string[]) => void;
  onRenameAlbum?: (albumId: string, nextTitle: string) => void;
  onReorderTrack?: (albumId: string, fromIndex: number, toIndex: number) => void;
  onDeleteAlbum?: (albumId: string) => void;
}> = memo(
  ({
    album,
    tracks,
    allCandidateTracks = [],
    currentTrackId,
    isPlaying,
    onClose,
    onPlayAlbum,
    onPlayNext,
    onAddToQueue,
    onAddToAlbum,
    onAddTracksDirect,
    onRemoveTracksFromAlbum,
    onRenameAlbum,
    onReorderTrack,
    onDeleteAlbum,
  }) => {
    const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
    const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
    const [isHeaderDocked, setIsHeaderDocked] = useState(false);
    const [isRenaming, setIsRenaming] = useState(false);
    const [renameDraft, setRenameDraft] = useState('');
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [isAddSongsOpen, setIsAddSongsOpen] = useState(false);
    const [addSongQuery, setAddSongQuery] = useState('');
    const longPressTimerRef = useRef<number | null>(null);
    const isBatchMode = selectedKeys.size > 0;

    useEffect(() => {
      setSelectedKeys(new Set());
      setOpenRowMenuKey(null);
      setIsHeaderDocked(false);
      setIsRenaming(false);
      setRenameDraft(album?.title || '');
      setConfirmingDelete(false);
      setIsAddSongsOpen(false);
      setAddSongQuery('');
    }, [album?.albumId]);

    const addableTracks = useMemo(() => {
      if (!album?.isCustom || !isAddSongsOpen) return [];
      const existingKeys = new Set(album.trackKeys);
      const q = addSongQuery.trim().toLowerCase();
      return allCandidateTracks
        .filter((t) => {
          const tk = getCanonicalTrackKey(t);
          if (existingKeys.has(tk)) return false;
          if (!q) return true;
          return (
            t.title.toLowerCase().includes(q) ||
            (t.artist || '').toLowerCase().includes(q) ||
            (t.albumTitle || t.album || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 24);
    }, [album, isAddSongsOpen, addSongQuery, allCandidateTracks]);

    const toggleSelect = useCallback((key: string) => {
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    }, []);

    const startLongPress = useCallback((key: string) => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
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

    const selectedTracks = useMemo(() => {
      if (selectedKeys.size === 0) return [];
      return tracks.filter((t) => selectedKeys.has(getCanonicalTrackKey(t)));
    }, [selectedKeys, tracks]);

    if (typeof document === 'undefined') return null;

    return createPortal(
      <AnimatePresence>
        {album && (
          <motion.div
            key="local-album-detail"
            role="dialog"
            aria-modal="true"
            aria-label={album.title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 400, damping: 38 }}
            style={{
              backgroundColor: 'var(--bg-canvas)',
              height: '100dvh',
              maxHeight: '100dvh',
            }}
            className="fixed inset-0 z-[85] flex flex-col overflow-hidden pointer-events-auto"
          >
            {/* Subtle neutral top fade */}
            <div
              aria-hidden="true"
              style={{
                background:
                  'linear-gradient(180deg, rgba(var(--glow-primary), 0.12) 0%, transparent 45%)',
              }}
              className="pointer-events-none absolute inset-0"
            />

            {/* Scrollable Body */}
            <div
              onScroll={(e) => {
                setIsHeaderDocked(e.currentTarget.scrollTop > 220);
              }}
              style={{ WebkitOverflowScrolling: 'touch' }}
              className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y"
            >
              {/* Half-screen editorial artwork header */}
              <div className="relative px-4 pb-5 pt-3 flex flex-col items-center text-center gap-3">
                <div
                  style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}
                  className="w-full flex items-center justify-between"
                >
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Back"
                    className="w-10 h-10 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer active:scale-92"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex items-center gap-2">
                    {album.isCustom && onRenameAlbum && !confirmingDelete && (
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(album.title);
                          setIsRenaming((v) => !v);
                        }}
                        aria-label="Rename album"
                        className="w-9 h-9 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {!album.isCustom && (
                      <button
                        type="button"
                        onClick={() => onAddToAlbum(tracks)}
                        aria-label="Save copy as album"
                        className="h-9 px-3 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    )}
                    {album.isCustom && onDeleteAlbum && (
                      confirmingDelete ? (
                        <div className="flex items-center gap-1 rounded-full bg-rose-500/15 border border-rose-500/30 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => setConfirmingDelete(false)}
                            className="px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteAlbum(album.albumId);
                              onClose();
                            }}
                            className="px-2.5 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingDelete(true)}
                          aria-label="Delete album"
                          className="w-9 h-9 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] flex items-center justify-center text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <AlbumMosaicCover
                  urls={album.mosaicUrls}
                  fallbackUrl={album.artworkUrl || tracks[0]?.thumbnailUrl}
                  alt={album.title}
                  className="w-[210px] h-[210px] sm:w-[240px] sm:h-[240px] rounded-[24px] shadow-[0_18px_48px_rgba(0,0,0,0.3)]"
                />

                <div className="max-w-md w-full space-y-1">
                  {isRenaming && album.isCustom && onRenameAlbum ? (
                    <div className="flex items-center gap-2 max-w-sm mx-auto">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const trimmed = renameDraft.trim();
                            if (trimmed && trimmed !== album.title) {
                              onRenameAlbum(album.albumId, trimmed);
                            }
                            setIsRenaming(false);
                          }
                          if (e.key === 'Escape') {
                            setRenameDraft(album.title);
                            setIsRenaming(false);
                          }
                        }}
                        autoFocus
                        maxLength={80}
                        aria-label="New album title"
                        className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] text-sm font-bold text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = renameDraft.trim();
                          if (trimmed && trimmed !== album.title) {
                            onRenameAlbum(album.albumId, trimmed);
                          }
                          setIsRenaming(false);
                        }}
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-on-solid, #080A09)',
                        }}
                        className="h-10 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                    </div>
                  ) : (
                    <h1 className="font-display text-[22px] sm:text-[26px] font-extrabold tracking-[-0.02em] text-[var(--text-primary)] leading-tight">
                      {album.title}
                    </h1>
                  )}
                  <p className="text-[12.5px] font-medium text-[var(--text-secondary)]">
                    {[
                      album.artist,
                      `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'}`,
                      album.language,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {/* Sticky Play / Shuffle Pill Bar */}
              <div
                style={{ backgroundColor: isHeaderDocked ? 'var(--bg-surface-solid)' : 'transparent' }}
                className={`sticky top-0 z-20 px-4 py-2.5 flex items-center gap-2 transition-colors ${
                  isHeaderDocked ? 'border-b border-[var(--border-glass)]' : ''
                }`}
              >
                <button
                  type="button"
                  disabled={tracks.length === 0}
                  onClick={() => onPlayAlbum(0, tracks, false)}
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-on-solid, #080A09)',
                  }}
                  className="flex-1 h-11 rounded-full inline-flex items-center justify-center gap-2 text-sm font-bold cursor-pointer active:scale-[0.98] disabled:opacity-50"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  disabled={tracks.length === 0}
                  onClick={() => onPlayAlbum(0, tracks, true)}
                  className="flex-1 h-11 rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-glass)] inline-flex items-center justify-center gap-2 text-sm font-bold text-[var(--text-primary)] cursor-pointer active:scale-[0.98] disabled:opacity-50"
                >
                  <Shuffle className="w-4 h-4" />
                  <span>Shuffle</span>
                </button>
                {album.isCustom && onAddTracksDirect && (
                  <button
                    type="button"
                    onClick={() => setIsAddSongsOpen((v) => !v)}
                    aria-label="Add songs to album"
                    className={`h-11 px-3.5 rounded-full border inline-flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 ${
                      isAddSongsOpen
                        ? 'bg-[var(--bg-active-card)] border-[var(--accent)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-solid)] border-[var(--border-glass)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add</span>
                  </button>
                )}
              </div>

              {/* Searchable Add Songs Picker for Custom Albums */}
              {album.isCustom && isAddSongsOpen && onAddTracksDirect && (
                <div className="mx-3 mb-2 rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-surface-solid)] p-3 space-y-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={addSongQuery}
                      onChange={(e) => setAddSongQuery(e.target.value)}
                      placeholder="Search songs to add..."
                      className="w-full h-9 pl-9 pr-8 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                    />
                    {addSongQuery && (
                      <button
                        type="button"
                        onClick={() => setAddSongQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-glass)]">
                    {addableTracks.length === 0 ? (
                      <p className="py-3 text-center text-xs text-[var(--text-secondary)]">
                        No matching songs available to add.
                      </p>
                    ) : (
                      addableTracks.map((candidate) => (
                        <div
                          key={getCanonicalTrackKey(candidate)}
                          className="flex items-center justify-between gap-2 py-2 px-1"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {candidate.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate">
                              {candidate.artist}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onAddTracksDirect(album.albumId, [candidate])}
                            style={{
                              backgroundColor: 'var(--accent)',
                              color: 'var(--accent-on-solid, #080A09)',
                            }}
                            className="h-7 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Track List (Zero blur — unblurred solid surfaces for 60fps scrolling) */}
              <div
                style={{ paddingBottom: isBatchMode ? '110px' : 'max(36px, env(safe-area-inset-bottom, 0px))' }}
                className="px-3 pt-1 divide-y divide-[var(--border-glass)]"
              >
                {tracks.map((track, idx) => {
                  const tk = getCanonicalTrackKey(track);
                  const isCurrent = currentTrackId === track.id;
                  const isSelected = selectedKeys.has(tk);
                  const parsed = parseTrackEntities(track);
                  const title = parsed.cleanTitle || track.title;
                  const artist = parsed.displayArtistLine || track.artist;

                  return (
                    <div
                      key={`${album.albumId}-${tk}-${idx}`}
                      style={
                        isSelected || isCurrent
                          ? { backgroundColor: 'var(--bg-active-card)' }
                          : undefined
                      }
                      onPointerDown={() => startLongPress(tk)}
                      onPointerUp={cancelLongPress}
                      onPointerLeave={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      className="relative flex items-center gap-2.5 px-2 py-2 rounded-xl transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isBatchMode) {
                            toggleSelect(tk);
                          } else {
                            // Optimistic 0ms playback starting at tapped index
                            onPlayAlbum(idx, tracks, false);
                          }
                        }}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                      >
                        <div className="w-6 shrink-0 flex items-center justify-center">
                          {isBatchMode ? (
                            <span
                              style={
                                isSelected
                                  ? {
                                      backgroundColor: 'var(--accent)',
                                      borderColor: 'var(--accent)',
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
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                              {String(idx + 1).padStart(2, '0')}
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
                          className="w-11 h-11 rounded-lg overflow-hidden shrink-0 border border-[var(--border-glass)]"
                          imgClassName="w-full h-full object-cover"
                        />

                        <div className="min-w-0 flex-1">
                          <p
                            style={isCurrent ? { color: 'var(--accent)' } : undefined}
                            className="text-[13.5px] font-bold text-[var(--text-primary)] truncate"
                          >
                            {title}
                          </p>
                          <p className="text-[11.5px] text-[var(--text-secondary)] truncate">
                            {artist}
                          </p>
                        </div>
                      </button>

                      {!isBatchMode && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          {album.isCustom && onReorderTrack && (
                            <>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => onReorderTrack(album.albumId, idx, idx - 1)}
                                aria-label={`Move ${title} up`}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === tracks.length - 1}
                                onClick={() => onReorderTrack(album.albumId, idx, idx + 1)}
                                aria-label={`Move ${title} down`}
                                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-30 disabled:cursor-default"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setOpenRowMenuKey((prev) => (prev === tk ? null : tk))
                            }
                            aria-label={`More actions for ${title}`}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {openRowMenuKey === tk && (
                        <div
                          style={{ backgroundColor: 'var(--bg-surface-solid)' }}
                          className="absolute right-2 top-12 z-30 w-44 rounded-2xl border border-[var(--border-glass)] p-1.5 shadow-xl space-y-0.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onPlayNext([track]);
                              setOpenRowMenuKey(null);
                            }}
                            className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <ListEnd className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                            <span>Play Next</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onAddToQueue([track]);
                              setOpenRowMenuKey(null);
                            }}
                            className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <ListPlus className="w-3.5 h-3.5" />
                            <span>Add to Queue</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onAddToAlbum([track]);
                              setOpenRowMenuKey(null);
                            }}
                            className="w-full px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06] cursor-pointer"
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            <span>Add to Album</span>
                          </button>
                          {album.isCustom && onRemoveTracksFromAlbum && (
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveTracksFromAlbum(album.albumId, [tk]);
                                setOpenRowMenuKey(null);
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
                {tracks.length === 0 && (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-xs font-semibold text-[var(--text-secondary)]">
                      No songs in this album yet.
                    </p>
                    {album.isCustom && onAddTracksDirect && (
                      <button
                        type="button"
                        onClick={() => setIsAddSongsOpen(true)}
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-on-solid, #080A09)',
                        }}
                        className="h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Songs</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Batch Selection Action Bar */}
            {isBatchMode && (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface-solid)',
                  paddingBottom: 'max(14px, env(safe-area-inset-bottom, 0px))',
                }}
                className="relative z-30 border-t border-[var(--border-glass)] px-3 pt-2.5 flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => setSelectedKeys(new Set())}
                  className="text-xs font-bold text-[var(--text-secondary)] px-2 cursor-pointer"
                >
                  Cancel ({selectedKeys.size})
                </button>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => {
                      onPlayNext(selectedTracks);
                      setSelectedKeys(new Set());
                    }}
                    className="h-8 px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                  >
                    Play Next
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddToQueue(selectedTracks);
                      setSelectedKeys(new Set());
                    }}
                    className="h-8 px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-glass)] text-[11px] font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
                  >
                    Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddToAlbum(selectedTracks);
                      setSelectedKeys(new Set());
                    }}
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-on-solid, #080A09)',
                    }}
                    className="h-8 px-2.5 rounded-full text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    Add to Album
                  </button>
                  {album.isCustom && onRemoveTracksFromAlbum && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveTracksFromAlbum(album.albumId, Array.from(selectedKeys));
                        setSelectedKeys(new Set());
                      }}
                      className="h-8 px-2.5 rounded-full bg-rose-500/15 text-rose-500 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    );
  }
);
LocalAlbumDetailOverlay.displayName = 'LocalAlbumDetailOverlay';
