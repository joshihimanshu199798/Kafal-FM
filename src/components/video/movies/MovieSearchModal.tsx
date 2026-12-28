import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Film,
  Loader2,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  MovieCatalogItem,
  MovieSearchFilters,
  MovieSortOption,
} from '../../../types/movie';
import {
  recordRecentMovieSearch,
  searchMovies,
} from '../../../utils/movieCatalogService';
import { MoviePosterCard } from './MoviePosterCard';

interface MovieSearchModalProps {
  open: boolean;
  configured: boolean;
  initialQuery?: string;
  initialFilters?: Partial<MovieSearchFilters>;
  genres: Array<{ id: number; name: string }>;
  recentSearches: string[];
  onRecentSearchesChange: (next: string[]) => void;
  watchlistIds: Set<string>;
  watchedIds: Set<string>;
  downloadedMovieIds: Set<string>;
  onSelectMovie: (movie: MovieCatalogItem) => void;
  onClose: () => void;
}

const POPULAR_SEARCHES = [
  'Bollywood',
  'South Indian',
  'Korean Thriller',
  'Sci-Fi',
  'Web Series',
  'Shah Rukh Khan',
  'Christopher Nolan',
  'Malayalam',
];

const LANGUAGE_CHIPS: Array<{ code: string; label: string }> = [
  { code: '', label: 'All Languages' },
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'kn', label: 'Kannada' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
];

