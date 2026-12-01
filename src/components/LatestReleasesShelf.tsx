import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { Track } from '../data/tracks';
import {
  SHELF_CONTAINER_VARIANTS,
  createShelfCardVariants,
} from '../utils/shelfMotion';
import {
  CustomLanguageEntry,
  LanguageId,
} from '../data/multiLanguageCatalog';
import {
  LiveYouTubeMatch,
  resolvePlayableYouTubeVideo,
  searchLiveYouTubeMatches,
} from '../utils/smartSearch';
import { TrackArtwork } from './TrackArtwork';
import {
  GlobalLanguageFilter,
  getCurrentYear,
  getDynamicDisplayYear,
  getFreshFetchQueryForLanguage,
} from '../utils/freshnessEngine';
import { parseTrackEntities } from '../utils/trackMetadataParser';

interface LatestReleasesShelfProps {
  latestTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  selectedLanguage?: GlobalLanguageFilter;
  selectedLanguages?: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  syncedAt?: number | null;
  isRefreshingLatest?: boolean;
  onRefreshLatestReleases?: () => Promise<void> | void;
  onEditLanguages?: () => void;
  onSelectTrack: (track: Track) => void;
  onPlayAllNewDrops: (tracks: Track[]) => void;
  onAddFetched2026Drops: (matches: LiveYouTubeMatch[]) => void;
}

function formatSyncStatusLabel(
  isRefreshing: boolean,
  syncedAt?: number | null
): string {
  if (isRefreshing) return 'Syncing...';
  if (!syncedAt) return 'Auto-sync';
  const diffMs = Math.max(0, Date.now() - syncedAt);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Synced just now';
  if (mins < 60) return `Synced ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Synced ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Synced ${days}d ago`;
}

