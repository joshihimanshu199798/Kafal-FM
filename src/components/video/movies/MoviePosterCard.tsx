import React, { useState } from 'react';
import { Bookmark, CheckCircle2, Download, Film, Star, Tv } from 'lucide-react';
import type { MovieCatalogItem } from '../../../types/movie';
import { sanitizeImageUrl } from '../../../utils/artworkFallback';

interface MoviePosterCardProps {
  movie: MovieCatalogItem;
  onSelect: (movie: MovieCatalogItem) => void;
  isWatchlisted?: boolean;
  isWatched?: boolean;
  isDownloaded?: boolean;
  compact?: boolean;
  className?: string;
}

export const MoviePosterCard: React.FC<MoviePosterCardProps> = ({
  movie,
  onSelect,
  isWatchlisted = false,
  isWatched = false,
  isDownloaded = false,
  compact = false,
  className = '',
}) => {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const safePosterUrl = sanitizeImageUrl(movie.posterUrl);
  const hasPoster = Boolean(safePosterUrl) && !imgError;
  const hasVerifiedRating =
    typeof movie.rating === 'number' && Number.isFinite(movie.rating) && movie.rating > 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(movie)}
      className={`group text-left flex flex-col gap-1.5 min-w-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 rounded-2xl transition-transform duration-150 active:scale-[0.97] ${className}`}
      aria-label={`${movie.title}${movie.year ? ` (${movie.year})` : ''}`}
    >
      {/* 2:3 Vertical Poster */}
      <div className="relative w-full aspect-[2/3] rounded-2xl overflow-hidden bg-[#141021] border border-white/8 group-hover:border-pink-400/50 transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        {/* Shimmer while image loads */}
        {hasPoster && !imgLoaded && (
          <div className="absolute inset-0 bg-gradient-to-br from-purple-950/50 via-[#1a1428] to-black animate-pulse" />
        )}

        {hasPoster ? (
          <img
            src={safePosterUrl!}
            alt={movie.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-[1.04] ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-purple-950/70 via-[#161124] to-pink-950/40 flex flex-col items-center justify-center p-3 text-center gap-2">
            {movie.mediaType === 'tv' ? (
              <Tv className="w-7 h-7 text-purple-300/70" />
            ) : (
              <Film className="w-7 h-7 text-purple-300/70" />
            )}
            <span className="text-[11px] font-semibold text-white/75 line-clamp-3 leading-snug">
              {movie.title}
            </span>
          </div>
        )}

        {/* Bottom subtle readability gradient */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

        {/* Top-left: verified rating only */}
        {hasVerifiedRating && (
          <div className="absolute top-2 left-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[10px] font-bold text-amber-300 tabular-nums">
            <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" />
            <span>{movie.rating!.toFixed(1)}</span>
          </div>
        )}

        {/* Top-right: compact status icons */}
        {(isDownloaded || isWatchlisted || isWatched) && (
          <div className="absolute top-2 right-2 flex items-center gap-1">
            {isDownloaded && (
              <span
                className="w-5 h-5 rounded-md bg-emerald-500/85 text-black flex items-center justify-center shadow"
                title="Downloaded offline"
              >
                <Download className="w-3 h-3 stroke-[2.5]" />
              </span>
            )}
            {isWatched && (
              <span
                className="w-5 h-5 rounded-md bg-purple-600/85 text-white flex items-center justify-center shadow"
                title="Watched"
              >
                <CheckCircle2 className="w-3 h-3 stroke-[2.5]" />
              </span>
            )}
            {isWatchlisted && !isWatched && (
              <span
                className="w-5 h-5 rounded-md bg-pink-500/90 text-white flex items-center justify-center shadow"
                title="In Watchlist"
              >
                <Bookmark className="w-3 h-3 fill-white" />
              </span>
            )}
          </div>
        )}

        {/* Bottom-left: verified stream quality or TV label */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1 text-[10px] font-bold text-white/90">
          {movie.mediaType === 'tv' ? (
            <span className="px-1.5 py-0.5 rounded bg-purple-600/80 uppercase tracking-wider text-[9px]">
              Series
            </span>
          ) : (
            <span />
          )}
          {movie.qualityBadge && (
            <span className="px-1.5 py-0.5 rounded bg-black/70 border border-white/15 uppercase tracking-wider text-[9px] text-white/90">
              {movie.qualityBadge}
            </span>
          )}
        </div>
      </div>

      {/* Text metadata (clean, zero pill clutter) */}
      <div className="px-0.5 space-y-0.5 min-w-0">
        <h3
          className={`font-semibold text-[var(--text-primary)] leading-snug line-clamp-1 group-hover:text-pink-300 transition-colors ${
            compact ? 'text-[12px]' : 'text-[13px]'
          }`}
        >
          {movie.title}
        </h3>
        <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 tabular-nums">
          {[
            movie.year ? String(movie.year) : '',
            movie.language && movie.language !== 'Unknown' ? movie.language : '',
          ]
            .filter(Boolean)
            .join(' · ') || (movie.mediaType === 'tv' ? 'TV Series' : 'Movie')}
        </p>
      </div>
    </button>
  );
};
