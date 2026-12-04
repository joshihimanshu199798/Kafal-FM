import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Loader2,
  Play,
  RefreshCw,
  Shuffle,
} from 'lucide-react';
import { RegionType, Track } from '../data/tracks';
import {
  DECADE_BUCKETS,
  DecadeBucketId,
  filterTracksByDecadeAndYear,
} from '../utils/yearDiscovery';
import { LiveYouTubeMatch, searchLiveYouTubeMatches } from '../utils/smartSearch';
import { EditorialTrackRow } from './EditorialTrackRow';

interface YearMusicExplorerProps {
  allTracks: Track[];
  selectedDecade: DecadeBucketId;
  selectedYear: number | null;
  onSelectDecade: (decade: DecadeBucketId) => void;
  onSelectYear: (year: number | null) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  cachedTrackIds?: Set<string>;
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onShuffleQueue: (tracks: Track[]) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onToggleCacheTrack?: (track: Track, e?: React.MouseEvent) => void;
  onAddToQueue?: (track: Track, e?: React.MouseEvent) => void;
  onAddDiscoveredTracks: (matches: LiveYouTubeMatch[], yearLabel: string) => void;
}

interface TimelineEraChip {
  id: string;
  label: string;
  decade: DecadeBucketId;
  exactYear: number | null;
}

const TIMELINE_ERA_CHIPS: TimelineEraChip[] = [
  { id: 'all', label: 'All', decade: 'all', exactYear: null },
  { id: 'pre-90s', label: 'Pre-90s', decade: 'pre-90s', exactYear: null },
  { id: '1990s', label: '90s', decade: '1990s', exactYear: null },
  { id: '2000s', label: '2000s', decade: '2000s', exactYear: null },
  { id: '2010s', label: '2010s', decade: '2010s', exactYear: null },
  { id: '2020-2024', label: '2020–24', decade: '2020-2024', exactYear: null },
  { id: '2025', label: '2025', decade: '2025-2026', exactYear: 2025 },
  { id: '2026', label: '2026', decade: '2025-2026', exactYear: 2026 },
];

