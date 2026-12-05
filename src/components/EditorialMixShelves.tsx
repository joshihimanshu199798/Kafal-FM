import React, { useMemo } from 'react';
import { motion, useReducedMotion, type Variants } from 'motion/react';
import { Pause, Play } from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import { AutoMixCard, MoreLikeArtistShelf } from '../utils/autoMixGenerator';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { SafeCoverImage } from './SafeCoverImage';
import {
  SHELF_CONTAINER_VARIANTS,
  SHELF_VIEWPORT,
  createShelfCardVariants,
} from '../utils/shelfMotion';

interface EditorialMixShelvesProps {
  editorialHitMixes: AutoMixCard[];
  moreLikeArtistShelves: MoreLikeArtistShelf[];
  activeMixId: string | null;
  currentTrack: Track | null;
  isPlaying: boolean;
  order?: 'artist-first' | 'editorial-first';
  onPlayMix: (mix: AutoMixCard) => void;
  onSelectArtist?: (artist: ArtistProfile) => void;
}

const MixCardItem: React.FC<{
  mix: AutoMixCard;
  index: number;
  cardVariants: Variants;
  prefersReducedMotion: boolean | null;
  isMixActive: boolean;
  isPlaying: boolean;
  onPlayMix: (mix: AutoMixCard) => void;
}> = ({
  mix,
  index,
  cardVariants,
  prefersReducedMotion,
  isMixActive,
  isPlaying,
  onPlayMix,
}) => {
  return (
    <motion.div
      custom={index}
      variants={cardVariants}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
      role="button"
      tabIndex={0}
      onClick={() => onPlayMix(mix)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlayMix(mix);
        }
      }}
      aria-label={`Play ${mix.title} — ${mix.subtitle}`}
      className="group snap-start w-[152px] sm:w-[168px] shrink-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded-xl"
    >
      {/* Borderless Square Material 3 Cover Art (`rounded-xl`) with subtle zoom-crop & clean title */}
      <div
        className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm transition-shadow duration-200 ${
          isMixActive
            ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
            : 'group-hover:shadow-md'
        }`}
      >
        <SafeCoverImage
          trackId={mix.coverTrack.id}
          videoId={mix.coverTrack.youtubeId}
          src={mix.coverTrack.thumbnailUrl}
          title={mix.title}
          artist={mix.coverTrack.artist}
          alt={mix.title}
          variant="card"
          className="w-full h-full rounded-xl"
          imgClassName="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.16]"
          isActive={isMixActive}
          isPlaying={isMixActive && isPlaying}
          showEqualizer={true}
        />

        {/* Measured contrast scrim for crisp editorial title legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[54%] bg-gradient-to-t from-[#0D1318]/90 via-[#0D1318]/45 to-transparent"
        />

        {/* Subtle editorial accent bar along the bottom edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]"
          style={{ backgroundColor: mix.accentHex }}
        />

        {/* Crisp Editorial Cover Title */}
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 pr-11">
          <p className="font-display font-extrabold text-[13.5px] sm:text-sm leading-tight text-[#F2F7FA] line-clamp-2 drop-shadow-xs">
            {mix.title}
          </p>
        </div>

        {/* Ergonomic Play/Pause CTA Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayMix(mix);
          }}
          aria-label={
            isMixActive && isPlaying
              ? `Pause ${mix.title}`
              : `Play ${mix.title}`
          }
          style={{ backgroundColor: mix.accentHex }}
          className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full text-white flex items-center justify-center shadow-lg transition-all duration-150 cursor-pointer ${
            isMixActive
              ? 'opacity-100 scale-100'
              : 'opacity-95 sm:opacity-0 sm:translate-y-1 sm:group-hover:opacity-100 sm:group-hover:translate-y-0'
          }`}
        >
          {isMixActive && isPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>

      {/* Clean Borderless 1-Line Editorial Title + 2-Line Comma-Separated Featured Artists */}
      <div className="mt-2.5 min-w-0 space-y-0.5">
        <h3
          className={`font-display text-[13.5px] font-bold truncate leading-snug ${
            isMixActive ? 'kafal-accent-text' : 'kafal-text-primary'
          }`}
        >
          {mix.title}
        </h3>
        <p className="text-xs kafal-text-secondary line-clamp-2 leading-snug min-h-[2.6em]">
          {mix.subtitle}
        </p>
      </div>
    </motion.div>
  );
};

