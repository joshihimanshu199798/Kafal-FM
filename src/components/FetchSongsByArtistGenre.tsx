import React, { useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  User,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import { getCurrentYear } from '../utils/freshnessEngine';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  fetchAllSongsByArtist,
  searchLiveYouTubeMatches,
} from '../utils/smartSearch';
import { TrackArtwork } from './TrackArtwork';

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

const QUICK_SUGGESTION_CHIPS: QuickSuggestionChip[] = [
  {
    id: 'priyanka-meher',
    label: 'Priyanka Meher',
    mode: 'artist',
    query: 'Priyanka Meher Official Song',
  },
  {
    id: 'narendra-singh-negi',
    label: 'Narendra Singh Negi',
    mode: 'artist',
    query: 'Narendra Singh Negi Official Song',
  },
  {
    id: 'late-pappu-karki',
    label: 'Late Pappu Karki',
    mode: 'artist',
    query: 'Pappu Karki Official Song',
  },
  {
    id: 'lok-geet',
    label: 'Lok Geet',
    mode: 'genre',
    query: `New Lok Geet Folk Song ${getCurrentYear()} Official`,
  },
  {
    id: 'romantic-ballad',
    label: 'Romantic Ballad',
    mode: 'genre',
    query: `New Romantic Ballad Song ${getCurrentYear()} Official Audio`,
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
  const [activeQueryLabel, setActiveQueryLabel] = useState<string | null>(null);
  const [activeArtistOverride, setActiveArtistOverride] = useState<
    ArtistProfile | undefined
  >(undefined);
  const [activeGenreLabel, setActiveGenreLabel] = useState<string | undefined>(
    undefined
  );
  const [fetchedYouTube, setFetchedYouTube] = useState<LiveYouTubeMatch[]>([]);
  const [fetchedOpenAudio, setFetchedOpenAudio] = useState<
    GlobalFreeTrackMatch[]
  >([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const findArtistByName = useMemo(() => {
    return (name: string): ArtistProfile | undefined => {
      const normalized = name.trim().toLowerCase();
      if (!normalized) return undefined;
      return artists.find(
        (a) =>
          a.name.toLowerCase() === normalized ||
          a.name.toLowerCase().includes(normalized) ||
          normalized.includes(a.name.toLowerCase())
      );
    };
  }, [artists]);

  const runArtistFetch = async (
    artistOverride?: ArtistProfile,
    rawName?: string
  ) => {
    const queryText = (rawName || artistOverride?.name || searchInput).trim();
    if (!queryText) return;

    const matchedArtist = artistOverride || findArtistByName(queryText);

    setIsFetching(true);
    setStatusNote(null);
    setActiveQueryLabel(`Artist: ${queryText}`);
    setActiveArtistOverride(matchedArtist);
    setActiveGenreLabel(undefined);

    try {
      const res = await fetchAllSongsByArtist({
        artistName: matchedArtist?.name || queryText,
        keywords: matchedArtist?.searchKeywords,
        deep: true,
      });

      let ytMatches = res.youtubeResults || [];
      if (ytMatches.length === 0) {
        ytMatches = await searchLiveYouTubeMatches(
          `${queryText} Official Song`,
          []
        );
      }

      setFetchedYouTube(ytMatches);
      setFetchedOpenAudio(res.openAudioResults || []);

      if (ytMatches.length > 0) {
        // Immediately prepend newly fetched tracks to the very top of "All Songs"
        onSaveLiveMatches(ytMatches, matchedArtist, undefined, {
          silent: true,
        });
        setStatusNote(
          `Added ${ytMatches.length} newest ${
            ytMatches.length === 1 ? 'song' : 'songs'
          } to the top of All Songs`
        );
      } else if ((res.openAudioResults || []).length > 0) {
        setStatusNote(
          `Found ${res.openAudioResults.length} open-licensed tracks for "${queryText}"`
        );
      } else {
        setStatusNote(`No live songs found for "${queryText}".`);
      }
    } catch {
      setStatusNote('Could not fetch songs right now. Please try again.');
    } finally {
      setIsFetching(false);
    }
  };

  const runGenreFetch = async (rawGenre?: string, explicitQuery?: string) => {
    const label = (rawGenre || searchInput).trim();
    if (!label) return;
    const query =
      explicitQuery || `${label} ${getCurrentYear()} Official Song Audio`;

    setIsFetching(true);
    setStatusNote(null);
    setActiveQueryLabel(`Genre: ${label}`);
    setActiveArtistOverride(undefined);
    setActiveGenreLabel(label);

    try {
      const results = await searchLiveYouTubeMatches(query, []);
      setFetchedYouTube(results);
      setFetchedOpenAudio([]);

      if (results.length > 0) {
        // Immediately prepend newly fetched tracks to the very top of "All Songs"
        onSaveLiveMatches(results, undefined, label, { silent: true });
        setStatusNote(
          `Added ${results.length} newest ${label} ${
            results.length === 1 ? 'song' : 'songs'
          } to the top of All Songs`
        );
      } else {
        setStatusNote(`No live songs found for "${label}".`);
      }
    } catch {
      setStatusNote('Could not fetch songs right now. Please try again.');
    } finally {
      setIsFetching(false);
    }
  };

  const handleChipClick = (chip: QuickSuggestionChip) => {
    setActiveChipId(chip.id);
    setFetchMode(chip.mode);
    setSearchInput(chip.label);

    if (chip.mode === 'artist') {
      const matched = findArtistByName(chip.label);
      void runArtistFetch(matched, chip.label);
    } else {
      void runGenreFetch(chip.label, chip.query);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    if (fetchMode === 'artist') {
      void runArtistFetch(undefined, searchInput);
    } else {
      void runGenreFetch(searchInput);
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
        <div className="flex items-center p-0.5 rounded-xl kafal-elevated border border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => setFetchMode('artist')}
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
            onClick={() => setFetchMode('genre')}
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

      {/* Quick Suggestion Chips (Artists & Genres) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {QUICK_SUGGESTION_CHIPS.map((chip) => {
          const active = activeChipId === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              disabled={isFetching}
              onClick={() => handleChipClick(chip)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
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

      {/* Unified Live Fetch Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setActiveChipId('');
            }}
            placeholder="Search any artist, song, or genre..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
          />
        </div>
        <button
          type="submit"
          disabled={isFetching || !searchInput.trim()}
          className="px-4 py-2.5 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 kafal-press"
        >
          {isFetching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>{fetchMode === 'artist' ? 'Fetch Songs' : 'Fetch Genre'}</span>
        </button>
      </form>

      {/* Fetched Results Preview (Already Prepended to Top of All Songs) */}
      {(statusNote ||
        fetchedYouTube.length > 0 ||
        fetchedOpenAudio.length > 0) && (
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
                          {item.channel} · {item.durationText || '4:00'}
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
                        aria-label="Add to All Songs"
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
