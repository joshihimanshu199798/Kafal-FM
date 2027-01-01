import React, { useCallback, useMemo, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  Radio,
  RotateCcw,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { CatalogAlbum } from '../utils/albumGroupingEngine';
import {
  PersonalizationBundle,
  PersonalizedAlbumItem,
  PersonalizedAlbumShelf,
  PersonalizedSongItem,
  PersonalizedSongShelf,
} from '../utils/personalizationEngine';
import { TrackArtwork } from './TrackArtwork';
import { TrackCardQuickMenu } from './TrackCardQuickMenu';

interface PersonalizedDiscoveryHubProps {
  bundle: PersonalizationBundle;
  isLoading?: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  favorites: string[];
  savedAlbumIds: string[];
  hiddenTrackIds?: Set<string> | string[];
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
  onPlayNext?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onNotInterested?: (track: Track) => void;
  onRestoreHiddenTracks?: () => void;
  onSavePlaylist: (title: string, tracks: Track[]) => void;
  onRefreshDiscoverWeekly?: () => void;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onToggleSaveAlbum: (albumId: string) => void;
}

type ExploreShelfFilter = 'all' | 'for-you' | 'albums' | 'new';

const FILTER_TABS: Array<{ id: ExploreShelfFilter; label: string }> = [
  { id: 'all', label: 'All Picks' },
  { id: 'for-you', label: 'For You' },
  { id: 'albums', label: 'Albums' },
  { id: 'new', label: 'New Releases' },
];

const SongCard = React.memo(function SongCard({
  item,
  shelfQueue,
  isCurrent,
  isPlaying,
  isLiked,
  eagerLoad = false,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onNotInterested,
}: {
  item: PersonalizedSongItem;
  shelfQueue: Track[];
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  eagerLoad?: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
  onPlayNext?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onNotInterested?: (track: Track) => void;
}) {
  const { track, reason } = item;

  const handlePlayNext = useCallback(() => {
    onPlayNext?.(track);
  }, [onPlayNext, track]);

  const handleAddToQueue = useCallback(() => {
    onAddToQueue?.(track);
  }, [onAddToQueue, track]);

  const handleNotInterested = useCallback(() => {
    onNotInterested?.(track);
  }, [onNotInterested, track]);

  return (
    <div className="w-[162px] sm:w-[178px] shrink-0 snap-start group">
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (isCurrent) {
            onTogglePlayPause();
          } else {
            onPlayTrack(track, shelfQueue);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (isCurrent) onTogglePlayPause();
            else onPlayTrack(track, shelfQueue);
          }
        }}
        className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-hairline)] cursor-pointer kafal-press"
      >
        <TrackArtwork
          trackId={track.id}
          videoId={track.youtubeId}
          thumbnailUrl={track.thumbnailUrl}
          alt={track.title}
          artist={track.artist}
          variant="card"
          loading={eagerLoad ? 'eager' : 'lazy'}
          fetchPriority={eagerLoad ? 'high' : 'auto'}
          isActive={isCurrent}
          isPlaying={isPlaying}
          showEqualizer={isCurrent}
          className="w-full h-full"
        />
        <button
          type="button"
          aria-label={
            isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (isCurrent) onTogglePlayPause();
            else onPlayTrack(track, shelfQueue);
          }}
          className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--accent-primary)] text-white shadow-lg flex items-center justify-center transition-all cursor-pointer ${
            isCurrent ? 'opacity-100 scale-100' : 'opacity-95 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="pt-2 flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p
            className={`text-[13px] font-bold line-clamp-2 leading-snug break-words ${
              isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
            }`}
          >
            {track.title}
          </p>
          <p className="text-[11px] kafal-text-secondary truncate leading-tight">
            {track.artist}
          </p>
          <p className="text-[10.5px] kafal-text-muted line-clamp-2 leading-snug break-words">
            {reason}
          </p>
        </div>
        <div className="flex items-center shrink-0 -mr-1.5 -mt-0.5">
          <button
            type="button"
            aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
            onClick={() => onToggleFavorite(track.id)}
            className={`w-7 h-7 flex items-center justify-center rounded-full shrink-0 cursor-pointer transition-colors ${
              isLiked
                ? 'text-[var(--accent-primary)]'
                : 'kafal-text-muted hover:kafal-text-primary'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
          </button>
          <TrackCardQuickMenu
            trackTitle={track.title}
            onPlayNext={onPlayNext ? handlePlayNext : undefined}
            onAddToQueue={onAddToQueue ? handleAddToQueue : undefined}
            onNotInterested={onNotInterested ? handleNotInterested : undefined}
          />
        </div>
      </div>
    </div>
  );
});

const AlbumCard = React.memo(function AlbumCard({
  item,
  isSaved,
  isAlbumActive,
  isPlaying,
  onOpenAlbum,
  onPlayAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
}: {
  item: PersonalizedAlbumItem;
  isSaved: boolean;
  isAlbumActive: boolean;
  isPlaying: boolean;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum: (albumId: string) => void;
}) {
  const { album, reason } = item;

  return (
    <div className="w-[168px] sm:w-[184px] shrink-0 snap-start group">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpenAlbum(album)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenAlbum(album);
          }
        }}
        className="relative aspect-square w-full rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border border-[var(--border-hairline)] cursor-pointer kafal-press"
      >
        <TrackArtwork
          trackId={album.tracks[0]?.id}
          uniqueOwnerId={`palbum:${album.id}`}
          videoId={album.coverYoutubeId || album.tracks[0]?.youtubeId}
          thumbnailUrl={album.coverUrl || album.tracks[0]?.thumbnailUrl}
          alt={album.title}
          artist={album.artist}
          artworkKind="album"
          variant="card"
          loading="lazy"
          fetchPriority="auto"
          className="w-full h-full"
        />
        <button
          type="button"
          aria-label={
            isAlbumActive && isPlaying ? `Pause ${album.title}` : `Play ${album.title}`
          }
          onClick={(e) => {
            e.stopPropagation();
            if (isAlbumActive) onTogglePlayPause();
            else onPlayAlbum(album);
          }}
          className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--accent-primary)] text-white shadow-lg flex items-center justify-center transition-all cursor-pointer ${
            isAlbumActive ? 'opacity-100' : 'opacity-95 sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          {isAlbumActive && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      <div className="pt-2 flex items-start justify-between gap-1.5">
        <button
          type="button"
          onClick={() => onOpenAlbum(album)}
          className="min-w-0 flex-1 text-left cursor-pointer space-y-0.5"
        >
          <p className="text-[13px] font-bold kafal-text-primary line-clamp-2 leading-snug break-words">
            {album.title}
          </p>
          <p className="text-[11px] kafal-text-secondary truncate leading-tight">
            {album.artist} · {album.releaseYear}
          </p>
          <p className="text-[10.5px] kafal-text-muted line-clamp-2 leading-snug break-words">
            {album.tracks.length} {album.tracks.length === 1 ? 'track' : 'tracks'} · {reason}
          </p>
        </button>
        <button
          type="button"
          aria-label={isSaved ? `Remove ${album.title} from Vault` : `Save ${album.title}`}
          onClick={() => onToggleSaveAlbum(album.id)}
          className={`min-w-[36px] min-h-[36px] -mr-1.5 -mt-1 flex items-center justify-center rounded-full shrink-0 cursor-pointer transition-colors ${
            isSaved
              ? 'text-[var(--accent-primary)]'
              : 'kafal-text-muted hover:kafal-text-primary'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
});

const SongShelfRow = React.memo(function SongShelfRow({
  shelf,
  currentTrackId,
  isPlaying,
  favoriteSet,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onNotInterested,
}: {
  shelf: PersonalizedSongShelf;
  currentTrackId: string | null;
  isPlaying: boolean;
  favoriteSet: Set<string>;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
  onPlayNext?: (track: Track) => void;
  onAddToQueue?: (track: Track) => void;
  onNotInterested?: (track: Track) => void;
}) {
  const shelfQueue = useMemo(() => shelf.items.map((i) => i.track), [shelf.items]);

  return (
    <section aria-label={shelf.title} className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display font-extrabold text-[17px] sm:text-lg kafal-text-primary tracking-tight truncate">
            {shelf.title}
          </h3>
          <p className="text-xs kafal-text-secondary truncate mt-0.5">
            {shelf.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (shelfQueue[0]) onPlayTrack(shelfQueue[0], shelfQueue);
          }}
          className="text-xs font-bold kafal-accent-text hover:underline whitespace-nowrap min-h-[36px] px-1 flex items-center cursor-pointer"
        >
          Play all
        </button>
      </div>

      <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1">
        {shelf.items.map((item) => (
          <SongCard
            key={`${shelf.id}-${item.track.id}`}
            item={item}
            shelfQueue={shelfQueue}
            isCurrent={currentTrackId === item.track.id}
            isPlaying={isPlaying}
            isLiked={favoriteSet.has(item.track.id)}
            onPlayTrack={onPlayTrack}
            onTogglePlayPause={onTogglePlayPause}
            onToggleFavorite={onToggleFavorite}
            onPlayNext={onPlayNext}
            onAddToQueue={onAddToQueue}
            onNotInterested={onNotInterested}
          />
        ))}
      </div>
    </section>
  );
});

