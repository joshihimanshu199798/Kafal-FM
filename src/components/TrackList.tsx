import React from 'react';
import { Play, Pause, HardDriveDownload } from 'lucide-react';
import { Track } from '../data/tracks';
import { SmartSearchMatch } from '../utils/smartSearch';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { useProgressiveList } from '../hooks/useProgressiveList';

interface TrackListProps {
  matches: SmartSearchMatch[];
  currentTrack: Track;
  isPlaying: boolean;
  favorites: string[];
  offlineCachedMap?: Record<string, unknown>;
  onSelectTrack: (track: Track) => void;
  onToggleFavorite: (trackId: string, e: React.MouseEvent) => void;
  onOpenDossier360: (track: Track, e: React.MouseEvent) => void;
}

export const TrackList: React.FC<TrackListProps> = ({
  matches,
  currentTrack,
  isPlaying,
  favorites,
  offlineCachedMap = {},
  onSelectTrack,
  onToggleFavorite,
  onOpenDossier360,
}) => {
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const progressiveMatches = useProgressiveList(matches, {
    initialCount: 40,
    stepCount: 40,
    resetKey: matches.length > 0 ? `${matches[0].track.id}:${matches.length}` : 'empty',
  });

  return (
    <div className="space-y-1.5">
      {progressiveMatches.visibleItems.map(({ track, matchedLyric }, idx) => {
        const isCurrent = currentTrack.id === track.id;
        const isFavorite = favorites.includes(track.id);
        const isCachedOffline = Boolean(offlineCachedMap[track.id]);

        return (
          <div
            key={track.id}
            onClick={() => onSelectTrack(track)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectTrack(track);
              }
            }}
            style={{ animationDelay: `${Math.min(idx, 12) * 25}ms` }}
            className={`group flex items-center gap-3.5 px-3.5 py-3 rounded-2xl transition-all cursor-pointer select-none animate-fade-in-up [content-visibility:auto] [contain-intrinsic-size:0_72px] ${
              isCurrent
                ? 'kafal-glass-track-row-active'
                : 'kafal-glass-track-row'
            }`}
          >
            {/* Track Number */}
            <div className="w-6 text-center shrink-0 hidden sm:flex items-center justify-center">
              {isCurrent ? (
                <div className="flex items-end gap-0.5 h-3.5">
                  <span
                    className={`w-1 kafal-eq-bar rounded-full ${
                      isPlaying ? 'h-full animate-eq-1' : 'h-1.5'
                    }`}
                  />
                  <span
                    className={`w-1 kafal-eq-bar rounded-full ${
                      isPlaying ? 'h-full animate-eq-2' : 'h-2.5'
                    }`}
                  />
                  <span
                    className={`w-1 kafal-eq-bar rounded-full ${
                      isPlaying ? 'h-full animate-eq-3' : 'h-2'
                    }`}
                  />
                </div>
              ) : (
                <>
                  <span className="text-xs font-mono kafal-text-muted group-hover:hidden">
                    {idx + 1}
                  </span>
                  <Play className="w-3.5 h-3.5 kafal-text-primary hidden group-hover:block fill-current" />
                </>
              )}
            </div>

            {/* Square Artwork Thumbnail with 3-bar Audio Equalizer */}
            <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0">
              <TrackArtwork
                trackId={track.id}
                videoId={track.youtubeId}
                thumbnailUrl={track.thumbnailUrl}
                region={track.region}
                loading="lazy"
                alt={track.title}
                artist={track.artist}
                className="w-full h-full"
                imgClassName="w-full h-full aspect-square object-cover group-hover:scale-105 transition-transform duration-300"
                isActive={isCurrent}
                isPlaying={isPlaying}
                showEqualizer={true}
              />
              {!isCurrent && (
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                </div>
              )}
              {isCurrent && !isPlaying && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Pause className="w-4 h-4 text-white fill-current" />
                </div>
              )}
            </div>

            {/* Song Title, Devanagari, Artist & Year */}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3
                  className={`font-display text-sm font-bold truncate transition-colors ${
                    isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                  }`}
                >
                  {track.title}
                </h3>
                <span className="font-devanagari text-xs kafal-text-secondary truncate">
                  {track.devanagariTitle}
                </span>
                {isCachedOffline && (
                  <span
                    title="Available offline in localStorage audio cache"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold kafal-sync-pill shadow-none"
                  >
                    <HardDriveDownload className="w-3 h-3" />
                    <span>Offline Available</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs kafal-text-secondary truncate mt-0.5">
                <span className="font-medium truncate">{track.artist}</span>
                <span className="kafal-text-muted">·</span>
                <span className="truncate">{track.region}</span>
                <span className="kafal-text-muted hidden sm:inline">·</span>
                <span className="hidden sm:inline kafal-text-muted truncate">
                  {track.releaseYear} · {track.folkForm}
                </span>
              </div>

            </div>

            {/* Duration */}
            <span className="hidden md:inline text-xs font-mono kafal-text-muted w-10 text-right shrink-0">
              {formatDuration(track.durationSeconds)}
            </span>

            {/* Right-aligned Action Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleFavorite(track.id, e);
                }}
                aria-label={isFavorite ? 'Remove from library' : 'Save to library'}
                className={`p-2 rounded-full transition-transform duration-150 active:scale-95 cursor-pointer ${
                  isFavorite
                    ? 'kafal-accent-text'
                    : 'kafal-text-muted hover:kafal-text-primary'
                }`}
              >
                <PulsingHeartIcon isLiked={isFavorite} className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDossier360(track, e);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-transform duration-150 active:scale-95 cursor-pointer ${
                  isCurrent
                    ? 'kafal-accent-bg'
                    : 'kafal-elevated kafal-text-primary'
                }`}
              >
                Details
              </button>
            </div>
          </div>
        );
      })}
      {progressiveMatches.hasMore && (
        <div
          ref={progressiveMatches.sentinelRef}
          className="pt-2.5 flex justify-center"
        >
          <button
            type="button"
            onClick={progressiveMatches.loadMore}
            className="min-h-[38px] px-5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
          >
            Load more ({progressiveMatches.remainingCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
};
