import React, { useMemo, useState } from 'react';
import {
  Play,
  Pause,
  ChevronRight,
  Plus,
  Heart,
  Sparkles,
  ArrowLeft,
  Clock,
} from 'lucide-react';
import {
  CatalogAlbum,
  formatCompactAlbumDuration,
} from '../utils/albumGroupingEngine';
import { SafeCoverImage } from './SafeCoverImage';

interface TopAlbumsShelfProps {
  albums: CatalogAlbum[];
  totalAlbumCount?: number;
  currentTrackId?: string | null;
  isPlaying: boolean;
  savedAlbumIds?: string[];
  languageLabel?: string;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum?: (album: CatalogAlbum) => void;
  onCreateAlbum?: () => void;
  onViewAllAlbums?: () => void;
}

export const TopAlbumsShelf: React.FC<TopAlbumsShelfProps> = ({
  albums,
  currentTrackId,
  isPlaying,
  savedAlbumIds = [],
  onOpenAlbum,
  onPlayAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
  onCreateAlbum,
  onViewAllAlbums,
}) => {
  if (!albums || albums.length === 0) return null;

  const savedSet = new Set(savedAlbumIds);

  return (
    <section className="space-y-4" aria-label="Top Albums and EPs">
      {/* Clean Borderless Editorial Header */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white truncate">
          Top Albums &amp; EPs
        </h2>

        <div className="flex items-center gap-3 shrink-0">
          {onCreateAlbum && (
            <button
              type="button"
              onClick={onCreateAlbum}
              className="text-xs font-semibold text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create</span>
            </button>
          )}
          {onViewAllAlbums && (
            <button
              type="button"
              onClick={onViewAllAlbums}
              className="text-xs font-semibold text-[#10B981] hover:text-[#34D399] inline-flex items-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>See all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Borderless Horizontal Carousel Directly on #09090B */}
      <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 pr-4 flex items-start gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6">
        {albums.map((album, idx) => {
          const isAlbumActive = Boolean(
            currentTrackId && album.tracks.some((t) => t.id === currentTrackId)
          );
          const isAlbumPlayingNow = isPlaying && isAlbumActive;
          const isSaved = Boolean(album.isCustomAlbum || savedSet.has(album.id));
          const leadTrackTitle = album.tracks[0]?.title || '';
          const fallbackCandidates = album.tracks.slice(0, 6).map((t) => ({
            title: t.title,
            artist: t.artist,
          }));

          return (
            <div
              key={album.id}
              onClick={() => onOpenAlbum(album)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenAlbum(album);
                }
              }}
              className="group w-[148px] sm:w-[168px] shrink-0 snap-start text-left flex flex-col gap-2 cursor-pointer"
            >
              {/* Crisp Soft-Rounded Square Cover Art */}
              <div className="relative aspect-square w-full rounded-[22px] overflow-hidden bg-[#F7F7F8] dark:bg-[#141417] shadow-[0_14px_28px_-16px_rgba(9,9,11,0.28)] dark:shadow-[0_16px_32px_-16px_rgba(0,0,0,0.75)]">
                <SafeCoverImage
                  trackId={album.id}
                  uniqueOwnerId={`album:${album.id}`}
                  src={album.coverUrl || album.tracks[0]?.thumbnailUrl}
                  videoId={album.coverYoutubeId || album.tracks[0]?.youtubeId}
                  alt={album.title}
                  title={album.title}
                  artist={album.artist}
                  fallbackQueryTitle={leadTrackTitle}
                  fallbackCandidates={fallbackCandidates}
                  artworkKind="album"
                  loading={idx < 6 ? 'eager' : 'lazy'}
                  fetchPriority={idx < 6 ? 'high' : 'auto'}
                  isActive={isAlbumActive}
                  isPlaying={isAlbumPlayingNow}
                  className="w-full h-full aspect-square"
                  imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                />

                {album.isCustomAlbum && (
                  <span
                    aria-label="Custom album"
                    className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/65 text-[#10B981] flex items-center justify-center backdrop-blur-sm"
                  >
                    <Sparkles className="w-3 h-3" />
                  </span>
                )}

                {onToggleSaveAlbum && !album.isCustomAlbum && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSaveAlbum(album);
                    }}
                    aria-label={
                      isSaved
                        ? `Remove ${album.title} from Saved Albums`
                        : `Save ${album.title}`
                    }
                    className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-[#10B981] text-white'
                        : 'bg-black/50 text-white/85 hover:bg-black/75'
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isAlbumPlayingNow) {
                      onTogglePlayPause();
                    } else {
                      onPlayAlbum(album);
                    }
                  }}
                  aria-label={
                    isAlbumPlayingNow
                      ? `Pause ${album.title}`
                      : `Play ${album.title}`
                  }
                  className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#10B981] text-white flex items-center justify-center shadow-lg opacity-95 group-hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                >
                  {isAlbumPlayingNow ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                  )}
                </button>
              </div>

              {/* Clean Two-Line Max Caption */}
              <div className="min-w-0 space-y-0.5">
                <p
                  className={`text-[13.5px] font-semibold truncate leading-snug ${
                    isAlbumActive ? 'text-[#059669] dark:text-[#10B981]' : 'text-[#09090B] dark:text-white'
                  }`}
                >
                  {album.title}
                </p>
                <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate leading-snug">
                  {album.artist}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface AlbumsHubBrowserProps {
  albums: CatalogAlbum[];
  savedAlbumIds: string[];
  currentTrackId?: string | null;
  isPlaying: boolean;
  languageSummary: string;
  onBack: () => void;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum: (album: CatalogAlbum) => void;
  onCreateAlbum: () => void;
}

export const AlbumsHubBrowser: React.FC<AlbumsHubBrowserProps> = ({
  albums,
  savedAlbumIds,
  currentTrackId,
  isPlaying,
  languageSummary,
  onBack,
  onOpenAlbum,
  onPlayAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
  onCreateAlbum,
}) => {
  const [filterMode, setFilterMode] = useState<
    'all' | 'artist' | 'curated' | 'custom' | 'saved'
  >('all');

  const savedSet = useMemo(() => new Set(savedAlbumIds), [savedAlbumIds]);

  const filtered = useMemo(() => {
    switch (filterMode) {
      case 'artist':
        return albums.filter((a) => !a.isConceptAlbum && !a.isCustomAlbum);
      case 'curated':
        return albums.filter((a) => Boolean(a.isConceptAlbum));
      case 'custom':
        return albums.filter((a) => Boolean(a.isCustomAlbum));
      case 'saved':
        return albums.filter(
          (a) => Boolean(a.isCustomAlbum) || savedSet.has(a.id)
        );
      default:
        return albums;
    }
  }, [albums, filterMode, savedSet]);

  return (
    <section className="space-y-6 animate-fade-in-up" aria-label="Albums Hub">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-3.5 rounded-full kafal-glass-tile text-xs font-semibold text-[#09090B] dark:text-white inline-flex items-center gap-1.5 hover:border-[#10B981]/45 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white truncate">
              Albums &amp; EPs
            </h1>
            <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
              {albums.length} releases · {languageSummary}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onCreateAlbum}
          className="min-h-[40px] px-4 rounded-full bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4" />
          <span>Create Album</span>
        </button>
      </div>

      {/* Single-line filter pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: `All (${albums.length})` },
            { id: 'artist', label: 'Artist Albums' },
            { id: 'curated', label: 'Curated EPs' },
            { id: 'saved', label: `Saved (${savedAlbumIds.length})` },
            { id: 'custom', label: 'My Albums' },
          ] as const
        ).map((tab) => {
          const active = filterMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id)}
              className={`min-h-[36px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                active
                  ? 'bg-[#10B981] text-white shadow-[0_6px_18px_-4px_rgba(16, 185, 129,0.5)]'
                  : 'kafal-glass-tile text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl kafal-soft-glass p-8 text-center space-y-3">
          <p className="font-display font-bold text-base text-[#09090B] dark:text-white">
            No albums in this view yet
          </p>
          <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] max-w-sm mx-auto">
            Save any release or create a custom album from your favorite tracks.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5">
          {filtered.map((album) => {
            const isAlbumActive = Boolean(
              currentTrackId &&
                album.tracks.some((t) => t.id === currentTrackId)
            );
            const isAlbumPlayingNow = isPlaying && isAlbumActive;
            const isSaved = Boolean(
              album.isCustomAlbum || savedSet.has(album.id)
            );
            const leadTrackTitle = album.tracks[0]?.title || '';
            const fallbackCandidates = album.tracks.slice(0, 6).map((t) => ({
              title: t.title,
              artist: t.artist,
            }));

            return (
              <div
                key={album.id}
                onClick={() => onOpenAlbum(album)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenAlbum(album);
                  }
                }}
                className="group text-left flex flex-col gap-2 cursor-pointer"
              >
                <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#F7F7F8] dark:bg-[#141417]">
                  <SafeCoverImage
                    trackId={album.id}
                    uniqueOwnerId={`album-hub:${album.id}`}
                    src={album.coverUrl}
                    videoId={album.coverYoutubeId}
                    alt={album.title}
                    title={album.title}
                    artist={album.artist}
                    fallbackQueryTitle={leadTrackTitle}
                    fallbackCandidates={fallbackCandidates}
                    artworkKind="album"
                    isActive={isAlbumActive}
                    isPlaying={isAlbumPlayingNow}
                    className="w-full h-full aspect-square"
                    imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                  />

                  {!album.isCustomAlbum && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSaveAlbum(album);
                      }}
                      aria-label={isSaved ? 'Unsave album' : 'Save album'}
                      className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-[#10B981] text-white'
                          : 'bg-black/50 text-white/85 hover:bg-black/75'
                      }`}
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`}
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isAlbumPlayingNow) {
                        onTogglePlayPause();
                      } else {
                        onPlayAlbum(album);
                      }
                    }}
                    aria-label={isAlbumPlayingNow ? 'Pause album' : 'Play album'}
                    className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#10B981] text-white flex items-center justify-center shadow-lg cursor-pointer hover:scale-105 transition-transform"
                  >
                    {isAlbumPlayingNow ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                    )}
                  </button>
                </div>

                <div className="min-w-0 space-y-0.5">
                  <p
                    className={`text-sm font-semibold truncate ${
                      isAlbumActive ? 'text-[#059669] dark:text-[#10B981]' : 'text-[#09090B] dark:text-white'
                    }`}
                  >
                    {album.title}
                  </p>
                  <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
                    {album.artist}
                  </p>
                  <p className="text-[11px] text-[#71717A] kafal-tabular inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {album.tracks.length} tracks ·{' '}
                      {formatCompactAlbumDuration(album.totalDurationSeconds)}
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
