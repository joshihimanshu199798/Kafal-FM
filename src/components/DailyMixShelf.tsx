import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ListPlus,
  Pause,
  Play,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import type { Track } from '../data/tracks';
import type {
  DailyMixBundle,
  GeneratedDailyMix,
} from '../services/dailyMixEngine';
import { TrackArtwork } from './TrackArtwork';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';

interface DailyMixShelfProps {
  bundle: DailyMixBundle | null;
  isRefreshing: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  onRefresh: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onSaveMixAsPlaylist: (mix: GeneratedDailyMix) => void;
}

function formatDuration(secs?: number): string {
  const safe =
    typeof secs === 'number' && Number.isFinite(secs) && secs > 0 ? secs : 210;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const DailyMixShelf: React.FC<DailyMixShelfProps> = React.memo(({
  bundle,
  isRefreshing,
  currentTrackId,
  isPlaying,
  onRefresh,
  onPlayTrack,
  onTogglePlayPause,
  onSaveMixAsPlaylist,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [selectedMixId, setSelectedMixId] = useState<string | null>(null);

  const mixes = bundle?.mixes || [];

  const selectedMix = useMemo(
    () => mixes.find((m) => m.id === selectedMixId) || null,
    [mixes, selectedMixId]
  );

  if (mixes.length === 0 && !isRefreshing) return null;

  return (
    <section aria-label="Daily Mixes For You" className="space-y-3">
      {/* Header with subtle Refresh button */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#10B981] shrink-0" aria-hidden="true" />
            <h2 className="font-display font-extrabold text-[17px] sm:text-lg tracking-tight kafal-text-primary leading-tight truncate">
              Daily Mixes For You
            </h2>
          </div>
          <p className="text-[11.5px] kafal-text-muted truncate mt-0.5">
            {bundle?.sourceNote || '50% favorites · 30% new · 20% discovery'}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh Daily Mixes"
          title="Refresh Daily Mixes"
          className="min-h-[34px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-55 transition-colors kafal-press"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#10B981]' : ''}`}
          />
          <span className="hidden sm:inline">
            {isRefreshing ? 'Refreshing' : 'Refresh'}
          </span>
        </button>
      </div>

      {/* Horizontal Scroll-Snap Mix Cards */}
      <div className="flex items-start gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 -mx-4 px-4 sm:-mx-6 sm:px-6 scroll-px-4 sm:scroll-px-6">
        {mixes.map((mix) => {
          const isMixCurrent = Boolean(
            currentTrackId && mix.tracks.some((t) => t.id === currentTrackId)
          );
          const isMixPlaying = isMixCurrent && isPlaying;
          const isSelected = selectedMixId === mix.id;
          const leadTrack = mix.tracks[0];

          return (
            <div
              key={mix.id}
              role="button"
              tabIndex={0}
              onClick={() =>
                setSelectedMixId((cur) => (cur === mix.id ? null : mix.id))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedMixId((cur) => (cur === mix.id ? null : mix.id));
                }
              }}
              className="group snap-start w-[156px] sm:w-[172px] shrink-0 cursor-pointer flex flex-col gap-2 text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <div
                className={`relative w-full aspect-square rounded-2xl overflow-hidden bg-[var(--bg-elevated)] border transition-all duration-200 ${
                  isSelected || isMixCurrent
                    ? 'border-[#10B981]/70 ring-2 ring-[#10B981]/25'
                    : 'border-[var(--border-hairline)] group-hover:border-[#10B981]/40'
                }`}
              >
                <TrackArtwork
                  trackId={leadTrack?.id}
                  uniqueOwnerId={`daily-mix:${mix.id}`}
                  videoId={leadTrack?.youtubeId}
                  thumbnailUrl={mix.coverUrl || leadTrack?.thumbnailUrl}
                  alt={mix.title}
                  artist={leadTrack?.artist}
                  fallbackQueryTitle={leadTrack?.title}
                  artworkKind="mix"
                  loading="lazy"
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                />

                {/* Subtle bottom gradient for crisp title/badge contrast */}
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none"
                />

                <span
                  aria-hidden="true"
                  className="absolute top-2 left-2 w-2.5 h-2.5 rounded-full ring-2 ring-white/50 shadow-sm"
                  style={{ backgroundColor: mix.accentSeed }}
                />

                <span className="absolute bottom-2.5 left-2.5 text-[10px] font-bold text-white/95 tracking-wide kafal-tabular">
                  {mix.tracks.length} songs
                </span>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isMixCurrent) {
                      onTogglePlayPause();
                    } else if (mix.tracks[0]) {
                      onPlayTrack(mix.tracks[0], mix.tracks);
                    }
                  }}
                  aria-label={
                    isMixPlaying ? `Pause ${mix.title}` : `Play ${mix.title}`
                  }
                  className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all cursor-pointer kafal-press ${
                    isMixCurrent
                      ? 'bg-[#10B981] text-white'
                      : 'bg-black/75 hover:bg-[#10B981] text-white ring-1 ring-white/20'
                  }`}
                >
                  {isMixCurrent ? (
                    <AnimatedEqualizerIcon
                      isPlaying={isMixPlaying}
                      size="sm"
                      barClassName="bg-white"
                    />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="space-y-0.5 min-w-0 px-0.5">
                <h3
                  className={`font-display text-[13.5px] font-bold truncate leading-snug transition-colors ${
                    isMixCurrent
                      ? 'text-[#10B981]'
                      : 'kafal-text-primary group-hover:text-[#10B981]'
                  }`}
                >
                  {mix.title}
                </h3>
                <p className="text-[11.5px] kafal-text-secondary line-clamp-2 leading-snug">
                  {mix.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expandable Inline Mix Tracklist Preview */}
      <AnimatePresence initial={false}>
        {selectedMix && (
          <motion.div
            key={`daily-mix-panel-${selectedMix.id}`}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 8, scale: 0.99 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -4, scale: 0.99 }
            }
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="kafal-card rounded-3xl p-4 space-y-3 border border-[var(--border-hairline)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold tracking-wide text-[#10B981]">
                  {selectedMix.recipeLabel}
                </p>
                <h3 className="font-display text-sm sm:text-base font-extrabold kafal-text-primary truncate">
                  {selectedMix.title} · {selectedMix.tracks.length} tracks
                </h3>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedMix.tracks[0]) {
                      onPlayTrack(selectedMix.tracks[0], selectedMix.tracks);
                    }
                  }}
                  className="min-h-[34px] px-3.5 py-1 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Play All</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const shuffled = [...selectedMix.tracks].sort(
                      () => Math.random() - 0.5
                    );
                    if (shuffled[0]) onPlayTrack(shuffled[0], shuffled);
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
                >
                  <Shuffle className="w-3 h-3" />
                  <span>Shuffle</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSaveMixAsPlaylist(selectedMix)}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] border border-[var(--border-hairline)] text-xs font-bold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1 cursor-pointer kafal-press"
                >
                  <ListPlus className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMixId(null)}
                  aria-label="Close Daily Mix preview"
                  className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] kafal-text-muted hover:kafal-text-primary flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--border-hairline)] max-h-[380px] overflow-y-auto pr-0.5">
              {selectedMix.tracks.map((track, idx) => {
                const isCurrent = currentTrackId === track.id;
                return (
                  <button
                    key={`${selectedMix.id}-${track.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (isCurrent) onTogglePlayPause();
                      else onPlayTrack(track, selectedMix.tracks);
                    }}
                    className={`w-full min-h-[56px] px-2 py-1.5 rounded-2xl flex items-center gap-3 text-left transition-colors cursor-pointer [content-visibility:auto] [contain-intrinsic-size:0_60px] ${
                      isCurrent
                        ? 'bg-[#10B981]/14'
                        : 'hover:bg-[var(--bg-elevated)]/75'
                    }`}
                  >
                    <div className="w-6 shrink-0 flex items-center justify-center">
                      {isCurrent ? (
                        <AnimatedEqualizerIcon
                          isPlaying={isPlaying}
                          size="sm"
                          barClassName="bg-[#10B981]"
                        />
                      ) : (
                        <span className="text-xs font-semibold kafal-text-muted kafal-tabular">
                          {idx + 1}
                        </span>
                      )}
                    </div>
                    <div className="w-10 h-10 aspect-square rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                      <TrackArtwork
                        trackId={track.id}
                        videoId={track.youtubeId}
                        thumbnailUrl={track.thumbnailUrl}
                        alt={track.title}
                        artist={track.artist}
                        loading="lazy"
                        variant="tile"
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13px] font-bold truncate leading-snug ${
                          isCurrent ? 'text-[#10B981]' : 'kafal-text-primary'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[11.5px] kafal-text-secondary truncate leading-snug">
                        {track.artist}
                      </p>
                    </div>
                    <span className="text-[11px] font-medium kafal-text-muted kafal-tabular shrink-0">
                      {formatDuration(track.durationSeconds)}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isCurrent
                          ? 'bg-[#10B981] text-white'
                          : 'bg-[var(--bg-elevated)] kafal-text-secondary'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3 h-3 fill-current" />
                      ) : (
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
});

DailyMixShelf.displayName = 'DailyMixShelf';
