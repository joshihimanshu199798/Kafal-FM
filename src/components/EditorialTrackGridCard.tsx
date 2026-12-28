import React from 'react';
import {
  Check,
  Download,
  ListPlus,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { getTrackLanguageLabel } from '../data/multiLanguageCatalog';
import { getDynamicDisplayYear, isVerified2026Track } from '../utils/freshnessEngine';
import { canSaveTrackOffline } from '../utils/trackLicensing';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { SourceBadge } from './SourceBadge';
import { isCopyrightFreeTrack } from '../services/audioSourceEngine';

interface EditorialTrackGridCardProps {
  track: Track;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  isCached: boolean;
  compact?: boolean;
  onPlay: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onToggleCache?: (e: React.MouseEvent) => void;
  onAddToQueue?: (e: React.MouseEvent) => void;
}

function formatTrackDuration(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '3:30';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const EditorialTrackGridCard: React.FC<EditorialTrackGridCardProps> = ({
  track,
  isCurrent,
  isPlaying,
  isFavorite,
  isCached,
  compact = false,
  onPlay,
  onToggleFavorite,
  onToggleCache,
  onAddToQueue,
}) => {
  const parsed = parseTrackEntities(track);
  const yearLabel = getDynamicDisplayYear(track);
  const durationLabel = formatTrackDuration(track.durationSeconds);
  const languageLabel = getTrackLanguageLabel(track);
  const isNewRelease = isVerified2026Track(track);
  const hasDistinctDevanagari =
    Boolean(track.devanagariTitle) &&
    track.devanagariTitle.trim().toLowerCase() !==
      parsed.cleanTitle.trim().toLowerCase() &&
    track.devanagariTitle.trim().toLowerCase() !==
      track.title.trim().toLowerCase();

  if (compact) {
    return (
      <div
        onClick={onPlay}
        className={`group kafal-card rounded-xl p-2.5 flex items-center gap-2.5 cursor-pointer transition-all kafal-press ${
          isCurrent
            ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
            : 'hover:border-[var(--accent-primary)]/45'
        }`}
      >
        <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0">
          <TrackArtwork
            trackId={track.id}
            uniqueOwnerId={`grid-compact:${track.id}`}
            videoId={track.youtubeId}
            thumbnailUrl={track.thumbnailUrl}
            region={track.region}
            alt={parsed.cleanTitle}
            artist={parsed.primaryArtist}
            isActive={isCurrent}
            isPlaying={isCurrent && isPlaying}
            showEqualizer={true}
            className="w-full h-full"
            imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
          />
          {isNewRelease && (
            <span className="absolute top-1 left-1 px-1 py-0.2 rounded bg-[var(--accent-primary)] text-white text-[8px] font-extrabold uppercase tracking-wider shadow-xs">
              NEW
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h4
              className={`font-display font-bold text-xs truncate ${
                isCurrent
                  ? 'kafal-accent-text'
                  : 'kafal-text-primary group-hover:kafal-accent-text'
              }`}
            >
              {parsed.cleanTitle}
            </h4>
          </div>
          <p className="text-[11px] kafal-text-secondary truncate">
            {parsed.displayArtistLine}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] kafal-text-muted">
            <span className="px-1.5 py-0.2 rounded kafal-elevated font-semibold">
              {languageLabel}
            </span>
            <span className="font-mono tabular-nums">{yearLabel}</span>
            <span>•</span>
            <span className="font-mono tabular-nums">{durationLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(e);
            }}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isFavorite
                ? 'text-rose-500'
                : 'kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)]'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            aria-label={
              isFavorite ? 'Remove from favorites' : 'Save to favorites'
            }
          >
            <PulsingHeartIcon isLiked={isFavorite} className="w-3.5 h-3.5" />
          </button>
          {onAddToQueue && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddToQueue(e);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              title="Add to Queue"
              aria-label="Add to Queue"
            >
              <ListPlus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={onPlay}
      className={`group kafal-card rounded-2xl p-3 flex flex-col justify-between gap-2.5 cursor-pointer transition-all kafal-press ${
        isCurrent
          ? 'kafal-card-active ring-1 ring-[var(--accent-primary)]'
          : 'hover:-translate-y-0.5 hover:border-[var(--accent-primary)]/45'
      }`}
    >
      <div>
        {/* Square Cover Artwork with New Badge & Quick Actions */}
        <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5">
          <TrackArtwork
            trackId={track.id}
            uniqueOwnerId={`grid-card:${track.id}`}
            videoId={track.youtubeId}
            thumbnailUrl={track.thumbnailUrl}
            region={track.region}
            alt={parsed.cleanTitle}
            artist={parsed.primaryArtist}
            isActive={isCurrent}
            isPlaying={isCurrent && isPlaying}
            showEqualizer={true}
            className="w-full h-full"
            imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
          />

          {/* Top Left Badges: NEW + Release Year */}
          <div className="absolute top-2 left-2 flex items-center gap-1">
            {isNewRelease && (
              <span className="px-2 py-0.5 rounded-md kafal-btn-primary text-[9.5px] font-extrabold uppercase tracking-wider flex items-center gap-1 shadow-sm">
                <Sparkles className="w-2.5 h-2.5" />
                <span>NEW</span>
              </span>
            )}
            <span className="px-2 py-0.5 rounded-md bg-black/55 backdrop-blur-md border border-white/20 text-[10px] font-bold text-white font-mono tabular-nums">
              {yearLabel}
            </span>
          </div>

          {/* Top Right Favorite Heart */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(e);
            }}
            className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-transform active:scale-90 cursor-pointer backdrop-blur-md border ${
              isFavorite
                ? 'bg-rose-500/90 border-white/30 text-white shadow-sm'
                : 'bg-black/45 border-white/20 text-white/90 hover:bg-black/65'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            aria-label={
              isFavorite ? 'Remove from favorites' : 'Save to favorites'
            }
          >
            <PulsingHeartIcon isLiked={isFavorite} className="w-3.5 h-3.5" />
          </button>

          {/* Bottom Play Button Overlay */}
          <div
            className={`absolute bottom-2 right-2 w-9 h-9 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg transition-all ${
              isCurrent
                ? 'opacity-100 scale-100'
                : 'opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:group-hover:scale-100 scale-95'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </div>
        </div>

        {/* Title & Artist Info */}
        <div className="space-y-0.5 min-w-0">
          <h4
            className={`font-display font-bold text-xs sm:text-sm truncate leading-snug ${
              isCurrent
                ? 'kafal-accent-text'
                : 'kafal-text-primary group-hover:kafal-accent-text'
            }`}
          >
            {parsed.cleanTitle}
          </h4>
          {hasDistinctDevanagari && (
            <p className="font-devanagari text-[11px] kafal-text-secondary truncate">
              {track.devanagariTitle}
            </p>
          )}
          <p className="text-xs kafal-text-muted truncate">
            {parsed.displayArtistLine}
          </p>
        </div>
      </div>

      {/* Bottom Metadata & Action Footer */}
      <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 min-w-0">
          <span className="px-2 py-0.5 rounded-full bg-white/45 dark:bg-white/[0.10] border border-white/60 dark:border-white/[0.14] backdrop-blur-md text-[10px] font-bold kafal-text-secondary truncate">
            {languageLabel}
          </span>
          {isCopyrightFreeTrack(track) ? (
            <SourceBadge track={track} compact />
          ) : (
            track.folkForm && (
              <span className="text-[10px] kafal-text-muted truncate hidden sm:inline">
                · {track.folkForm}
              </span>
            )
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10.5px] font-mono tabular-nums kafal-text-muted">
            {durationLabel}
          </span>
          {onToggleCache && canSaveTrackOffline(track) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleCache(e);
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              title={isCached ? 'Saved Offline' : 'Download Offline'}
              aria-label={isCached ? 'Saved Offline' : 'Download Offline'}
            >
              {isCached ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {onAddToQueue && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAddToQueue(e);
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              title="Add to Queue"
              aria-label="Add to Queue"
            >
              <ListPlus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
