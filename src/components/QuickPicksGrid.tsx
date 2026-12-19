import React, { memo } from 'react';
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

export const QuickPicksGrid: React.FC<QuickPicksGridProps> = memo(({
  items,
  onSelectItem,
}) => {
  if (items.length === 0) return null;

  return (
    <section aria-label="Quick Picks" className="w-full">
      <div className="grid grid-cols-2 gap-2.5">
        {items.slice(0, 6).map((item) => {
          const coverTrack = item.track || item.mix?.coverTrack;
          const isActive = Boolean(item.isActive);
          const isPlaying = Boolean(item.isActive && item.isPlaying);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectItem(item)}
              aria-label={`Open ${item.title}`}
              className={`group min-h-[54px] rounded-xl p-1.5 pr-3 overflow-hidden flex items-center gap-2.5 text-left transition-all cursor-pointer kafal-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF3B5C] ${
                isActive
                  ? 'bg-[#FFF1F3] dark:bg-[#1C1C22] ring-1 ring-[#FF3B5C]/55 shadow-sm'
                  : 'bg-[#F7F7F8] dark:bg-[#141417] hover:bg-[#EFEFF1] dark:hover:bg-[#1C1C22] border border-black/[0.08] dark:border-white/[0.06]'
              }`}
            >
              {/* Square 40x40 rounded-lg cover art */}
              <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden bg-[#EFEFF1] dark:bg-[#1C1C22]">
                {item.kind === 'artist' && item.artist ? (
                  <ArtistPortraitAvatar
                    artist={item.artist}
                    name={item.artist.name}
                    photoVideoId={
                      item.artist.photoVideoId || coverTrack?.youtubeId
                    }
                    sizeClass="w-10 h-10"
                    roundedClass="rounded-lg"
                    textClass="text-xs"
                  />
                ) : coverTrack ? (
                  <SafeCoverImage
                    trackId={coverTrack.id}
                    uniqueOwnerId={`quickpick:${item.id}`}
                    videoId={coverTrack.youtubeId}
                    src={coverTrack.thumbnailUrl}
                    title={item.title}
                    artist={coverTrack.artist}
                    fallbackQueryTitle={coverTrack.title}
                    fallbackCandidates={item.mix?.tracks.slice(0, 6).map((t) => ({
                      title: t.title,
                      artist: t.artist,
                    }))}
                    artworkKind={item.kind === 'mix' ? 'mix' : 'track'}
                    loading="eager"
                    alt={item.title}
                    variant="tile"
                    className="w-10 h-10 aspect-square rounded-lg"
                    imgClassName="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.05]"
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
                    className="w-10 h-10 rounded-lg"
                  />
                )}
              </div>

              {/* Bold 1-2 line capsule title */}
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
                  <span className="w-[2.5px] h-full rounded-full bg-[var(--accent-secondary)] origin-bottom animate-eq-2" />
                  <span className="w-[2.5px] h-full rounded-full bg-[var(--accent-primary)] origin-bottom animate-eq-3" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
});

QuickPicksGrid.displayName = 'QuickPicksGrid';
