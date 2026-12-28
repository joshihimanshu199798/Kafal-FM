import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Download,
  Film,
  Flame,
  History,
  Info,
  LayoutGrid,
  ListMusic,
  Loader2,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Tv,
  X,
} from 'lucide-react';
import {
  MOVIE_CATEGORIES,
  MovieCatalogItem,
  MovieCategoryId,
  MovieDiscoverShelf,
  MovieDownloadTask,
  MovieFormatStream,
  MovieProviderSource,
  MovieQueueEntry,
  MovieSearchFilters,
  MovieSortOption,
  MovieUserPreferences,
  MovieWatchHistoryEntry,
  MovieWatchProgressEntry,
  MovieWatchlistEntry,
} from '../../../types/movie';
import {
  buildPersonalizedShelves,
  clearMovieCatalogCache,
  clearWatchHistory,
  fetchDiscoverShelves,
  fetchMovieGenres,
  loadMovieUserPrefs,
  loadWatchHistory,
  loadWatchProgressList,
  loadWatchQueue,
  loadWatchlist,
  markMovieWatched,
  removeWatchProgress,
  saveMovieUserPrefs,
  searchMovies,
  toggleWatchQueue,
  toggleWatchlist,
} from '../../../utils/movieCatalogService';
import {
  enqueueMovieDownload,
  useMovieDownloads,
} from '../../../utils/movieDownloadManager';
import { sanitizeImageUrl } from '../../../utils/artworkFallback';
import { MoviePosterCard } from './MoviePosterCard';
import { MovieDetailSheet } from './MovieDetailSheet';
import { MovieDownloadsPanel } from './MovieDownloadsPanel';
import { MovieSearchModal } from './MovieSearchModal';

export interface FreeMoviesHubProps {
  externalSearchQuery?: string;
  onExternalSearchQueryChange?: (q: string) => void;
  progressRefreshNonce?: number;
  onMovieCountChange?: (count: number) => void;
  onPlayMovieStream: (params: {
    movie: MovieCatalogItem;
    provider: MovieProviderSource;
    stream: MovieFormatStream;
    resumePosSec?: number;
  }) => void;
  onPlayOfflineDownload: (task: MovieDownloadTask, movie?: MovieCatalogItem) => void;
}

type MoviesSubTab = 'home' | 'browse' | 'series' | 'library' | 'downloads';
type LibrarySection = 'watchlist' | 'queue' | 'continue' | 'history' | 'completed' | 'prefs';

const PREFERRED_LANGUAGE_OPTIONS: Array<{ code: string; label: string }> = [
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'kn', label: 'Kannada' },
  { code: 'ko', label: 'Korean' },
  { code: 'ja', label: 'Japanese' },
];