const AlbumShelfRow = React.memo(function AlbumShelfRow({
  shelf,
  currentTrackId,
  isPlaying,
  savedAlbumSet,
  onOpenAlbum,
  onPlayAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
}: {
  shelf: PersonalizedAlbumShelf;
  currentTrackId: string | null;
  isPlaying: boolean;
  savedAlbumSet: Set<string>;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum: (albumId: string) => void;
}) {
  return (
    <section aria-label={shelf.title} className="space-y-3">
      <div className="min-w-0">
        <h3 className="font-display font-extrabold text-[17px] sm:text-lg kafal-text-primary tracking-tight truncate">
          {shelf.title}
        </h3>
        <p className="text-xs kafal-text-secondary truncate mt-0.5">
          {shelf.subtitle}
        </p>
      </div>

      <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1">
        {shelf.items.map((item) => (
          <AlbumCard
            key={`${shelf.id}-${item.album.id}`}
            item={item}
            isSaved={savedAlbumSet.has(item.album.id)}
            isAlbumActive={Boolean(
              currentTrackId && item.album.tracks.some((t) => t.id === currentTrackId)
            )}
            isPlaying={isPlaying}
            onOpenAlbum={onOpenAlbum}
            onPlayAlbum={onPlayAlbum}
            onTogglePlayPause={onTogglePlayPause}
            onToggleSaveAlbum={onToggleSaveAlbum}
          />
        ))}
      </div>
    </section>
  );
});

