import React, { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Clock, Pause, Play, Plus } from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from '../utils/shelfMotion';

interface RecentlyAddedShelfProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onPlayAll: (tracks: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onOpenAddSong: () => void;
}

function formatAddedTimestamp(addedAt?: number): string {
  if (!addedAt || !Number.isFinite(addedAt) || addedAt <= 0) {
    return 'Added to library';
  }
  const diffMs = Math.max(0, Date.now() - addedAt);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Added just now';
  if (diffMin < 60) return `Added ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Added ${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `Added ${diffDay}d ago`;
  try {
    return `Added ${new Date(addedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    })}`;
  } catch {
    return 'Added to library';
  }
}

export const RecentlyAddedShelf: React.FC<RecentlyAddedShelfProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  favorites,
  onSelectTrack,
  onPlayAll,
  onToggleFavorite,
  onOpenAddSong,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );
  const shelfKey = tracks
    .slice(0, 6)
    .map((t) => t.id)
    .join('|');

  return (
    <section aria-label="Recently Added" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Your Library</span>
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary">
            Recently Added
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayAll(tracks)}
              className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Play All</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddSong}
            className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-card border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/50 text-xs font-bold kafal-text-primary inline-flex items-center gap-1.5 cursor-pointer transition-colors kafal-press"
          >
            <Plus className="w-3.5 h-3.5 kafal-accent-text" />
            <span>Add Song</span>
          </button>
        </div>
      </div>

      {tracks.length > 0 ? (
        <motion.div
          key={shelfKey}
          variants={SHELF_CONTAINER_VARIANTS}
          initial="hidden"
          whileInView="visible"
          viewport={SHELF_VIEWPORT}
          className="-mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
        >
          {tracks.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            const isLiked = favorites.includes(track.id);
            const parsed = parseTrackEntities(track);
            const langLabel = getTrackLanguageLabel(track);
            const addedLabel = formatAddedTimestamp(track.addedAt);
            const metaLine = [
              langLabel && !/^(independent|unknown|unmapped)$/i.test(langLabel)
                ? langLabel
                : '',
              addedLabel,
            ]
              .filter(Boolean)
              .join(' · ');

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
                  <TrackArtwork
                    trackId={track.id}
                    uniqueOwnerId={`recent:${track.id}`}
                    videoId={track.youtubeId}
                    thumbnailUrl={track.thumbnailUrl}
                    region={track.region}
                    alt={parsed.cleanTitle}
                    artist={parsed.primaryArtist}
                    className="w-full h-full rounded-xl"
                    imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                    isActive={isCurrent}
                    isPlaying={isCurrent && isPlaying}
                    showEqualizer={true}
                  />

                  <button
                    type="button"
                    onClick={(e) => onToggleFavorite(track.id, e)}
                    aria-label={
                      isLiked
                        ? `Remove ${parsed.cleanTitle} from Liked Vault`
                        : `Like ${parsed.cleanTitle}`
                    }
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#0D1318]/78 ring-1 ring-white/15 flex items-center justify-center text-white hover:scale-105 transition-transform cursor-pointer z-10"
                  >
                    <PulsingHeartIcon
                      isLiked={isLiked}
                      className={`w-3.5 h-3.5 ${
                        isLiked ? 'text-[#EA580C]' : 'text-white'
                      }`}
                      ringClassName="border-[#EA580C]"
                    />
                  </button>

                  <span
                    aria-hidden="true"
                    className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all duration-150 ${
                      isCurrent
                        ? 'kafal-btn-primary opacity-100 scale-100'
                        : 'bg-[#0D1318]/85 text-white ring-1 ring-white/20 opacity-95 group-hover:bg-[var(--accent-primary)] group-hover:opacity-100 group-hover:scale-105'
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
                  <p className="text-[11px] font-medium kafal-text-muted truncate leading-snug">
                    {metaLine}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      ) : (
        <div className="kafal-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="font-display text-sm font-bold kafal-text-primary">
              No custom songs in your library yet
            </p>
            <p className="text-xs kafal-text-secondary">
              Add tracks via YouTube, audio links, or live search—your 10 most
              recently added songs will appear here automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddSong}
            className="min-h-[40px] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add First Song</span>
          </button>
        </div>
      )}
    </section>
  );
};
