import React from 'react';
import { ListMusic, Pause, Play, Radio, Sparkles } from 'lucide-react';
import { SearchGeneratedPlaylist } from '../utils/zeroSearchDiscoveryEngine';
import { SafeCoverImage } from './SafeCoverImage';

interface SearchGeneratedPlaylistsStripProps {
  playlists: SearchGeneratedPlaylist[];
  activeMixId: string | null;
  isPlaying: boolean;
  onPlayPlaylist: (playlist: SearchGeneratedPlaylist) => void;
}

export const SearchGeneratedPlaylistsStrip: React.FC<
  SearchGeneratedPlaylistsStripProps
> = ({ playlists, activeMixId, isPlaying, onPlayPlaylist }) => {
  if (playlists.length === 0) return null;

  return (
    <div className="space-y-2 pt-2 border-t kafal-hairline">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Generated Playlists ({playlists.length})</span>
        </p>
        <span className="text-[10.5px] font-semibold kafal-text-muted">
          1-tap mix · Active languages only
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {playlists.map((pl) => {
          const isCurrent = activeMixId === pl.id;
          const isCurrentPlaying = isCurrent && isPlaying;
          return (
            <button
              key={pl.id}
              type="button"
              onClick={() => onPlayPlaylist(pl)}
              className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer kafal-press ${
                isCurrent
                  ? 'kafal-card-active border-[var(--accent-primary)]'
                  : 'kafal-card border-[var(--border-ink)] hover:border-[var(--accent-primary)]/45'
              }`}
            >
              <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0">
                <SafeCoverImage
                  trackId={pl.coverTrack.id}
                  videoId={pl.coverTrack.youtubeId}
                  src={pl.coverTrack.thumbnailUrl}
                  title={pl.title}
                  artist={pl.coverTrack.artist}
                  alt={pl.title}
                  variant="tile"
                  isActive={isCurrent}
                  isPlaying={isCurrentPlaying}
                  className="w-full h-full rounded-xl"
                  imgClassName="w-full h-full object-cover object-center"
                />
                <span className="absolute inset-0 bg-black/25 flex items-center justify-center text-white">
                  {isCurrentPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider kafal-accent-text">
                  {pl.badgeLabel === 'Radio' ? (
                    <Radio className="w-3 h-3 shrink-0" />
                  ) : (
                    <ListMusic className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{pl.badgeLabel}</span>
                </div>
                <p className="font-display font-bold text-xs kafal-text-primary truncate leading-snug">
                  {pl.title}
                </p>
                <p className="text-[10.5px] kafal-text-muted truncate">
                  {pl.tracks.length} tracks · {pl.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
