import React, { useMemo } from 'react';
import { ArtistProfile } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import { MULTI_LANGUAGE_ARTIST_META } from '../data/multiLanguageCatalog';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { SafeCoverImage } from './SafeCoverImage';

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
  loading?: 'lazy' | 'eager';
}

/**
 * Clean artist portrait avatar powered by SafeCoverImage:
 * - Cascades hqdefault.jpg -> mqdefault.jpg -> default.jpg (and external portrait URL if non-YouTube)
 * - Rejects YouTube 120x90 grey placeholders automatically
 * - Strict `object-cover object-top` portrait framing with edge crop for video stills
 * - Deterministic Nanda Devi Glacier / Copper / Midnight monogram fallback only after all URLs fail
 */
export const ArtistPortraitAvatar: React.FC<ArtistPortraitAvatarProps> = ({
  artist = null,
  name,
  photoVideoId,
  coverImageUrl,
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-full',
  ringClass = 'ring-2 ring-[var(--border-hairline)]',
  className = '',
  loading = 'eager',
}) => {
  const extendedMeta = artist
    ? ARTIST_EXTENDED_META[artist.id] || MULTI_LANGUAGE_ARTIST_META[artist.id]
    : null;

  const resolvedSrc = useMemo(
    () =>
      coverImageUrl ||
      extendedMeta?.coverImageUrl ||
      artist?.photoUrl ||
      '',
    [coverImageUrl, extendedMeta?.coverImageUrl, artist?.photoUrl]
  );

  const resolvedVideoId = useMemo(
    () =>
      extractCleanYouTubeId(photoVideoId) ||
      extractCleanYouTubeId(artist?.photoVideoId) ||
      extractCleanYouTubeId(resolvedSrc) ||
      '',
    [photoVideoId, artist?.photoVideoId, resolvedSrc]
  );

  return (
    <SafeCoverImage
      trackId={artist?.id ? `artist-${artist.id}` : `artist-${name}`}
      videoId={resolvedVideoId}
      src={resolvedSrc}
      title={name}
      artist={name}
      alt={name}
      variant="avatar"
      loading={loading}
      enableRecovery={false}
      className={`${sizeClass} ${roundedClass} ${ringClass} shrink-0 ${className}`}
      imgClassName="w-full h-full object-cover object-top"
    />
  );
};
