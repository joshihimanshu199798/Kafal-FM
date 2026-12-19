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
      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
      : kind === 'audius'
        ? 'bg-[var(--accent-soft-bg)] kafal-accent-text border-[var(--accent-primary)]/30'
        : kind === 'archive'
          ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30'
          : 'bg-[var(--bg-elevated)] kafal-text-secondary border-[var(--border-hairline)]';

  const dotClass =
    kind === 'cc0-starter'
      ? 'bg-emerald-500'
      : kind === 'audius'
        ? 'bg-[var(--accent-primary)]'
        : kind === 'archive'
          ? 'bg-sky-500'
          : 'bg-[var(--accent-secondary,#C2410C)]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-wide whitespace-nowrap shrink-0 ${
        compact
          ? 'px-2 py-0.5 text-[9.5px] leading-none'
          : 'px-2.5 py-0.5 text-[10.5px] leading-tight'
      } ${toneClass} ${className}`}
    >
      {!compact && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
        />
      )}
      <span>{label}</span>
    </span>
  );
};
