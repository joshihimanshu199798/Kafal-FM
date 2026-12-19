import React, { useMemo, useState } from 'react';
import { Plus, RefreshCw, Play, Sparkles } from 'lucide-react';
import { LanguageId, Track } from '../data/tracks';
import {
  TasteDnaProfile,
  getSmartRecommendationsForCollection,
} from '../utils/playlistTasteAnalyzer';
import { SafeCoverImage } from './SafeCoverImage';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';

interface SmartRecommendationsPanelProps {
  collectionName: string;
  collectionTracks: Track[];
  candidatePool: Track[];
  selectedLanguages: LanguageId[];
  globalDna?: TasteDnaProfile;
  currentTrackId: string | null;
  isPlaying: boolean;
  onAddTrack: (track: Track) => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
}

export const SmartRecommendationsPanel: React.FC<
  SmartRecommendationsPanelProps
> = ({
  collectionName,
  collectionTracks,
  candidatePool,
  selectedLanguages,
  globalDna,
  currentTrackId,
  isPlaying,
  onAddTrack,
  onPlayTrack,
  onTogglePlayPause,
}) => {
  const [refreshOffset, setRefreshOffset] = useState(0);

  const recommendations = useMemo(
    () =>
      getSmartRecommendationsForCollection({
        collectionName,
        collectionTracks,
        candidatePool,
        selectedLanguages,
        globalDna,
        limit: 9,
        offsetSeed: refreshOffset,
      }),
    [
      collectionName,
      collectionTracks,
      candidatePool,
      selectedLanguages,
      globalDna,
      refreshOffset,
    ]
  );

  if (recommendations.length === 0) return null;

  const recQueue = recommendations.map((r) => r.track);

  return (
    <section
      aria-label={`Smart recommendations for ${collectionName}`}
      className="pt-4 mt-3 border-t border-[var(--border-hairline)] space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF3B5C]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Smart Recommendations</span>
          </div>
          <p className="text-xs kafal-text-muted truncate mt-0.5">
            {collectionTracks.length > 0
              ? `Matching songs for "${collectionName}"`
              : `Suggested starters for "${collectionName}"`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRefreshOffset((prev) => prev + 1)}
          aria-label="Refresh smart recommendations"
          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40 border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      <div className="divide-y divide-[var(--border-hairline)]/60">
        {recommendations.map((rec) => {
          const { track, reason } = rec;
          const isCurrent = currentTrackId === track.id;

          return (
            <div
              key={`smart-rec-${track.id}`}
              className={`flex items-center gap-3 py-2 px-1.5 rounded-xl transition-colors ${
                isCurrent
                  ? 'bg-[#FF3B5C]/14'
                  : 'hover:bg-[var(--bg-elevated)]/65'
              }`}
            >
              {/* Playable track info */}
              <button
                type="button"
                onClick={() => {
                  if (isCurrent) {
                    onTogglePlayPause();
                  } else {
                    onPlayTrack(track, recQueue);
                  }
                }}
                className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
              >
                <div className="relative w-11 h-11 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                  <SafeCoverImage
                    src={track.thumbnailUrl}
                    videoId={track.youtubeId}
                    alt={track.title}
                    title={track.title}
                    artist={track.artist}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover"
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                      isCurrent
                        ? 'bg-slate-950/45 opacity-100'
                        : 'bg-slate-950/35 opacity-0 hover:opacity-100'
                    }`}
                  >
                    {isCurrent ? (
                      <AnimatedEqualizerIcon
                        isPlaying={isPlaying}
                        size="sm"
                        barClassName="bg-white"
                      />
                    ) : (
                      <Play className="w-4 h-4 text-white fill-current" />
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p
                    className={`font-display text-[13.5px] font-bold truncate leading-snug ${
                      isCurrent
                        ? 'text-[#FF3B5C]'
                        : 'kafal-text-primary'
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="text-[11.5px] kafal-text-secondary truncate leading-snug">
                    {track.artist}
                    <span aria-hidden="true"> · </span>
                    <span className="text-[#FF3B5C]">
                      {reason}
                    </span>
                  </p>
                </div>
              </button>

              {/* 1-Tap + Add Button (>=40px touch target) */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddTrack(track);
                }}
                aria-label={`Add ${track.title} to ${collectionName}`}
                className="min-h-[38px] px-3 py-1.5 rounded-full border border-[#FF3B5C]/50 bg-[#FF3B5C]/15 hover:bg-[#FF3B5C] text-[#FF3B5C] hover:text-white  text-xs font-extrabold inline-flex items-center gap-1 transition-all cursor-pointer kafal-press shrink-0 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};
