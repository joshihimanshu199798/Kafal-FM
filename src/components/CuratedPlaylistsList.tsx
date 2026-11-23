import React from 'react';
import { Play, X } from 'lucide-react';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { EditorialTrackRow } from './EditorialTrackRow';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';

type PlaylistWithLanguage = CuratedPlaylist & {
  languageLabel?: string;
};

interface CuratedPlaylistsListProps {
  playlists: PlaylistWithLanguage[];
  allTracks: Track[];
  currentTrack: Track;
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
  onPlayPause,
  onToggleFavorite,
  onToggleCacheTrack,
  onAddTrackToQueue,
}) => {
  const selectedPlaylistTracks = selectedPlaylist
    ? selectedPlaylist.trackIds
        .map((id) => allTracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t))
    : [];

  return (
    <section aria-label={sectionTitle} className="space-y-3">
      {/* Section Header */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <h3 className="font-display font-extrabold text-[17px] sm:text-lg tracking-tight kafal-text-primary leading-tight">
          {sectionTitle}
        </h3>
        <span className="text-[11px] font-semibold kafal-text-muted kafal-tabular">
          {playlists.length} mixes
        </span>
      </div>

      {/* Horizontal Scroll-Snap Editorial Cover Card Carousel */}
      <div className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1.5 -mx-0.5 px-0.5">
        {playlists.map((pl) => {
          const plTracks = pl.trackIds
            .map((id) => allTracks.find((t) => t.id === id))
            .filter((t): t is Track => Boolean(t));

          const isCurrentTrackInPlaylist = pl.trackIds.includes(currentTrack.id);
          const isPlaylistActive =
            activePlaylistId !== null
              ? activePlaylistId === pl.id && isCurrentTrackInPlaylist
              : selectedPlaylist?.id === pl.id && isCurrentTrackInPlaylist;

          const isPlaylistPlayingNow = isPlaylistActive && isPlaying;
          const isSelected = selectedPlaylist?.id === pl.id;
          const trackCount = plTracks.length || pl.trackIds.length;

          return (
            <div
              key={pl.id}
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
              className={`group snap-start w-[168px] sm:w-[192px] shrink-0 rounded-2xl p-2.5 kafal-card cursor-pointer flex flex-col justify-between transition-all duration-200 kafal-press ${
                isSelected || isPlaylistActive
                  ? 'ring-2 ring-[var(--accent-primary)]'
                  : 'hover:-translate-y-0.5'
              }`}
            >
              {/* Rich Square Editorial Cover with Top-Left Track Count Pill & Bottom-Right Play Button */}
              <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5 bg-[var(--bg-elevated)]">
                <TrackArtwork
                  videoId={pl.coverVideoId}
                  region={pl.region === 'All' ? undefined : pl.region}
                  alt={pl.title}
                  className="w-full h-full rounded-xl"
                  imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />

                {/* Subtle bottom gradient for crisp corner badge & play button legibility */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/20"
                />

                {/* Clean Track Count Pill (Top-Left) */}
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[9.5px] font-bold uppercase tracking-wider text-white kafal-tabular">
                  {trackCount} {trackCount === 1 ? 'SONG' : 'SONGS'}
                </span>

                {/* Corner Play / Equalizer Trigger (Bottom-Right) */}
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
                  className={`absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center shadow-lg cursor-pointer kafal-press ${
                    isPlaylistActive
                      ? 'bg-[#E36414] text-white'
                      : 'bg-white/92 text-[#0F172A] hover:bg-white'
                  }`}
                >
                  {isPlaylistActive ? (
                    <AnimatedEqualizerIcon
                      isPlaying={isPlaylistPlayingNow}
                      bpm={currentTrack.musicology?.bpm}
                      playbackRate={playbackRate}
                      size="sm"
                      barClassName="bg-white"
                    />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              {/* Clean Title & Tabular Track Count */}
              <div className="space-y-0.5 px-0.5">
                <h4
                  className={`font-display text-[13.5px] font-bold leading-snug truncate transition-colors ${
                    isPlaylistActive
                      ? 'kafal-accent-text'
                      : 'kafal-text-primary group-hover:kafal-accent-text'
                  }`}
                >
                  {pl.title}
                </h4>
                <p className="text-[11px] font-medium kafal-text-secondary truncate kafal-tabular">
                  {trackCount} songs
                  {pl.subtitle ? ` · ${pl.subtitle}` : ''}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expanded Inline Tracklist Panel when a Playlist Card is Selected */}
      {selectedPlaylist && selectedPlaylistTracks.length > 0 && (
        <div className="kafal-card rounded-2xl p-3.5 sm:p-4 space-y-2 animate-fade-in-up">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--border-hairline)]">
            <div className="min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text kafal-tabular">
                Playlist Queue · {selectedPlaylistTracks.length} Tracks
              </p>
              <h4 className="font-display text-sm font-extrabold kafal-text-primary truncate">
                {selectedPlaylist.title}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onSelectPlaylist(null)}
              className="w-8 h-8 rounded-xl kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer kafal-press shrink-0"
              aria-label="Close playlist track list"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {selectedPlaylistTracks.map((track) => (
              <EditorialTrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrack.id === track.id}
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
          </div>
        </div>
      )}
    </section>
  );
};
