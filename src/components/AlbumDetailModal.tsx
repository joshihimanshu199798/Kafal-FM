import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Play,
  Pause,
  Shuffle,
  Heart,
  Disc3,
  Clock,
  ListPlus,
  Trash2,
  User,
  Sparkles,
  Loader2,
  ChevronRight,
  Pencil,
  Check,
  ArrowUp,
  ArrowDown,
  Search,
  Plus,
} from 'lucide-react';
import { LanguageId, Track } from '../data/tracks';
import {
  CatalogAlbum,
  ItunesAlbumLookupResult,
  fetchItunesAlbumMetadata,
  formatAlbumDuration,
  formatTrackClock,
  getRelatedAlbumsForModal,
  hydrateAlbumFromItunes,
} from '../utils/albumGroupingEngine';
import { fetchEnrichedItunesAlbum } from '../utils/freeRecoEnrichment';
import { TasteDnaProfile } from '../utils/playlistTasteAnalyzer';
import { SafeCoverImage } from './SafeCoverImage';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';
import { SmartRecommendationsPanel } from './SmartRecommendationsPanel';

interface AlbumDetailModalProps {
  album: CatalogAlbum | null;
  allScopedAlbums?: CatalogAlbum[];
  allCatalogTracks?: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  isSaved: boolean;
  favorites: string[];
  onClose: () => void;
  onSelectAlbum?: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum, startIndex?: number) => void;
  onShuffleAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum: (album: CatalogAlbum) => void;
  onDeleteCustomAlbum?: (albumId: string) => void;
  onRenameCustomAlbum?: (albumId: string, nextTitle: string) => void;
  onRemoveTrackFromCustomAlbum?: (albumId: string, trackId: string) => void;
  onReorderCustomAlbumTrack?: (albumId: string, fromIndex: number, toIndex: number) => void;
  onSelectArtistByName: (artistName: string, artistId?: string) => void;
  onToggleFavorite: (trackId: string, e: React.MouseEvent) => void;
  onPlayNext?: (track: Track) => void;
  selectedLanguages?: LanguageId[];
  tasteDna?: TasteDnaProfile;
  onAddTrackToCustomAlbum?: (albumId: string, track: Track) => void;
  onPlaySingleTrack?: (track: Track, queue?: Track[]) => void;
}

