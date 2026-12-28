import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import { getCurrentYear } from '../utils/freshnessEngine';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  fetchAllSongsByArtist,
  searchLiveYouTubeMatches,
} from '../utils/smartSearch';
import { scoreArtistQueryMatch } from '../utils/liveArtistSearch';
import { TrackArtwork } from './TrackArtwork';
import {
  buildYouTubeHqUrl,
  preloadArtwork,
} from '../utils/instantArtworkResolver';

interface FetchSongsByArtistGenreProps {
  artists: ArtistProfile[];
  allTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  savedVideoIds: Set<string>;
  onPlayLiveMatch: (
    item: LiveYouTubeMatch,
    artistOverride?: ArtistProfile,
    genreLabel?: string
  ) => void;
  onSaveLiveMatches: (
    items: LiveYouTubeMatch[],
    artistOverride?: ArtistProfile,
    genreLabel?: string,
    options?: { silent?: boolean }
  ) => void;
  onPlayGlobalFreeMatch?: (item: GlobalFreeTrackMatch) => void;
}

interface QuickSuggestionChip {
  id: string;
  label: string;
  mode: 'artist' | 'genre';
  query: string;
}

const DEFAULT_GENRE_CHIPS: QuickSuggestionChip[] = [
  {
    id: 'punjabi-pop',
    label: 'Punjabi Hits',
    mode: 'genre',
    query: `New Punjabi Song ${getCurrentYear()} Official Audio`,
  },
  {
    id: 'hindi-romantic',
    label: 'Hindi Romantic',
    mode: 'genre',
    query: `New Hindi Romantic Song ${getCurrentYear()} Official Audio`,
  },
  {
    id: 'lok-geet',
    label: 'Lok Geet',
    mode: 'genre',
    query: `New Lok Geet Folk Song ${getCurrentYear()} Official`,
  },
  {
    id: 'indie-acoustic',
    label: 'Indie Acoustic',
    mode: 'genre',
    query: `New Indie Acoustic Song ${getCurrentYear()} Official`,
  },
];

