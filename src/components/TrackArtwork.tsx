import React from 'react';
import { SafeCoverImage, SafeCoverVariant } from './SafeCoverImage';

interface TrackArtworkProps {
  trackId?: string;
  videoId?: string;
  thumbnailUrl?: string;
  region?: string;
  alt: string;
  artist?: string;
  variant?: SafeCoverVariant;
  className?: string;
  imgClassName?: string;
  isActive?: boolean;
  isPlaying?: boolean;
  showEqualizer?: boolean;
}

export const TrackArtwork: React.FC<TrackArtworkProps> = ({
  trackId,
  videoId,
  thumbnailUrl,
  alt,
  artist,
  variant = 'card',
  className = '',
  imgClassName = 'w-full h-full object-cover',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
}) => {
  return (
    <SafeCoverImage
      trackId={trackId}
      videoId={videoId}
      src={thumbnailUrl}
      title={alt}
      artist={artist}
      alt={alt}
      variant={variant}
      className={className}
      imgClassName={imgClassName}
      isActive={isActive}
      isPlaying={isPlaying}
      showEqualizer={showEqualizer}
    />
  );
};
