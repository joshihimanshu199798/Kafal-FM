import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Play, Shuffle, X } from 'lucide-react';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { EditorialTrackRow } from './EditorialTrackRow';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from '../utils/shelfMotion';
import { useProgressiveList } from '../hooks/useProgressiveList';

type PlaylistWithLanguage = CuratedPlaylist & {
  languageLabel?: string;
};

interface CuratedPlaylistsListProps {
  playlists: PlaylistWithLanguage[];
  allTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  playbackRate?: number;
  sectionTitle?: string;
  defaultBadgeLabel?: string;
  favorites: string[];
  cachedTrackIds: Set<string>;
  selectedPlaylist: CuratedPlaylist | null;
  activePlaylistId: string | null;
  onSelectPlaylist: (playlist: CuratedPlaylist | null) => void;
  onPlayPlaylist: (playlist: CuratedPlaylist, tracks: Track[]) => void;
  onShufflePlaylist?: (playlist: CuratedPlaylist, tracks: Track[]) => void;
  onPlayPause: () => void;
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onToggleCacheTrack: (track: Track, e?: React.MouseEvent) => void;
  onAddTrackToQueue: (track: Track, e?: React.MouseEvent) => void;
}

export const CuratedPlaylistsList: React.FC<CuratedPlaylistsListProps> = ({
  playlists,
  allTracks,
  currentTrack,
  isPlaying,
  playbackRate = 1,
  sectionTitle = 'Curated Playlists',
  favorites,
  cachedTrackIds,
  selectedPlaylist,
  activePlaylistId,
  onSelectPlaylist,
  onPlayPlaylist,
  onShufflePlaylist,
  onPlayPause,
  onToggleFavorite,
  onToggleCacheTrack,
  onAddTrackToQueue,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );

  const visiblePlaylists = playlists
    .map((pl) => ({
      playlist: pl,
      tracks: pl.trackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    }))
    .filter((entry) => entry.tracks.length > 0);

  if (visiblePlaylists.length === 0) return null;

  const shelfKey = visiblePlaylists
    .slice(0, 6)
    .map((entry) => entry.playlist.id)
    .join('|');

  const selectedPlaylistTracks = useMemo(
    () =>
      selectedPlaylist
        ? selectedPlaylist.trackIds
            .map((id) => allTracks.find((t) => t.id === id))
            .filter((t): t is Track => Boolean(t))
        : [],
    [selectedPlaylist, allTracks]
  );

  const progressiveTracks = useProgressiveList(selectedPlaylistTracks, {
    initialCount: 40,
    stepCount: 40,
    resetKey: selectedPlaylist?.id || null,
  });

  return (
    <section aria-label={sectionTitle} className="space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display font-extrabold text-[17px] sm:text-lg tracking-tight kafal-text-primary leading-tight">
          {sectionTitle}
        </h3>
        <span className="text-[11px] font-semibold kafal-text-muted kafal-tabular">
          {visiblePlaylists.length} {visiblePlaylists.length === 1 ? 'mix' : 'mixes'}
        </span>
      </div>

      {/* Horizontal Scroll-Snap Borderless Material 3 Cover Card Carousel */}
      <motion.div
        key={shelfKey}
        variants={SHELF_CONTAINER_VARIANTS}
        initial="hidden"
        whileInView="visible"
        viewport={SHELF_VIEWPORT}
        className="flex items-start gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6"
      >
        {visiblePlaylists.map(({ playlist: pl, tracks: plTracks }, idx) => {
          const isCurrentTrackInPlaylist = currentTrack
            ? plTracks.some((t) => t.id === currentTrack.id)
            : false;
          const isPlaylistActive =
            activePlaylistId !== null
              ? activePlaylistId === pl.id && isCurrentTrackInPlaylist
              : selectedPlaylist?.id === pl.id && isCurrentTrackInPlaylist;

          const isPlaylistPlayingNow = isPlaylistActive && isPlaying;
          const isSelected = selectedPlaylist?.id === pl.id;
          const trackCount = plTracks.length || pl.trackIds.length;

          return (
            <motion.div
              key={pl.id}
              custom={idx}
              variants={cardVariants}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={() => {
                onSelectPlaylist(isSelected ? null : pl);
                if (!isPlaylistActive && plTracks.length > 0) {
                  onPlayPlaylist(pl, plTracks);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectPlaylist(isSelected ? null : pl);
                }
              }}
              className="group snap-start w-[152px] sm:w-[168px] shrink-0 cursor-pointer flex flex-col gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded-xl"
            >
              {/* Clean Square Cover (`aspect-square rounded-xl overflow-hidden`) with subtle corner Play badge */}
              <div
                className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm transition-all duration-200 ${
                  isSelected || isPlaylistActive
                    ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                    : 'group-hover:shadow-md'
                }`}
              >
                <TrackArtwork
                  trackId={plTracks[0]?.id}
                  uniqueOwnerId={`curated:${pl.id}`}
                  videoId={pl.coverVideoId || plTracks[0]?.youtubeId}
                  thumbnailUrl={plTracks[0]?.thumbnailUrl}
                  region={pl.region === 'All' ? undefined : pl.region}
                  alt={pl.title}
                  artist={plTracks[0]?.artist}
                  fallbackQueryTitle={plTracks[0]?.title}
                  fallbackCandidates={plTracks.slice(0, 6).map((t) => ({
                    title: t.title,
                    artist: t.artist,
                  }))}
                  artworkKind="mix"
                  loading="lazy"
                  className="w-full h-full rounded-xl"
                  imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                />

                {/* Subtle Bottom-Right Circular Play / Equalizer Badge */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isPlaylistActive) {
                      onPlayPause();
                    } else if (plTracks.length > 0) {
                      onPlayPlaylist(pl, plTracks);
                    }
                  }}
                  aria-label={
                    isPlaylistPlayingNow
                      ? `Pause ${pl.title}`
                      : `Play ${pl.title}`
                  }
                  className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all duration-150 cursor-pointer kafal-press ${
                    isPlaylistActive
                      ? 'kafal-btn-primary opacity-100 scale-100'
                      : 'bg-[#0D1318]/85 hover:bg-[var(--accent-primary)] text-white ring-1 ring-white/20 opacity-95 group-hover:opacity-100 group-hover:scale-105'
                  }`}
                >
                  {isPlaylistActive ? (
                    <AnimatedEqualizerIcon
                      isPlaying={isPlaylistPlayingNow}
                      bpm={currentTrack?.musicology?.bpm}
                      playbackRate={playbackRate}
                      size="sm"
                      barClassName="bg-white"
                    />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              {/* Crisp 1-Line Title & 1-Line Subtitle */}
              <div className="space-y-0.5 min-w-0">
                <h4
                  className={`font-display text-[13.5px] font-bold leading-snug truncate transition-colors ${
                    isPlaylistActive
                      ? 'kafal-accent-text'
                      : 'kafal-text-primary group-hover:kafal-accent-text'
                  }`}
                >
                  {pl.title}
                </h4>
                <p className="text-[11.5px] font-medium kafal-text-secondary line-clamp-2 leading-snug">
                  {pl.subtitle ? `${trackCount} songs · ${pl.subtitle}` : `${trackCount} songs`}
                </p>
              </div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Expanded Inline Tracklist Panel when a Playlist Card is Selected */}
      {selectedPlaylist && selectedPlaylistTracks.length > 0 && (
        <div className="kafal-card rounded-2xl p-3.5 sm:p-4 space-y-2 animate-fade-in-up">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text kafal-tabular">
                Playlist Queue · {selectedPlaylistTracks.length} Tracks
              </p>
              <h4 className="font-display text-sm font-extrabold kafal-text-primary truncate">
                {selectedPlaylist.title}
              </h4>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onPlayPlaylist(selectedPlaylist, selectedPlaylistTracks)
                }
                className="min-h-[34px] px-3 py-1 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play All</span>
              </button>
              {onShufflePlaylist && (
                <button
                  type="button"
                  onClick={() =>
                    onShufflePlaylist(selectedPlaylist, selectedPlaylistTracks)
                  }
                  className="min-h-[34px] px-3 py-1 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:kafal-accent-text kafal-press"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Shuffle</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSelectPlaylist(null)}
                className="w-8 h-8 rounded-xl kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer kafal-press shrink-0"
                aria-label="Close playlist track list"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {progressiveTracks.visibleItems.map((track, idx) => (
              <EditorialTrackRow
                key={track.id}
                index={idx}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.includes(track.id)}
                isCached={cachedTrackIds.has(track.id)}
                onPlay={() => {
                  onPlayPlaylist(selectedPlaylist, [
                    track,
                    ...selectedPlaylistTracks.filter((t) => t.id !== track.id),
                  ]);
                }}
                onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
                onToggleCache={(e) => onToggleCacheTrack(track, e)}
                onAddToQueue={(e) => onAddTrackToQueue(track, e)}
              />
            ))}
            {progressiveTracks.hasMore && (
              <div
                ref={progressiveTracks.sentinelRef}
                className="pt-3 flex justify-center"
              >
                <button
                  type="button"
                  onClick={progressiveTracks.loadMore}
                  className="min-h-[36px] px-4 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
                >
                  Load more ({progressiveTracks.remainingCount} remaining)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
