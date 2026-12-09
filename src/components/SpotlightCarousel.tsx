import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { getDynamicDisplayYear, isVerified2026Track } from '../utils/freshnessEngine';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';

interface SpotlightCarouselProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  isDark?: boolean;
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
  isDark = false,
  badgePrefix = 'SPOTLIGHT',
  sectionAriaLabel = 'Spotlight 2026',
  onSelectTrack,
  onPlayPause,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const spotlightTracks = useMemo(() => {
    const unique: Track[] = [];
    const seen = new Set<string>();
    for (const t of tracks) {
      if (!isVerified2026Track(t)) continue;
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
      if (unique.length >= 4) break;
    }
    return unique;
  }, [tracks]);

  const activeSlideTrack = spotlightTracks[activeIndex] || spotlightTracks[0] || null;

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

  if (spotlightTracks.length === 0 || !activeSlideTrack) return null;

  return (
    <section
      aria-label={sectionAriaLabel}
      className="w-full max-w-full overflow-hidden"
    >
      {/* Compact Balanced Spotlight Card (Glacier-to-Midnight/Copper Atmospheric Gradient) */}
      <div
        className="w-full max-w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-md relative transition-colors duration-300"
        style={{
          background: isDark
            ? 'radial-gradient(95% 130% at 8% 0%, rgba(45, 212, 191, 0.24) 0%, transparent 56%), radial-gradient(95% 130% at 96% 100%, rgba(234, 88, 12, 0.28) 0%, transparent 58%), linear-gradient(128deg, #0D2329 0%, #101E28 52%, #261814 100%)'
            : 'radial-gradient(95% 130% at 8% 0%, rgba(15, 118, 110, 0.44) 0%, transparent 58%), radial-gradient(95% 130% at 96% 100%, rgba(194, 65, 12, 0.36) 0%, transparent 60%), linear-gradient(128deg, #0F383C 0%, #132531 54%, #381D14 100%)',
          border: isDark
            ? '1px solid rgba(45, 212, 191, 0.22)'
            : '1px solid rgba(15, 118, 110, 0.24)',
        }}
      >
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="relative z-10 w-full max-w-full overflow-x-auto snap-x snap-mandatory flex no-scrollbar"
        >
          {spotlightTracks.map((track, slideIdx) => {
            const parsed = parseTrackEntities(track);
            const cleanTitle =
              parsed.cleanTitle || sanitizeSpotlightTitle(track.title, track.artist);
            const isCurrent = currentTrack?.id === track.id;
            const isPlayingThis = isCurrent && isPlaying;
            const releaseYear = getDynamicDisplayYear(track) || '2026';
            const langLabel = getTrackLanguageLabel(track);
            const badgeLabel = `${badgePrefix} · ${releaseYear}`;

            return (
              <div
                key={track.id}
                data-spotlight-card="true"
                onClick={() => {
                  if (isCurrent) {
                    onPlayPause();
                  } else {
                    onSelectTrack(track, spotlightTracks);
                  }
                }}
                className="w-full max-w-full shrink-0 snap-center p-4 sm:p-5 relative cursor-pointer group flex flex-col gap-3 box-border overflow-hidden"
              >
                {/* Softly Blurred Artwork Wash strictly out of document flow */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden pointer-events-none select-none"
                >
                  <SafeCoverImage
                    trackId={track.id}
                    videoId={track.youtubeId}
                    src={track.thumbnailUrl}
                    title={cleanTitle}
                    artist={parsed.primaryArtist}
                    alt=""
                    variant="backdrop"
                    loading="eager"
                    enableRecovery={false}
                    className="absolute inset-0 w-full h-full opacity-25 blur-xl"
                    imgClassName={`w-full h-full object-cover object-center transition-transform duration-700 ${
                      slideIdx === activeIndex ? 'scale-120' : 'scale-110'
                    }`}
                  />
                </div>

                {/* Balanced Glacier-to-Copper Atmospheric Scrim (>= 7:1 Text Legibility) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(122deg, rgba(11, 31, 37, 0.84) 0%, rgba(16, 30, 40, 0.72) 55%, rgba(46, 22, 14, 0.68) 100%)',
                  }}
                />

                {/* Top Row: SPOTLIGHT · 2026 + Language Pill */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider text-[#CCFBF1] kafal-tabular max-w-full truncate"
                    style={{
                      backgroundColor: 'rgba(15, 118, 110, 0.42)',
                      border: '1px solid rgba(45, 212, 191, 0.34)',
                    }}
                  >
                    {badgeLabel}
                  </span>

                  {langLabel && (
                    <span
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold text-[#E2E8F0] shrink-0"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.12)',
                        border: '1px solid rgba(255, 255, 255, 0.18)',
                      }}
                    >
                      {langLabel}
                    </span>
                  )}
                </div>

                {/* Main Row: 60x60 Rounded Square Cover + Centered Title/Artist + Right Copper Play Now CTA */}
                <div className="relative z-10 flex items-center gap-3 sm:gap-4">
                  <SafeCoverImage
                    trackId={track.id}
                    videoId={track.youtubeId}
                    src={track.thumbnailUrl}
                    title={cleanTitle}
                    artist={parsed.primaryArtist}
                    alt={cleanTitle}
                    variant="hero"
                    loading="eager"
                    isActive={isCurrent}
                    isPlaying={isPlayingThis}
                    showEqualizer={true}
                    className="w-[60px] h-[60px] aspect-square rounded-xl shrink-0 shadow-lg ring-1 ring-white/25"
                    imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.12] transition-transform duration-500"
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h2 className="font-display font-extrabold text-[15.5px] sm:text-xl text-[#F8FAFC] leading-snug line-clamp-2">
                      {cleanTitle}
                    </h2>
                    <p className="text-xs sm:text-[13px] font-medium text-[#CBD5E1] truncate">
                      {parsed.displayArtistLine}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isCurrent) {
                        onPlayPause();
                      } else {
                        onSelectTrack(track, spotlightTracks);
                      }
                    }}
                    className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-full bg-[#C2410C] hover:bg-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#F97316] text-white text-xs font-extrabold tracking-tight inline-flex items-center gap-1.5 shadow-md shadow-black/25 cursor-pointer kafal-press shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]"
                  >
                    {isPlayingThis ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play Now</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Compact Inline Slide Indicators (only when multiple 2026 spotlight slides exist) */}
                {spotlightTracks.length > 1 && (
                  <div
                    className="relative z-10 flex items-center gap-1.5 pt-0.5"
                    role="tablist"
                    aria-label="Featured Drop slides"
                  >
                    {spotlightTracks.map((dotTrack, idx) => {
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={dotTrack.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          aria-label={`View spotlight ${idx + 1}: ${sanitizeSpotlightTitle(
                            dotTrack.title,
                            dotTrack.artist
                          )}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            jumpToSlide(idx);
                          }}
                          className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                            isActive
                              ? 'w-6 bg-[#2DD4BF]'
                              : 'w-1.5 bg-white/35 hover:bg-white/65'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
