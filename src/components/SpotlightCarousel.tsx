import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';
import {
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import { getDynamicDisplayYear } from '../utils/freshnessEngine';

interface SpotlightCarouselProps {
  tracks: Track[];
  currentTrack: Track;
  isPlaying: boolean;
  badgePrefix?: string;
  sectionAriaLabel?: string;
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onPlayPause: () => void;
}

function sanitizeSpotlightTitle(rawTitle: string, artistName?: string): string {
  if (!rawTitle) return 'Untitled Track';

  let clean = rawTitle
    .split('|')[0]
    .replace(
      /\([^)]*(official|video|audio|song|garhwali|kumaoni|jaunsari|uttarakhand|pahadi|full|hd|4k|lyrics|new|20\d{2})[^)]*\)/gi,
      ''
    )
    .replace(/\[[^\]]*\]/g, '')
    .replace(
      /\b(official\s*(music\s*)?(video|audio)|full\s*(hd\s*)?song|new\s*(garhwali|kumaoni|jaunsari|pahadi|uttarakhandi?)\s*song(\s*20\d{2})?|lyrical\s*video|hd\s*video|4k)\b/gi,
      ''
    )
    .replace(/\s*[-–—:]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (artistName) {
    const escapedArtist = artistName
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (escapedArtist) {
      clean = clean
        .replace(new RegExp(`\\s*[-–—]\\s*${escapedArtist}$`, 'i'), '')
        .replace(new RegExp(`^${escapedArtist}\\s*[-–—:]\\s*`, 'i'), '')
        .trim();
    }
  }

  const dashParts = clean.split(/\s*[-–—]\s*/).filter(Boolean);
  if (
    dashParts.length >= 2 &&
    dashParts[0].toLowerCase() === dashParts[1].toLowerCase()
  ) {
    clean = dashParts[0];
  }

  return clean || rawTitle.split('|')[0].trim() || rawTitle;
}

