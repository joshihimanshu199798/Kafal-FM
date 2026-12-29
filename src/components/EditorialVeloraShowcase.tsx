import React, { memo, useMemo } from 'react';
import { Pause, Play } from 'lucide-react';
import { Track } from '../data/tracks';
import { AutoMixCard } from '../utils/autoMixGenerator';
import { SafeCoverImage } from './SafeCoverImage';
import { getCanonicalTrackKey } from '../playback/trackKey';
import { parseTrackEntities } from '../utils/trackMetadataParser';

interface EditorialVeloraShowcaseProps {
  tracks: Track[];
  mixes: AutoMixCard[];
  currentTrackId?: string | null;
  isPlaying: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onPlayMix: (mix: AutoMixCard) => void;
  onTogglePlayPause: () => void;
  onOpenAlbums?: () => void;
}

/**
 * Editorial discovery showcase inspired by airy gallery music layouts:
 * 1. Exclusive Playlist landscape hero banners (peeking horizontal scroll)
 * 2. Blast Today circular vinyl disc cards with floating artist bubbles
 * 3. Top Ranked numbered portrait strip (1, 2, 3...)
 *
 * Uses strictly real, deduplicated tracks & mixes from the active language scope.
 * Never modifies or replaces SpotlightCarousel.
 */