export const AlbumDetailModal: React.FC<AlbumDetailModalProps> = ({
  album,
  allScopedAlbums = [],
  allCatalogTracks = [],
  currentTrack,
  isPlaying,
  isSaved,
  favorites,
  onClose,
  onSelectAlbum,
  onPlayAlbum,
  onShuffleAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
  onDeleteCustomAlbum,
  onRenameCustomAlbum,
  onRemoveTrackFromCustomAlbum,
  onReorderCustomAlbumTrack,
  onSelectArtistByName,
  onToggleFavorite,
  onPlayNext,
  selectedLanguages = [],
  tasteDna,
  onAddTrackToCustomAlbum,
  onPlaySingleTrack,
}) => {
  const [hydratedAlbum, setHydratedAlbum] = useState<CatalogAlbum | null>(null);
  const [itunesMeta, setItunesMeta] = useState<ItunesAlbumLookupResult | null>(null);
  const [isHydratingLive, setIsHydratingLive] = useState(false);
  const [liveGenre, setLiveGenre] = useState<string | undefined>(undefined);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isAddSongsOpen, setIsAddSongsOpen] = useState(false);
  const [addSongQuery, setAddSongQuery] = useState('');
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!album) {
      setHydratedAlbum(null);
      setItunesMeta(null);
      setIsHydratingLive(false);
      setLiveGenre(undefined);
      return;
    }

    let cancelled = false;
    setHydratedAlbum(album);
    setItunesMeta(null);
    setLiveGenre(undefined);
    setIsRenaming(false);
    setRenameDraft(album.title);
    setConfirmingDelete(false);
    setIsAddSongsOpen(false);
    setAddSongQuery('');

    // Smoothly reset scroll to top when switching albums from bottom shelves
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (!album.isCustomAlbum && !album.isConceptAlbum) {
      setIsHydratingLive(true);

      Promise.all([
        hydrateAlbumFromItunes(album, allCatalogTracks).catch(() => null),
        fetchItunesAlbumMetadata(album.title, album.artist).catch(() => null),
        fetchEnrichedItunesAlbum(album.title, album.artist).catch(() => null),
      ]).then(([hydrationRes, metaRes, enrichedItunesRes]) => {
        if (cancelled) return;
        setIsHydratingLive(false);

        const fallbackCover = enrichedItunesRes?.album?.coverUrl;
        const fallbackYear = enrichedItunesRes?.album?.releaseYear;
        const fallbackGenre = enrichedItunesRes?.album?.genre;

        if (metaRes) {
          setItunesMeta(metaRes);
        } else if (enrichedItunesRes?.album) {
          setItunesMeta({
            collectionName: enrichedItunesRes.album.title,
            artistName: enrichedItunesRes.album.artist,
            artworkUrl600: fallbackCover,
            releaseYear: fallbackYear,
            primaryGenreName: fallbackGenre,
            fetchedAt: enrichedItunesRes.fetchedAt,
          });
        }

        if (hydrationRes?.album) {
          const mergedCover =
            hydrationRes.album.coverUrl ||
            metaRes?.artworkUrl600 ||
            fallbackCover ||
            album.coverUrl;
          setHydratedAlbum({
            ...hydrationRes.album,
            coverUrl: mergedCover,
            releaseYear:
              hydrationRes.album.releaseYear ||
              metaRes?.releaseYear ||
              fallbackYear ||
              album.releaseYear,
          });
          if (hydrationRes.primaryGenreName || fallbackGenre) {
            setLiveGenre(hydrationRes.primaryGenreName || fallbackGenre);
          }
        } else if (metaRes?.artworkUrl600 || fallbackCover) {
          setHydratedAlbum({
            ...album,
            coverUrl: metaRes?.artworkUrl600 || fallbackCover,
            releaseYear: metaRes?.releaseYear || fallbackYear || album.releaseYear,
          });
          if (metaRes?.primaryGenreName || fallbackGenre) {
            setLiveGenre(metaRes?.primaryGenreName || fallbackGenre);
          }
        }
      });
    } else {
      setIsHydratingLive(false);
    }

    return () => {
      cancelled = true;
    };
  }, [album?.id, album?.title, album?.artist, album?.isCustomAlbum, album?.isConceptAlbum]);

  useEffect(() => {
    if (!album) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [album, onClose]);

  const displayAlbum = album?.isCustomAlbum ? album : hydratedAlbum || album;

  const { moreByArtist, similarAlbums } = useMemo(() => {
    if (!displayAlbum) return { moreByArtist: [], similarAlbums: [] };
    return getRelatedAlbumsForModal(displayAlbum, allScopedAlbums);
  }, [displayAlbum, allScopedAlbums]);

  const computedTotalDurationSeconds = useMemo(() => {
    const sumFromTracks = displayAlbum
      ? displayAlbum.tracks.reduce(
          (sum, t) => sum + (Number.isFinite(t.durationSeconds) && t.durationSeconds > 0 ? t.durationSeconds : 0),
          0
        )
      : 0;
    return sumFromTracks > 0 ? sumFromTracks : displayAlbum?.totalDurationSeconds || 0;
  }, [displayAlbum]);

  const addableTracks = useMemo(() => {
    if (!displayAlbum?.isCustomAlbum || !isAddSongsOpen) return [];
    const existingIds = new Set(displayAlbum.tracks.map((t) => t.id));
    const q = addSongQuery.trim().toLowerCase();
    return allCatalogTracks
      .filter((t) => {
        if (existingIds.has(t.id)) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          (t.artist || '').toLowerCase().includes(q) ||
          (t.albumTitle || t.album || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 24);
  }, [displayAlbum, isAddSongsOpen, addSongQuery, allCatalogTracks]);

  if (!album || !displayAlbum) return null;

  const isThisAlbumActive = Boolean(
    currentTrack && displayAlbum.tracks.some((t) => t.id === currentTrack.id)
  );
  const displayCover =
    displayAlbum.coverUrl || itunesMeta?.artworkUrl600 || album.coverUrl;
  const displayYearRaw =
    displayAlbum.releaseYear || itunesMeta?.releaseYear || album.releaseYear;
  const displayYear = displayYearRaw && displayYearRaw > 1900 ? displayYearRaw : 0;
  const trackCountLabel = `${displayAlbum.tracks.length} ${
    displayAlbum.tracks.length === 1 ? 'track' : 'tracks'
  }`;
  const durationLabel =
    computedTotalDurationSeconds > 0 ? formatAlbumDuration(computedTotalDurationSeconds) : '';
  const genreLabel = liveGenre || itunesMeta?.primaryGenreName;

  const badgeLabel = displayAlbum.isCustomAlbum
    ? 'My Album'
    : displayAlbum.isConceptAlbum
      ? 'Curated Album'
      : displayAlbum.albumType;

  const handleCommitRename = () => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameDraft(displayAlbum.title);
      setIsRenaming(false);
      return;
    }
    if (trimmed !== displayAlbum.title && onRenameCustomAlbum) {
      onRenameCustomAlbum(displayAlbum.id, trimmed);
    }
    setIsRenaming(false);
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`${displayAlbum.title} album details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl kafal-surface border border-[var(--border-ink)] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border-ink)]/70 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Disc3 className="w-4 h-4 kafal-accent-text shrink-0" />
            <span className="text-xs font-extrabold uppercase tracking-[0.14em] kafal-text-secondary truncate">
              {[badgeLabel, displayAlbum.language].filter(Boolean).join(' · ')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {displayAlbum.isCustomAlbum && onRenameCustomAlbum && !confirmingDelete && (
              <button
                type="button"
                onClick={() => {
                  setRenameDraft(displayAlbum.title);
                  setIsRenaming((v) => !v);
                }}
                aria-label="Rename album"
                title="Rename album"
                className="w-9 h-9 rounded-full kafal-elevated flex items-center justify-center kafal-text-primary hover:opacity-80 transition-opacity cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            {displayAlbum.isCustomAlbum && onDeleteCustomAlbum && (
              confirmingDelete ? (
                <div className="flex items-center gap-1 bg-red-500/10 border border-red-500/30 rounded-full px-2 py-1">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-2 py-0.5 text-[11px] font-bold kafal-text-secondary cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomAlbum(displayAlbum.id)}
                    className="px-2.5 py-0.5 rounded-full bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Delete custom album"
                  title="Delete custom album"
                  className="w-9 h-9 rounded-full kafal-elevated flex items-center justify-center text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close album view"
              className="w-10 h-10 rounded-full kafal-elevated flex items-center justify-center kafal-text-primary hover:opacity-80 transition-opacity cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-6"
        >
          {/* Album Hero */}
          <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
            {/* Crisp Square Artwork */}
            <div className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-2xl overflow-hidden shrink-0 border border-[var(--border-ink)] shadow-xl bg-[var(--bg-elevated)]">
              <SafeCoverImage
                src={displayCover}
                videoId={displayAlbum.coverYoutubeId}
                alt={displayAlbum.title}
                title={displayAlbum.title}
                artist={displayAlbum.artist}
                className="w-full h-full"
                imgClassName="w-full h-full object-cover"
              />
              {displayAlbum.isCustomAlbum && (
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold tracking-wide inline-flex items-center gap-1 backdrop-blur-sm">
                  <Sparkles className="w-2.5 h-2.5 text-[#FF6B81]" />
                  <span>My Album</span>
                </span>
              )}
            </div>

            {/* Album Identity & Metadata */}
            <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] kafal-accent-text">
                <span>{displayAlbum.albumType}</span>
                {displayYear > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{displayYear}</span>
                  </>
                )}
                {isHydratingLive && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[#FF3B5C] normal-case tracking-normal font-semibold">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Syncing</span>
                    </span>
                  </>
                )}
              </div>

              {isRenaming && displayAlbum.isCustomAlbum ? (
                <div className="flex items-center gap-2 max-w-md mx-auto sm:mx-0">
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitRename();
                      if (e.key === 'Escape') {
                        setRenameDraft(displayAlbum.title);
                        setIsRenaming(false);
                      }
                    }}
                    autoFocus
                    maxLength={80}
                    aria-label="New album title"
                    className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-ink)] text-sm font-bold kafal-text-primary outline-none focus:border-[#FF3B5C]"
                  />
                  <button
                    type="button"
                    onClick={handleCommitRename}
                    aria-label="Save album name"
                    className="h-10 px-3 rounded-xl bg-[#FF3B5C] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              ) : (
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight kafal-text-primary leading-tight break-words">
                  {displayAlbum.title}
                </h2>
              )}

              {displayAlbum.artist && (
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectArtistByName(displayAlbum.artist, displayAlbum.artistId);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-bold kafal-accent-text hover:underline cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 shrink-0" />
                    <span>{displayAlbum.artist}</span>
                  </button>
                </div>
              )}

              {displayAlbum.description && (
                <p className="text-xs kafal-text-secondary leading-relaxed line-clamp-2 max-w-md mx-auto sm:mx-0">
                  {displayAlbum.description}
                </p>
              )}

              <div className="flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold kafal-text-muted pt-0.5 flex-wrap">
                <span>{trackCountLabel}</span>
                {durationLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {durationLabel}
                    </span>
                  </>
                )}
                {genreLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{genreLabel}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Primary Action Row */}
          <div className="flex items-center justify-center sm:justify-start gap-2.5 flex-wrap">
            <button
              type="button"
              disabled={displayAlbum.tracks.length === 0}
              onClick={() => {
                if (isThisAlbumActive && isPlaying) {
                  onTogglePlayPause();
                } else {
                  onPlayAlbum(displayAlbum, 0);
                }
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#FF3B5C] hover:brightness-110 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-md transition-all cursor-pointer kafal-press disabled:opacity-45"
            >
              {isThisAlbumActive && isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={displayAlbum.tracks.length === 0}
              onClick={() => onShuffleAlbum(displayAlbum)}
              className="min-h-[44px] px-4 py-2.5 rounded-full kafal-elevated border border-[var(--border-hairline)] kafal-text-primary text-sm font-bold inline-flex items-center gap-2 hover:border-[var(--accent-primary)] transition-colors cursor-pointer kafal-press disabled:opacity-45"
            >
              <Shuffle className="w-4 h-4 kafal-accent-text" />
              <span>Shuffle</span>
            </button>

            {displayAlbum.isCustomAlbum && onAddTrackToCustomAlbum && (
              <button
                type="button"
                onClick={() => setIsAddSongsOpen((v) => !v)}
                className={`min-h-[44px] px-4 py-2.5 rounded-full border text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer kafal-press ${
                  isAddSongsOpen
                    ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF3B5C]'
                    : 'kafal-elevated border-[var(--border-hairline)] kafal-text-primary hover:border-[#FF3B5C]/40'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>Add Songs</span>
              </button>
            )}

            {!displayAlbum.isCustomAlbum && (
              <button
                type="button"
                onClick={() => onToggleSaveAlbum(displayAlbum)}
                aria-pressed={isSaved}
                className={`min-h-[44px] px-4 py-2.5 rounded-full border text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer kafal-press ${
                  isSaved
                    ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF3B5C]'
                    : 'kafal-elevated border-[var(--border-hairline)] kafal-text-primary hover:border-[#FF3B5C]/40'
                }`}
              >
                <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Saved' : 'Save Album'}</span>
              </button>
            )}
          </div>

          {/* Searchable Add Songs Picker (Custom Albums) */}
          {displayAlbum.isCustomAlbum && isAddSongsOpen && onAddTrackToCustomAlbum && (
            <div className="rounded-2xl border border-[var(--border-ink)] bg-[var(--bg-elevated)]/70 p-3 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={addSongQuery}
                  onChange={(e) => setAddSongQuery(e.target.value)}
                  placeholder="Search songs to add..."
                  className="w-full h-9 pl-9 pr-8 rounded-xl kafal-surface border border-[var(--border-hairline)] text-xs font-medium kafal-text-primary outline-none focus:border-[#FF3B5C]"
                />
                {addSongQuery && (
                  <button
                    type="button"
                    onClick={() => setAddSongQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 kafal-text-muted cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-ink)]/35">
                {addableTracks.length === 0 ? (
                  <p className="py-4 text-center text-xs kafal-text-muted">
                    No matching songs available to add.
                  </p>
                ) : (
                  addableTracks.map((candidate) => (
                    <div
                      key={candidate.id}
                      className="flex items-center justify-between gap-2 py-2 px-1"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold kafal-text-primary truncate">
                          {candidate.title}
                        </p>
                        <p className="text-[11px] kafal-text-secondary truncate">
                          {candidate.artist}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddTrackToCustomAlbum(displayAlbum.id, candidate)}
                        className="h-7 px-2.5 rounded-full bg-[#FF3B5C] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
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

          {/* Numbered Tracklist (01, 02, 03 ... 15) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-2 pb-1 text-[11px] font-extrabold uppercase tracking-[0.14em] kafal-text-muted border-b border-[var(--border-ink)]/50">
              <span># · Full Tracklist ({displayAlbum.tracks.length})</span>
              <span>Duration</span>
            </div>

            <div className="divide-y divide-[var(--border-ink)]/35">
              {displayAlbum.tracks.map((track, index) => {
                const isCurrent = currentTrack?.id === track.id;
                const isTrackLiked = favorites.includes(track.id);
                const displayNumber = String(track.trackNumber ?? index + 1).padStart(
                  2,
                  '0'
                );

                return (
                  <div
                    key={`${displayAlbum.id}_${track.id}_${index}`}
                    className={`group flex items-center gap-3 px-2.5 py-2.5 rounded-xl transition-colors ${
                      isCurrent
                        ? 'bg-[#FF3B5C]/14'
                        : 'hover:bg-[var(--bg-elevated)]/70'
                    }`}
                  >
                    {/* Track Number or Active Equalizer */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isCurrent) {
                          onTogglePlayPause();
                        } else {
                          onPlayAlbum(displayAlbum, index);
                        }
                      }}
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label={`Play track ${displayNumber}: ${track.title}`}
                    >
                      {isCurrent ? (
                        <AnimatedEqualizerIcon
                          isPlaying={isPlaying}
                          size="sm"
                          barClassName="bg-[#FF3B5C]"
                        />
                      ) : (
                        <span className="font-mono text-xs font-bold tabular-nums kafal-text-muted group-hover:kafal-accent-text">
                          {displayNumber}
                        </span>
                      )}
                    </button>

                    {/* Track Title & Artist */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isCurrent) {
                          onTogglePlayPause();
                        } else {
                          onPlayAlbum(displayAlbum, index);
                        }
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p
                        className={`font-display text-sm font-bold truncate ${
                          isCurrent
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-primary'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-xs kafal-text-secondary truncate">
                        {track.artist}
                        {track.subgenre ? ` · ${track.subgenre}` : ''}
                      </p>
                    </button>

                    {/* Actions + Duration */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      {displayAlbum.isCustomAlbum && onReorderCustomAlbumTrack && (
                        <>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderCustomAlbumTrack(displayAlbum.id, index, index - 1);
                            }}
                            title="Move up"
                            aria-label={`Move ${track.title} up`}
                            className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-accent-text hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === displayAlbum.tracks.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderCustomAlbumTrack(displayAlbum.id, index, index + 1);
                            }}
                            title="Move down"
                            aria-label={`Move ${track.title} down`}
                            className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-accent-text hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {onPlayNext && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayNext(track);
                          }}
                          title="Play Next"
                          aria-label={`Play ${track.title} next`}
                          className="w-8 h-8 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-accent-text hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>
                      )}

                      {displayAlbum.isCustomAlbum && onRemoveTrackFromCustomAlbum && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveTrackFromCustomAlbum(displayAlbum.id, track.id);
                          }}
                          title="Remove from album"
                          aria-label={`Remove ${track.title} from album`}
                          className="w-8 h-8 rounded-full flex items-center justify-center kafal-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => onToggleFavorite(track.id, e)}
                        title={isTrackLiked ? 'Remove from Liked' : 'Like song'}
                        aria-label={
                          isTrackLiked
                            ? `Unlike ${track.title}`
                            : `Like ${track.title}`
                        }
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isTrackLiked
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-muted hover:text-[#FF3B5C]'
                        }`}
                      >
                        <Heart
                          className={`w-4 h-4 ${isTrackLiked ? 'fill-current' : ''}`}
                        />
                      </button>

                      <span className="w-10 text-right font-mono text-xs tabular-nums kafal-text-muted">
                        {formatTrackClock(track.durationSeconds)}
                      </span>
                    </div>
                  </div>
                );
              })}
              {displayAlbum.tracks.length === 0 && (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs font-semibold kafal-text-secondary">
                    No songs in this album yet.
                  </p>
                  {displayAlbum.isCustomAlbum && onAddTrackToCustomAlbum && (
                    <button
                      type="button"
                      onClick={() => setIsAddSongsOpen(true)}
                      className="h-9 px-4 rounded-full bg-[#FF3B5C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Songs</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* SMART RECOMMENDATIONS FOR CUSTOM ALBUMS (1-tap + Add) */}
          {displayAlbum.isCustomAlbum && onAddTrackToCustomAlbum && (
            <SmartRecommendationsPanel
              collectionName={displayAlbum.title}
              collectionTracks={displayAlbum.tracks}
              candidatePool={allCatalogTracks}
              selectedLanguages={selectedLanguages}
              globalDna={tasteDna}
              currentTrackId={currentTrack?.id || null}
              isPlaying={isPlaying}
              onAddTrack={(recTrack) =>
                onAddTrackToCustomAlbum(displayAlbum.id, recTrack)
              }
              onPlayTrack={(recTrack, recQueue) => {
                if (onPlaySingleTrack) {
                  onPlaySingleTrack(recTrack, recQueue);
                } else {
                  onPlayAlbum(
                    {
                      ...displayAlbum,
                      tracks: recQueue,
                    },
                    Math.max(
                      0,
                      recQueue.findIndex((t) => t.id === recTrack.id)
                    )
                  );
                }
              }}
              onTogglePlayPause={onTogglePlayPause}
            />
          )}

          {/* BOTTOM SHELF 1: More by [Artist] (strictly within selectedLanguages) */}
          {moreByArtist.length > 0 && (
            <section
              aria-label={`More albums by ${displayAlbum.artist}`}
              className="pt-3 border-t border-[var(--border-ink)]/50 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-extrabold tracking-tight kafal-text-primary truncate">
                    More from {displayAlbum.artist}
                  </h3>
                  <p className="text-[11px] kafal-text-muted">
                    Full releases & collections in your selected languages
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelectArtistByName(displayAlbum.artist, displayAlbum.artistId);
                    onClose();
                  }}
                  className="text-xs font-bold kafal-accent-text inline-flex items-center gap-0.5 shrink-0 hover:underline cursor-pointer"
                >
                  <span>Artist</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none">
                {moreByArtist.map((relAlbum) => {
                  const isRelActive = Boolean(
                    currentTrack &&
                      relAlbum.tracks.some((t) => t.id === currentTrack.id)
                  );
                  return (
                    <button
                      key={relAlbum.id}
                      type="button"
                      onClick={() => onSelectAlbum?.(relAlbum)}
                      className={`group w-[132px] sm:w-[144px] shrink-0 snap-start text-left rounded-3xl p-2 kafal-elevated/60 hover:bg-[var(--bg-elevated)] border transition-all cursor-pointer ${
                        isRelActive
                          ? 'border-[#FF3B5C] ring-1 ring-[#FF3B5C]/25'
                          : 'border-[var(--border-hairline)] hover:border-[#FF3B5C]/45'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-hairline)] mb-2">
                        <SafeCoverImage
                          src={relAlbum.coverUrl}
                          videoId={relAlbum.coverYoutubeId}
                          alt={relAlbum.title}
                          title={relAlbum.title}
                          artist={relAlbum.artist}
                          loading="lazy"
                          isActive={isRelActive}
                          isPlaying={isPlaying && isRelActive}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <p
                        className={`font-display text-xs font-bold truncate leading-snug px-0.5 ${
                          isRelActive
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-primary'
                        }`}
                      >
                        {relAlbum.title}
                      </p>
                      <p className="text-[11px] kafal-text-muted truncate mt-0.5 px-0.5">
                        {relAlbum.albumType} · {relAlbum.tracks.length}{' '}
                        {relAlbum.tracks.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* BOTTOM SHELF 2: Fans Also Listen To (Similar Albums strictly within selectedLanguages) */}
          {similarAlbums.length > 0 && (
            <section
              aria-label="Fans also listen to similar albums"
              className="pt-3 border-t border-[var(--border-hairline)] space-y-3"
            >
              <div className="min-w-0">
                <h3 className="font-display text-base font-extrabold tracking-tight kafal-text-primary">
                  Fans also like
                </h3>
                <p className="text-[11px] kafal-text-muted">
                  Similar {displayAlbum.language} &amp; peer-artist albums
                </p>
              </div>

              <div className="flex items-stretch gap-3 overflow-x-auto pb-2 snap-x snap-mandatory scrollbar-none">
                {similarAlbums.map((simAlbum) => {
                  const isSimActive = Boolean(
                    currentTrack &&
                      simAlbum.tracks.some((t) => t.id === currentTrack.id)
                  );
                  return (
                    <button
                      key={simAlbum.id}
                      type="button"
                      onClick={() => onSelectAlbum?.(simAlbum)}
                      className={`group w-[132px] sm:w-[144px] shrink-0 snap-start text-left rounded-3xl p-2 kafal-elevated/60 hover:bg-[var(--bg-elevated)] border transition-all cursor-pointer ${
                        isSimActive
                          ? 'border-[#FF3B5C] ring-1 ring-[#FF3B5C]/25'
                          : 'border-[var(--border-hairline)] hover:border-[#FF3B5C]/45'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-hairline)] mb-2">
                        <SafeCoverImage
                          src={simAlbum.coverUrl}
                          videoId={simAlbum.coverYoutubeId}
                          alt={simAlbum.title}
                          title={simAlbum.title}
                          artist={simAlbum.artist}
                          loading="lazy"
                          isActive={isSimActive}
                          isPlaying={isPlaying && isSimActive}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <p
                        className={`font-display text-xs font-bold truncate leading-snug px-0.5 ${
                          isSimActive
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-primary'
                        }`}
                      >
                        {simAlbum.title}
                      </p>
                      <p className="text-[11px] kafal-text-secondary truncate mt-0.5 px-0.5">
                        {simAlbum.artist} · {simAlbum.tracks.length}{' '}
                        {simAlbum.tracks.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Optional iTunes Copyright / Release Footnote (only when real metadata exists) */}
          {(itunesMeta?.copyright || displayAlbum.label || displayAlbum.language) && (
            <div className="pt-2 pb-1 text-[11px] kafal-text-muted flex items-center justify-between gap-2 flex-wrap border-t border-[var(--border-ink)]/35">
              <span>
                {itunesMeta?.copyright ||
                  [
                    displayYear > 0 ? `© ${displayYear}` : '',
                    displayAlbum.artist,
                    displayAlbum.label,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
              </span>
              {displayAlbum.language && <span>{displayAlbum.language}</span>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
