import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Pause, Play, Sparkles } from 'lucide-react';
import { Track } from '../data/tracks';
import { RecommendedTrackItem } from '../utils/recommendations';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from '../utils/shelfMotion';

interface RecommendedForYouShelfProps {
  items: RecommendedTrackItem[];
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  hasPersonalizedHistory: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onPlayMix?: (tracks: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
}

export const RecommendedForYouShelf: React.FC<RecommendedForYouShelfProps> = ({
  items,
  currentTrack,
  isPlaying,
  favorites,
  hasPersonalizedHistory,
  onSelectTrack,
  onPlayMix,
  onToggleFavorite,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );

  if (items.length === 0) return null;

  const queue = items.map((i) => i.track);
  const shelfKey = items
    .slice(0, 6)
    .map((i) => i.track.id)
    .join('|');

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
            if (queue.length === 0) return;
            if (onPlayMix) {
              onPlayMix(queue);
            } else {
              onSelectTrack(queue[0], queue);
            }
          }}
          className="px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Play Mix</span>
        </button>
      </div>

      {/* Horizontal Snap-Scroll Cards with Consistent px-4 Edge Padding & Borderless Material 3 Style */}
      <motion.div
        key={shelfKey}
        variants={SHELF_CONTAINER_VARIANTS}
        initial="hidden"
        whileInView="visible"
        viewport={SHELF_VIEWPORT}
        className="-mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
      >
        {items.map(({ track, reason }, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          const isLiked = favorites.includes(track.id);
          const parsed = parseTrackEntities(track);

          return (
            <motion.div
              key={track.id}
              custom={idx}
              variants={cardVariants}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              role="button"
              tabIndex={0}
              onClick={() => onSelectTrack(track, queue)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTrack(track, queue);
                }
              }}
              className="group snap-start w-[152px] sm:w-[168px] shrink-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded-xl"
            >
              {/* Borderless Square Cover Art (`rounded-xl`) */}
              <div
                className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm transition-shadow duration-200 ${
                  isCurrent
                    ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                    : 'group-hover:shadow-md'
                }`}
              >
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={parsed.cleanTitle}
                  artist={parsed.primaryArtist}
                  className="w-full h-full rounded-xl"
                  imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.16] transition-transform duration-300"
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
                      ? `Remove ${parsed.cleanTitle} from Liked Vault`
                      : `Like ${parsed.cleanTitle}`
                  }
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#0D1318]/60 backdrop-blur-md flex items-center justify-center text-white hover:scale-105 transition-transform cursor-pointer z-10"
                >
                  <PulsingHeartIcon
                    isLiked={isLiked}
                    className={`w-3.5 h-3.5 ${
                      isLiked ? 'text-[#F43F5E]' : 'text-white'
                    }`}
                    ringClassName="border-[#F43F5E]"
                  />
                </button>

                {/* Hover Play Overlay */}
                {!isCurrent && (
                  <div className="absolute inset-0 bg-[#0D1318]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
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

              <div className="mt-2.5 min-w-0 space-y-0.5">
                <h3
                  className={`font-display text-[13.5px] font-bold truncate leading-snug ${
                    isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                  }`}
                >
                  {parsed.cleanTitle}
                </h3>
                <p className="text-xs kafal-text-secondary truncate leading-snug">
                  {parsed.displayArtistLine}
                </p>
                <p
                  className="text-[11px] font-medium kafal-accent-text truncate leading-snug"
                  title={reason}
                >
                  {reason}
                </p>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
};
