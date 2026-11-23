import React from 'react';
import { Play, Heart, Trash2 } from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';

interface RecentlyPlayedShelfProps {
  tracks: Track[];
  currentTrack: Track;
  isPlaying: boolean;
  favorites: string[];
  onSelectTrack: (track: Track) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onClearHistory: () => void;
}

export const RecentlyPlayedShelf: React.FC<RecentlyPlayedShelfProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  favorites,
  onSelectTrack,
  onToggleFavorite,
  onClearHistory,
}) => {
  if (tracks.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-base font-bold kafal-text-primary">
          Recently Played
        </h2>
        <button
          type="button"
          onClick={onClearHistory}
          className="text-xs font-semibold kafal-text-muted hover:kafal-text-primary transition-colors cursor-pointer"
        >
          Clear
        </button>
      </div>

      <div className="space-y-1.5">
        {tracks.map((track) => {
          const isCurrent = currentTrack.id === track.id;
          const isFav = favorites.includes(track.id);

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track)}
              className={`group flex items-center justify-between gap-3 px-3 py-2 rounded-xl transition-all duration-150 cursor-pointer ${
                isCurrent
                  ? 'kafal-card-active'
                  : 'kafal-card hover:bg-[var(--bg-elevated)]'
              }`}
              style={{ minHeight: '56px' }}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 shadow-sm">
                  <TrackArtwork
                    trackId={track.id}
                    videoId={track.youtubeId}
                    thumbnailUrl={track.thumbnailUrl}
                    region={track.region}
                    alt={track.title}
                    artist={track.artist}
                    className="w-full h-full object-cover"
                  />
                  {isCurrent && isPlaying && (
                    <div className="absolute inset-0 bg-[#091318]/45 flex items-center justify-center">
                      <div className="flex items-end gap-0.5 h-3">
                        <span className="w-0.5 h-full kafal-eq-bar animate-eq-1" />
                        <span className="w-0.5 h-2/3 kafal-eq-bar animate-eq-2" />
                        <span className="w-0.5 h-4/5 kafal-eq-bar animate-eq-3" />
                      </div>
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold kafal-text-primary truncate">
                      {track.title}
                    </h4>
                    <span className="font-devanagari text-xs kafal-highlight-text font-medium truncate">
                      {track.devanagariTitle}
                    </span>
                  </div>
                  <p className="text-[11px] kafal-text-secondary truncate mt-0.5">
                    {track.artist}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold kafal-feature-pill uppercase tracking-wider hidden sm:inline">
                  {track.region}
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleFavorite(track.id, e);
                  }}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isFav
                      ? 'kafal-highlight-text'
                      : 'kafal-text-muted hover:kafal-text-primary'
                  }`}
                  title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                >
                  <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
