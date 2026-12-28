import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Check,
  Download,
  ListPlus,
  ListStart,
  MoreHorizontal,
  Radio,
  Youtube,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { getDynamicDisplayYear, isVerified2026Track } from '../utils/freshnessEngine';
import { canSaveTrackOffline } from '../utils/trackLicensing';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { createTrackRowVariants } from '../utils/shelfMotion';

interface EditorialTrackRowProps {
  track: Track;
  index?: number;
  animateEntry?: boolean;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  isCached: boolean;
  onPlay: () => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onToggleCache?: (e: React.MouseEvent) => void;
  onPlayNext?: (e: React.MouseEvent) => void;
  onAddToQueue?: (e: React.MouseEvent) => void;
  onStartArtistRadio?: (e: React.MouseEvent) => void;
  hasPlaybackIssue?: boolean;
  onTryYouTube?: (e: React.MouseEvent) => void;
  onPickVersion?: (e: React.MouseEvent) => void;
}

function formatTrackDuration(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return '3:30';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const EditorialTrackRow: React.FC<EditorialTrackRowProps> = ({
  track,
  index = 0,
  animateEntry = true,
  isCurrent,
  isPlaying,
  isFavorite,
  isCached,
  onPlay,
  onToggleFavorite,
  onToggleCache,
  onPlayNext,
  onAddToQueue,
  onStartArtistRadio,
  hasPlaybackIssue = false,
  onTryYouTube,
  onPickVersion,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const rowVariants = useMemo(
    () => createTrackRowVariants(prefersReducedMotion),
    [prefersReducedMotion]
  );

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const parsed = parseTrackEntities(track);
  const yearLabel = getDynamicDisplayYear(track);
  const isNewRelease = isVerified2026Track(track);
  const durationLabel = formatTrackDuration(track.durationSeconds);
  const rawAlbum = (track.albumTitle || '').trim();
  const cleanAlbum =
    rawAlbum &&
    rawAlbum.toLowerCase() !== parsed.cleanTitle.trim().toLowerCase() &&
    rawAlbum.toLowerCase() !== track.title.trim().toLowerCase() &&
    !/^(n\/a|na|none|null|undefined|unknown|-+)$/i.test(rawAlbum) &&
    !/live youtube session|open archive|fresh pahadi drops/i.test(rawAlbum)
      ? rawAlbum
      : '';

  return (
    <motion.div
      custom={index}
      variants={rowVariants}
      initial={animateEntry ? 'hidden' : false}
      animate="visible"
      whileTap={prefersReducedMotion ? undefined : { scale: 0.992 }}
      onClick={onPlay}
      className={`relative py-2.5 px-2.5 flex items-center justify-between gap-3 cursor-pointer group transition-all rounded-2xl mb-1.5 ${
        menuOpen ? 'z-20' : ''
      } ${
        isCurrent
          ? 'kafal-glass-track-row-active'
          : 'kafal-glass-track-row'
      }`}
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <TrackArtwork
          trackId={track.id}
          videoId={track.youtubeId}
          thumbnailUrl={track.thumbnailUrl}
          region={track.region}
          alt={parsed.cleanTitle}
          artist={parsed.primaryArtist}
          isActive={isCurrent}
          isPlaying={isCurrent && isPlaying}
          showEqualizer={true}
          className="w-[52px] h-[52px] rounded-xl shrink-0 shadow-sm"
          imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.06] transition-transform duration-300"
        />

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <h4
              className={`font-display font-bold text-sm truncate leading-snug transition-colors ${
                isCurrent
                  ? 'kafal-accent-text'
                  : 'kafal-text-primary group-hover:kafal-accent-text'
              }`}
            >
              {parsed.cleanTitle}
            </h4>
            {isNewRelease && (
              <span className="px-1.5 py-0.2 rounded-md kafal-btn-primary text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                NEW
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs kafal-text-secondary leading-snug min-w-0">
            <span className="truncate min-w-0">
              {parsed.displayArtistLine}
              {cleanAlbum ? (
                <>
                  <span className="mx-1.5 opacity-55">•</span>
                  <span>{cleanAlbum}</span>
                </>
              ) : null}
              {yearLabel ? (
                <>
                  <span className="mx-1.5 opacity-55">•</span>
                  <span className="font-mono tabular-nums">{yearLabel}</span>
                </>
              ) : null}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Optional Try YouTube fallback + Duration + Heart + ••• Overflow Menu */}
      <div className="flex items-center gap-1 shrink-0" ref={menuRef}>
        {hasPlaybackIssue && onTryYouTube && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTryYouTube(e);
            }}
            className="min-h-[28px] px-2.5 py-1 rounded-full bg-[#FF3B5C]/15 border border-[#FF3B5C]/35 hover:bg-[#FF3B5C]/25 text-[#FF3B5C] text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0 mr-1"
            title="Play this song using YouTube Music fallback"
          >
            <Youtube className="w-3 h-3 shrink-0" />
            <span>Try YouTube</span>
          </button>
        )}
        <span className="text-[11px] font-mono tabular-nums kafal-text-muted shrink-0 pr-0.5">
          {durationLabel}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(e);
          }}
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
            isFavorite
              ? 'text-rose-500'
              : 'kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)]'
          }`}
          title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
          aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
        >
          <PulsingHeartIcon isLiked={isFavorite} className="w-4 h-4" />
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              menuOpen
                ? 'bg-[var(--bg-elevated)] kafal-text-primary'
                : 'kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)]'
            }`}
            title="More options"
            aria-label="Track options"
            aria-expanded={menuOpen}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-10 z-30 w-48 rounded-2xl kafal-glass-sheet p-1.5 space-y-0.5 animate-fade-in-up"
            >
              {onPlayNext && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayNext(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <ListStart className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                  <span>Play Next</span>
                </button>
              )}

              {onAddToQueue && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAddToQueue(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <ListPlus className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                  <span>Add to Queue</span>
                </button>
              )}

              {onTryYouTube && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTryYouTube(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#FF3B5C] hover:bg-[#FF3B5C]/12 flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Youtube className="w-3.5 h-3.5 shrink-0" />
                  <span>Try YouTube Fallback</span>
                </button>
              )}

              {onPickVersion && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPickVersion(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <ListStart className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                  <span>Wrong Song? Pick Version</span>
                </button>
              )}

              {onStartArtistRadio && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartArtistRadio(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  <Radio className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                  <span>Start Artist Radio</span>
                </button>
              )}

              {onToggleCache && canSaveTrackOffline(track) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleCache(e);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer transition-colors"
                >
                  {isCached ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Saved Offline</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                      <span>Download Offline</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
