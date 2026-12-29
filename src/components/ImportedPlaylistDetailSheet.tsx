import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Disc3,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  X,
  Youtube,
} from 'lucide-react';
import { Track } from '../data/tracks';
import {
  ImportedPlaylistRecord,
  importedPlaylistToKafalTracks,
} from '../services/spotifyImport';
import {
  getPlaybackIssue,
  subscribePlaybackIssues,
} from '../utils/playbackIssuesStore';
import { SafeCoverImage } from './SafeCoverImage';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';
import { useProgressiveList } from '../hooks/useProgressiveList';

interface ImportedPlaylistDetailSheetProps {
  playlist: ImportedPlaylistRecord | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  isRefreshing?: boolean;
  onClose: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onShufflePlaylist: (tracks: Track[]) => void;
  onTogglePlayPause: () => void;
  onRefreshPlaylist?: (playlist: ImportedPlaylistRecord) => Promise<void> | void;
  onDeletePlaylist?: (playlist: ImportedPlaylistRecord) => void;
  onTryYouTubeTrack?: (track: Track, queue: Track[]) => void;
}

function formatTrackDuration(secs?: number): string {
  const safe =
    typeof secs === 'number' && Number.isFinite(secs) && secs > 0 ? secs : 210;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatTotalDuration(tracks: Array<{ durationSeconds: number }>): string {
  const totalSec = tracks.reduce(
    (sum, t) => sum + (t.durationSeconds > 0 ? t.durationSeconds : 210),
    0
  );
  const totalMins = Math.round(totalSec / 60);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const rem = totalMins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

export const ImportedPlaylistDetailSheet: React.FC<
  ImportedPlaylistDetailSheetProps
> = ({
  playlist,
  currentTrackId,
  isPlaying,
  isRefreshing = false,
  onClose,
  onPlayTrack,
  onShufflePlaylist,
  onTogglePlayPause,
  onRefreshPlaylist,
  onDeletePlaylist,
  onTryYouTubeTrack,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [filterQuery, setFilterQuery] = useState('');
  const [issuesTick, setIssuesTick] = useState(0);

  useEffect(() => {
    return subscribePlaybackIssues(() => setIssuesTick((n) => n + 1));
  }, []);

  // Reset search filter whenever the active playlist changes or sheet closes
  useEffect(() => {
    setFilterQuery('');
  }, [playlist?.id]);

  useEffect(() => {
    if (!playlist) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [playlist, onClose]);

  const playableTracks = useMemo(
    () => (playlist ? importedPlaylistToKafalTracks(playlist) : []),
    [playlist]
  );

  const normalizedFilter = filterQuery.trim().toLowerCase();

  const indexedFilteredTracks = useMemo(() => {
    const indexed = playableTracks.map((track, originalIndex) => ({
      track,
      originalIndex,
    }));
    if (!normalizedFilter) return indexed;
    return indexed.filter(({ track }) => {
      const hay = `${track.title || ''} ${track.artist || ''} ${track.album || ''}`.toLowerCase();
      return hay.includes(normalizedFilter);
    });
  }, [playableTracks, normalizedFilter]);

  const progressiveTracks = useProgressiveList(indexedFilteredTracks, {
    initialCount: 40,
    stepCount: 40,
    resetKey: `${playlist?.id || ''}|${normalizedFilter}`,
  });

  const isPlaylistCurrentlyActive = Boolean(
    currentTrackId && playableTracks.some((t) => t.id === currentTrackId)
  );

  const fallbackCoverCandidates = useMemo(
    () =>
      (playlist?.tracks || []).slice(0, 5).map((t) => ({
        title: t.title,
        artist: t.artist,
      })),
    [playlist]
  );

  return (
    <AnimatePresence>
      {playlist && (
        <motion.div
          key="imported-playlist-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.08 : 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        >
          <motion.div
            key={`imported-playlist-sheet-${playlist.id}`}
            role="dialog"
            aria-modal="true"
            aria-label={`${playlist.title} playlist details`}
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 28, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20, scale: 0.98 }
            }
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88dvh] rounded-t-[28px] sm:rounded-[28px] kafal-surface border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Mobile Drag Handle */}
            <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
              <span
                aria-hidden="true"
                className="w-10 h-1 rounded-full bg-[var(--border-ink)]"
              />
            </div>

            {/* Header Hero Block */}
            <div className="px-4 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-[var(--border-hairline)] shrink-0 space-y-4">
              <div className="flex items-start gap-4">
                {/* Crisp 1:1 Square Artwork */}
                <div className="w-24 h-24 sm:w-28 sm:h-28 aspect-square rounded-2xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] shadow-md">
                  <SafeCoverImage
                    trackId={playlist.id}
                    uniqueOwnerId={`sheet-imported:${playlist.id}`}
                    src={playlist.coverUrl}
                    title={playlist.title}
                    artist={playlist.tracks[0]?.artist || playlist.ownerName || 'Spotify'}
                    fallbackQueryTitle={playlist.tracks[0]?.title || playlist.title}
                    fallbackCandidates={fallbackCoverCandidates}
                    artworkKind="mix"
                    alt={playlist.title}
                    variant="card"
                    loading="eager"
                    className="w-full h-full aspect-square"
                    imgClassName="w-full h-full object-cover object-center"
                  />
                </div>

                {/* Metadata + Close */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold tracking-wide text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                        <Disc3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Spotify Imported Playlist</span>
                      </p>
                      <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary leading-snug line-clamp-2 mt-0.5">
                        {playlist.title}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close playlist detail"
                      className="w-10 h-10 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] kafal-text-secondary hover:kafal-text-primary flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Clean unboxed metadata row */}
                  <p className="text-xs kafal-text-secondary kafal-tabular flex items-center flex-wrap gap-1.5">
                    <span>
                      {playlist.tracks.length}{' '}
                      {playlist.tracks.length === 1 ? 'track' : 'tracks'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTotalDuration(playlist.tracks)}</span>
                    {playlist.ownerName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{playlist.ownerName}</span>
                      </>
                    )}
                  </p>

                  {playlist.sourceUrl && (
                    <a
                      href={playlist.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold kafal-text-muted hover:kafal-accent-text transition-colors"
                    >
                      <span>Open on Spotify</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {/* Action Row: Play All, Shuffle, Refresh, Remove */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={playableTracks.length === 0}
                    onClick={() => {
                      if (isPlaylistCurrentlyActive) {
                        onTogglePlayPause();
                      } else if (playableTracks[0]) {
                        onPlayTrack(playableTracks[0], playableTracks);
                      }
                    }}
                    className="min-h-[44px] px-5 py-2 rounded-full bg-[#FF3B5C] hover:brightness-110 text-white  text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm cursor-pointer kafal-press disabled:opacity-45 whitespace-nowrap"
                  >
                    {isPlaylistCurrentlyActive && isPlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Play All</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={playableTracks.length === 0}
                    onClick={() => onShufflePlaylist(playableTracks)}
                    className="min-h-[44px] px-4 py-2 rounded-full kafal-feature-pill hover:border-[var(--accent-primary)]/45 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-45 whitespace-nowrap"
                  >
                    <Shuffle className="w-4 h-4 kafal-accent-text" />
                    <span>Shuffle</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {onRefreshPlaylist && (
                    <button
                      type="button"
                      disabled={isRefreshing}
                      onClick={() => void onRefreshPlaylist(playlist)}
                      title="Refresh tracks from Spotify"
                      aria-label={`Refresh ${playlist.title}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {isRefreshing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                  )}

                  {onDeletePlaylist && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePlaylist(playlist);
                        onClose();
                      }}
                      title="Remove imported playlist"
                      aria-label={`Remove ${playlist.title}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] hover:bg-red-500/12 border border-[var(--border-hairline)] hover:border-red-500/35 text-xs font-semibold kafal-text-muted hover:text-red-500 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* In-Playlist Track Filter / Search Input */}
              {playableTracks.length > 0 && (
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    type="search"
                    value={filterQuery}
                    onChange={(e) => setFilterQuery(e.target.value)}
                    placeholder={`Filter ${playableTracks.length} tracks by song or artist...`}
                    aria-label="Filter playlist tracks"
                    className="w-full min-h-[42px] pl-10 pr-10 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] focus:border-[var(--accent-primary)] focus:outline-none text-xs sm:text-sm kafal-text-primary placeholder:kafal-text-muted transition-colors"
                  />
                  {filterQuery && (
                    <button
                      type="button"
                      onClick={() => setFilterQuery('')}
                      aria-label="Clear track filter"
                      className="w-7 h-7 rounded-full hover:bg-[var(--bg-active-card)] kafal-text-muted hover:kafal-text-primary flex items-center justify-center absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {normalizedFilter && (
                <p className="text-[11px] font-semibold kafal-text-muted kafal-tabular">
                  Showing {indexedFilteredTracks.length} of {playableTracks.length}{' '}
                  {playableTracks.length === 1 ? 'track' : 'tracks'}
                </p>
              )}
            </div>

            {/* Scrollable Numbered Tracklist */}
            <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-2.5 divide-y divide-[var(--border-hairline)]">
              {playableTracks.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="font-display text-sm font-bold kafal-text-primary">
                    No playable tracks in this playlist
                  </p>
                  <p className="text-xs kafal-text-muted">
                    Tap Refresh to retry fetching public tracks from Spotify.
                  </p>
                </div>
              ) : indexedFilteredTracks.length === 0 ? (
                <div className="py-10 text-center space-y-2.5">
                  <p className="font-display text-sm font-bold kafal-text-primary">
                    No tracks match &ldquo;{filterQuery.trim()}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilterQuery('')}
                    className="min-h-[38px] px-4 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer"
                  >
                    Clear filter
                  </button>
                </div>
              ) : (
                <>
                  {progressiveTracks.visibleItems.map(({ track, originalIndex }) => {
                    const isCurrent = currentTrackId === track.id;
                    // Reading issuesTick keeps unplayable status reactive
                    const issue = issuesTick >= 0 ? getPlaybackIssue(track.id) : null;
                    return (
                      <div
                        key={`${playlist.id}-row-${track.id}-${originalIndex}`}
                        onClick={() => {
                          if (isCurrent) {
                            onTogglePlayPause();
                          } else {
                            onPlayTrack(track, playableTracks);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            if (isCurrent) onTogglePlayPause();
                            else onPlayTrack(track, playableTracks);
                          }
                        }}
                        className={`w-full min-h-[60px] px-2.5 py-2 rounded-2xl flex items-center gap-3 text-left transition-colors cursor-pointer [content-visibility:auto] [contain-intrinsic-size:0_64px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                          isCurrent
                            ? 'bg-[#FF3B5C]/16'
                            : 'hover:bg-[var(--bg-elevated)]/75'
                        }`}
                      >
                        {/* Preserved Original Track Number or Animated Equalizer */}
                        <div className="w-7 shrink-0 flex items-center justify-center">
                          {isCurrent ? (
                            <AnimatedEqualizerIcon
                              isPlaying={isPlaying}
                              size="sm"
                              barClassName="bg-[#FF3B5C]"
                            />
                          ) : (
                            <span className="text-xs font-semibold kafal-text-muted kafal-tabular">
                              {originalIndex + 1}
                            </span>
                          )}
                        </div>

                        {/* Square Track Cover */}
                        <div className="w-11 h-11 aspect-square rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                          <SafeCoverImage
                            trackId={track.id}
                            src={track.thumbnailUrl || playlist.coverUrl}
                            title={track.title}
                            artist={track.artist}
                            fallbackQueryTitle={track.title}
                            artworkKind="track"
                            loading="lazy"
                            alt={track.title}
                            variant="tile"
                            className="w-full h-full aspect-square"
                            imgClassName="w-full h-full object-cover object-center"
                          />
                        </div>

                        {/* Title & Artist */}
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-display text-sm font-bold truncate leading-snug ${
                              isCurrent
                                ? 'text-[#FF3B5C]'
                                : 'kafal-text-primary'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="text-xs kafal-text-secondary truncate leading-snug mt-0.5">
                            {track.artist}
                          </p>
                        </div>

                        {/* Duration + Optional Try YouTube + Play Indicator */}
                        <div className="flex items-center gap-2 shrink-0">
                          {issue && onTryYouTubeTrack && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onTryYouTubeTrack(track, playableTracks);
                              }}
                              title="Play with YouTube Music fallback"
                              className="min-h-[28px] px-2.5 py-1 rounded-full bg-[#FF3B5C]/15 border border-[#FF3B5C]/35 hover:bg-[#FF3B5C]/25 text-[#FF3B5C] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                            >
                              <Youtube className="w-3 h-3 shrink-0" />
                              <span>Try YouTube</span>
                            </button>
                          )}
                          <span className="text-xs font-medium kafal-text-muted kafal-tabular">
                            {formatTrackDuration(track.durationSeconds)}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                              isCurrent
                                ? 'bg-[#FF3B5C] text-white '
                                : 'bg-[var(--bg-elevated)] kafal-text-secondary'
                            }`}
                          >
                            {isCurrent && isPlaying ? (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {progressiveTracks.hasMore && (
                    <div
                      ref={progressiveTracks.sentinelRef}
                      className="py-3 flex justify-center"
                    >
                      <button
                        type="button"
                        onClick={progressiveTracks.loadMore}
                        className="min-h-[38px] px-5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
                      >
                        Load more ({progressiveTracks.remainingCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
