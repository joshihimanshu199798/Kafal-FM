import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Film,
  ListPlus,
  Loader2,
  Play,
  Share2,
  ShieldCheck,
  Star,
  Tv,
  X,
} from 'lucide-react';
import type {
  AuthorizedWatchProvider,
  MovieCatalogItem,
  MovieDownloadTask,
  MovieFormatStream,
  MovieProviderSource,
} from '../../../types/movie';
import {
  formatBytes,
  formatRuntime,
  hydrateMovieDetails,
  validateDownloadLicense,
} from '../../../utils/movieCatalogService';
import {
  getAuthorizedPlayableSources,
  groupWatchProviders,
  hasAuthorizedInAppStream,
  isSafeHttpsUrl,
} from '../../../utils/movieProviderAdapters';
import { sanitizeImageUrl } from '../../../utils/artworkFallback';
import { MoviePosterCard } from './MoviePosterCard';

interface MovieDetailSheetProps {
  movie: MovieCatalogItem | null;
  onClose: () => void;
  onSelectMovie: (movie: MovieCatalogItem) => void;
  isWatchlisted: boolean;
  onToggleWatchlist: (movie: MovieCatalogItem) => void;
  isInQueue: boolean;
  onToggleQueue: (movie: MovieCatalogItem) => void;
  isWatched: boolean;
  onToggleWatched: (movie: MovieCatalogItem, completed: boolean) => void;
  watchlistIds: Set<string>;
  watchedIds: Set<string>;
  downloadedMovieIds: Set<string>;
  resumePosSec?: number;
  existingDownloads: MovieDownloadTask[];
  onPlayStream: (
    movie: MovieCatalogItem,
    provider: MovieProviderSource,
    stream: MovieFormatStream,
    resumePosSec?: number
  ) => void;
  onPlayOffline: (task: MovieDownloadTask, movie: MovieCatalogItem) => void;
  onStartDownload: (
    movie: MovieCatalogItem,
    provider: MovieProviderSource,
    stream: MovieFormatStream
  ) => void;
}

const PROVIDER_GROUP_META: Array<{
  key: 'flatrate' | 'free' | 'ads' | 'rent' | 'buy';
  label: string;
}> = [
  { key: 'free', label: 'Free Streaming' },
  { key: 'ads', label: 'Free With Ads' },
  { key: 'flatrate', label: 'Subscription' },
  { key: 'rent', label: 'Rent' },
  { key: 'buy', label: 'Buy' },
];

