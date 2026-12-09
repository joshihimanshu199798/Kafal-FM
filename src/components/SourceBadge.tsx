import React from 'react';
import { Track } from '../data/tracks';
import {
  getSourceBadgeLabel,
  getTrackAudioSourceKind,
} from '../services/audioSourceEngine';

interface SourceBadgeProps {
  track: Track | null | undefined;
  compact?: boolean;
  className?: string;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({
  track,
  compact = false,
  className = '',
}) => {
  if (!track) return null;
  const kind = getTrackAudioSourceKind(track);
  const label = getSourceBadgeLabel(track);

  const toneClass =
    kind === 'cc0-starter'
      ? 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
      : kind === 'audius'
        ? 'bg-[var(--accent-soft-bg)] kafal-accent-text border-[var(--accent-primary)]/25'
        : kind === 'archive'
          ? 'bg-sky-500/14 text-sky-700 dark:text-sky-300 border-sky-500/25'
          : 'bg-[var(--bg-elevated)] kafal-text-secondary border-[var(--border-hairline)]';

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold whitespace-nowrap shrink-0 ${
        compact
          ? 'px-1.5 py-0.5 text-[9.5px] leading-none'
          : 'px-2 py-0.5 text-[10px] leading-tight'
      } ${toneClass} ${className}`}
    >
      {label}
    </span>
  );
};