export const EditorialVeloraShowcase: React.FC<EditorialVeloraShowcaseProps> = memo(
  ({
    tracks,
    mixes,
    currentTrackId,
    isPlaying,
    onSelectTrack,
    onPlayMix,
    onTogglePlayPause,
  }) => {
    const { bannerCards, blastMixes, rankedTracks } = useMemo(() => {
      const usedKeys = new Set<string>();

      // Deduplicate source tracks by canonical trackKey so no card repeats a song
      const uniqueTracks: Track[] = [];
      for (const t of tracks) {
        if (!t?.title) continue;
        const key = getCanonicalTrackKey(t);
        if (!key || usedKeys.has(key)) continue;
        usedKeys.add(key);
        uniqueTracks.push(t);
      }

      // 1. Exclusive Playlist landscape banners (up to 3 distinct mixes or curated slices)
      const banners: Array<{
        id: string;
        kicker: string;
        title: string;
        subtitle: string;
        description: string;
        coverTrack: Track;
        mix?: AutoMixCard;
        queue: Track[];
      }> = [];

      const usedBannerMixIds = new Set<string>();
      for (const mix of mixes) {
        if (banners.length >= 3) break;
        if (!mix?.coverTrack || !mix.tracks?.length) continue;
        usedBannerMixIds.add(mix.id);
        banners.push({
          id: `banner-${mix.id}`,
          kicker: banners.length === 0 ? 'Exclusive playlist' : 'Featured mood',
          title: mix.title,
          subtitle: `${mix.tracks.length} tracks · Curated`,
          description:
            mix.subtitle ||
            `Handpicked ${mix.title.toLowerCase()} selections ready to stream.`,
          coverTrack: mix.coverTrack,
          mix,
          queue: mix.tracks,
        });
      }

      // If fewer than 2 mixes exist, fill cleanly from distinct track clusters
      if (banners.length < 2 && uniqueTracks.length >= 4) {
        const chunk1 = uniqueTracks.slice(0, Math.min(8, uniqueTracks.length));
        banners.push({
          id: 'banner-best-2026',
          kicker: 'Exclusive playlist',
          title: 'Best Picks Right Now',
          subtitle: `${chunk1.length} tracks · Kafal FM`,
          description: 'Fresh favorites selected across your active languages.',
          coverTrack: chunk1[0],
          queue: chunk1,
        });
        if (uniqueTracks.length >= 8) {
          const chunk2 = uniqueTracks.slice(4, Math.min(12, uniqueTracks.length));
          banners.push({
            id: 'banner-late-drive',
            kicker: 'Curated session',
            title: 'Evening Soundtracks',
            subtitle: `${chunk2.length} tracks · Unwind`,
            description: 'Smooth melodies paired for calm late-day listening.',
            coverTrack: chunk2[0],
            queue: chunk2,
          });
        }
      }

      // 2. Blast Today circular vinyl disc cards (up to 4)
      const blast: Array<{
        id: string;
        kicker: string;
        title: string;
        subtitle: string;
        coverTrack: Track;
        orbitTracks: Track[];
        mix?: AutoMixCard;
        queue: Track[];
      }> = [];

      for (const mix of mixes) {
        if (blast.length >= 4) break;
        if (usedBannerMixIds.has(mix.id) && mixes.length > 3) continue;
        if (!mix?.coverTrack || !mix.tracks?.length) continue;
        const distinctOrbit = mix.tracks
          .filter((t) => t.id !== mix.coverTrack.id)
          .slice(0, 3);
        blast.push({
          id: `blast-${mix.id}`,
          kicker: blast.length === 0 ? 'Public playlist' : 'Daily mix',
          title: mix.title,
          subtitle:
            mix.subtitle ||
            `${mix.tracks.length} songs · ${parseTrackEntities(mix.coverTrack).primaryArtist || 'Various artists'}`,
          coverTrack: mix.coverTrack,
          orbitTracks: distinctOrbit,
          mix,
          queue: mix.tracks,
        });
      }

      if (blast.length < 2 && uniqueTracks.length >= 4) {
        const half = Math.max(2, Math.floor(uniqueTracks.length / 2));
        const firstSet = uniqueTracks.slice(0, Math.min(half, 10));
        const secondSet = uniqueTracks.slice(half, Math.min(half + 10, uniqueTracks.length));
        if (firstSet.length > 0 && blast.length < 2) {
          blast.push({
            id: 'blast-daily-rotation',
            kicker: 'Public playlist',
            title: 'Daily Rotation',
            subtitle: `Featuring ${parseTrackEntities(firstSet[0]).primaryArtist || firstSet[0].artist}`,
            coverTrack: firstSet[0],
            orbitTracks: firstSet.slice(1, 4),
            queue: firstSet,
          });
        }
        if (secondSet.length > 0 && blast.length < 2) {
          blast.push({
            id: 'blast-fresh-drops',
            kicker: 'Fresh mix',
            title: 'Fresh Cuts Today',
            subtitle: `With ${parseTrackEntities(secondSet[0]).primaryArtist || secondSet[0].artist}`,
            coverTrack: secondSet[0],
            orbitTracks: secondSet.slice(1, 4),
            queue: secondSet,
          });
        }
      }

      // 3. Numbered Top Ranked portrait strip (1..6) using distinct tracks not leading banners
      const bannerLeadIds = new Set(banners.map((b) => b.coverTrack.id));
      const rankedCandidates = uniqueTracks.filter((t) => !bannerLeadIds.has(t.id));
      const ranked = (rankedCandidates.length >= 4 ? rankedCandidates : uniqueTracks).slice(
        0,
        8
      );

      return { bannerCards: banners, blastMixes: blast, rankedTracks: ranked };
    }, [tracks, mixes]);

    if (
      bannerCards.length === 0 &&
      blastMixes.length === 0 &&
      rankedTracks.length === 0
    ) {
      return null;
    }

    return (
      <div className="space-y-8">
        {/* 1. Exclusive Playlist — Peeking Landscape Banner Cards */}
        {bannerCards.length > 0 && (
          <section aria-label="Exclusive playlists" className="space-y-3">
            <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex items-stretch gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 pb-1">
              {bannerCards.map((card, idx) => {
                const isActive = Boolean(
                  currentTrackId && card.queue.some((t) => t.id === currentTrackId)
                );
                const isCardPlaying = isActive && isPlaying;
                const handleOpen = () => {
                  if (isActive) {
                    onTogglePlayPause();
                  } else if (card.mix) {
                    onPlayMix(card.mix);
                  } else if (card.queue[0]) {
                    onSelectTrack(card.queue[0], card.queue);
                  }
                };

                return (
                  <div
                    key={card.id}
                    className="w-[82vw] max-w-[330px] sm:w-[340px] shrink-0 snap-start flex flex-col gap-2.5"
                  >
                    <div className="space-y-0.5 px-0.5">
                      <p className="text-[11px] font-medium tracking-[0.06em] text-[#71717A] dark:text-[#A1A1AA]">
                        {card.kicker}
                      </p>
                      <h3 className="font-display text-[17px] font-bold tracking-tight text-[#09090B] dark:text-white leading-snug truncate">
                        {card.title}
                      </h3>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
                        {card.subtitle}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpen}
                      aria-label={`Play ${card.title}`}
                      className="group relative aspect-[16/9] w-full rounded-[24px] overflow-hidden text-left shadow-[0_18px_38px_-14px_rgba(9,9,11,0.32)] dark:shadow-[0_22px_44px_-16px_rgba(0,0,0,0.85)] cursor-pointer active:scale-[0.985] transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
                    >
                      <SafeCoverImage
                        trackId={card.coverTrack.id}
                        uniqueOwnerId={`editorial-banner:${card.id}`}
                        videoId={card.coverTrack.youtubeId}
                        src={card.coverTrack.thumbnailUrl}
                        title={card.title}
                        artist={card.coverTrack.artist}
                        alt={card.title}
                        variant="hero"
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        className="absolute inset-0 w-full h-full"
                        imgClassName="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.05]"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/32 to-black/28"
                      />
                      <div className="relative z-10 h-full p-4 flex flex-col justify-between">
                        <span className="text-[11px] font-semibold text-white/90 tracking-tight truncate max-w-[85%]">
                          {card.title}
                        </span>
                        <div className="flex items-end justify-between gap-3">
                          <p className="text-[11.5px] leading-snug text-white/88 line-clamp-2 max-w-[76%]">
                            {card.description}
                          </p>
                          <span className="w-10 h-10 rounded-full bg-white/22 backdrop-blur-md border border-white/40 text-white flex items-center justify-center shrink-0 shadow-lg group-hover:bg-[#10B981] group-hover:border-[#10B981] transition-colors">
                            {isCardPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 2. Blast Today — Airy Soft-Glass Circular Disc Cards */}
        {blastMixes.length > 0 && (
          <section aria-label="Blast Today" className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Blast Today
            </h2>

            <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex items-stretch gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 pb-1">
              {blastMixes.map((card, idx) => {
                const isActive = Boolean(
                  currentTrackId && card.queue.some((t) => t.id === currentTrackId)
                );
                const isCardPlaying = isActive && isPlaying;
                const handleOpen = () => {
                  if (isActive) {
                    onTogglePlayPause();
                  } else if (card.mix) {
                    onPlayMix(card.mix);
                  } else if (card.queue[0]) {
                    onSelectTrack(card.queue[0], card.queue);
                  }
                };

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={handleOpen}
                    aria-label={`Play ${card.title}`}
                    className="group w-[46vw] max-w-[186px] sm:w-[196px] shrink-0 snap-start rounded-[28px] kafal-glass-card p-4 pb-5 flex flex-col items-center text-center gap-3.5 cursor-pointer active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981]"
                  >
                    {/* Centered Circular Disc + Orbiting Track Avatars */}
                    <div className="relative w-[112px] h-[112px] flex items-center justify-center my-0.5">
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full ring-1 ring-black/[0.06] dark:ring-white/[0.12] bg-gradient-to-br from-[#10B981]/12 via-transparent to-black/[0.06] dark:to-white/[0.06]"
                      />
                      <div className="w-[96px] h-[96px] rounded-full overflow-hidden shadow-[0_14px_26px_-10px_rgba(9,9,11,0.38)] ring-2 ring-white/80 dark:ring-white/20">
                        <SafeCoverImage
                          trackId={card.coverTrack.id}
                          uniqueOwnerId={`blast-disc:${card.id}`}
                          videoId={card.coverTrack.youtubeId}
                          src={card.coverTrack.thumbnailUrl}
                          title={card.title}
                          artist={card.coverTrack.artist}
                          alt={card.title}
                          variant="tile"
                          loading={idx < 2 ? 'eager' : 'lazy'}
                          className="w-full h-full rounded-full"
                          imgClassName={`w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.06] ${
                            isCardPlaying ? 'scale-[1.04]' : ''
                          }`}
                        />
                      </div>

                      {/* Up to 2 tiny real orbit avatars from playlist tracks */}
                      {card.orbitTracks[0] && (
                        <div className="absolute -top-0.5 right-0 w-7 h-7 rounded-full overflow-hidden ring-2 ring-white dark:ring-[#18181F] shadow-md">
                          <SafeCoverImage
                            trackId={card.orbitTracks[0].id}
                            uniqueOwnerId={`blast-orbit-a:${card.id}`}
                            videoId={card.orbitTracks[0].youtubeId}
                            src={card.orbitTracks[0].thumbnailUrl}
                            title={card.orbitTracks[0].title}
                            artist={card.orbitTracks[0].artist}
                            alt=""
                            variant="tile"
                            className="w-full h-full rounded-full"
                            imgClassName="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      {card.orbitTracks[1] && (
                        <div className="absolute top-6 -right-1 w-6 h-6 rounded-full overflow-hidden ring-2 ring-white dark:ring-[#18181F] shadow-md">
                          <SafeCoverImage
                            trackId={card.orbitTracks[1].id}
                            uniqueOwnerId={`blast-orbit-b:${card.id}`}
                            videoId={card.orbitTracks[1].youtubeId}
                            src={card.orbitTracks[1].thumbnailUrl}
                            title={card.orbitTracks[1].title}
                            artist={card.orbitTracks[1].artist}
                            alt=""
                            variant="tile"
                            className="w-full h-full rounded-full"
                            imgClassName="w-full h-full object-cover"
                          />
                        </div>
                      )}

                      {/* Bottom-left overlapping frosted Play button */}
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 w-9 h-9 rounded-full bg-[#09090B]/88 dark:bg-white text-white dark:text-[#09090B] shadow-lg flex items-center justify-center ring-2 ring-white dark:ring-[#18181F] group-hover:bg-[#10B981] group-hover:text-white transition-colors"
                      >
                        {isCardPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </span>
                    </div>

                    <div className="w-full space-y-0.5 min-w-0">
                      <p className="text-[10.5px] font-medium tracking-[0.04em] text-[#71717A] dark:text-[#A1A1AA] truncate">
                        {card.kicker}
                      </p>
                      <h3 className="font-display text-[14.5px] font-bold tracking-tight text-[#09090B] dark:text-white truncate">
                        {card.title}
                      </h3>
                      <p className="text-[11px] text-[#52525B] dark:text-[#A1A1AA] truncate">
                        {card.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. Top Ranked Today — Numbered Portrait Cards (1, 2, 3...) */}
        {rankedTracks.length > 0 && (
          <section aria-label="Playlist of the Day" className="space-y-3.5">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Playlist of the Day
            </h2>

            <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex items-start gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 pb-1">
              {rankedTracks.map((track, idx) => {
                const isActive = currentTrackId === track.id;
                const parsed = parseTrackEntities(track);
                const cleanTitle = parsed.cleanTitle || track.title;
                const cleanArtist = parsed.primaryArtist || track.artist;

                return (
                  <button
                    key={getCanonicalTrackKey(track) || track.id}
                    type="button"
                    onClick={() => onSelectTrack(track, rankedTracks)}
                    aria-label={`Play number ${idx + 1}: ${cleanTitle} by ${cleanArtist}`}
                    className={`group relative w-[124px] sm:w-[140px] aspect-[3/4] shrink-0 snap-start rounded-[22px] overflow-hidden text-left shadow-[0_14px_28px_-14px_rgba(9,9,11,0.34)] cursor-pointer active:scale-[0.97] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10B981] ${
                      isActive ? 'ring-2 ring-[#10B981]' : ''
                    }`}
                  >
                    <SafeCoverImage
                      trackId={track.id}
                      uniqueOwnerId={`ranked:${track.id}`}
                      videoId={track.youtubeId}
                      src={track.thumbnailUrl}
                      title={cleanTitle}
                      artist={cleanArtist}
                      alt={cleanTitle}
                      variant="hero"
                      loading={idx < 4 ? 'eager' : 'lazy'}
                      className="absolute inset-0 w-full h-full"
                      imgClassName="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.06]"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/82"
                    />
                    <span
                      aria-hidden="true"
                      className="relative z-10 block pt-2.5 pl-3 font-display text-lg font-extrabold text-white leading-none tabular-nums drop-shadow-sm"
                    >
                      {idx + 1}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 z-10 p-3 space-y-0.5">
                      <p className="font-display text-[12.5px] font-bold text-white leading-tight truncate">
                        {cleanTitle}
                      </p>
                      <p className="text-[11px] text-white/78 truncate">
                        {cleanArtist}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }
);

EditorialVeloraShowcase.displayName = 'EditorialVeloraShowcase';