export const SpotlightCarousel: React.FC<SpotlightCarouselProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  badgePrefix = 'PREMIERE',
  sectionAriaLabel = 'Featured Premieres',
  onSelectTrack,
  onPlayPause,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const spotlightTracks = useMemo(() => {
    const unique: Track[] = [];
    const seen = new Set<string>();
    for (const t of tracks) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
      if (unique.length >= 4) break;
    }
    return unique;
  }, [tracks]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || container.clientWidth === 0) return;
    const nextIdx = Math.round(container.scrollLeft / container.clientWidth);
    const bounded = Math.max(0, Math.min(spotlightTracks.length - 1, nextIdx));
    setActiveIndex(bounded);
  }, [spotlightTracks.length]);

  useEffect(() => {
    if (activeIndex >= spotlightTracks.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, spotlightTracks.length]);

  const jumpToSlide = useCallback((index: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    setActiveIndex(index);
    container.scrollTo({
      left: index * container.clientWidth,
      behavior: 'smooth',
    });
  }, []);

  if (spotlightTracks.length === 0) return null;

  const activeSlideTrack = spotlightTracks[activeIndex] || spotlightTracks[0];
  const isActiveSlideCurrent = currentTrack.id === activeSlideTrack.id;
  const isActiveSlidePlaying = isActiveSlideCurrent && isPlaying;

  return (
    <section
      aria-label={sectionAriaLabel}
      className="w-full max-w-full overflow-hidden"
    >
      {/* Full-Bleed Horizontal Scroll-Snap Glassmorphic Editorial Hero Card */}
      <div className="w-full max-w-full rounded-3xl overflow-hidden shadow-xl relative bg-[#0B1117] ring-1 ring-white/10">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="w-full max-w-full overflow-x-auto snap-x snap-mandatory flex no-scrollbar"
        >
          {spotlightTracks.map((track, slideIdx) => {
            const cleanTitle = sanitizeSpotlightTitle(track.title, track.artist);
            const isCurrent = currentTrack.id === track.id;
            const isPlayingThis = isCurrent && isPlaying;
            const releaseYear = getDynamicDisplayYear(track);
            const regionalArt = getRegionalFallbackArtwork(track.region);
            const cleanYtId = extractCleanYouTubeId(track.youtubeId);
            const safeThumb = sanitizeImageUrl(track.thumbnailUrl);
            const coverUrl =
              safeThumb && !safeThumb.includes('hqdefault')
                ? safeThumb
                : cleanYtId
                  ? `https://i.ytimg.com/vi/${cleanYtId}/hqdefault.jpg`
                  : safeThumb || regionalArt.imageSrc;

            return (
              <div
                key={track.id}
                data-spotlight-card="true"
                onClick={() => {
                  if (isCurrent) {
                    onPlayPause();
                  } else {
                    onSelectTrack(track, tracks);
                  }
                }}
                className="w-full max-w-full shrink-0 snap-center min-h-[196px] sm:min-h-[228px] relative cursor-pointer group flex flex-col justify-between p-4 sm:p-6 pb-14 sm:pb-16 box-border overflow-hidden"
              >
                {/* Full-Bleed Artwork with Subtle Parallax Depth */}
                <img
                  src={coverUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    if (e.currentTarget.src !== regionalArt.imageSrc) {
                      e.currentTarget.src = regionalArt.imageSrc;
                    }
                  }}
                  className={`absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out pointer-events-none select-none ${
                    slideIdx === activeIndex
                      ? 'scale-105 group-hover:scale-110'
                      : 'scale-110'
                  }`}
                />

                {/* Warm Himalayan Twilight Glassmorphic Gradient Scrim */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(125deg, rgba(11, 17, 23, 0.90) 0%, rgba(15, 42, 54, 0.72) 52%, rgba(227, 100, 20, 0.34) 100%)',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(11, 17, 23, 0.15) 0%, rgba(11, 17, 23, 0.72) 100%)',
                  }}
                />

                {/* Top Editorial Premiere Pill */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[10px] font-bold uppercase tracking-wider text-white/95 kafal-tabular max-w-full truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF7B29] shrink-0" />
                    <span className="truncate">
                      {badgePrefix} · {releaseYear}
                    </span>
                  </span>
                </div>

                {/* Middle Row: Crisp Floating Artwork Thumbnail + Editorial Title & Artist */}
                <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 mt-3">
                  <TrackArtwork
                    trackId={track.id}
                    videoId={track.youtubeId}
                    thumbnailUrl={coverUrl}
                    region={track.region}
                    alt={cleanTitle}
                    artist={track.artist}
                    isActive={isCurrent}
                    isPlaying={isPlayingThis}
                    showEqualizer={true}
                    className="w-[74px] h-[74px] sm:w-[96px] sm:h-[96px] rounded-2xl shrink-0 shadow-2xl ring-1 ring-white/25"
                    imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="font-display font-extrabold text-lg sm:text-2xl text-white leading-tight line-clamp-2 drop-shadow-sm">
                      {cleanTitle}
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-white/85 truncate">
                      {track.artist}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Anchored Bottom Overlay Bar: Pagination Dots (Bottom-Left) + High-Contrast Saffron Play Pill (Bottom-Right) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-4 sm:px-6 pb-3.5 sm:pb-4 flex items-center justify-between gap-3">
          {/* Bottom-Left Pagination Dots */}
          <div
            className="pointer-events-auto flex items-center gap-1.5"
            role="tablist"
            aria-label="Featured Premiere slides"
          >
            {spotlightTracks.map((track, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`View premiere ${idx + 1}: ${sanitizeSpotlightTitle(
                    track.title,
                    track.artist
                  )}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToSlide(idx);
                  }}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'w-6 bg-[#FF7B29]'
                      : 'w-1.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              );
            })}
          </div>

          {/* Bottom-Right High-Contrast Saffron-Orange Play Pill */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (isActiveSlideCurrent) {
                onPlayPause();
              } else {
                onSelectTrack(activeSlideTrack, tracks);
              }
            }}
            className="pointer-events-auto px-4 py-2 rounded-full bg-[#E36414] hover:bg-[#D1560D] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-black/25 cursor-pointer kafal-press shrink-0"
          >
            {isActiveSlidePlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