export const LatestReleasesShelf: React.FC<LatestReleasesShelfProps> = ({
  latestTracks,
  currentTrack,
  isPlaying,
  selectedLanguage = 'All',
  syncedAt = null,
  isRefreshingLatest = false,
  onRefreshLatestReleases,
  onSelectTrack,
  onPlayAllNewDrops,
  onAddFetched2026Drops,
}) => {
  const [fetchingLive2026Local, setFetchingLive2026Local] = useState(false);
  const fetchingLive2026 = isRefreshingLatest || fetchingLive2026Local;
  const currentYear = Math.max(2026, getCurrentYear());
  const prefersReducedMotion = useReducedMotion();
  const cardVariants = useMemo(
    () => createShelfCardVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );
  const shelfKey = latestTracks
    .slice(0, 6)
    .map((t) => t.id)
    .join('|');

  const syncStatusLabel = formatSyncStatusLabel(fetchingLive2026, syncedAt);

  const handleFetchLive2026 = async () => {
    if (onRefreshLatestReleases) {
      await onRefreshLatestReleases();
      return;
    }
    setFetchingLive2026Local(true);
    try {
      const results = await searchLiveYouTubeMatches(
        getFreshFetchQueryForLanguage(selectedLanguage),
        []
      );
      if (results.length > 0) {
        const validated = await Promise.all(
          results.slice(0, 6).map(async (item) => {
            const check = await resolvePlayableYouTubeVideo({
              videoId: item.videoId,
              title: item.title,
              artist: item.channel,
            });
            return check.playableVideoId
              ? { ...item, videoId: check.playableVideoId }
              : null;
          })
        );
        const clean = validated.filter(Boolean) as LiveYouTubeMatch[];
        onAddFetched2026Drops(clean.length > 0 ? clean : results);
      }
    } finally {
      setFetchingLive2026Local(false);
    }
  };

  return (
    <section
      aria-labelledby="fresh-drops-heading"
      className="space-y-4 pb-5 border-b kafal-hairline"
    >
      {/* Crisp Section Header ("Fresh 2026 Drops" + Refresh + Play All — single language bar lives at top of Explore) */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center flex-wrap gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest kafal-secondary-text kafal-tabular">
              Latest Releases · {currentYear}
            </span>
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium kafal-text-muted kafal-tabular"
            >
              {fetchingLive2026 ? (
                <Loader2 className="w-3 h-3 animate-spin kafal-accent-text shrink-0" />
              ) : (
                <CheckCircle2 className="w-3 h-3 kafal-accent-text shrink-0" />
              )}
              <span>{syncStatusLabel}</span>
            </span>
          </div>

          <h2
            id="fresh-drops-heading"
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight kafal-text-primary kafal-tabular leading-tight"
          >
            Fresh {currentYear} Drops
          </h2>
        </div>

        {/* Right Controls: Refresh Icon Button + Play All */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleFetchLive2026}
            disabled={fetchingLive2026}
            title={`Refresh Fresh ${currentYear} Drops`}
            aria-label={`Refresh Fresh ${currentYear} Drops`}
            className="w-10 h-10 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] kafal-text-secondary hover:kafal-accent-text flex items-center justify-center shrink-0 transition-colors cursor-pointer kafal-press disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            {fetchingLive2026 ? (
              <Loader2 className="w-4 h-4 animate-spin kafal-accent-text" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </button>

          {latestTracks.length > 0 && (
            <button
              type="button"
              onClick={() => onPlayAllNewDrops(latestTracks)}
              aria-label={`Play all Fresh ${currentYear} Drops`}
              className="min-h-[40px] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 shadow-sm shrink-0 cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play All</span>
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Snap-Scroll Carousel with Consistent px-4 Edge Padding & Borderless Material 3 Cards */}
      {latestTracks.length > 0 ? (
        <motion.div
          key={shelfKey}
          variants={SHELF_CONTAINER_VARIANTS}
          initial="hidden"
          animate="visible"
          className="-mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6 flex items-stretch gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1"
        >
          {latestTracks.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            const parsed = parseTrackEntities(track);
            const displayYear = getDynamicDisplayYear(track);
            const numericYear = Number(displayYear) || 0;
            const isFresh2026 = Boolean(displayYear && numericYear >= currentYear);

            return (
              <motion.div
                key={track.id}
                custom={idx}
                variants={cardVariants}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTrack(track)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTrack(track);
                  }
                }}
                className="group snap-start w-[152px] sm:w-[168px] shrink-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded-xl"
              >
                {/* Borderless Square Material 3 Cover Art (`rounded-xl`) */}
                <div
                  className={`relative w-full aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm transition-shadow duration-200 ${
                    isCurrent
                      ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                      : 'group-hover:shadow-md'
                  }`}
                >
                  <TrackArtwork
                    trackId={track.id}
                    videoId={track.youtubeId}
                    thumbnailUrl={track.thumbnailUrl}
                    region={track.region}
                    alt={parsed.cleanTitle}
                    artist={parsed.primaryArtist}
                    className="w-full h-full rounded-xl"
                    imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.16] transition-transform duration-300"
                    isActive={isCurrent}
                    isPlaying={isPlaying}
                    showEqualizer={true}
                  />

                  {/* Minimal Verified Release Year Badge */}
                  {displayYear && (
                    <span
                      className={`absolute top-2 left-2 px-2 py-0.5 rounded-md backdrop-blur-md text-[10px] font-extrabold tracking-wide kafal-tabular shadow-sm ${
                        isFresh2026
                          ? 'bg-[var(--accent-secondary)] text-white dark:text-[#0D1318]'
                          : 'bg-[#0D1318]/78 text-[#F2F7FA]'
                      }`}
                    >
                      {isFresh2026 ? `NEW · ${displayYear}` : displayYear}
                    </span>
                  )}

                  {/* Hover Play Overlay */}
                  {!isCurrent && (
                    <div className="absolute inset-0 bg-[#0D1318]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  {isCurrent && !isPlaying && (
                    <div className="absolute bottom-2 right-2 w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center shadow-md">
                      <Pause className="w-4 h-4 fill-current" />
                    </div>
                  )}
                </div>

                {/* Clean Borderless 1-Line Title + 1-Line Artist Subtitle */}
                <div className="mt-2.5 min-w-0 space-y-0.5">
                  <h3
                    className={`font-display text-[13.5px] font-bold truncate leading-snug ${
                      isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                    }`}
                  >
                    {parsed.cleanTitle}
                  </h3>
                  <p className="text-xs kafal-text-secondary truncate leading-snug">
                    {parsed.displayArtistLine}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      ) : (
        <div className="kafal-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold kafal-text-primary">
              {fetchingLive2026
                ? `Fetching Fresh ${currentYear} Drops for your languages...`
                : `No ${currentYear} drops loaded yet for your current mix.`}
            </p>
            <p className="text-xs kafal-text-secondary mt-0.5">
              Tap refresh to fetch the newest releases or adjust your languages in Settings.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFetchLive2026}
            disabled={fetchingLive2026}
            className="min-h-[40px] px-4 py-2 rounded-xl kafal-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {fetchingLive2026 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Refresh Drops</span>
          </button>
        </div>
      )}
    </section>
  );
};
