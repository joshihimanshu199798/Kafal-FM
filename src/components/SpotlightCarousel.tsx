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
  isDark = false,
  badgePrefix = 'FEATURED DROP',
  sectionAriaLabel = 'Featured Drop Spotlight',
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

  const activeSlideTrack = spotlightTracks[activeIndex] || spotlightTracks[0] || null;
  const dynamicTheme = useDynamicTrackTheme(activeSlideTrack, isDark);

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

  const isActiveSlideCurrent = currentTrack?.id === activeSlideTrack.id;
  const isActiveSlidePlaying = isActiveSlideCurrent && isPlaying;

  return (
    <section
      aria-label={sectionAriaLabel}
      className="w-full max-w-full overflow-hidden"
    >
      {/* Wide Editorial Featured Drop Spotlight with Soft Thumbnail-Matched Gradient */}
      <div
        className="w-full max-w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-lg relative transition-colors duration-500"
        style={{
          backgroundColor: isDark ? '#151E26' : '#13222E',
          border: isDark
            ? `1px solid ${dynamicTheme.accentSoftBorder}`
            : '1px solid rgba(13, 27, 36, 0.12)',
        }}
      >
        {/* Thumbnail-Matched Soft Gradient Ambient Layer */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
          style={{
            background: `radial-gradient(110% 140% at 92% 14%, ${dynamicTheme.ambientHalo} 0%, transparent 62%), linear-gradient(125deg, #0D1318 0%, #151E26 54%, #1D2833 100%)`,
          }}
        />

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
            const releaseYear = getDynamicDisplayYear(track);
            const numericReleaseYear = Number(releaseYear) || 0;
            const langLabel = getTrackLanguageLabel(track);
            const badgeLabel =
              numericReleaseYear >= 2026
                ? `${badgePrefix} · ${releaseYear}`
                : releaseYear
                  ? `SPOTLIGHT · ${releaseYear}`
                  : `SPOTLIGHT · ${langLabel || 'PICK'}`;
            const regionalArt = getRegionalFallbackArtwork(track.region);
            const cleanYtId = extractCleanYouTubeId(track.youtubeId);
            const safeThumb = sanitizeImageUrl(track.thumbnailUrl);
            const coverUrl =
              safeThumb && !safeThumb.includes('hqdefault') && !safeThumb.includes('sddefault')
                ? safeThumb
                : cleanYtId
                  ? `https://i.ytimg.com/vi/${cleanYtId}/mqdefault.jpg`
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
                className="w-full max-w-full shrink-0 snap-center min-h-[184px] sm:min-h-[212px] relative cursor-pointer group flex flex-col justify-between p-4 sm:p-5 pb-14 sm:pb-15 box-border overflow-hidden"
              >
                {/* Softly Blurred Artwork Wash for Thumbnail-Matched Atmospheric Depth */}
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
                  className={`absolute inset-0 w-full h-full object-cover object-center opacity-28 blur-xl pointer-events-none select-none transition-transform duration-700 ${
                    slideIdx === activeIndex ? 'scale-125' : 'scale-110'
                  }`}
                />

                {/* High-Contrast Scrim Ensuring >= 7:1 Text Legibility */}
                <div
                  aria-hidden="true"
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(120deg, rgba(13, 19, 24, 0.88) 0%, rgba(21, 30, 38, 0.72) 55%, rgba(13, 19, 24, 0.52) 100%)',
                  }}
                />

                {/* Top Release Pill + Language Tag */}
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center px-2.5 py-1 rounded-full backdrop-blur-md text-[10px] font-bold uppercase tracking-wider text-[#F2F7FA] kafal-tabular max-w-full truncate"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.12)',
                      border: '1px solid rgba(255, 255, 255, 0.18)',
                    }}
                  >
                    {badgeLabel}
                  </span>

                  {langLabel && (
                    <span className="text-[10.5px] font-semibold text-[#A6BCCB] shrink-0">
                      {langLabel}
                    </span>
                  )}
                </div>

                {/* Main Row: Clean Square Cover Art + Editorial Track Title & Artist */}
                <div className="relative z-10 flex items-center gap-3.5 sm:gap-4 mt-3">
                  <TrackArtwork
                    trackId={track.id}
                    videoId={track.youtubeId}
                    thumbnailUrl={coverUrl}
                    region={track.region}
                    alt={cleanTitle}
                    artist={parsed.primaryArtist}
                    isActive={isCurrent}
                    isPlaying={isPlayingThis}
                    showEqualizer={true}
                    className="w-[82px] h-[82px] sm:w-[100px] sm:h-[100px] aspect-square rounded-xl shrink-0 shadow-xl ring-1 ring-white/20"
                    imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.15] transition-transform duration-500"
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="font-display font-extrabold text-lg sm:text-2xl text-[#F2F7FA] leading-tight line-clamp-2">
                      {cleanTitle}
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-[#A6BCCB] truncate">
                      {parsed.displayArtistLine}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Control Rail: Slide Indicators + High-Contrast Play Now Pill */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-4 sm:px-5 pb-3.5 flex items-center justify-between gap-3">
          <div
            className="pointer-events-auto flex items-center gap-1.5"
            role="tablist"
            aria-label="Featured Drop slides"
          >
            {spotlightTracks.map((track, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={track.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`View spotlight ${idx + 1}: ${sanitizeSpotlightTitle(
                    track.title,
                    track.artist
                  )}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    jumpToSlide(idx);
                  }}
                  style={
                    isActive
                      ? { backgroundColor: dynamicTheme.accentSolid }
                      : undefined
                  }
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'w-6'
                      : 'w-1.5 bg-white/35 hover:bg-white/65'
                  }`}
                />
              );
            })}
          </div>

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
            className="pointer-events-auto min-h-[38px] px-4 py-2 rounded-full bg-[#E07A47] hover:bg-[#D16A37] text-[#0D1318] text-xs font-extrabold tracking-tight flex items-center gap-1.5 shadow-lg shadow-black/30 cursor-pointer kafal-press shrink-0"
          >
            {isActiveSlidePlaying ? (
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
      </div>
    </section>
  );
};
