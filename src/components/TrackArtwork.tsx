import React from 'react';
import { SafeCoverImage, SafeCoverVariant } from './SafeCoverImage';
import {
  ArtworkFallbackCandidate,
  SquareArtworkKind,
} from '../utils/squareArtworkResolver';

interface TrackArtworkProps {
  trackId?: string;
  uniqueOwnerId?: string;
  videoId?: string;
  thumbnailUrl?: string;
  region?: string;
  alt: string;
  artist?: string;
  fallbackQueryTitle?: string;
  fallbackCandidates?: ArtworkFallbackCandidate[];
  artworkKind?: SquareArtworkKind;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  variant?: SafeCoverVariant;
  className?: string;
  imgClassName?: string;
  isActive?: boolean;
  isPlaying?: boolean;
  showEqualizer?: boolean;
}

export const TrackArtwork: React.FC<TrackArtworkProps> = React.memo(({
  trackId,
  uniqueOwnerId,
  videoId,
  thumbnailUrl,
  alt,
  artist,
  fallbackQueryTitle,
  fallbackCandidates,
  artworkKind = 'track',
  loading,
  fetchPriority,
  variant = 'card',
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
}) => {
  const effectiveOwnerId =
    uniqueOwnerId ||
    (trackId
      ? `track:${trackId}`
      : videoId
        ? `yt:${videoId}`
        : alt
          ? `title:${alt.trim().toLowerCase()}|${(artist || '').trim().toLowerCase()}`
          : undefined);

  return (
    <SafeCoverImage
      trackId={trackId}
      uniqueOwnerId={effectiveOwnerId}
      videoId={videoId}
      src={thumbnailUrl}
      title={alt}
      artist={artist}
      fallbackQueryTitle={fallbackQueryTitle}
      fallbackCandidates={fallbackCandidates}
      artworkKind={artworkKind}
      loading={loading}
      fetchPriority={fetchPriority}
      alt={alt}
      variant={variant}
      className={className}
      imgClassName={imgClassName}
      isActive={isActive}
      isPlaying={isPlaying}
      showEqualizer={showEqualizer}
    />
  );
});

TrackArtwork.displayName = 'TrackArtwork';
