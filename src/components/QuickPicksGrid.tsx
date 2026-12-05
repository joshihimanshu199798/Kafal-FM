import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArtistProfile, Track } from '../data/tracks';
import { AutoMixCard } from '../utils/autoMixGenerator';
import { SafeCoverImage } from './SafeCoverImage';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';

export interface QuickPickItem {
  id: string;
  kind: 'mix' | 'artist' | 'track';
  title: string;
  track?: Track;
  mix?: AutoMixCard;
  artist?: ArtistProfile;
  isActive?: boolean;
  isPlaying?: boolean;
}

interface QuickPicksGridProps {
  items: QuickPickItem[];
  onSelectItem: (item: QuickPickItem) => void;
}

export const QuickPicksGrid: React.FC<QuickPicksGridProps> = ({
  items,
  onSelectItem,
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (items.length === 0) return null;

  return (
    <section aria-label="Quick Picks" className="w-full">
      <div className="grid grid-cols-2 gap-2.5">
        {items.slice(0, 6).map((item, idx) => {
          const coverTrack = item.track || item.mix?.coverTrack;
          const isActive = Boolean(item.isActive);
          const isPlaying = Boolean(item.isActive && item.isPlaying);

          return (
            <motion.button
              key={item.id}
              type="button"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.22,
                delay: prefersReducedMotion ? 0 : Math.min(idx * 0.035, 0.18),
                ease: [0.22, 1, 0.36, 1],
              }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
              onClick={() => onSelectItem(item)}
              aria-label={`Open ${item.title}`}
              className={`group h-12 rounded-xl overflow-hidden flex items-center gap-2.5 pr-2.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                isActive
                  ? 'bg-[var(--bg-active-card)] ring-1 ring-[var(--accent-primary)]/50'
                  : 'bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)] border border-[var(--border-hairline)]'
              }`}
            >
              {/* Flush-left 48x48px square artwork */}
              <div className="w-12 h-12 shrink-0 overflow-hidden bg-[var(--bg-elevated)]">
                {item.kind === 'artist' && item.artist ? (
                  <ArtistPortraitAvatar
                    artist={item.artist}
                    name={item.artist.name}
                    photoVideoId={
                      item.artist.photoVideoId || coverTrack?.youtubeId
                    }
                    sizeClass="w-12 h-12"
                    roundedClass="rounded-none"
                    textClass="text-xs"
                  />
                ) : coverTrack ? (
                  <SafeCoverImage
                    trackId={coverTrack.id}
                    videoId={coverTrack.youtubeId}
                    src={coverTrack.thumbnailUrl}
                    title={item.title}
                    artist={coverTrack.artist}
                    alt={item.title}
                    variant="tile"
                    className="w-12 h-12 rounded-none"
                    imgClassName="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.15]"
                    isActive={isActive}
                    isPlaying={isPlaying}
                    showEqualizer={false}
                  />
                ) : (
                  <SafeCoverImage
                    trackId={item.id}
                    title={item.title}
                    alt={item.title}
                    variant="tile"
                    className="w-12 h-12 rounded-none"
                  />
                )}
              </div>

              {/* Bold 1-2 line jump tile title */}
              <span
                className={`min-w-0 flex-1 font-display text-[12.5px] font-bold leading-[1.2] line-clamp-2 ${
                  isActive ? 'kafal-accent-text' : 'kafal-text-primary'
                }`}
              >
                {item.title}
              </span>

              {/* Subtle 3-bar active equalizer when playing */}
              {isPlaying && (
                <div
                  aria-hidden="true"
                  className="flex items-end gap-[2px] h-3 shrink-0"
                >
                  <span className="w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom animate-eq-1" />
                  <span className="w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom animate-eq-2" />
                  <span className="w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom animate-eq-3" />
                </div>
              )}
            </motion.button>
          );
        })}
      </div>
    </section>
  );
};
