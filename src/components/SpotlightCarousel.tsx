import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { getDynamicDisplayYear, isVerified2026Track } from '../utils/freshnessEngine';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { useDynamicTrackTheme } from '../utils/artworkAmbientGlow';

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
  badgePrefix = 'Spotlight',
  sectionAriaLabel = 'Spotlight',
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
    if (unique.length === 0) {
      for (const t of tracks) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          unique.push(t);
        }
        if (unique.length >= 4) break;
      }
    }
    return unique;
  }, [tracks]);

  const activeSlideTrack = spotlightTracks[activeIndex] || spotlightTracks[0] || null;
  const ambientTheme = useDynamicTrackTheme(activeSlideTrack, true);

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
      className="relative w-full max-w-full"
    >
      {/* Subtle Dynamic Radial Ambient Glow Behind Spotlight Hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-4 -top-10 -bottom-6 -z-10 opacity-55 blur-3xl transition-all duration-700"
        style={{
          background: `radial-gradient(65% 65% at 28% 38%, rgba(${ambientTheme.glowPrimaryRgb}, 0.42) 0%, rgba(${ambientTheme.glowSecondaryRgb}, 0.16) 52%, transparent 80%)`,
        }}
      />

      {/* Full-Width Cinematic Spotlight Card */}
      <div className="w-full max-w-full rounded-3xl overflow-hidden bg-[#141417] border border-black/[0.08] dark:border-white/[0.08] shadow-[0_20px_48px_-18px_rgba(9,9,11,0.28)] dark:shadow-[0_24px_56px_-18px_rgba(0,0,0,0.8)] relative">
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
            const kickerText = langLabel
              ? `${badgePrefix} · ${langLabel} · ${releaseYear}`
              : `${badgePrefix} · ${releaseYear}`;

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
                className="w-full max-w-full shrink-0 snap-center relative cursor-pointer group min-h-[260px] sm:min-h-[300px] flex flex-col justify-end p-5 sm:p-7 overflow-hidden"
              >
                {/* Full-Bleed Crisp Artwork Layer + Soft Blurred Ambient Extension */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden pointer-events-none select-none"
                >
                  {Math.abs(slideIdx - activeIndex) <= 1 && (
                    <SafeCoverImage
                      trackId={track.id}
                      videoId={track.youtubeId}
                      src={track.thumbnailUrl}
                      title={cleanTitle}
                      artist={parsed.primaryArtist}
                      alt=""
                      variant="backdrop"
                      loading={slideIdx === 0 ? 'eager' : 'lazy'}
                      enableRecovery={false}
                      className="w-full h-full"
                      imgClassName={`w-full h-full object-cover object-center transition-transform duration-700 ${
                        slideIdx === activeIndex ? 'scale-105 group-hover:scale-110' : 'scale-105'
                      }`}
                    />
                  )}
                </div>

                {/* Measured Obsidian Contrast Scrim (>= 7:1 Text Legibility) */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(9, 9, 11, 0.14) 0%, rgba(9, 9, 11, 0.56) 52%, rgba(9, 9, 11, 0.94) 100%)',
                  }}
                />

                {/* Bottom Content Overlay */}
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-[12px] font-medium text-[#A1A1AA] truncate">
                      {kickerText}
                    </p>
                    <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white leading-[1.15] line-clamp-2 text-balance">
                      {cleanTitle}
                    </h2>
                    <p className="text-sm font-medium text-[#A1A1AA] truncate">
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
                    className="min-h-[48px] px-6 rounded-full bg-[#FF3B5C] hover:bg-[#FF526F] text-white text-sm font-bold tracking-tight inline-flex items-center gap-2 shadow-[0_12px_28px_-6px_rgba(255,59,92,0.55)] cursor-pointer active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {isPlayingThis ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                        <span>Play</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Minimal Slide Progress Dots */}
                {spotlightTracks.length > 1 && (
                  <div
                    className="relative z-10 flex items-center gap-1.5 pt-4"
                    role="tablist"
                    aria-label="Featured spotlight slides"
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
                          className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                            isActive
                              ? 'w-6 bg-[#FF3B5C]'
                              : 'w-2 bg-white/30 hover:bg-white/60'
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