export const MovieDetailSheet: React.FC<MovieDetailSheetProps> = ({
  movie,
  onClose,
  onSelectMovie,
  isWatchlisted,
  onToggleWatchlist,
  isInQueue,
  onToggleQueue,
  isWatched,
  onToggleWatched,
  watchlistIds,
  watchedIds,
  downloadedMovieIds,
  resumePosSec = 0,
  existingDownloads,
  onPlayStream,
  onPlayOffline,
  onStartDownload,
}) => {
  const [hydrated, setHydrated] = useState<MovieCatalogItem | null>(movie);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [trailerOpen, setTrailerOpen] = useState(false);

  // Refresh sanitized local details snapshot
  useEffect(() => {
    setHydrated(movie);
    setTrailerOpen(false);
    setDetailsError(null);
    if (!movie) return;
    let active = true;
    setLoadingDetails(true);
    void hydrateMovieDetails(movie)
      .then((full) => {
        if (active) setHydrated(full);
      })
      .catch((err) => {
        if (active) {
          setDetailsError(err instanceof Error ? err.message : 'Could not refresh details.');
        }
      })
      .finally(() => {
        if (active) setLoadingDetails(false);
      });
    return () => {
      active = false;
    };
  }, [movie?.id]);

  // Escape to close
  useEffect(() => {
    if (!movie) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (trailerOpen) setTrailerOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [movie, trailerOpen, onClose]);

  const current = hydrated || movie;

  const playableSources = useMemo(
    () => (current ? getAuthorizedPlayableSources(current) : []),
    [current]
  );
  const canPlayInApp = current ? hasAuthorizedInAppStream(current) : false;

  const completedDownload = useMemo(() => {
    if (!current) return undefined;
    return existingDownloads.find(
      (t) => t.movieId === current.id && t.status === 'completed'
    );
  }, [current, existingDownloads]);

  const downloadablePair = useMemo(() => {
    for (const p of playableSources) {
      const check = validateDownloadLicense(p.license);
      if (!check.allowed) continue;
      const stream = p.streams.find((s) => s.downloadable);
      if (stream) return { provider: p, stream };
    }
    return null;
  }, [playableSources]);

  const groupedWatchProviders = useMemo(
    () => groupWatchProviders(current?.watchProviders),
    [current?.watchProviders]
  );

  const hasWatchProviders =
    (current?.watchProviders && current.watchProviders.length > 0) || false;

  if (!current) return null;

  const primaryStreamPair =
    playableSources.length > 0 && playableSources[0].streams.length > 0
      ? { provider: playableSources[0], stream: playableSources[0].streams[0] }
      : null;

  const hasVerifiedRating =
    typeof current.rating === 'number' && Number.isFinite(current.rating) && current.rating > 0;

  const runtimeText = current.runtimeLabel || formatRuntime(current.runtimeSeconds);

  const handleShare = async () => {
    const shareText = `${current.title}${current.year ? ` (${current.year})` : ''} on Kafal FM`;
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: current.title, text: shareText, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      setShareToast('Link copied');
    } catch {
      setShareToast('Share link ready');
    }
    window.setTimeout(() => setShareToast(null), 2400);
  };

  const safeTrailerKey =
    current.trailerYouTubeKey && /^[A-Za-z0-9_-]{6,20}$/.test(current.trailerYouTubeKey)
      ? current.trailerYouTubeKey
      : undefined;

  const castList = current.castDetails || [];

  const renderProviderBadge = (p: AuthorizedWatchProvider) => {
    const href = isSafeHttpsUrl(p.officialWatchUrl) ? p.officialWatchUrl : undefined;
    const inner = (
      <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition min-w-0">
        {p.logoUrl ? (
          <img
            src={p.logoUrl}
            alt={p.providerName}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-xl object-cover shrink-0 bg-zinc-900"
          />
        ) : (
          <div className="w-10 h-10 rounded-xl bg-purple-600/25 text-purple-200 flex items-center justify-center shrink-0 text-xs font-bold">
            {p.providerName.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white truncate">{p.providerName}</div>
          <div className="text-[10.5px] text-white/55 truncate">
            {p.availabilityLabel} · Region {p.region}
            {p.authRequired ? ' · Provider account' : ''}
          </div>
        </div>
        {href && <ExternalLink className="w-4 h-4 text-purple-300 shrink-0" />}
      </div>
    );

    if (href) {
      return (
        <a
          key={`${p.availabilityType}_${p.providerId}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="block"
        >
          {inner}
        </a>
      );
    }
    return <div key={`${p.availabilityType}_${p.providerId}`}>{inner}</div>;
  };

  const renderRelatedShelf = (
    title: string,
    items?: MovieCatalogItem[]
  ) => {
    if (!items || items.length === 0) return null;
    return (
      <section className="space-y-3">
        <h3 className="text-sm sm:text-base font-bold text-white px-4 sm:px-6">{title}</h3>
        <div className="flex gap-3 overflow-x-auto px-4 sm:px-6 pb-2 snap-x snap-mandatory no-scrollbar">
          {items.slice(0, 14).map((item) => (
            <div key={item.id} className="w-[126px] sm:w-[144px] shrink-0 snap-start">
              <MoviePosterCard
                movie={item}
                compact
                isWatchlisted={watchlistIds.has(item.id)}
                isWatched={watchedIds.has(item.id)}
                isDownloaded={downloadedMovieIds.has(item.id)}
                onSelect={(m) => onSelectMovie(m)}
              />
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[1050] bg-[#07050c] text-white overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={current.title}
    >
      {/* Floating Top Bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-gradient-to-b from-[#07050c]/95 via-[#07050c]/75 to-transparent pointer-events-none">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to Movies"
          className="pointer-events-auto min-w-[44px] min-h-[44px] rounded-full bg-black/60 backdrop-blur-md border border-white/15 hover:bg-black/80 flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="pointer-events-auto flex items-center gap-2">
          {shareToast && (
            <span className="px-3 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200">
              {shareToast}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleShare()}
            aria-label="Share title"
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/60 backdrop-blur-md border border-white/15 hover:bg-black/80 flex items-center justify-center cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Hero Backdrop */}
      <div className="relative -mt-[72px] w-full aspect-[16/10] sm:aspect-[21/9] max-h-[430px] overflow-hidden bg-[#120d1f]">
        {sanitizeImageUrl(current.backdropUrl) || sanitizeImageUrl(current.posterUrl) ? (
          <img
            src={sanitizeImageUrl(current.backdropUrl) || sanitizeImageUrl(current.posterUrl) || ''}
            alt={current.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-purple-900/50 via-[#150f24] to-pink-900/30" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07050c] via-[#07050c]/45 to-black/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07050c]/80 via-transparent to-transparent" />

        {/* Center Play ONLY when authorized playable stream or completed offline download exists */}
        {(canPlayInApp || completedDownload) && (
          <button
            type="button"
            onClick={() => {
              if (completedDownload) {
                onPlayOffline(completedDownload, current);
              } else if (primaryStreamPair) {
                onPlayStream(
                  current,
                  primaryStreamPair.provider,
                  primaryStreamPair.stream,
                  resumePosSec
                );
              }
            }}
            aria-label={`Play ${current.title}`}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 shadow-[0_0_40px_rgba(236,72,153,0.5)] flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <Play className="w-7 h-7 fill-white text-white ml-0.5" />
          </button>
        )}
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto -mt-14 sm:-mt-20 relative z-10 pb-[max(4rem,env(safe-area-inset-bottom))] space-y-7">
        {/* Poster + Header Meta */}
        <div className="px-4 sm:px-6 flex flex-col sm:flex-row gap-4 sm:gap-6 items-start">
          <div className="w-28 sm:w-40 aspect-[2/3] rounded-2xl overflow-hidden bg-[#141021] border border-white/15 shadow-2xl shrink-0">
            {sanitizeImageUrl(current.posterUrl) ? (
              <img
                src={sanitizeImageUrl(current.posterUrl)!}
                alt={current.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-purple-900/50 to-pink-900/40">
                {current.mediaType === 'tv' ? (
                  <Tv className="w-8 h-8 text-purple-300" />
                ) : (
                  <Film className="w-8 h-8 text-purple-300" />
                )}
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0 space-y-2.5 sm:pt-8">
            <div className="flex items-center gap-2 flex-wrap text-[11px] font-bold uppercase tracking-wider text-pink-300">
              <span>{current.mediaType === 'tv' ? 'Series' : 'Movie'}</span>
              {current.seasonCount ? (
                <span className="text-white/60">
                  · {current.seasonCount} {current.seasonCount === 1 ? 'Season' : 'Seasons'}
                </span>
              ) : null}
              {loadingDetails && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-300" />
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
              {current.title}
            </h1>

            {/* Verified metadata row */}
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-white/75 tabular-nums">
              {hasVerifiedRating && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                  {current.rating!.toFixed(1)}
                  {current.ratingSource && (
                    <span className="text-[10px] font-medium text-white/50">{current.ratingSource}</span>
                  )}
                </span>
              )}
              {current.year && <span>{current.year}</span>}
              {runtimeText && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-white/50" />
                  {runtimeText}
                </span>
              )}
              {current.language && current.language !== 'Unknown' && (
                <span>{current.language}</span>
              )}
              {current.country && <span>{current.country}</span>}
            </div>

            {current.genres.length > 0 && (
              <p className="text-xs text-white/60 font-medium">
                {current.genres.join(' · ')}
              </p>
            )}

            {/* Primary Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {completedDownload ? (
                <button
                  type="button"
                  onClick={() => onPlayOffline(completedDownload, current)}
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>Play Offline</span>
                </button>
              ) : canPlayInApp && primaryStreamPair ? (
                <button
                  type="button"
                  onClick={() =>
                    onPlayStream(
                      current,
                      primaryStreamPair.provider,
                      primaryStreamPair.stream,
                      resumePosSec
                    )
                  }
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-lg"
                >
                  <Play className="w-4 h-4 fill-white" />
                  <span>{resumePosSec > 10 ? 'Resume Watching' : 'Watch Now'}</span>
                </button>
              ) : null}

              {safeTrailerKey && (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-purple-600/25 to-pink-500/25 hover:from-purple-600/35 hover:to-pink-500/35 border border-pink-400/40 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-pink-300 text-pink-300" />
                  <span>Watch Trailer</span>
                </button>
              )}

              {downloadablePair && !completedDownload && (
                <button
                  type="button"
                  onClick={() =>
                    onStartDownload(
                      current,
                      downloadablePair.provider,
                      downloadablePair.stream
                    )
                  }
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-300" />
                  <span>
                    Download
                    {downloadablePair.stream.sizeBytes
                      ? ` (${formatBytes(downloadablePair.stream.sizeBytes)})`
                      : ''}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleWatchlist(current)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                  isWatchlisted
                    ? 'bg-pink-500/20 border-pink-400/60 text-pink-200'
                    : 'bg-white/8 hover:bg-white/14 border-white/12 text-white'
                }`}
              >
                {isWatchlisted ? (
                  <BookmarkCheck className="w-4 h-4" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
                <span>{isWatchlisted ? 'Watchlisted' : 'Watchlist'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleWatched(current, !isWatched)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                  isWatched
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/8 hover:bg-white/14 border-white/12 text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isWatched ? 'Watched' : 'Mark Watched'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleQueue(current)}
                className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                  isInQueue
                    ? 'bg-purple-500/25 border-purple-400/60 text-purple-200'
                    : 'bg-white/8 hover:bg-white/14 border-white/12 text-white'
                }`}
              >
                <ListPlus className="w-4 h-4" />
                <span>{isInQueue ? 'In Queue' : 'Add to Queue'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Overview & Director */}
        <section className="px-4 sm:px-6 space-y-2.5">
          <h2 className="text-sm font-bold text-white/90">Synopsis</h2>
          <p className="text-sm text-white/75 leading-relaxed max-w-3xl">
            {current.description || 'No overview available for this title.'}
          </p>
          {current.director && (
            <p className="text-xs text-white/60">
              <span className="text-white/40 uppercase tracking-wider font-bold mr-1.5">
                Director
              </span>
              <span className="text-white/85 font-semibold">{current.director}</span>
            </p>
          )}
          {detailsError && (
            <p className="text-xs text-amber-300">{detailsError}</p>
          )}
        </section>

        {/* Available Sources (Strict separation between authorized streams & external providers) */}
        <section className="px-4 sm:px-6 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-purple-400" />
              Available Sources
            </h2>
            <span className="text-[11px] text-white/50">
              Verified providers only
            </span>
          </div>

          {hasWatchProviders ? (
            <div className="space-y-4">
              {PROVIDER_GROUP_META.map((group) => {
                const list = groupedWatchProviders[group.key];
                if (!list || list.length === 0) return null;
                return (
                  <div key={group.key} className="space-y-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                      {group.label}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {list.map(renderProviderBadge)}
                    </div>
                  </div>
                );
              })}
              <p className="text-[11px] text-white/45 leading-relaxed">
                External subscription and rental streams open inside their official provider app or site. Offline downloads are handled inside those official apps due to DRM licensing.
              </p>
            </div>
          ) : canPlayInApp ? (
            <div className="space-y-2">
              {playableSources.map((src) => (
                <div
                  key={src.providerId}
                  className="rounded-2xl bg-white/5 border border-white/10 p-3.5 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-white">{src.providerName}</div>
                    <div className="text-[11px] text-white/55">
                      {src.license.label} · {src.bestQuality}
                    </div>
                  </div>
                  {src.streams[0] && (
                    <button
                      type="button"
                      onClick={() => onPlayStream(current, src, src.streams[0], resumePosSec)}
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold cursor-pointer"
                    >
                      Play Stream
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl bg-white/4 border border-white/10 p-4 text-xs text-white/65 leading-relaxed">
              No authorized in-app streaming source or regional watch provider is currently listed for this title. You can still watch the official trailer above (when available), add it to your Watchlist, or mark it Watched.
            </div>
          )}
        </section>

        {/* Cast */}
        {castList.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm sm:text-base font-bold text-white px-4 sm:px-6">Cast</h2>
            <div className="flex gap-3 overflow-x-auto px-4 sm:px-6 pb-2 snap-x no-scrollbar">
              {castList.map((member) => (
                <div
                  key={member.id}
                  className="w-[92px] sm:w-[104px] shrink-0 snap-start space-y-1.5 text-center"
                >
                  <div className="w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] mx-auto rounded-full overflow-hidden bg-white/8 border border-white/10">
                    {member.profileUrl ? (
                      <img
                        src={member.profileUrl}
                        alt={member.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sm font-bold text-purple-200 bg-gradient-to-br from-purple-900/50 to-pink-900/40">
                        {member.name
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-white/90 line-clamp-1">
                    {member.name}
                  </div>
                  {member.character && (
                    <div className="text-[10px] text-white/50 line-clamp-1">
                      {member.character}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Similar Movies / More From This Actor / Recommended For You */}
        {renderRelatedShelf('Similar Titles', current.similarMovies)}
        {renderRelatedShelf(
          current.leadActorName ? `More From ${current.leadActorName}` : 'More From This Actor',
          current.moreFromActor
        )}
        {renderRelatedShelf('Recommended For You', current.recommendations)}
      </div>

      {/* Official YouTube Trailer Modal */}
      {trailerOpen && safeTrailerKey && (
        <div
          className="fixed inset-0 z-[1100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            className="w-full max-w-4xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-bold text-white truncate">
                {current.title} — Official Trailer
              </div>
              <button
                type="button"
                onClick={() => setTrailerOpen(false)}
                aria-label="Close trailer"
                className="min-w-[44px] min-h-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-2xl">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${safeTrailerKey}?autoplay=1&rel=0`}
                title={`${current.title} trailer`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
