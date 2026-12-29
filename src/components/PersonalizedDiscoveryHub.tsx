import React, { useMemo, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  Radio,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { CatalogAlbum } from '../utils/albumGroupingEngine';
import {
  PersonalizationBundle,
  PersonalizedAlbumItem,
  PersonalizedAlbumShelf,
  PersonalizedSongItem,
  PersonalizedSongShelf,
  buildSmartDiscoveryQueue,
} from '../utils/personalizationEngine';
import { TrackArtwork } from './TrackArtwork';

interface PersonalizedDiscoveryHubProps {
  bundle: PersonalizationBundle;
  isLoading?: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  favorites: string[];
  savedAlbumIds: string[];
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
  onSavePlaylist: (title: string, tracks: Track[]) => void;
  onRefreshDiscoverWeekly?: () => void;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onToggleSaveAlbum: (albumId: string) => void;
}

type ExploreShelfFilter = 'all' | 'for-you' | 'albums' | 'new';

const SongCard = React.memo(function SongCard({
  item,
  shelfQueue,
  isCurrent,
  isPlaying,
  isLiked,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
}: {
  item: PersonalizedSongItem;
  shelfQueue: Track[];
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
}) {
  const { track, reason } = item;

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
          loading="eager"
          fetchPriority="high"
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

      <div className="pt-2 flex items-start justify-between gap-1.5">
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
        <button
          type="button"
          aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
          onClick={() => onToggleFavorite(track.id)}
          className={`min-w-[36px] min-h-[36px] -mr-1.5 -mt-1 flex items-center justify-center rounded-full shrink-0 cursor-pointer transition-colors ${
            isLiked
              ? 'text-[var(--accent-primary)]'
              : 'kafal-text-muted hover:kafal-text-primary'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
        </button>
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
          loading="eager"
          fetchPriority="high"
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

const SongShelfRow: React.FC<{
  shelf: PersonalizedSongShelf;
  currentTrackId: string | null;
  isPlaying: boolean;
  favoriteSet: Set<string>;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string) => void;
}> = ({
  shelf,
  currentTrackId,
  isPlaying,
  favoriteSet,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
}) => {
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
          />
        ))}
      </div>
    </section>
  );
};

const AlbumShelfRow: React.FC<{
  shelf: PersonalizedAlbumShelf;
  currentTrackId: string | null;
  isPlaying: boolean;
  savedAlbumSet: Set<string>;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onTogglePlayPause: () => void;
  onToggleSaveAlbum: (albumId: string) => void;
}> = ({
  shelf,
  currentTrackId,
  isPlaying,
  savedAlbumSet,
  onOpenAlbum,
  onPlayAlbum,
  onTogglePlayPause,
  onToggleSaveAlbum,
}) => (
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

export const PersonalizedDiscoveryHub: React.FC<PersonalizedDiscoveryHubProps> = React.memo(({
  bundle,
  isLoading = false,
  currentTrackId,
  isPlaying,
  favorites,
  savedAlbumIds,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
  onOpenAlbum,
  onPlayAlbum,
  onToggleSaveAlbum,
}) => {
  const [filter, setFilter] = useState<ExploreShelfFilter>('all');
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const savedAlbumSet = useMemo(() => new Set(savedAlbumIds), [savedAlbumIds]);

  const rrTracks = useMemo(
    () => bundle.releaseRadar.items.map((i) => i.track),
    [bundle.releaseRadar.items]
  );

  const visibleSongShelves = useMemo(() => {
    const rest = bundle.songShelves.filter(
      (s) => s.id !== 'discover-weekly' && s.id !== 'release-radar'
    );
    if (filter === 'albums') return [];
    if (filter === 'new') {
      return rest.filter((s) => s.id === 'new-releases-language');
    }
    return rest;
  }, [bundle.songShelves, filter]);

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
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {(
          [
            { id: 'all', label: 'All Picks' },
            { id: 'for-you', label: 'For You' },
            { id: 'albums', label: 'Albums' },
            { id: 'new', label: 'New Releases' },
          ] as Array<{ id: ExploreShelfFilter; label: string }>
        ).map((tab) => {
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
            {bundle.releaseRadar.items.map((item) => (
              <SongCard
                key={`rr-${item.track.id}`}
                item={item}
                shelfQueue={rrTracks}
                isCurrent={currentTrackId === item.track.id}
                isPlaying={isPlaying}
                isLiked={favoriteSet.has(item.track.id)}
                onPlayTrack={onPlayTrack}
                onTogglePlayPause={onTogglePlayPause}
                onToggleFavorite={onToggleFavorite}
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
