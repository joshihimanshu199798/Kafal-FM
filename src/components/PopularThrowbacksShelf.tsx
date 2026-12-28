import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Disc3, Pause, Play } from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { getDynamicDisplayYear } from '../utils/freshnessEngine';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { TrackCardQuickMenu } from './TrackCardQuickMenu';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from '../utils/shelfMotion';

interface PopularThrowbacksShelfProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  hasPersonalizedHistory?: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onPlayAll: (tracks: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onPlayNext?: (track: Track, e?: React.MouseEvent) => void;
  onAddToQueue?: (track: Track, e?: React.MouseEvent) => void;
  onStartArtistRadio?: (track: Track, e?: React.MouseEvent) => void;
}

export const PopularThrowbacksShelf: React.FC<PopularThrowbacksShelfProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  favorites,
  hasPersonalizedHistory = false,
  onSelectTrack,
  onPlayAll,
  onToggleFavorite,
  onPlayNext,
  onAddToQueue,
  onStartArtistRadio,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );

  if (tracks.length === 0) return null;

  const shelfKey = tracks
    .slice(0, 6)
    .map((t) => t.id)
    .join('|');

  return (
    <section
      aria-labelledby="popular-throwbacks-heading"
      className="space-y-3.5"
    >
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text flex items-center gap-1">
            <Disc3 className="w-3 h-3 shrink-0" />
            <span>
              {hasPersonalizedHistory
                ? 'Because You Listen To · 2021–2025 Favorites'
                : 'Chart Favorites · 2021–2025 & Earlier'}
            </span>
          </p>
          <h2
            id="popular-throwbacks-heading"
            className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary leading-tight mt-0.5"
          >
            Popular Hits &amp; Throwbacks
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onPlayAll(tracks)}
          className="px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press shrink-0"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Play Hits</span>
        </button>
      </div>

      <motion.div
        key={shelfKey}
        variants={SHELF_CONTAINER_VARIANTS}
        initial="hidden"
        whileInView="visible"
        viewport={SHELF_VIEWPORT}
        className="-mx-4 px-4 pr-4 sm:-mx-6 sm:px-6 sm:pr-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
      >
        {tracks.map((track, idx) => {
          const isCurrent = currentTrack?.id === track.id;
          const isLiked = favorites.includes(track.id);
          const parsed = parseTrackEntities(track);
          const honestYear = getDynamicDisplayYear(track);

          return (
            <motion.div
              key={track.id}
              custom={idx}
              variants={cardVariants}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              role="button"
              tabIndex={0}
              onClick={() => onSelectTrack(track, tracks)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTrack(track, tracks);
                }
              }}
              className="group snap-start w-[152px] sm:w-[168px] shrink-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded-xl"
            >
              <div
                className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm transition-shadow duration-200 ${
                  isCurrent
                    ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                    : 'group-hover:shadow-md'
                }`}
              >
                <SafeCoverImage
                  trackId={track.id}
                  uniqueOwnerId={`throwback:${track.id}`}
                  videoId={track.youtubeId}
                  src={track.thumbnailUrl}
                  title={parsed.cleanTitle}
                  artist={parsed.primaryArtist}
                  artworkKind="track"
                  alt={parsed.cleanTitle}
                  variant="card"
                  className="w-full h-full rounded-xl"
                  imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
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
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#09090B]/75 backdrop-blur-md ring-1 ring-white/15 flex items-center justify-center text-white hover:scale-105 transition-transform cursor-pointer z-10"
                >
                  <PulsingHeartIcon
                    isLiked={isLiked}
                    className={`w-3.5 h-3.5 ${
                      isLiked ? 'text-[#FF3B5C]' : 'text-white'
                    }`}
                    ringClassName="border-[#FF3B5C]"
                  />
                </button>

                {/* Subtle Bottom-Right Circular Play/Pause Badge */}
                <span
                  aria-hidden="true"
                  className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all duration-150 ${
                    isCurrent
                      ? 'kafal-btn-primary opacity-100 scale-100'
                      : 'bg-[#09090B]/80 backdrop-blur-md text-white ring-1 ring-white/15 opacity-95 group-hover:bg-[#FF3B5C] group-hover:opacity-100 group-hover:scale-105'
                  }`}
                >
                  {isCurrent && isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </span>
              </div>

              <div className="mt-2.5 min-w-0 space-y-0.5">
                <div className="flex items-start justify-between gap-1">
                  <h3
                    className={`font-display text-[13.5px] font-bold truncate leading-snug ${
                      isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                    }`}
                  >
                    {parsed.cleanTitle}
                  </h3>
                  <TrackCardQuickMenu
                    trackTitle={parsed.cleanTitle}
                    onPlayNext={
                      onPlayNext ? (e) => onPlayNext(track, e) : undefined
                    }
                    onAddToQueue={
                      onAddToQueue ? (e) => onAddToQueue(track, e) : undefined
                    }
                    onStartArtistRadio={
                      onStartArtistRadio
                        ? (e) => onStartArtistRadio(track, e)
                        : undefined
                    }
                    onMoreLikeSong={
                      onStartArtistRadio
                        ? (e) => onStartArtistRadio(track, e)
                        : undefined
                    }
                  />
                </div>
                <p className="text-xs kafal-text-secondary truncate leading-snug">
                  {parsed.displayArtistLine}
                </p>
                {honestYear && (
                  <p className="text-[11px] font-medium kafal-text-muted truncate leading-snug kafal-tabular">
                    Hit · {honestYear}
                  </p>
                )}
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
};