export const PersonalizedDiscoveryHub: React.FC<PersonalizedDiscoveryHubProps> = React.memo(({
  bundle,
  isLoading = false,
  currentTrackId,
  isPlaying,
  favorites,
  savedAlbumIds,
  hiddenTrackIds,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onNotInterested,
  onRestoreHiddenTracks,
  onOpenAlbum,
  onPlayAlbum,
  onToggleSaveAlbum,
}) => {
  const [filter, setFilter] = useState<ExploreShelfFilter>('all');
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const savedAlbumSet = useMemo(() => new Set(savedAlbumIds), [savedAlbumIds]);
  const hiddenTrackSet = useMemo(() => {
    if (!hiddenTrackIds) return null;
    if (hiddenTrackIds instanceof Set) {
      return hiddenTrackIds.size > 0 ? hiddenTrackIds : null;
    }
    return hiddenTrackIds.length > 0 ? new Set(hiddenTrackIds) : null;
  }, [hiddenTrackIds]);
  const hiddenCount = hiddenTrackSet ? hiddenTrackSet.size : 0;

  const visibleReleaseRadarItems = useMemo(() => {
    if (!hiddenTrackSet) return bundle.releaseRadar.items;
    return bundle.releaseRadar.items.filter((i) => !hiddenTrackSet.has(i.track.id));
  }, [bundle.releaseRadar.items, hiddenTrackSet]);

  const rrTracks = useMemo(
    () => visibleReleaseRadarItems.map((i) => i.track),
    [visibleReleaseRadarItems]
  );

  const visibleSongShelves = useMemo(() => {
    if (filter === 'albums') return [];
    const rest = bundle.songShelves.filter(
      (s) => s.id !== 'discover-weekly' && s.id !== 'release-radar'
    );
    const scoped =
      filter === 'new'
        ? rest.filter((s) => s.id === 'new-releases-language')
        : rest;
    if (!hiddenTrackSet) return scoped;
    return scoped
      .map((shelf) => {
        const items = shelf.items.filter((i) => !hiddenTrackSet.has(i.track.id));
        return items.length === shelf.items.length ? shelf : { ...shelf, items };
      })
      .filter((shelf) => shelf.items.length > 0);
  }, [bundle.songShelves, filter, hiddenTrackSet]);

  const visibleAlbumShelves = useMemo(() => {
    if (filter === 'for-you') return [];
    if (filter === 'new') {
      return bundle.albumShelves.filter((s) => s.id === 'albums-new-for-you');
    }
    return bundle.albumShelves;
  }, [bundle.albumShelves, filter]);

  const hasAnyContent =
    rrTracks.length > 0 ||
    visibleSongShelves.length > 0 ||
    visibleAlbumShelves.length > 0;

  if (isLoading && !hasAnyContent) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading personalized recommendations">
        {[0, 1].map((row) => (
          <div key={row} className="space-y-3">
            <div className="h-5 w-44 rounded-lg bg-[var(--bg-elevated)] animate-pulse" />
            <div className="flex gap-3.5 overflow-hidden">
              {[0, 1, 2, 3].map((card) => (
                <div key={card} className="w-[152px] sm:w-[168px] shrink-0 space-y-2">
                  <div className="aspect-square w-full rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] animate-pulse" />
                  <div className="h-3.5 w-3/4 rounded bg-[var(--bg-elevated)] animate-pulse" />
                  <div className="h-3 w-1/2 rounded bg-[var(--bg-elevated)] animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Lightweight Category Filter */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 min-w-0">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-elevated)] kafal-text-secondary border border-[var(--border-hairline)] hover:kafal-text-primary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {hiddenCount > 0 && onRestoreHiddenTracks && (
          <button
            type="button"
            onClick={onRestoreHiddenTracks}
            className="min-h-[34px] px-2.5 rounded-full text-[11px] font-semibold kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            title="Restore songs you marked as Not Interested"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restore ({hiddenCount})</span>
          </button>
        )}
      </div>

      {!hasAnyContent && hiddenCount > 0 && onRestoreHiddenTracks && (
        <div className="kafal-card rounded-2xl p-6 text-center space-y-3">
          <p className="text-sm font-semibold kafal-text-primary">
            All picks in this view are hidden.
          </p>
          <button
            type="button"
            onClick={onRestoreHiddenTracks}
            className="min-h-[38px] px-4 rounded-xl bg-[var(--accent-primary)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restore hidden songs ({hiddenCount})</span>
          </button>
        </div>
      )}

      {/* Release Radar Shelf */}
      {(filter === 'all' || filter === 'new') && rrTracks.length > 0 && (
        <section aria-label="Release Radar" className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                <Radio className="w-3.5 h-3.5" />
                <span>Release Radar</span>
              </div>
              <h3 className="font-display font-extrabold text-[17px] sm:text-lg kafal-text-primary tracking-tight truncate mt-0.5">
                {bundle.newReleaseAlbumCount > 0
                  ? `${bundle.newReleaseAlbumCount} new ${bundle.newReleaseAlbumCount === 1 ? 'album' : 'albums'} & recent singles`
                  : 'Verified recent releases'}
              </h3>
              <p className="text-xs kafal-text-secondary truncate mt-0.5">
                {bundle.releaseRadar.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onPlayTrack(rrTracks[0], rrTracks)}
              className="text-xs font-bold kafal-accent-text hover:underline whitespace-nowrap min-h-[36px] px-1 flex items-center cursor-pointer"
            >
              Play all
            </button>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-1 px-1">
            {visibleReleaseRadarItems.map((item, idx) => (
              <SongCard
                key={`rr-${item.track.id}`}
                item={item}
                shelfQueue={rrTracks}
                isCurrent={currentTrackId === item.track.id}
                isPlaying={isPlaying}
                isLiked={favoriteSet.has(item.track.id)}
                eagerLoad={idx < 2}
                onPlayTrack={onPlayTrack}
                onTogglePlayPause={onTogglePlayPause}
                onToggleFavorite={onToggleFavorite}
                onPlayNext={onPlayNext}
                onAddToQueue={onAddToQueue}
                onNotInterested={onNotInterested}
              />
            ))}
          </div>
        </section>
      )}

      {/* Personalized Song Shelves */}
      {visibleSongShelves.map((shelf) => (
        <SongShelfRow
          key={shelf.id}
          shelf={shelf}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          favoriteSet={favoriteSet}
          onPlayTrack={onPlayTrack}
          onTogglePlayPause={onTogglePlayPause}
          onToggleFavorite={onToggleFavorite}
          onPlayNext={onPlayNext}
          onAddToQueue={onAddToQueue}
          onNotInterested={onNotInterested}
        />
      ))}

      {/* Personalized Album Shelves */}
      {visibleAlbumShelves.map((shelf) => (
        <AlbumShelfRow
          key={shelf.id}
          shelf={shelf}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          savedAlbumSet={savedAlbumSet}
          onOpenAlbum={onOpenAlbum}
          onPlayAlbum={onPlayAlbum}
          onTogglePlayPause={onTogglePlayPause}
          onToggleSaveAlbum={onToggleSaveAlbum}
        />
      ))}
    </div>
  );
});

PersonalizedDiscoveryHub.displayName = 'PersonalizedDiscoveryHub';