export const EditorialMixShelves: React.FC<EditorialMixShelvesProps> = ({
  editorialHitMixes,
  moreLikeArtistShelves,
  activeMixId,
  currentTrack,
  isPlaying,
  order = 'artist-first',
  onPlayMix,
  onSelectArtist,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );

  if (editorialHitMixes.length === 0 && moreLikeArtistShelves.length === 0) {
    return null;
  }

  const editorialKey = editorialHitMixes
    .slice(0, 6)
    .map((m) => m.id)
    .join('|');

  const isMixCurrentlyPlaying = (mix: AutoMixCard): boolean => {
    return Boolean(activeMixId && activeMixId === mix.id && currentTrack);
  };

  const editorialSection =
    editorialHitMixes.length > 0 ? (
      <section
        key="editorial-hit-mixes-section"
        aria-label="Editorial and Regional Hit Mixes"
        className="space-y-3"
      >
        <div className="flex items-end justify-between gap-3 px-0.5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted truncate leading-tight">
              Curated in your languages
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary truncate leading-tight mt-0.5">
              Editorial &amp; Hit Mixes
            </h2>
          </div>

          {editorialHitMixes[0] && (
            <button
              type="button"
              onClick={() => onPlayMix(editorialHitMixes[0])}
              className="min-h-[40px] px-3.5 py-2 rounded-xl kafal-elevated text-xs font-bold kafal-accent-text hover:opacity-85 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Mix</span>
            </button>
          )}
        </div>

        <motion.div
          key={editorialKey}
          variants={SHELF_CONTAINER_VARIANTS}
          initial="hidden"
          whileInView="visible"
          viewport={SHELF_VIEWPORT}
          className="-mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
        >
          {editorialHitMixes.map((mix, idx) => (
            <MixCardItem
              key={mix.id}
              mix={mix}
              index={idx}
              cardVariants={cardVariants}
              prefersReducedMotion={prefersReducedMotion}
              isMixActive={isMixCurrentlyPlaying(mix)}
              isPlaying={isPlaying}
              onPlayMix={onPlayMix}
            />
          ))}
        </motion.div>
      </section>
    ) : null;

  const moreLikeSections = moreLikeArtistShelves.map((shelf) => {
    const primaryMix = shelf.mixes[0];

    return (
      <section
        key={shelf.id}
        aria-label={`More like ${shelf.seedArtistName} Mix`}
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-3 min-w-0">
            {/* Compact 40x40px Rounded Seed Artist Thumbnail */}
            <button
              type="button"
              onClick={() => {
                if (shelf.seedArtistProfile && onSelectArtist) {
                  onSelectArtist(shelf.seedArtistProfile);
                } else if (primaryMix) {
                  onPlayMix(primaryMix);
                }
              }}
              aria-label={`Open ${shelf.seedArtistName}`}
              className="shrink-0 rounded-full cursor-pointer kafal-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <ArtistPortraitAvatar
                artist={shelf.seedArtistProfile}
                name={shelf.seedArtistName}
                photoVideoId={
                  shelf.seedArtistProfile?.photoVideoId ||
                  primaryMix?.coverTrack?.youtubeId
                }
                sizeClass="w-10 h-10"
                roundedClass="rounded-full"
                textClass="text-xs"
              />
            </button>

            {/* Stacked Two-Line Header ("More like" Eyebrow above bold "[Artist Name] Mix") */}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold kafal-text-muted truncate leading-tight">
                More like
              </p>
              <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary truncate leading-tight mt-0.5">
                {shelf.seedArtistName} Mix
              </h2>
            </div>
          </div>

          {primaryMix && (
            <button
              type="button"
              onClick={() => onPlayMix(primaryMix)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl kafal-elevated text-xs font-bold kafal-accent-text hover:opacity-85 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Mix</span>
            </button>
          )}
        </div>

        <motion.div
          key={`${shelf.id}-${shelf.mixes.slice(0, 6).map((m) => m.id).join('|')}`}
          variants={SHELF_CONTAINER_VARIANTS}
          initial="hidden"
          whileInView="visible"
          viewport={SHELF_VIEWPORT}
          className="-mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
        >
          {shelf.mixes.map((mix, idx) => (
            <MixCardItem
              key={mix.id}
              mix={mix}
              index={idx}
              cardVariants={cardVariants}
              prefersReducedMotion={prefersReducedMotion}
              isMixActive={isMixCurrentlyPlaying(mix)}
              isPlaying={isPlaying}
              onPlayMix={onPlayMix}
            />
          ))}
        </motion.div>
      </section>
    );
  });

  return (
    <div className="space-y-7">
      {order === 'artist-first' ? (
        <>
          {moreLikeSections}
          {editorialSection}
        </>
      ) : (
        <>
          {editorialSection}
          {moreLikeSections}
        </>
      )}
    </div>
  );
};