export const FreeMoviesHub: React.FC<FreeMoviesHubProps> = ({
  externalSearchQuery = '',
  onExternalSearchQueryChange,
  progressRefreshNonce = 0,
  onMovieCountChange,
  onPlayMovieStream,
  onPlayOfflineDownload,
}) => {
  const [subTab, setSubTab] = useState<MoviesSubTab>('home');
  const [librarySection, setLibrarySection] = useState<LibrarySection>('watchlist');

  // Discover state
  const [configured, setConfigured] = useState(false);
  const [attribution, setAttribution] = useState('Kafal FM Local Video Library');
  const [featured, setFeatured] = useState<MovieCatalogItem[]>([]);
  const [shelves, setShelves] = useState<MovieDiscoverShelf[]>([]);
  const [genres, setGenres] = useState<Array<{ id: number; name: string }>>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loadingDiscover, setLoadingDiscover] = useState(true);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Browse / See All paginated view
  const [activeCategory, setActiveCategory] = useState<MovieCategoryId | ''>('');
  const [browseGenreId, setBrowseGenreId] = useState<number>(0);
  const [browseSort, setBrowseSort] = useState<MovieSortOption>('popular');
  const [browseItems, setBrowseItems] = useState<MovieCatalogItem[]>([]);
  const [browsePage, setBrowsePage] = useState(1);
  const [browseTotalPages, setBrowseTotalPages] = useState(1);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseLoadingMore, setBrowseLoadingMore] = useState(false);
  const [browseError, setBrowseError] = useState<string | null>(null);
  const [showGenrePicker, setShowGenrePicker] = useState(false);

  // Full-screen Search Modal
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialFilters, setSearchInitialFilters] = useState<
    Partial<MovieSearchFilters> | undefined
  >(undefined);

  // Details sheet
  const [selectedMovie, setSelectedMovie] = useState<MovieCatalogItem | null>(null);

  // User Library state
  const [watchlist, setWatchlist] = useState<MovieWatchlistEntry[]>([]);
  const [queue, setQueue] = useState<MovieQueueEntry[]>([]);
  const [history, setHistory] = useState<MovieWatchHistoryEntry[]>([]);
  const [progressList, setProgressList] = useState<MovieWatchProgressEntry[]>([]);
  const [prefs, setPrefs] = useState<MovieUserPreferences>({
    personalizationEnabled: true,
    preferredLanguages: ['hi', 'en', 'pa', 'ta', 'te'],
    favoriteGenres: [],
    recentSearches: [],
  });
  const [toast, setToast] = useState<string | null>(null);

  const downloads = useMovieDownloads();

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  // Load user library & preferences
  const refreshLibrary = useCallback(async () => {
    const [wl, q, hist, prog, loadedPrefs] = await Promise.all([
      loadWatchlist(),
      loadWatchQueue(),
      loadWatchHistory(),
      loadWatchProgressList(),
      loadMovieUserPrefs(),
    ]);
    setWatchlist(wl);
    setQueue(q);
    setHistory(hist);
    setProgressList(prog);
    setPrefs(loadedPrefs);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary, progressRefreshNonce]);

  // Load local catalog status & genres
  const loadDiscover = useCallback(
    async (forceRefresh = false) => {
      setLoadingDiscover(true);
      setDiscoverError(null);
      try {
        const [data, genreList] = await Promise.all([
          fetchDiscoverShelves(forceRefresh),
          fetchMovieGenres(),
        ]);
        setConfigured(Boolean(data.configured));
        if (data.attribution) setAttribution(data.attribution);
        setFeatured(Array.isArray(data.featured) ? data.featured : []);
        setShelves(Array.isArray(data.shelves) ? data.shelves : []);
        setGenres(genreList);
        setStatusMessage(data.message || null);
        setHeroIndex(0);
        if (data.offlineFallback) {
          notify('Showing cached movie catalog (offline).');
        }
      } catch (err) {
        setDiscoverError(
          err instanceof Error ? err.message : 'Unable to load movie catalog.'
        );
      } finally {
        setLoadingDiscover(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    void loadDiscover(false);
  }, [loadDiscover]);

  // Flatten catalog cleanly for count & personalized recommendations
  const uniqueCatalog = useMemo(() => {
    const map = new Map<string, MovieCatalogItem>();
    for (const s of shelves) {
      for (const m of s.items) {
        if (!map.has(m.id)) map.set(m.id, m);
      }
    }
    return Array.from(map.values());
  }, [shelves]);

  useEffect(() => {
    onMovieCountChange?.(uniqueCatalog.length);
  }, [uniqueCatalog.length, onMovieCountChange]);

  // Open full-screen search if user types into the parent header search bar
  useEffect(() => {
    if (externalSearchQuery.trim().length > 0 && !searchOpen) {
      setSearchOpen(true);
    }
  }, [externalSearchQuery, searchOpen]);

  // Hero auto-rotation (6s, pauses while user interacts or on other tabs)
  useEffect(() => {
    if (subTab !== 'home' || heroPaused || featured.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroIndex((idx) => (idx + 1) % featured.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [subTab, heroPaused, featured.length]);

  const watchlistIds = useMemo(
    () => new Set(watchlist.map((w) => w.movieId)),
    [watchlist]
  );
  const queueIds = useMemo(() => new Set(queue.map((q) => q.movieId)), [queue]);
  const watchedIds = useMemo(
    () => new Set(history.filter((h) => h.completed).map((h) => h.movieId)),
    [history]
  );
  const downloadedMovieIds = useMemo(
    () =>
      new Set(
        downloads.filter((d) => d.status === 'completed').map((d) => d.movieId)
      ),
    [downloads]
  );

  const personalizedShelves = useMemo(
    () =>
      buildPersonalizedShelves({
        catalog: uniqueCatalog,
        watchlist,
        history,
        prefs,
      }),
    [uniqueCatalog, watchlist, history, prefs]
  );

  const seriesShelves = useMemo(
    () =>
      shelves.filter(
        (s) =>
          s.mediaType === 'tv' ||
          s.categoryId === 'tv-series' ||
          s.categoryId === 'latest-web-series'
      ),
    [shelves]
  );

  const activeDownloadsCount = useMemo(
    () =>
      downloads.filter(
        (d) =>
          d.status === 'downloading' ||
          d.status === 'queued' ||
          d.status === 'paused'
      ).length,
    [downloads]
  );

  // Browse / See All loader
  const loadBrowseCollection = useCallback(
    async (
      cat: MovieCategoryId | '',
      gId: number,
      sortBy: MovieSortOption,
      targetPage: number,
      append: boolean
    ) => {
      if (!configured) {
        setBrowseItems([]);
        return;
      }
      if (append) setBrowseLoadingMore(true);
      else setBrowseLoading(true);
      setBrowseError(null);
      try {
        const res = await searchMovies({
          category: cat || undefined,
          genreId: gId > 0 ? gId : undefined,
          sort: sortBy,
          page: targetPage,
        });
        setBrowsePage(res.page || targetPage);
        setBrowseTotalPages(Math.max(1, res.totalPages || 1));
        setBrowseItems((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...res.items.filter((m) => !seen.has(m.id))];
        });
      } catch (err) {
        setBrowseError(
          err instanceof Error ? err.message : 'Unable to load this collection.'
        );
      } finally {
        setBrowseLoading(false);
        setBrowseLoadingMore(false);
      }
    },
    [configured]
  );

  const openCategory = useCallback(
    (categoryId: MovieCategoryId, genreId = 0) => {
      setActiveCategory(categoryId);
      setBrowseGenreId(genreId);
      setBrowseSort('popular');
      setShowGenrePicker(false);
      setSubTab('browse');
      void loadBrowseCollection(categoryId, genreId, 'popular', 1, false);
    },
    [loadBrowseCollection]
  );

  const openGenreBrowse = useCallback(
    (genreId: number) => {
      setActiveCategory('');
      setBrowseGenreId(genreId);
      setBrowseSort('popular');
      setShowGenrePicker(false);
      setSubTab('browse');
      void loadBrowseCollection('', genreId, 'popular', 1, false);
    },
    [loadBrowseCollection]
  );

  // User library mutations
  const handleToggleWatchlist = useCallback(
    async (movie: MovieCatalogItem) => {
      const added = await toggleWatchlist(movie);
      setWatchlist(await loadWatchlist());
      notify(added ? `Added "${movie.title}" to Watchlist` : `Removed from Watchlist`);
    },
    [notify]
  );

  const handleToggleQueue = useCallback(
    async (movie: MovieCatalogItem) => {
      const added = await toggleWatchQueue(movie);
      setQueue(await loadWatchQueue());
      notify(added ? `Added "${movie.title}" to Watch Queue` : `Removed from Watch Queue`);
    },
    [notify]
  );

  const handleToggleWatched = useCallback(
    async (movie: MovieCatalogItem, completed: boolean) => {
      await markMovieWatched(movie, completed);
      setHistory(await loadWatchHistory());
      notify(completed ? `Marked "${movie.title}" as watched` : `Updated watch status`);
    },
    [notify]
  );

  const handleStartDownload = useCallback(
    async (
      movie: MovieCatalogItem,
      provider: MovieProviderSource,
      stream: MovieFormatStream
    ) => {
      const result = await enqueueMovieDownload({ movie, provider, stream });
      if (result.ok) {
        notify(`Started downloading "${movie.title}"`);
        setSubTab('downloads');
      } else {
        notify(result.error || 'Download is not permitted for this source.');
      }
    },
    [notify]
  );

  const handleTogglePrefLanguage = async (code: string) => {
    const exists = prefs.preferredLanguages.includes(code);
    const nextLangs = exists
      ? prefs.preferredLanguages.filter((l) => l !== code)
      : [...prefs.preferredLanguages, code];
    const next = { ...prefs, preferredLanguages: nextLangs };
    setPrefs(next);
    await saveMovieUserPrefs(next);
  };

  const handleTogglePrefGenre = async (name: string) => {
    const exists = prefs.favoriteGenres.includes(name);
    const nextGenres = exists
      ? prefs.favoriteGenres.filter((g) => g !== name)
      : [...prefs.favoriteGenres, name];
    const next = { ...prefs, favoriteGenres: nextGenres };
    setPrefs(next);
    await saveMovieUserPrefs(next);
  };

  const handleClearHistory = async () => {
    await clearWatchHistory();
    setHistory([]);
    notify('Watch history cleared.');
  };

  const handleClearCache = async () => {
    await clearMovieCatalogCache();
    notify('Movie catalog cache cleared. Your library & local videos are safe.');
    void loadDiscover(true);
  };

  const resumePosForSelected = useMemo(() => {
    if (!selectedMovie) return 0;
    const found = progressList.find((p) => p.movieId === selectedMovie.id);
    return found?.positionSec || 0;
  }, [selectedMovie, progressList]);

  const currentHero = featured[heroIndex] || null;
  const activeCategorySpec = MOVIE_CATEGORIES.find((c) => c.id === activeCategory);
  const activeGenreName = genres.find((g) => g.id === browseGenreId)?.name;

  const renderShelf = (shelf: MovieDiscoverShelf) => (
    <section key={shelf.id} className="space-y-2.5">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--text-primary)] truncate">
            {shelf.title}
          </h2>
          {shelf.subtitle && (
            <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">
              {shelf.subtitle}
            </p>
          )}
        </div>
        {shelf.categoryId && (
          <button
            type="button"
            onClick={() => openCategory(shelf.categoryId!)}
            className="shrink-0 min-h-[36px] px-2.5 text-xs font-bold text-pink-400 hover:text-pink-300 inline-flex items-center gap-0.5 cursor-pointer"
          >
            <span>See All</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar">
        {shelf.items.map((movie) => (
          <div
            key={`${shelf.id}_${movie.id}`}
            className="w-[132px] sm:w-[152px] shrink-0 snap-start"
          >
            <MoviePosterCard
              movie={movie}
              compact
              isWatchlisted={watchlistIds.has(movie.id)}
              isWatched={watchedIds.has(movie.id)}
              isDownloaded={downloadedMovieIds.has(movie.id)}
              onSelect={setSelectedMovie}
            />
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-5">
      {/* Compact Movies Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Movies &amp; Series
          </h2>
          <p className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
            Official metadata &amp; authorized streaming discovery
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSearchInitialFilters(undefined);
              setSearchOpen(true);
            }}
            aria-label="Search movies and series"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-pink-400/50 flex items-center justify-center cursor-pointer transition"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowGenrePicker(true);
              setSubTab('browse');
            }}
            aria-label="Browse genres and filters"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 flex items-center justify-center cursor-pointer transition"
          >
            <SlidersHorizontal className="w-4 h-4 text-purple-300" />
          </button>
          <button
            type="button"
            onClick={() => void loadDiscover(true)}
            disabled={loadingDiscover}
            aria-label="Refresh movie catalog"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 flex items-center justify-center cursor-pointer transition disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDiscover ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Sub-Navigation Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {(
          [
            { id: 'home', label: 'Home', icon: Compass },
            { id: 'browse', label: 'Browse', icon: LayoutGrid },
            { id: 'series', label: 'Web Series', icon: Tv },
            { id: 'library', label: 'Library', icon: Bookmark },
            {
              id: 'downloads',
              label:
                activeDownloadsCount > 0
                  ? `Downloads (${activeDownloadsCount})`
                  : 'Downloads',
              icon: Download,
            },
          ] as Array<{ id: MoviesSubTab; label: string; icon: React.FC<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSubTab(tab.id);
                if (tab.id === 'browse' && browseItems.length === 0 && !showGenrePicker) {
                  openCategory('trending');
                }
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white border-transparent shadow-sm'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Toast */}
      {toast && (
        <div className="rounded-xl bg-gradient-to-r from-purple-600/20 to-pink-500/20 border border-purple-400/35 px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notice"
            className="cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* HOME TAB                                                         */}
      {/* ================================================================ */}
      {subTab === 'home' && (
        <div className="space-y-6">
          {/* Loading Skeleton */}
          {loadingDiscover && (
            <div className="space-y-5">
              <div className="w-full aspect-[16/10] sm:aspect-[21/9] max-h-[380px] rounded-3xl bg-white/8 animate-pulse" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-2xl bg-white/6 animate-pulse" />
                ))}
              </div>
              <div className="flex gap-3 overflow-hidden">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="w-[132px] aspect-[2/3] rounded-2xl bg-white/6 shrink-0 animate-pulse" />
                ))}
              </div>
            </div>
          )}

          {/* Error State */}
          {!loadingDiscover && discoverError && (
            <div className="rounded-2xl bg-pink-500/10 border border-pink-400/30 p-6 text-center space-y-3">
              <AlertCircle className="w-7 h-7 text-pink-300 mx-auto" />
              <h3 className="text-sm font-bold text-white">Couldn&apos;t load movie catalog</h3>
              <p className="text-xs text-white/65">{discoverError}</p>
              <button
                type="button"
                onClick={() => void loadDiscover(true)}
                className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {/* Honest disabled-catalog empty state (NO API key input UI, NO fake/archive movies) */}
          {!loadingDiscover && !discoverError && !configured && (
            <div className="space-y-5">
              <div className="rounded-3xl bg-gradient-to-br from-[#19102b] via-[#120c1f] to-[#0b0812] border border-purple-400/25 p-6 sm:p-8 space-y-4 shadow-2xl">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-600/30 to-pink-500/30 border border-pink-400/30 flex items-center justify-center">
                  <Film className="w-6 h-6 text-pink-300" />
                </div>
                <div className="space-y-1.5 max-w-2xl">
                  <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    External Movie Catalog Disabled
                  </h3>
                  <p className="text-xs sm:text-sm text-white/70 leading-relaxed">
                    {statusMessage ||
                      'External movie and series metadata APIs have been removed from Kafal FM so no third-party movie posters or unrelated archives load. Your Music, Music Videos, My Videos, offline downloads, and Watchlist remain ready to use.'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSubTab('downloads')}
                    className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Open Downloads</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('library')}
                    className="min-h-[44px] px-4 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-bold text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5 text-pink-300" />
                    <span>Open My Library</span>
                  </button>
                </div>

                <div className="rounded-2xl bg-black/35 border border-white/8 p-3.5 text-[11px] text-white/60 flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                  <span>
                    Your Music, Music Videos, My Videos, offline downloads, and Watchlist are completely preserved and ready to use right now.
                  </span>
                </div>
              </div>

              {/* Still show Continue Watching or Watchlist if user already saved items */}
              {progressList.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                    Continue Watching
                  </h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 snap-x no-scrollbar">
                    {progressList.map((entry) => (
                      <button
                        key={entry.movieId}
                        type="button"
                        onClick={() => {
                          if (entry.movieSnapshot) setSelectedMovie(entry.movieSnapshot);
                        }}
                        className="w-[220px] shrink-0 snap-start rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] overflow-hidden text-left cursor-pointer"
                      >
                        <div className="p-3 space-y-2">
                          <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {entry.title}
                          </div>
                          <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                              style={{ width: `${Math.min(100, entry.percent)}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ACTIVE HOME EXPERIENCE */}
          {!loadingDiscover && !discoverError && configured && (
            <>
              {/* Auto-Rotating Featured Hero Carousel */}
              {currentHero && (
                <section
                  aria-label="Featured titles"
                  onMouseEnter={() => setHeroPaused(true)}
                  onMouseLeave={() => setHeroPaused(false)}
                  onTouchStart={(e) => {
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                    setHeroPaused(true);
                  }}
                  onTouchEnd={(e) => {
                    const start = touchStartXRef.current;
                    const end = e.changedTouches[0]?.clientX ?? null;
                    touchStartXRef.current = null;
                    setHeroPaused(false);
                    if (start === null || end === null || featured.length <= 1) return;
                    const delta = end - start;
                    if (delta < -45) {
                      setHeroIndex((i) => (i + 1) % featured.length);
                    } else if (delta > 45) {
                      setHeroIndex((i) => (i - 1 + featured.length) % featured.length);
                    }
                  }}
                  className="relative w-full aspect-[4/4.3] sm:aspect-[21/9] max-h-[430px] rounded-3xl overflow-hidden bg-[#120d1f] border border-white/10 shadow-[0_18px_48px_rgba(0,0,0,0.65)]"
                >
                  {sanitizeImageUrl(currentHero.backdropUrl) || sanitizeImageUrl(currentHero.posterUrl) ? (
                    <img
                      key={currentHero.id}
                      src={sanitizeImageUrl(currentHero.backdropUrl) || sanitizeImageUrl(currentHero.posterUrl) || ''}
                      alt={currentHero.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-opacity duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-purple-900/60 to-pink-900/40" />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-[#08050d] via-[#08050d]/45 to-black/15" />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#08050d]/90 via-[#08050d]/40 to-transparent" />

                  {/* Prev / Next Carousel Buttons (desktop friendly) */}
                  {featured.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setHeroIndex((i) => (i - 1 + featured.length) % featured.length)
                        }
                        aria-label="Previous featured movie"
                        className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHeroIndex((i) => (i + 1) % featured.length)}
                        aria-label="Next featured movie"
                        className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 border border-white/15 items-center justify-center text-white cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </>
                  )}

                  {/* Hero Copy & CTAs */}
                  <div className="absolute inset-x-0 bottom-0 p-4 sm:p-7 space-y-2.5">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-pink-300">
                      <Flame className="w-3.5 h-3.5" />
                      <span>
                        {currentHero.categories.includes('latest')
                          ? 'New Release'
                          : 'Trending Now'}
                      </span>
                    </div>

                    <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight line-clamp-2 max-w-2xl">
                      {currentHero.title}
                    </h3>

                    <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs text-white/80 tabular-nums">
                      {typeof currentHero.rating === 'number' && currentHero.rating > 0 && (
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                          {currentHero.rating.toFixed(1)}
                        </span>
                      )}
                      {currentHero.year && <span>{currentHero.year}</span>}
                      {currentHero.language && currentHero.language !== 'Unknown' && (
                        <span>{currentHero.language}</span>
                      )}
                      {currentHero.genres.slice(0, 2).length > 0 && (
                        <span className="text-white/65">
                          {currentHero.genres.slice(0, 2).join(' · ')}
                        </span>
                      )}
                    </div>

                    {currentHero.description && (
                      <p className="hidden sm:block text-xs sm:text-sm text-white/75 line-clamp-2 max-w-xl leading-relaxed">
                        {currentHero.description}
                      </p>
                    )}

                    <div className="flex items-center gap-2.5 pt-1 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedMovie(currentHero)}
                        className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold inline-flex items-center gap-2 shadow-lg cursor-pointer hover:brightness-110 transition"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>View Details</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleWatchlist(currentHero)}
                        className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md cursor-pointer transition ${
                          watchlistIds.has(currentHero.id)
                            ? 'bg-pink-500/25 border-pink-400/60 text-pink-200'
                            : 'bg-black/45 border-white/20 text-white hover:bg-black/65'
                        }`}
                      >
                        <Bookmark
                          className={`w-4 h-4 ${
                            watchlistIds.has(currentHero.id) ? 'fill-pink-200' : ''
                          }`}
                        />
                        <span>
                          {watchlistIds.has(currentHero.id) ? 'Saved' : 'Watchlist'}
                        </span>
                      </button>
                    </div>

                    {/* Pagination Dots */}
                    {featured.length > 1 && (
                      <div className="flex items-center gap-1.5 pt-1">
                        {featured.map((item, idx) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setHeroIndex(idx)}
                            aria-label={`Show featured item ${idx + 1}: ${item.title}`}
                            className={`h-1.5 rounded-full transition-all cursor-pointer ${
                              idx === heroIndex
                                ? 'w-6 bg-gradient-to-r from-purple-400 to-pink-400'
                                : 'w-1.5 bg-white/35 hover:bg-white/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* 4 Discovery Shortcuts */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  {
                    label: 'Trending',
                    icon: TrendingUp,
                    tone: 'from-pink-500/20 to-purple-600/20 border-pink-400/30 text-pink-200',
                    onClick: () => openCategory('trending'),
                  },
                  {
                    label: 'Latest',
                    icon: Sparkles,
                    tone: 'from-purple-600/20 to-indigo-600/20 border-purple-400/30 text-purple-200',
                    onClick: () => openCategory('latest'),
                  },
                  {
                    label: 'Popular',
                    icon: Flame,
                    tone: 'from-amber-500/20 to-pink-500/20 border-amber-400/30 text-amber-200',
                    onClick: () => openCategory('popular'),
                  },
                  {
                    label: 'Genres',
                    icon: LayoutGrid,
                    tone: 'from-fuchsia-600/20 to-purple-600/20 border-fuchsia-400/30 text-fuchsia-200',
                    onClick: () => {
                      setShowGenrePicker(true);
                      setSubTab('browse');
                    },
                  },
                ].map((shortcut) => {
                  const Icon = shortcut.icon;
                  return (
                    <button
                      key={shortcut.label}
                      type="button"
                      onClick={shortcut.onClick}
                      className={`min-h-[54px] px-4 rounded-2xl bg-gradient-to-r ${shortcut.tone} border flex items-center justify-center gap-2 text-xs sm:text-sm font-bold cursor-pointer hover:brightness-110 active:scale-[0.98] transition`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{shortcut.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Continue Watching Shelf */}
              {progressList.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-base sm:text-lg font-extrabold text-[var(--text-primary)]">
                    Continue Watching
                  </h2>
                  <div className="flex gap-3 overflow-x-auto pb-2 snap-x no-scrollbar">
                    {progressList.map((entry) => (
                      <div
                        key={entry.movieId}
                        className="w-[228px] shrink-0 snap-start rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (entry.movieSnapshot) setSelectedMovie(entry.movieSnapshot);
                          }}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="aspect-video bg-[#141021] relative overflow-hidden">
                            {sanitizeImageUrl(entry.posterUrl) ? (
                              <img
                                src={sanitizeImageUrl(entry.posterUrl)!}
                                alt={entry.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Film className="w-6 h-6 text-purple-300/60" />
                              </div>
                            )}
                            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                              <div
                                className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                                style={{ width: `${Math.min(100, entry.percent)}%` }}
                              />
                            </div>
                          </div>
                          <div className="p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {entry.title}
                              </div>
                              <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                                {Math.round(entry.percent)}% watched
                              </div>
                            </div>
                            <Play className="w-4 h-4 text-pink-400 shrink-0" />
                          </div>
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Personalized Recommendation Shelves */}
              {personalizedShelves.map(renderShelf)}

              {/* Discovery Shelves */}
              {shelves.map(renderShelf)}
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* BROWSE / SEE ALL / GENRES TAB                                    */}
      {/* ================================================================ */}
      {subTab === 'browse' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (showGenrePicker) setSubTab('home');
                  else setShowGenrePicker(true);
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{showGenrePicker ? 'Home' : 'Categories'}</span>
              </button>
              <h3 className="text-base sm:text-lg font-extrabold truncate">
                {showGenrePicker
                  ? 'Browse by Category & Genre'
                  : activeGenreName || activeCategorySpec?.label || 'Movies'}
              </h3>
            </div>

            {!showGenrePicker && (
              <select
                value={browseSort}
                onChange={(e) => {
                  const nextSort = e.target.value as MovieSortOption;
                  setBrowseSort(nextSort);
                  void loadBrowseCollection(activeCategory, browseGenreId, nextSort, 1, false);
                }}
                aria-label="Sort collection"
                className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-semibold outline-none cursor-pointer"
              >
                <option value="popular" className="bg-[#120d1d]">Most Popular</option>
                <option value="newest" className="bg-[#120d1d]">Newest</option>
                <option value="rating" className="bg-[#120d1d]">Top Rated</option>
                <option value="title" className="bg-[#120d1d]">Title A–Z</option>
              </select>
            )}
          </div>

          {showGenrePicker ? (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Collections
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {MOVIE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => openCategory(cat.id)}
                      className="min-h-[56px] p-3 rounded-2xl bg-[var(--bg-card)] hover:border-pink-400/50 border border-[var(--border-hairline)] text-left transition cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {cat.label}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)] line-clamp-1">
                        {cat.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {genres.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Genres
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {genres.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => openGenreBrowse(g.id)}
                        className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-purple-600/15 to-pink-500/15 hover:from-purple-600/30 hover:to-pink-500/30 border border-purple-400/25 text-xs font-bold text-white cursor-pointer transition"
                      >
                        {g.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : !configured ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 text-center text-xs text-[var(--text-muted)]">
              External movie catalog browsing is currently disabled. Your saved library and local videos remain available.
            </div>
          ) : browseLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <div className="aspect-[2/3] rounded-2xl bg-white/8 animate-pulse" />
                  <div className="h-3 w-3/4 rounded bg-white/8 animate-pulse" />
                </div>
              ))}
            </div>
          ) : browseError ? (
            <div className="rounded-2xl bg-pink-500/10 border border-pink-400/30 p-5 text-center space-y-2">
              <p className="text-xs text-pink-200">{browseError}</p>
              <button
                type="button"
                onClick={() =>
                  void loadBrowseCollection(activeCategory, browseGenreId, browseSort, 1, false)
                }
                className="min-h-[40px] px-4 rounded-xl bg-white/10 text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {browseItems.map((movie) => (
                  <MoviePosterCard
                    key={movie.id}
                    movie={movie}
                    isWatchlisted={watchlistIds.has(movie.id)}
                    isWatched={watchedIds.has(movie.id)}
                    isDownloaded={downloadedMovieIds.has(movie.id)}
                    onSelect={setSelectedMovie}
                  />
                ))}
              </div>
              {browsePage < browseTotalPages && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={browseLoadingMore}
                    onClick={() =>
                      void loadBrowseCollection(
                        activeCategory,
                        browseGenreId,
                        browseSort,
                        browsePage + 1,
                        true
                      )
                    }
                    className="min-h-[44px] px-6 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {browseLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{browseLoadingMore ? 'Loading...' : 'Load More'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* WEB SERIES TAB                                                   */}
      {/* ================================================================ */}
      {subTab === 'series' && (
        <div className="space-y-6">
          {seriesShelves.length > 0 ? (
            seriesShelves.map(renderShelf)
          ) : (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center space-y-2.5">
              <Tv className="w-8 h-8 text-purple-300 mx-auto" />
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {configured ? 'No series loaded yet' : 'External Series Catalog Disabled'}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {configured
                  ? 'Tap Refresh or open Search to discover TV and web series.'
                  : 'External movie and series catalog integrations have been removed. Your saved Watchlist, Downloads, Music Videos, and My Videos remain available.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* USER LIBRARY TAB                                                 */}
      {/* ================================================================ */}
      {subTab === 'library' && (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {(
              [
                { id: 'watchlist', label: `Watchlist (${watchlist.length})`, icon: Bookmark },
                { id: 'queue', label: `Queue (${queue.length})`, icon: ListMusic },
                { id: 'continue', label: `Continue (${progressList.length})`, icon: Clock },
                { id: 'history', label: `Recent (${history.length})`, icon: History },
                {
                  id: 'completed',
                  label: `Completed (${history.filter((h) => h.completed).length})`,
                  icon: CheckCircle2,
                },
                { id: 'prefs', label: 'Preferences', icon: SlidersHorizontal },
              ] as Array<{ id: LibrarySection; label: string; icon: React.FC<{ className?: string }> }>
            ).map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setLibrarySection(sec.id)}
                  className={`min-h-[38px] px-3 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border cursor-pointer transition ${
                    librarySection === sec.id
                      ? 'bg-pink-500/20 border-pink-400/55 text-pink-200'
                      : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          {librarySection === 'watchlist' &&
            (watchlist.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center text-xs text-[var(--text-muted)]">
                Your watchlist is empty. Tap Watchlist on any movie or series to save it here.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {watchlist.map((w) => (
                  <MoviePosterCard
                    key={w.movieId}
                    movie={w.movie}
                    isWatchlisted
                    isWatched={watchedIds.has(w.movieId)}
                    isDownloaded={downloadedMovieIds.has(w.movieId)}
                    onSelect={setSelectedMovie}
                  />
                ))}
              </div>
            ))}

          {librarySection === 'queue' &&
            (queue.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center text-xs text-[var(--text-muted)]">
                Your watch queue is empty. Use &ldquo;Add to Queue&rdquo; on any movie detail page.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                {queue.map((q) => (
                  <MoviePosterCard
                    key={q.movieId}
                    movie={q.movie}
                    isWatchlisted={watchlistIds.has(q.movieId)}
                    isWatched={watchedIds.has(q.movieId)}
                    isDownloaded={downloadedMovieIds.has(q.movieId)}
                    onSelect={setSelectedMovie}
                  />
                ))}
              </div>
            ))}

          {librarySection === 'continue' &&
            (progressList.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center text-xs text-[var(--text-muted)]">
                No movies in progress yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {progressList.map((entry) => (
                  <div
                    key={entry.movieId}
                    className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (entry.movieSnapshot) setSelectedMovie(entry.movieSnapshot);
                      }}
                      className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                    >
                      <div className="text-xs sm:text-sm font-bold truncate">
                        {entry.title}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                          style={{ width: `${Math.min(100, entry.percent)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {Math.round(entry.percent)}% watched · {entry.language}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void removeWatchProgress(entry.movieId).then(() => refreshLibrary());
                      }}
                      aria-label={`Remove ${entry.title} from continue watching`}
                      className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 hover:bg-pink-500/20 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 text-white/65" />
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {(librarySection === 'history' || librarySection === 'completed') && (() => {
            const list =
              librarySection === 'completed'
                ? history.filter((h) => h.completed)
                : history;
            return list.length === 0 ? (
              <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center text-xs text-[var(--text-muted)]">
                {librarySection === 'completed'
                  ? 'No completed titles yet.'
                  : 'No recently watched titles yet.'}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleClearHistory()}
                    className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-pink-500/20 text-xs font-semibold text-pink-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Watch History</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
                  {list.map((h) => (
                    <MoviePosterCard
                      key={h.movieId}
                      movie={h.movieSnapshot}
                      isWatchlisted={watchlistIds.has(h.movieId)}
                      isWatched={h.completed}
                      isDownloaded={downloadedMovieIds.has(h.movieId)}
                      onSelect={setSelectedMovie}
                    />
                  ))}
                </div>
              </div>
            );
          })()}

          {librarySection === 'prefs' && (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 space-y-5">
              {/* Personalization Toggle */}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold">Personalized Recommendations</h4>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Build &ldquo;Recommended For You&rdquo; and &ldquo;Because You Watched&rdquo; from your local history &amp; tastes.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.personalizationEnabled}
                  onClick={() => {
                    const next = {
                      ...prefs,
                      personalizationEnabled: !prefs.personalizationEnabled,
                    };
                    setPrefs(next);
                    void saveMovieUserPrefs(next);
                  }}
                  className={`w-12 h-7 rounded-full transition-colors p-1 shrink-0 cursor-pointer ${
                    prefs.personalizationEnabled
                      ? 'bg-gradient-to-r from-purple-600 to-pink-500'
                      : 'bg-white/15'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      prefs.personalizationEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Preferred Languages */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Preferred Languages
                </h4>
                <div className="flex flex-wrap gap-2">
                  {PREFERRED_LANGUAGE_OPTIONS.map((lang) => {
                    const active = prefs.preferredLanguages.includes(lang.code);
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => void handleTogglePrefLanguage(lang.code)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                          active
                            ? 'bg-pink-500/20 border-pink-400/60 text-pink-200'
                            : 'bg-white/6 border-white/10 text-white/70 hover:text-white'
                        }`}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Favourite Genres */}
              {genres.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Favourite Genres
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {genres.map((g) => {
                      const active = prefs.favoriteGenres.includes(g.name);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => void handleTogglePrefGenre(g.name)}
                          className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                            active
                              ? 'bg-purple-500/25 border-purple-400/60 text-purple-200'
                              : 'bg-white/6 border-white/10 text-white/70 hover:text-white'
                          }`}
                        >
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Storage & Data Maintenance */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleClearHistory()}
                  className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-pink-500/20 border border-white/12 text-xs font-bold text-pink-200 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Watch History</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleClearCache()}
                  className="min-h-[42px] px-4 rounded-xl bg-white/8 hover:bg-purple-500/20 border border-white/12 text-xs font-bold text-purple-200 inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Clear Catalog Cache</span>
                </button>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Clearing catalog cache only refreshes movie metadata and never deletes your Watchlist, offline downloads, or personal local videos.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* DOWNLOADS TAB                                                    */}
      {/* ================================================================ */}
      {subTab === 'downloads' && (
        <MovieDownloadsPanel
          onPlayOffline={(task) => onPlayOfflineDownload(task)}
          onBrowseMovies={() => setSubTab('home')}
        />
      )}

      {/* Footer */}
      <footer className="pt-2 pb-2 text-center text-[10.5px] text-[var(--text-muted)]">
        {attribution}
      </footer>

      {/* Dedicated Full-Screen Movie Search */}
      <MovieSearchModal
        open={searchOpen}
        configured={configured}
        initialQuery={externalSearchQuery}
        initialFilters={searchInitialFilters}
        genres={genres}
        recentSearches={prefs.recentSearches}
        onRecentSearchesChange={(next) => {
          const updated = { ...prefs, recentSearches: next };
          setPrefs(updated);
          void saveMovieUserPrefs(updated);
        }}
        watchlistIds={watchlistIds}
        watchedIds={watchedIds}
        downloadedMovieIds={downloadedMovieIds}
        onSelectMovie={setSelectedMovie}
        onClose={() => {
          setSearchOpen(false);
          if (externalSearchQuery) onExternalSearchQueryChange?.('');
        }}
      />

      {/* Full-Screen Movie Details Page */}
      <MovieDetailSheet
        movie={selectedMovie}
        onClose={() => setSelectedMovie(null)}
        onSelectMovie={setSelectedMovie}
        isWatchlisted={selectedMovie ? watchlistIds.has(selectedMovie.id) : false}
        onToggleWatchlist={(m) => void handleToggleWatchlist(m)}
        isInQueue={selectedMovie ? queueIds.has(selectedMovie.id) : false}
        onToggleQueue={(m) => void handleToggleQueue(m)}
        isWatched={selectedMovie ? watchedIds.has(selectedMovie.id) : false}
        onToggleWatched={(m, done) => void handleToggleWatched(m, done)}
        watchlistIds={watchlistIds}
        watchedIds={watchedIds}
        downloadedMovieIds={downloadedMovieIds}
        resumePosSec={resumePosForSelected}
        existingDownloads={downloads}
        onPlayStream={(movie, provider, stream, resumePosSec) => {
          setSelectedMovie(null);
          onPlayMovieStream({ movie, provider, stream, resumePosSec });
        }}
        onPlayOffline={(task, movie) => {
          setSelectedMovie(null);
          onPlayOfflineDownload(task, movie);
        }}
        onStartDownload={(movie, provider, stream) =>
          void handleStartDownload(movie, provider, stream)
        }
      />
    </div>
  );
};
