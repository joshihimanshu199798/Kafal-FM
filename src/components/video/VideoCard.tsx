import React, { useEffect, useRef, useState } from 'react';
import { Film, Heart, Trash2 } from 'lucide-react';
import {
  LocalMediaItem,
  formatDurationClock,
  formatFileSize,
  formatResolutionLabel,
  getCachedMemoryThumbnail,
  isRecentVideoItem,
  releaseSessionObjectUrl,
} from '../../utils/localMediaLibrary';

export interface VideoCardProps {
  video: LocalMediaItem;
  thumbnailUrl?: string;
  variant: 'grid' | 'list' | 'continue';
  isActivePlaying?: boolean;
  onPlay: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onDelete?: (id: string) => void;
  onRequestThumbnail: (video: LocalMediaItem) => void;
}

export const VideoCard: React.FC<VideoCardProps> = React.memo(
  ({
    video,
    thumbnailUrl,
    variant,
    isActivePlaying = false,
    onPlay,
    onToggleFavorite,
    onDelete,
    onRequestThumbnail,
  }) => {
    const cardRef = useRef<HTMLDivElement | null>(null);
    const [imgLoaded, setImgLoaded] = useState(false);

    const resolvedThumb = thumbnailUrl || getCachedMemoryThumbnail(video.id) || undefined;
    const isRecent = isRecentVideoItem(video);
    const res = formatResolutionLabel(video.width, video.height);
    const pct =
      video.durationSec > 0
        ? Math.min(100, Math.max(0, (video.playbackPosSec / video.durationSec) * 100))
        : 0;

    // Lazy thumbnail trigger within 600px rootMargin + object URL cleanup off-screen
    useEffect(() => {
      const node = cardRef.current;
      if (!node) return;

      if (typeof IntersectionObserver === 'undefined') {
        if (!resolvedThumb) onRequestThumbnail(video);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (entry.isIntersecting) {
            if (!resolvedThumb) {
              onRequestThumbnail(video);
            }
          } else if (!isActivePlaying) {
            // Release off-screen session blob URLs to save memory; playback recreates from sessionFiles
            releaseSessionObjectUrl(video.id);
          }
        },
        { rootMargin: '600px 0px' }
      );

      observer.observe(node);
      return () => observer.disconnect();
    }, [video, resolvedThumb, isActivePlaying, onRequestThumbnail]);

    useEffect(() => {
      if (!resolvedThumb) {
        setImgLoaded(false);
      }
    }, [resolvedThumb]);

    const thumbStage = (className: string, iconSizeClass: string) => (
      <div
        className={`relative aspect-video overflow-hidden bg-gradient-to-br from-purple-950/75 via-zinc-900 to-pink-950/55 flex items-center justify-center ${className}`}
      >
        {/* Skeleton shimmer shown while thumbnail is pending / fading in */}
        {(!resolvedThumb || !imgLoaded) && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-purple-900/20 via-white/[0.08] to-pink-900/20 animate-pulse flex items-center justify-center"
          >
            <Film className={`${iconSizeClass} text-white/30`} />
          </div>
        )}

        {resolvedThumb && (
          <img
            src={resolvedThumb}
            alt={video.title}
            loading="lazy"
            decoding="async"
            onLoad={() => setImgLoaded(true)}
            className={`relative z-[1] w-full h-full object-cover transition-opacity duration-300 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        )}

        {/* Top Badges: Resolution + NEW */}
        <div className="absolute top-1.5 left-1.5 z-[2] flex items-center gap-1">
          {res && (
            <span className="px-1.5 py-0.5 rounded bg-purple-600/85 text-[8.5px] font-bold text-white shadow-sm">
              {res}
            </span>
          )}
          {isRecent && (
            <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-pink-500 to-purple-600 text-[8.5px] font-extrabold uppercase tracking-wider text-white shadow-sm">
              NEW
            </span>
          )}
        </div>

        {/* Duration Badge */}
        <span className="absolute bottom-1.5 right-1.5 z-[2] px-1.5 py-0.5 rounded bg-black/80 text-[9.5px] font-mono text-white tabular-nums">
          {formatDurationClock(video.durationSec)}
        </span>

        {/* Progress Bar */}
        {(pct > 1 || variant === 'continue') && (
          <div className="absolute bottom-0 left-0 right-0 z-[2] h-1 bg-white/20">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
              style={{ width: `${Math.max(pct, variant === 'continue' ? 4 : 0)}%` }}
            />
          </div>
        )}
      </div>
    );

    if (variant === 'continue') {
      return (
        <div ref={cardRef} className="w-[196px] shrink-0">
          <button
            type="button"
            onClick={() => onPlay(video.id)}
            className="w-full min-h-[44px] rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-left transition cursor-pointer"
          >
            {thumbStage('w-full', 'w-7 h-7')}
            <div className="p-2.5">
              <div className="text-xs font-bold truncate">{video.title}</div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                Resume {formatDurationClock(video.playbackPosSec)} · {video.codecLabel}
              </div>
            </div>
          </button>
        </div>
      );
    }

    if (variant === 'list') {
      return (
        <div
          ref={cardRef}
          className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-2 flex items-center gap-3 transition"
        >
          <button
            type="button"
            onClick={() => onPlay(video.id)}
            className="w-28 min-h-[44px] shrink-0 rounded-xl overflow-hidden cursor-pointer"
            aria-label={`Play ${video.title}`}
          >
            {thumbStage('w-full rounded-xl', 'w-6 h-6')}
          </button>

          <button
            type="button"
            onClick={() => onPlay(video.id)}
            className="min-w-0 min-h-[44px] flex-1 text-left cursor-pointer flex flex-col justify-center"
          >
            <div className="text-sm font-bold truncate">{video.title}</div>
            <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
              {video.folder} · {video.codecLabel}
              {res ? ` · ${res}` : ''} · {formatFileSize(video.size)}
              {!video.hasSessionFile && !video.nativeUri ? ' · Re-link needed' : ''}
            </div>
          </button>

          <div className="flex items-center shrink-0">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(video.id)}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
                aria-label="Favorite video"
              >
                <Heart
                  className={`w-4 h-4 ${
                    video.favorite
                      ? 'fill-pink-500 text-pink-500'
                      : 'text-[var(--text-muted)]'
                  }`}
                />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(video.id)}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-pink-400 cursor-pointer"
                aria-label="Delete video"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div
        ref={cardRef}
        className="rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 transition flex flex-col"
      >
        <button
          type="button"
          onClick={() => onPlay(video.id)}
          className="w-full min-h-[44px] cursor-pointer"
          aria-label={`Play ${video.title}`}
        >
          {thumbStage('w-full', 'w-8 h-8')}
        </button>

        <div className="px-2.5 py-2 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onPlay(video.id)}
            className="min-w-0 min-h-[44px] flex-1 text-left cursor-pointer flex flex-col justify-center"
          >
            <div className="text-xs font-bold truncate leading-snug">{video.title}</div>
            <div className="text-[10px] text-[var(--text-muted)] truncate mt-0.5">
              {video.codecLabel} · {formatFileSize(video.size)}
              {!video.hasSessionFile && !video.nativeUri ? ' · Re-link' : ''}
            </div>
          </button>

          <div className="flex items-center shrink-0 -mr-1.5">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(video.id)}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
                aria-label="Favorite video"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    video.favorite
                      ? 'fill-pink-500 text-pink-500'
                      : 'text-[var(--text-muted)]'
                  }`}
                />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(video.id)}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-pink-400 cursor-pointer"
                aria-label="Delete video"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
);

VideoCard.displayName = 'VideoCard';
