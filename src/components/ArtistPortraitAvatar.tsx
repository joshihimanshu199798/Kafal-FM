import React, { useMemo } from 'react';
import { ArtistProfile } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import { MULTI_LANGUAGE_ARTIST_META } from '../data/multiLanguageCatalog';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { getInstantArtistArtwork } from '../utils/instantArtworkResolver';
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
 * Clean artist portrait avatar powered by the shared SafeCoverImage:
 * - Resolves photoUrl -> extendedMeta.coverImageUrl -> ytimg hqdefault synchronously on frame 1
 * - Upgrades in background to a clean square artist portrait when available
 * - Rejects only YouTube 120x90 placeholders and retries mqdefault -> default cover on error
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

  const resolvedVideoId = useMemo(
    () =>
      extractCleanYouTubeId(photoVideoId) ||
      extractCleanYouTubeId(artist?.photoVideoId) ||
      extractCleanYouTubeId(coverImageUrl) ||
      extractCleanYouTubeId(extendedMeta?.coverImageUrl) ||
      '',
    [photoVideoId, artist?.photoVideoId, coverImageUrl, extendedMeta?.coverImageUrl]
  );

  const resolvedSrc = useMemo(
    () =>
      getInstantArtistArtwork(
        {
          id: artist?.id || name,
          name,
          photoUrl: coverImageUrl || artist?.photoUrl,
          photoVideoId: resolvedVideoId,
        },
        extendedMeta?.coverImageUrl
      ),
    [artist?.id, artist?.photoUrl, coverImageUrl, extendedMeta?.coverImageUrl, name, resolvedVideoId]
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
      fetchPriority={loading === 'eager' ? 'high' : 'auto'}
      preferSquareArt={true}
      className={`${sizeClass} ${roundedClass} ${ringClass} shrink-0 ${className}`}
      imgClassName="w-full h-full object-cover object-top"
    />
  );
};