export const FetchSongsByArtistGenre: React.FC<FetchSongsByArtistGenreProps> = ({
  artists,
  currentTrack,
  isPlaying,
  savedVideoIds,
  onPlayLiveMatch,
  onSaveLiveMatches,
  onPlayGlobalFreeMatch,
}) => {
  const [fetchMode, setFetchMode] = useState<'artist' | 'genre'>('artist');
  const [activeChipId, setActiveChipId] = useState<string>('');
  const [searchInput, setSearchInput] = useState('');

  const [isFetching, setIsFetching] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [activeQueryLabel, setActiveQueryLabel] = useState<string | null>(null);
  const [activeArtistOverride, setActiveArtistOverride] = useState<
    ArtistProfile | undefined
  >(undefined);
  const [activeGenreLabel, setActiveGenreLabel] = useState<string | undefined>(
    undefined
  );
  const [lastRequest, setLastRequest] = useState<{
    mode: 'artist' | 'genre';
    query: string;
    explicitQuery?: string;
    artistOverride?: ArtistProfile;
  } | null>(null);
  const [fetchedYouTube, setFetchedYouTube] = useState<LiveYouTubeMatch[]>([]);
  const [fetchedOpenAudio, setFetchedOpenAudio] = useState<
    GlobalFreeTrackMatch[]
  >([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  // Derive real suggestion chips from active catalog artists + genre chips
  const suggestionChips = useMemo<QuickSuggestionChip[]>(() => {
    const artistChips: QuickSuggestionChip[] = artists
      .slice(0, 4)
      .map((a) => ({
        id: `artist-${a.id}`,
        label: a.name,
        mode: 'artist' as const,
        query: `${a.name} Official Song`,
      }));
    return fetchMode === 'artist'
      ? [...artistChips, ...DEFAULT_GENRE_CHIPS.slice(0, 2)]
      : [...DEFAULT_GENRE_CHIPS, ...artistChips.slice(0, 2)];
  }, [artists, fetchMode]);

  const findArtistByName = useMemo(() => {
    return (name: string): ArtistProfile | undefined => {
      const normalized = name.trim();
      if (!normalized) return undefined;
      let best: ArtistProfile | undefined;
      let bestScore = 0;
      for (const a of artists) {
        const s = scoreArtistQueryMatch(a, normalized);
        if (s >= 60 && s > bestScore) {
          bestScore = s;
          best = a;
        }
      }
      return best;
    };
  }, [artists]);

  const handleCancelFetch = () => {
    requestSeqRef.current += 1;
    setIsFetching(false);
    setStatusNote('Request canceled.');
  };

  const runArtistFetch = async (
    artistOverride?: ArtistProfile,
    rawName?: string
  ) => {
    const queryText = (rawName || artistOverride?.name || searchInput).trim();
    if (queryText.length < 2) {
      setValidationError('Enter at least 2 characters for an artist name.');
      return;
    }

    const reqId = ++requestSeqRef.current;
    const matchedArtist = artistOverride || findArtistByName(queryText);

    setValidationError(null);
    setFetchError(null);
    setIsFetching(true);
    setStatusNote(null);
    setActiveQueryLabel(`Artist: ${queryText}`);
    setActiveArtistOverride(matchedArtist);
    setActiveGenreLabel(undefined);
    setLastRequest({
      mode: 'artist',
      query: queryText,
      artistOverride: matchedArtist,
    });

    try {
      const res = await fetchAllSongsByArtist({
        artistName: matchedArtist?.name || queryText,
        keywords: matchedArtist?.searchKeywords,
        deep: true,
      });

      if (requestSeqRef.current !== reqId) return;

      let ytMatches = res.youtubeResults || [];
      if (ytMatches.length === 0) {
        ytMatches = await searchLiveYouTubeMatches(
          `${queryText} Official Song`,
          []
        );
      }

      if (requestSeqRef.current !== reqId) return;

      preloadArtwork([
        ...ytMatches.map((m) => m.thumbnail || buildYouTubeHqUrl(m.videoId)),
        ...(res.openAudioResults || []).map((m) => m.thumbnail),
      ]);
      setFetchedYouTube(ytMatches);
      setFetchedOpenAudio(res.openAudioResults || []);

      if (ytMatches.length > 0) {
        onSaveLiveMatches(ytMatches, matchedArtist, undefined, {
          silent: true,
        });
        setStatusNote(
          `Loaded ${ytMatches.length} ${
            ytMatches.length === 1 ? 'song' : 'songs'
          } for "${queryText}"`
        );
      } else if ((res.openAudioResults || []).length > 0) {
        setStatusNote(
          `Found ${res.openAudioResults.length} open-licensed tracks for "${queryText}"`
        );
      } else {
        setStatusNote(`No live songs found for "${queryText}". Try another spelling.`);
      }
    } catch {
      if (requestSeqRef.current !== reqId) return;
      setFetchError('Could not fetch songs right now. Check your connection and retry.');
      setFetchedYouTube([]);
      setFetchedOpenAudio([]);
    } finally {
      if (requestSeqRef.current === reqId) setIsFetching(false);
    }
  };

  const runGenreFetch = async (rawGenre?: string, explicitQuery?: string) => {
    const label = (rawGenre || searchInput).trim();
    if (label.length < 2) {
      setValidationError('Enter at least 2 characters for a genre or mood.');
      return;
    }

    const reqId = ++requestSeqRef.current;
    const query =
      explicitQuery || `${label} ${getCurrentYear()} Official Song Audio`;

    setValidationError(null);
    setFetchError(null);
    setIsFetching(true);
    setStatusNote(null);
    setActiveQueryLabel(`Genre: ${label}`);
    setActiveArtistOverride(undefined);
    setActiveGenreLabel(label);
    setLastRequest({ mode: 'genre', query: label, explicitQuery });

    try {
      const results = await searchLiveYouTubeMatches(query, []);
      if (requestSeqRef.current !== reqId) return;

      preloadArtwork(
        results.map((m) => m.thumbnail || buildYouTubeHqUrl(m.videoId))
      );
      setFetchedYouTube(results);
      setFetchedOpenAudio([]);

      if (results.length > 0) {
        onSaveLiveMatches(results, undefined, label, { silent: true });
        setStatusNote(
          `Loaded ${results.length} ${label} ${
            results.length === 1 ? 'song' : 'songs'
          }`
        );
      } else {
        setStatusNote(`No live songs found for "${label}". Try a broader genre.`);
      }
    } catch {
      if (requestSeqRef.current !== reqId) return;
      setFetchError('Could not fetch genre tracks right now. Check your connection and retry.');
      setFetchedYouTube([]);
      setFetchedOpenAudio([]);
    } finally {
      if (requestSeqRef.current === reqId) setIsFetching(false);
    }
  };

  const handleChipClick = (chip: QuickSuggestionChip) => {
    setActiveChipId(chip.id);
    setFetchMode(chip.mode);
    setSearchInput(chip.label);
    setValidationError(null);

    if (chip.mode === 'artist') {
      const matched = findArtistByName(chip.label);
      void runArtistFetch(matched, chip.label);
    } else {
      void runGenreFetch(chip.label, chip.query);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isFetching) {
      handleCancelFetch();
      return;
    }
    const clean = searchInput.trim();
    if (clean.length < 2) {
      setValidationError(
        fetchMode === 'artist'
          ? 'Type an artist name (at least 2 characters) to fetch songs.'
          : 'Type a genre or mood (at least 2 characters) to fetch songs.'
      );
      return;
    }
    if (fetchMode === 'artist') {
      void runArtistFetch(undefined, clean);
    } else {
      void runGenreFetch(clean);
    }
  };

  const handleRetry = () => {
    if (!lastRequest) return;
    if (lastRequest.mode === 'artist') {
      void runArtistFetch(lastRequest.artistOverride, lastRequest.query);
    } else {
      void runGenreFetch(lastRequest.query, lastRequest.explicitQuery);
    }
  };

  return (
    <section
      aria-label="Live Catalog Fetcher"
      className="kafal-card rounded-2xl p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Live Catalog Fetcher</span>
          </p>
          <h3 className="font-display font-bold text-base sm:text-[17px] kafal-text-primary leading-tight">
            Fetch Songs by Artist or Genre
          </h3>
        </div>

        {/* Mode Switch: By Artist | By Genre */}
        <div
          role="tablist"
          aria-label="Fetch mode"
          className="flex items-center p-0.5 rounded-xl kafal-elevated border border-[var(--border-hairline)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={fetchMode === 'artist'}
            onClick={() => {
              setFetchMode('artist');
              setValidationError(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              fetchMode === 'artist'
                ? 'kafal-btn-primary'
                : 'kafal-text-secondary hover:kafal-text-primary'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>By Artist</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={fetchMode === 'genre'}
            onClick={() => {
              setFetchMode('genre');
              setValidationError(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              fetchMode === 'genre'
                ? 'kafal-btn-primary'
                : 'kafal-text-secondary hover:kafal-text-primary'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>By Genre</span>
          </button>
        </div>
      </div>

      {/* Quick Suggestion Chips */}
      {suggestionChips.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {suggestionChips.map((chip) => {
            const active = activeChipId === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                disabled={isFetching}
                onClick={() => handleChipClick(chip)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-50 kafal-press ${
                  active
                    ? 'kafal-btn-primary'
                    : 'kafal-elevated kafal-text-secondary hover:kafal-text-primary'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Unified Live Fetch Input */}
      <form onSubmit={handleSubmit} className="space-y-1.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setActiveChipId('');
                if (validationError) setValidationError(null);
              }}
              placeholder={
                fetchMode === 'artist'
                  ? 'Type any artist name (e.g. Krish Rao)...'
                  : 'Type any genre or mood (e.g. Punjabi Folk)...'
              }
              aria-label={
                fetchMode === 'artist' ? 'Artist name to fetch' : 'Genre to fetch'
              }
              className="w-full pl-9 pr-8 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
            />
            {searchInput && !isFetching && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setActiveChipId('');
                  setValidationError(null);
                }}
                aria-label="Clear fetch input"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press ${
              isFetching
                ? 'kafal-elevated border border-[var(--border-hairline)] kafal-text-primary'
                : 'kafal-btn-primary'
            }`}
          >
            {isFetching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{fetchMode === 'artist' ? 'Fetch Songs' : 'Fetch Genre'}</span>
              </>
            )}
          </button>
        </div>
        {validationError && (
          <p className="text-[11px] font-medium text-amber-500 dark:text-amber-400 px-1">
            {validationError}
          </p>
        )}
      </form>

      {/* Error State with Retry */}
      {fetchError && !isFetching && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs kafal-text-primary">{fetchError}</p>
          </div>
          {lastRequest && (
            <button
              type="button"
              onClick={handleRetry}
              className="min-h-[34px] px-3 rounded-lg kafal-elevated border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Fetched Results Preview */}
      {(statusNote ||
        fetchedYouTube.length > 0 ||
        fetchedOpenAudio.length > 0) &&
        !fetchError && (
          <div className="pt-2 border-t kafal-hairline space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold kafal-text-secondary">
                {statusNote || activeQueryLabel}
              </p>
              {fetchedYouTube.length > 0 && (
                <span className="px-2.5 py-1 rounded-full kafal-sync-pill text-[11px] font-bold flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>Pinned to top of All Songs</span>
                </span>
              )}
            </div>

            {fetchedYouTube.length > 0 && (
              <div className="divide-y divide-[var(--border-hairline)] max-h-72 overflow-y-auto pr-1">
                {fetchedYouTube.map((item) => {
                  const isCurrent = currentTrack?.youtubeId === item.videoId;
                  const isSaved = savedVideoIds.has(item.videoId);
                  return (
                    <div
                      key={item.videoId}
                      onClick={() =>
                        onPlayLiveMatch(
                          item,
                          activeArtistOverride,
                          activeGenreLabel
                        )
                      }
                      className={`py-2.5 px-1.5 flex items-center justify-between gap-3 rounded-xl cursor-pointer transition-colors ${
                        isCurrent
                          ? 'bg-[var(--accent-primary)]/10'
                          : 'hover:bg-[var(--bg-elevated)]/70'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <TrackArtwork
                          videoId={item.videoId}
                          thumbnailUrl={item.thumbnail}
                          alt={item.title}
                          artist={item.channel}
                          isActive={isCurrent}
                          isPlaying={isCurrent && isPlaying}
                          showEqualizer={true}
                          className="w-11 h-11 rounded-lg shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <h4
                            className={`font-display font-bold text-xs sm:text-sm truncate ${
                              isCurrent
                                ? 'kafal-accent-text'
                                : 'kafal-text-primary'
                            }`}
                          >
                            {item.title}
                          </h4>
                          <p className="text-[11px] kafal-text-muted truncate">
                            {item.channel}
                            {item.durationText ? ` · ${item.durationText}` : ''}
                            {item.publishedAt ? ` · ${item.publishedAt}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSaveLiveMatches(
                              [item],
                              activeArtistOverride,
                              activeGenreLabel
                            );
                          }}
                          aria-label={isSaved ? 'Added to All Songs' : 'Add to All Songs'}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                            isSaved
                              ? 'kafal-sync-pill'
                              : 'kafal-elevated kafal-text-primary hover:kafal-accent-text'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Added</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3 h-3" />
                              <span>Add</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayLiveMatch(
                              item,
                              activeArtistOverride,
                              activeGenreLabel
                            );
                          }}
                          aria-label={`Play ${item.title}`}
                          className="w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {fetchedOpenAudio.length > 0 && onPlayGlobalFreeMatch && (
              <div className="space-y-1.5 pt-2 border-t kafal-hairline">
                <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
                  Open-Licensed Free Audio ({fetchedOpenAudio.length})
                </p>
                <div className="divide-y divide-[var(--border-hairline)] max-h-48 overflow-y-auto">
                  {fetchedOpenAudio.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => onPlayGlobalFreeMatch(item)}
                      className="py-2 px-1.5 flex items-center justify-between gap-2 rounded-xl hover:bg-[var(--bg-elevated)]/70 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-display font-bold text-xs kafal-text-primary truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] kafal-text-muted truncate">
                          {item.artist} · {item.sourceName} · {item.license}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Play ${item.title}`}
                        className="w-7 h-7 rounded-full kafal-btn-primary flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
    </section>
  );
};
