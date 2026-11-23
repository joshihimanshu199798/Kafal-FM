import React from 'react';

interface AnimatedEqualizerIconProps {
  /** Whether audio is actively playing (runs animation) vs paused (freezes/settles smoothly) */
  isPlaying: boolean;
  /** Optional track BPM to subtly sync bar bounce tempo to the music */
  bpm?: number;
  /** Optional audio playback speed multiplier (e.g. 0.75, 1, 1.25, 1.5) */
  playbackRate?: number;
  /** Tailwind color classes for the equalizer bars */
  barClassName?: string;
  /** Size preset: 'sm' (12px), 'md' (15px), 'lg' (18px) */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: {
    container: 'h-3 gap-[2px]',
    bar: 'w-[2px]',
  },
  md: {
    container: 'h-[15px] gap-[2.2px]',
    bar: 'w-[2.5px]',
  },
  lg: {
    container: 'h-[18px] gap-[2.5px]',
    bar: 'w-[3px]',
  },
} as const;

export const AnimatedEqualizerIcon: React.FC<AnimatedEqualizerIconProps> = ({
  isPlaying,
  bpm = 112,
  playbackRate = 1,
  barClassName = 'bg-[#0D9488] dark:bg-[#2DD4BF]',
  size = 'md',
  className = '',
}) => {
  // Compute a subtle tempo multiplier from track BPM & playbackRate (clamped for smooth legibility)
  const effectiveBpm = Math.max(70, Math.min(180, (bpm || 112) * (playbackRate || 1)));
  const tempoFactor = Number((112 / effectiveBpm).toFixed(3));
  const dims = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex items-end justify-center ${dims.container} ${
        isPlaying ? 'kafal-eq-playing' : 'kafal-eq-paused'
      } ${className}`}
      style={{ ['--eq-tempo' as string]: tempoFactor }}
      aria-hidden="true"
    >
      <span className={`${dims.bar} h-full rounded-full kafal-eq-icon-bar kafal-eq-wave-1 ${barClassName}`} />
      <span className={`${dims.bar} h-full rounded-full kafal-eq-icon-bar kafal-eq-wave-2 ${barClassName}`} />
      <span className={`${dims.bar} h-full rounded-full kafal-eq-icon-bar kafal-eq-wave-3 ${barClassName}`} />
      <span className={`${dims.bar} h-full rounded-full kafal-eq-icon-bar kafal-eq-wave-4 ${barClassName}`} />
    </span>
  );
};
