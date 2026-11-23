import React from 'react';
import { Heart, Pause, Play, Sparkles } from 'lucide-react';
import { Track } from '../data/tracks';
import { RecommendedTrackItem } from '../utils/recommendations';
import { TrackArtwork } from './TrackArtwork';

interface RecommendedForYouShelfProps {
  items: RecommendedTrackItem[];
  currentTrack: Track;
  isPlaying: boolean;
  favorites: string[];
  hasPersonalizedHistory: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
}

export const RecommendedForYouShelf: React.FC<RecommendedForYouShelfProps> = ({
  items,
  currentTrack,
  isPlaying,
  favorites,
  hasPersonalizedHistory,
  onSelectTrack,
  onToggleFavorite,
}) => {
  if (items.length === 0) return null;

  const queue = items.map((i) => i.track);

  return (
    <section
      aria-label="Recommended for You"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            <span>
              {hasPersonalizedHistory
                ? 'Based on your Liked Vault & Plays'
                : 'Curated For Your Taste'}
            </span>
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary">
            Recommended for You
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            if (queue[0]) onSelectTrack(queue[0], queue);
          }}
          className="px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Play Mix</span>
        </button>
      </div>

      {/* Horizontal Snap-Scroll Cards */}
      <div className="flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1.5">
        {items.map(({ track, reason }, idx) => {
          const isCurrent = currentTrack.id === track.id;
          const isLiked = favorites.includes(track.id);

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track, queue)}
              style={{ animationDelay: `${idx * 35}ms` }}
              className={`group snap-start w-44 sm:w-48 shrink-0 kafal-card rounded-2xl p-2.5 cursor-pointer transition-transform duration-150 active:scale-95 animate-fade-in-up ${
                isCurrent
                  ? 'ring-2 ring-[var(--accent-primary)] kafal-card-active'
                  : 'hover:-translate-y-0.5'
              }`}
            >
              {/* Artwork */}
              <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5">
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={track.title}
                  artist={track.artist}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  isActive={isCurrent}
                  isPlaying={isCurrent && isPlaying}
                  showEqualizer={true}
                />

                {/* Top-right Favorite Toggle */}
                <button
                  type="button"
                  onClick={(e) => onToggleFavorite(track.id, e)}
                  aria-label={
                    isLiked
                      ? `Remove ${track.title} from Liked Vault`
                      : `Like ${track.title}`
                  }
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/55 backdrop-blur-md flex items-center justify-center text-white hover:scale-105 transition-transform cursor-pointer z-10"
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isLiked ? 'fill-[#F43F5E] text-[#F43F5E]' : 'text-white'
                    }`}
                  />
                </button>

                {/* Hover Play Overlay */}
                {!isCurrent && (
                  <div className="absolute inset-0 bg-[#091318]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </div>
                  </div>
                )}

                {isCurrent && !isPlaying && (
                  <div className="absolute bottom-2 right-2 w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center shadow-md">
                    <Pause className="w-4 h-4 fill-current" />
                  </div>
                )}
              </div>

              <h3
                className={`font-display text-xs sm:text-sm font-bold truncate ${
                  isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                }`}
              >
                {track.title}
              </h3>
              <p className="text-[11px] kafal-text-secondary truncate mt-0.5">
                {track.artist}
              </p>
              <p
                className="text-[10px] font-medium kafal-accent-text truncate mt-1"
                title={reason}
              >
                {reason}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