export const YearMusicExplorer: React.FC<YearMusicExplorerProps> = ({
  allTracks,
  selectedDecade,
  selectedYear,
  onSelectDecade,
  onSelectYear,
  currentTrack,
  isPlaying,
  favorites,
  cachedTrackIds,
  onSelectTrack,
  onShuffleQueue,
  onToggleFavorite,
  onToggleCacheTrack,
  onAddToQueue,
  onAddDiscoveredTracks,
}) => {
  const [regionFilter, setRegionFilter] = useState<RegionType | 'All'>('All');
  const [isDiscoveringMore, setIsDiscoveringMore] = useState(false);
  const [discoveryNotice, setDiscoveryNotice] = useState<string | null>(null);
  const [showAllRows, setShowAllRows] = useState(false);

  const autoFetchedKeysRef = useRef<Set<string>>(new Set());
  const allTracksRef = useRef<Track[]>(allTracks);
  allTracksRef.current = allTracks;

  const activeBucket = useMemo(
    () => DECADE_BUCKETS.find((b) => b.id === selectedDecade) || DECADE_BUCKETS[0],
    [selectedDecade]
  );

  const regionScopedTracks = useMemo(
    () =>
      regionFilter === 'All'
        ? allTracks
        : allTracks.filter((t) => t.region === regionFilter),
    [allTracks, regionFilter]
  );

  const matchingTracks = useMemo(
    () => filterTracksByDecadeAndYear(regionScopedTracks, selectedDecade, selectedYear),
    [regionScopedTracks, selectedDecade, selectedYear]
  );

  // Show top 6 tracks by default to prevent visual fatigue
  const visibleTracks = showAllRows ? matchingTracks : matchingTracks.slice(0, 6);

  const fetchTimeBoundTracks = useCallback(
    async (
      decadeId: DecadeBucketId,
      yearVal: number | null,
      regionVal: RegionType | 'All',
      isManual: boolean
    ) => {
      const bucket =
        DECADE_BUCKETS.find((b) => b.id === decadeId) || DECADE_BUCKETS[0];
      const fetchKey = `${decadeId}|${yearVal ?? 'all'}|${regionVal}`;
      if (!isManual && autoFetchedKeysRef.current.has(fetchKey)) {
        return;
      }
      autoFetchedKeysRef.current.add(fetchKey);

      setIsDiscoveringMore(true);
      if (isManual) setDiscoveryNotice(null);

      try {
        const targetYearLabel = yearVal
          ? String(yearVal)
          : decadeId === '1990s'
            ? '1995'
            : decadeId === '2000s'
              ? '2006'
              : decadeId === '2010s'
                ? '2015'
                : decadeId === 'pre-90s'
                  ? '1986'
                  : decadeId === '2020-2024'
                    ? '2023'
                    : '2026';

        const regionPrefix =
          regionVal === 'All' ? 'Uttarakhand Garhwali Kumaoni' : `${regionVal} Uttarakhand`;
        const query = yearVal
          ? `${yearVal} ${regionPrefix} folk song official`
          : regionVal === 'All'
            ? bucket.liveSearchQuery
            : `${bucket.shortLabel} ${regionVal} Uttarakhand folk hit songs`;

        const [serverRes, liveMatches] = await Promise.all([
          fetch(`/api/yt-search?q=${encodeURIComponent(query)}&limit=10`)
            .then((r) => (r.ok ? r.json() : { results: [] }))
            .then((d) => (Array.isArray(d?.results) ? (d.results as LiveYouTubeMatch[]) : []))
            .catch(() => [] as LiveYouTubeMatch[]),
          searchLiveYouTubeMatches(query, []).catch(() => [] as LiveYouTubeMatch[]),
        ]);

        const combined = [...serverRes, ...liveMatches];
        const existingIds = new Set(allTracksRef.current.map((t) => t.youtubeId));
        const seenFresh = new Set<string>();
        const freshResults: LiveYouTubeMatch[] = [];

        for (const item of combined) {
          if (
            item?.videoId &&
            !existingIds.has(item.videoId) &&
            !seenFresh.has(item.videoId)
          ) {
            seenFresh.add(item.videoId);
            freshResults.push(item);
          }
          if (freshResults.length >= 6) break;
        }

        if (freshResults.length > 0) {
          onAddDiscoveredTracks(freshResults, targetYearLabel);
          setDiscoveryNotice(
            `Synced +${freshResults.length} ${
              yearVal ? yearVal : bucket.shortLabel
            }${regionVal !== 'All' ? ` ${regionVal}` : ''} tracks.`
          );
        } else if (isManual) {
          setDiscoveryNotice('All top tracks for this era are already synced.');
        }
      } catch {
        if (isManual) {
          setDiscoveryNotice('Unable to reach live era discovery right now.');
        }
      } finally {
        setIsDiscoveringMore(false);
      }
    },
    [onAddDiscoveredTracks]
  );

  useEffect(() => {
    if (selectedDecade === 'all' && selectedYear === null) return;
    void fetchTimeBoundTracks(selectedDecade, selectedYear, regionFilter, false);
  }, [selectedDecade, selectedYear, regionFilter, fetchTimeBoundTracks]);

  const activeChipId = useMemo(() => {
    if (selectedYear === 2025) return '2025';
    if (selectedYear === 2026) return '2026';
    if (selectedDecade === '2025-2026' && selectedYear === null) return '2026';
    return selectedDecade;
  }, [selectedDecade, selectedYear]);

  return (
    <section
      id="year-release-explorer"
      className="space-y-3.5"
    >
      {/* Clean Editorial Header: Title + Play Era & Shuffle Pills */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h3 className="font-display font-extrabold text-lg sm:text-xl tracking-tight kafal-text-primary leading-tight">
            Uttarakhand Music Timeline
          </h3>
          <p className="text-xs kafal-text-muted mt-0.5 flex items-center gap-1.5">
            <span>
              {selectedYear ? `Released in ${selectedYear}` : activeBucket.title}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{matchingTracks.length} tracks</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {matchingTracks.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onSelectTrack(matchingTracks[0], matchingTracks)}
                className="px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform cursor-pointer shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Era</span>
              </button>
              <button
                type="button"
                onClick={() => onShuffleQueue(matchingTracks)}
                className="px-3 py-1.5 rounded-full kafal-elevated text-xs font-bold kafal-text-primary flex items-center gap-1.5 whitespace-nowrap active:scale-95 transition-transform cursor-pointer border border-[var(--border-hairline)]"
              >
                <Shuffle className="w-3.5 h-3.5 kafal-accent-text" />
                <span>Shuffle</span>
              </button>
            </>
          )}
          {isDiscoveringMore && (
            <Loader2 className="w-4 h-4 animate-spin kafal-accent-text shrink-0" />
          )}
        </div>
      </div>

      {/* Single Sleek Horizontal Era Selector + Compact Dialect Dropdown Pill */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 py-0.5">
          {TIMELINE_ERA_CHIPS.map((chip) => {
            const isActive = activeChipId === chip.id;
            const label =
              chip.id === 'all'
                ? `All (${regionScopedTracks.length})`
                : chip.label;

            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  onSelectDecade(chip.decade);
                  onSelectYear(chip.exactYear);
                  setShowAllRows(false);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  isActive
                    ? 'kafal-btn-primary shadow-sm'
                    : 'kafal-elevated kafal-text-secondary hover:kafal-text-primary'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Compact Dialect Dropdown Pill */}
        <div className="relative shrink-0">
          <select
            aria-label="Filter timeline by dialect"
            value={regionFilter}
            onChange={(e) => {
              setRegionFilter(e.target.value as RegionType | 'All');
              setShowAllRows(false);
            }}
            className="appearance-none pl-3 pr-7 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold kafal-text-primary cursor-pointer focus:outline-none focus:border-[var(--accent-primary)] shadow-sm"
          >
            <option value="All">Dialect: All</option>
            <option value="Garhwali">Garhwali</option>
            <option value="Kumaoni">Kumaoni</option>
            <option value="Jaunsari">Jaunsari</option>
          </select>
          <ChevronDown className="w-3.5 h-3.5 kafal-text-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {discoveryNotice && (
        <p className="text-xs font-semibold kafal-accent-text">
          {discoveryNotice}
        </p>
      )}

      {/* Airy, Borderless Track List (Top 6 by default) */}
      {matchingTracks.length === 0 ? (
        <div className="py-8 text-center space-y-2.5">
          <p className="text-sm font-semibold kafal-text-secondary">
            {isDiscoveringMore
              ? `Finding ${selectedYear || activeBucket.shortLabel} Uttarakhand songs...`
              : 'No tracks logged for this era and dialect yet.'}
          </p>
          {!isDiscoveringMore && (
            <button
              type="button"
              onClick={() =>
                void fetchTimeBoundTracks(selectedDecade, selectedYear, regionFilter, true)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Discover {selectedYear || activeBucket.shortLabel} Songs</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="divide-y divide-[var(--border-hairline)]">
            {visibleTracks.map((track, idx) => (
              <EditorialTrackRow
                key={track.id}
                index={idx}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.includes(track.id)}
                isCached={Boolean(cachedTrackIds?.has(track.id))}
                onPlay={() => onSelectTrack(track, matchingTracks)}
                onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
                onToggleCache={
                  onToggleCacheTrack
                    ? (e) => onToggleCacheTrack(track, e)
                    : undefined
                }
                onAddToQueue={
                  onAddToQueue ? (e) => onAddToQueue(track, e) : undefined
                }
              />
            ))}
          </div>

          {matchingTracks.length > 6 && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllRows((prev) => !prev)}
                className="px-5 py-2 rounded-full kafal-elevated hover:bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold kafal-text-primary transition-colors cursor-pointer"
              >
                {showAllRows
                  ? 'Show Fewer Tracks'
                  : `Show All ${matchingTracks.length} Tracks`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
