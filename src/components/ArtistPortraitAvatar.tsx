import React, { useEffect, useMemo, useState } from 'react';
import { ArtistProfile } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import { MULTI_LANGUAGE_ARTIST_META } from '../data/multiLanguageCatalog';
import {
  buildArtworkCandidateChain,
  extractCleanYouTubeId,
  isYouTubeThumbnailUrl,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import { getArtistInitials } from '../utils/trackMetadataParser';

interface ArtistPortraitAvatarProps {
  artist?: ArtistProfile | null;
  name: string;
  photoVideoId?: string;
  coverImageUrl?: string;
  sizeClass?: string;
  roundedClass?: string;
  textClass?: string;
  ringClass?: string;
  className?: string;
}

const MONOGRAM_GRADIENTS = [
  'from-[#0284C7]/25 via-[var(--bg-elevated)] to-[#0F766E]/25',
  'from-[#C2592B]/25 via-[var(--bg-elevated)] to-[#B45309]/25',
  'from-[#0F766E]/25 via-[var(--bg-elevated)] to-[#0284C7]/25',
  'from-[#4F46E5]/25 via-[var(--bg-elevated)] to-[#0284C7]/25',
  'from-[#2D6A4F]/25 via-[var(--bg-elevated)] to-[#C2592B]/25',
  'from-[#B45309]/25 via-[var(--bg-elevated)] to-[#0F766E]/25',
];

function pickGradientForName(name: string): string {
  let h = 2166136261;
  const normalized = name.trim().toLowerCase();
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return MONOGRAM_GRADIENTS[(h >>> 0) % MONOGRAM_GRADIENTS.length];
}

/**
 * Clean artist portrait avatar with:
 * - Strict `object-cover object-top` portrait framing
 * - Subtle top-anchored zoom on widescreen video stills to crop out black bars & poster text overlays
 * - Automatic detection of YouTube 120x90 unavailable grey placeholders
 * - Styled initial/monogram fallback whenever no clean portrait exists
 */
export const ArtistPortraitAvatar: React.FC<ArtistPortraitAvatarProps> = ({
  artist = null,
  name,
  photoVideoId,
  coverImageUrl,
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-full',
  textClass = 'text-sm',
  ringClass = 'ring-2 ring-[var(--border-hairline)]',
  className = '',
}) => {
  const extendedMeta = artist
    ? ARTIST_EXTENDED_META[artist.id] || MULTI_LANGUAGE_ARTIST_META[artist.id]
    : null;

  const directUrl = useMemo(
    () => sanitizeImageUrl(coverImageUrl || extendedMeta?.coverImageUrl || ''),
    [coverImageUrl, extendedMeta?.coverImageUrl]
  );

  const cleanVideoId = useMemo(
    () => extractCleanYouTubeId(photoVideoId || artist?.photoVideoId || ''),
    [photoVideoId, artist?.photoVideoId]
  );

  const candidates = useMemo(() => {
    const list: Array<{ src: string; isVideoStill: boolean }> = [];
    const seen = new Set<string>();
    const add = (src: string, isVideoStill: boolean) => {
      if (!src || seen.has(src)) return;
      seen.add(src);
      list.push({ src, isVideoStill });
    };

    if (directUrl) {
      add(directUrl, isYouTubeThumbnailUrl(directUrl));
    }

    if (cleanVideoId) {
      const chain = buildArtworkCandidateChain({
        cachedBlobUrl: null,
        blobFailed: true,
        videoId: cleanVideoId,
        preferHighRes: false,
      });
      for (const item of chain) {
        add(item.src, true);
      }
    }

    return list;
  }, [directUrl, cleanVideoId]);

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isWidescreen, setIsWidescreen] = useState(false);

  useEffect(() => {
    setCandidateIndex(0);
    setIsLoaded(false);
    setIsWidescreen(false);
  }, [directUrl, cleanVideoId, artist?.id, name]);

  const activeCandidate =
    candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  const initials = (artist?.monogram?.trim() || getArtistInitials(name)).slice(
    0,
    2
  );
  const gradientClass = useMemo(() => pickGradientForName(name), [name]);

  const shouldCropPosterEdges = Boolean(
    activeCandidate && (activeCandidate.isVideoStill || isWidescreen)
  );

  if (!activeCandidate) {
    return (
      <div
        aria-label={`${name} monogram`}
        className={`${sizeClass} ${roundedClass} ${ringClass} shrink-0 overflow-hidden bg-gradient-to-br ${gradientClass} flex items-center justify-center select-none ${className}`}
      >
        <span
          className={`font-display font-extrabold tracking-tight kafal-accent-text ${textClass}`}
        >
          {initials}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative ${sizeClass} ${roundedClass} ${ringClass} shrink-0 overflow-hidden bg-gradient-to-br ${gradientClass} flex items-center justify-center ${className}`}
    >
      {/* Clean monogram stays visible beneath while portrait loads */}
      {!isLoaded && (
        <span
          aria-hidden="true"
          className={`font-display font-extrabold tracking-tight kafal-accent-text opacity-80 select-none ${textClass}`}
        >
          {initials}
        </span>
      )}

      <img
        src={activeCandidate.src}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          setIsLoaded(false);
          setCandidateIndex((prev) => prev + 1);
        }}
        onLoad={(e) => {
          const img = e.currentTarget;
          // Reject YouTube's 120x90 unavailable grey placeholder frame
          if (
            activeCandidate.isVideoStill &&
            img.naturalWidth <= 120 &&
            img.naturalHeight <= 90
          ) {
            setIsLoaded(false);
            setCandidateIndex((prev) => prev + 1);
            return;
          }
          if (img.naturalWidth > 0 && img.naturalHeight > 0) {
            setIsWidescreen(img.naturalWidth / img.naturalHeight >= 1.2);
          }
          setIsLoaded(true);
        }}
        className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-200 ${
          shouldCropPosterEdges ? 'scale-[1.28] origin-top' : ''
        } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
};