export const MovieSearchModal: React.FC<MovieSearchModalProps> = ({
  open,
  configured,
  initialQuery = '',
  initialFilters,
  genres,
  recentSearches,
  onRecentSearchesChange,
  watchlistIds,
  watchedIds,
  downloadedMovieIds,
  onSelectMovie,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [kind, setKind] = useState<'all' | 'movie' | 'tv'>(initialFilters?.kind || 'all');
  const [language, setLanguage] = useState(initialFilters?.language || '');
  const [genreId, setGenreId] = useState<number>(initialFilters?.genreId || 0);
  const [year, setYear] = useState(initialFilters?.year || '');
  const [country, setCountry] = useState(initialFilters?.country || '');
  const [sort, setSort] = useState<MovieSortOption>(initialFilters?.sort || 'popular');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [results, setResults] = useState<MovieCatalogItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalEstimate, setTotalEstimate] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  // Sync incoming query/filters whenever modal opens
  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setKind(initialFilters?.kind || 'all');
    setLanguage(initialFilters?.language || '');
    setGenreId(initialFilters?.genreId || 0);
    setYear(initialFilters?.year || '');
    setCountry(initialFilters?.country || '');
    setSort(initialFilters?.sort || 'popular');
    const t = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open, initialQuery, initialFilters]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const hasActiveFilter = Boolean(
    query.trim() || language || genreId > 0 || year.trim() || country.trim() || kind !== 'all'
  );

  const runSearch = useCallback(
    async (targetPage = 1, append = false) => {
      const currentReq = ++reqIdRef.current;
      if (!configured) {
        setResults([]);
        setHasSearched(hasActiveFilter);
        setLoading(false);
        setLoadingMore(false);
        return;
      }

      if (!hasActiveFilter) {
        setResults([]);
        setHasSearched(false);
        setTotalEstimate(0);
        setError(null);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      setError(null);

      try {
        const res = await searchMovies({
          query: query.trim() || undefined,
          kind,
          language: language || undefined,
          genreId: genreId > 0 ? genreId : undefined,
          year: year.trim() || undefined,
          country: country.trim() || undefined,
          sort,
          page: targetPage,
        });
        if (currentReq !== reqIdRef.current) return;
        setHasSearched(true);
        setServerMessage(res.message || null);
        setPage(res.page || targetPage);
        setTotalPages(Math.max(1, res.totalPages || 1));
        setTotalEstimate(res.totalEstimate || 0);
        setResults((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...res.items.filter((m) => !seen.has(m.id))];
        });
        if (!append && query.trim().length >= 2) {
          const updated = await recordRecentMovieSearch(query.trim());
          onRecentSearchesChange(updated);
        }
      } catch (err) {
        if (currentReq !== reqIdRef.current) return;
        setError(err instanceof Error ? err.message : 'Unable to search movies right now.');
      } finally {
        if (currentReq === reqIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [configured, hasActiveFilter, query, kind, language, genreId, year, country, sort, onRecentSearchesChange]
  );

  // Debounced search trigger
  useEffect(() => {
    if (!open) return;
    if (!hasActiveFilter) {
      setResults([]);
      setHasSearched(false);
      setError(null);
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(1, false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [open, query, kind, language, genreId, year, country, sort, hasActiveFilter, runSearch]);

  const handleClearAll = () => {
    setQuery('');
    setKind('all');
    setLanguage('');
    setGenreId(0);
    setYear('');
    setCountry('');
    setSort('popular');
    setResults([]);
    setHasSearched(false);
    setError(null);
    inputRef.current?.focus();
  };

  if (!open) return null;

  const activeFilterCount =
    (kind !== 'all' ? 1 : 0) +
    (language ? 1 : 0) +
    (genreId > 0 ? 1 : 0) +
    (year.trim() ? 1 : 0) +
    (country.trim() ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-[1040] bg-[#08060d] flex flex-col text-[var(--text-primary)]"
      role="dialog"
      aria-modal="true"
      aria-label="Search movies and series"
    >
      {/* Top Search Header */}
      <div className="shrink-0 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/10 bg-[#0d0916]/95 backdrop-blur-xl space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to Movies"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/6 hover:bg-white/12 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-white/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movies, series, actors or directors..."
              aria-label="Movie search query"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-xl bg-white/8 border border-white/12 focus:border-pink-400/70 text-sm text-white placeholder:text-white/45 outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search text"
                className="min-w-[38px] min-h-[38px] rounded-full flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((o) => !o)}
            aria-label="Toggle search filters"
            className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center shrink-0 relative cursor-pointer transition ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-pink-400/60 text-pink-200'
                : 'bg-white/6 border-white/10 text-white/75 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-pink-500 text-[10px] font-bold text-white flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Type Segmented Chips + Sort */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'movie', label: 'Movies' },
                { id: 'tv', label: 'TV Series' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  kind === opt.id
                    ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                    : 'bg-white/6 text-white/70 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as MovieSortOption)}
            aria-label="Sort results"
            className="min-h-[36px] px-3 rounded-xl bg-white/8 border border-white/10 text-xs font-semibold text-white outline-none cursor-pointer shrink-0"
          >
            <option value="popular" className="bg-[#120d1d]">Most Popular</option>
            <option value="newest" className="bg-[#120d1d]">Newest</option>
            <option value="rating" className="bg-[#120d1d]">Top Rated</option>
            <option value="title" className="bg-[#120d1d]">Title A–Z</option>
          </select>
        </div>

        {/* Expandable Advanced Filters */}
        {filtersOpen && (
          <div className="rounded-2xl bg-white/5 border border-white/10 p-3 space-y-3">
            {/* Languages */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-white/50">
                Language
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGE_CHIPS.map((l) => (
                  <button
                    key={l.code || 'all'}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                      language === l.code
                        ? 'bg-pink-500/25 border border-pink-400/60 text-pink-200'
                        : 'bg-white/6 border border-transparent text-white/70 hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Genre / Year / Country */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={genreId}
                onChange={(e) => setGenreId(Number(e.target.value) || 0)}
                aria-label="Filter by genre"
                className="min-h-[40px] px-3 rounded-xl bg-white/8 border border-white/12 text-xs text-white outline-none"
              >
                <option value={0} className="bg-[#120d1d]">All Genres</option>
                {genres.map((g) => (
                  <option key={g.id} value={g.id} className="bg-[#120d1d]">
                    {g.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={year}
                onChange={(e) => setYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="Release year (e.g. 2024)"
                aria-label="Filter by release year"
                className="min-h-[40px] px-3 rounded-xl bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/40 outline-none focus:border-pink-400/60"
              />

              <input
                type="text"
                maxLength={2}
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2))}
                placeholder="Country code (IN, US, KR)"
                aria-label="Filter by country code"
                className="min-h-[40px] px-3 rounded-xl bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/40 outline-none focus:border-pink-400/60 uppercase"
              />
            </div>

            {activeFilterCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[11px] font-semibold text-pink-300 hover:text-pink-200 cursor-pointer"
                >
                  Clear all filters
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {/* Unconfigured honest state */}
        {!configured && (
          <div className="max-w-lg mx-auto rounded-2xl bg-[#130e20] border border-purple-400/25 p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-purple-500/15 text-purple-300 mx-auto flex items-center justify-center">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white">Movie Catalog Search Unavailable</h3>
            <p className="text-xs text-white/65 leading-relaxed">
              External movie and series catalog search is currently disabled in Kafal FM. No unrelated archives or placeholder titles are shown.
            </p>
            <p className="text-[11px] text-white/45">
              Music Videos and My Videos remain fully searchable inside their own tabs.
            </p>
          </div>
        )}

        {/* Default discovery state: Recent & Popular Searches */}
        {configured && !hasActiveFilter && (
          <div className="max-w-4xl mx-auto space-y-6">
            {recentSearches.length > 0 && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-purple-400" />
                    Recent Searches
                  </h3>
                  <button
                    type="button"
                    onClick={() => onRecentSearchesChange([])}
                    className="text-[11px] text-white/50 hover:text-pink-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setQuery(term)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-medium text-white/85 cursor-pointer transition"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white/60 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-pink-400" />
                Popular Searches
              </h3>
              <div className="flex flex-wrap gap-2">
                {POPULAR_SEARCHES.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-gradient-to-r from-purple-600/15 to-pink-500/15 hover:from-purple-600/25 hover:to-pink-500/25 border border-purple-400/25 text-xs font-semibold text-white cursor-pointer transition"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Loading skeleton */}
        {configured && loading && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 max-w-6xl mx-auto">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div key={idx} className="space-y-2">
                <div className="w-full aspect-[2/3] rounded-2xl bg-white/8 animate-pulse" />
                <div className="h-3 w-3/4 rounded bg-white/8 animate-pulse" />
                <div className="h-2.5 w-1/2 rounded bg-white/6 animate-pulse" />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {configured && !loading && error && (
          <div className="max-w-md mx-auto rounded-2xl bg-pink-500/10 border border-pink-400/30 p-5 text-center space-y-2">
            <AlertCircle className="w-6 h-6 text-pink-300 mx-auto" />
            <p className="text-xs text-pink-100">{error}</p>
            <button
              type="button"
              onClick={() => void runSearch(1, false)}
              className="min-h-[40px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Results Grid */}
        {configured && !loading && !error && hasSearched && results.length > 0 && (
          <div className="max-w-6xl mx-auto space-y-4">
            <div className="flex items-center justify-between text-xs text-white/60">
              <span className="tabular-nums">
                {totalEstimate > 0 ? `${totalEstimate.toLocaleString()} results` : `${results.length} results`}
                {query.trim() ? ` for "${query.trim()}"` : ''}
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-pink-300 hover:text-pink-200 font-semibold cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {results.map((movie) => (
                <MoviePosterCard
                  key={movie.id}
                  movie={movie}
                  isWatchlisted={watchlistIds.has(movie.id)}
                  isWatched={watchedIds.has(movie.id)}
                  isDownloaded={downloadedMovieIds.has(movie.id)}
                  onSelect={(m) => {
                    onClose();
                    onSelectMovie(m);
                  }}
                />
              ))}
            </div>

            {page < totalPages && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void runSearch(page + 1, true)}
                  className="min-h-[44px] px-6 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{loadingMore ? 'Loading more...' : 'Load More Results'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Empty Results */}
        {configured && !loading && !error && hasSearched && results.length === 0 && (
          <div className="max-w-md mx-auto rounded-2xl bg-white/4 border border-white/10 p-8 text-center space-y-2.5">
            <Film className="w-8 h-8 text-white/35 mx-auto" />
            <h3 className="text-sm font-bold text-white">No matching titles found</h3>
            <p className="text-xs text-white/55">
              {serverMessage || 'Try another title, actor name, language, or clear active filters.'}
            </p>
            <button
              type="button"
              onClick={handleClearAll}
              className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white cursor-pointer"
            >
              Clear Search
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
