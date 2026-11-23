import React, { useState } from 'react';
import { Play, RefreshCw, Loader2, Pause } from 'lucide-react';
import { Track } from '../data/tracks';
import {
  LiveYouTubeMatch,
  resolvePlayableYouTubeVideo,
  searchLiveYouTubeMatches,
} from '../utils/smartSearch';
import { TrackArtwork } from './TrackArtwork';

import {
  GlobalLanguageFilter,
  getCurrentYear,
  getDynamicDisplayYear,
  getFreshFetchQueryForLanguage,
} from '../utils/freshnessEngine';

interface LatestReleasesShelfProps {
  latestTracks: Track[];
  currentTrack: Track;
  isPlaying: boolean;
  selectedLanguage?: GlobalLanguageFilter;
  onSelectTrack: (track: Track) => void;
  onPlayAllNewDrops: (tracks: Track[]) => void;
  onAddFetched2026Drops: (matches: LiveYouTubeMatch[]) => void;
}

export const LatestReleasesShelf: React.FC<LatestReleasesShelfProps> = ({
  latestTracks,
  currentTrack,
  isPlaying,
  selectedLanguage = 'All',
  onSelectTrack,
  onPlayAllNewDrops,
  onAddFetched2026Drops,
}) => {
  const [fetchingLive2026, setFetchingLive2026] = useState(false);
  const currentYear = getCurrentYear();

  const handleFetchLive2026 = async () => {
    setFetchingLive2026(true);
    try {
      const results = await searchLiveYouTubeMatches(
        getFreshFetchQueryForLanguage(selectedLanguage),
        []
      );
      if (results.length > 0) {
        // Validate top results so only playable, embeddable 2026 drops are added
        const validated = await Promise.all(
          results.slice(0, 6).map(async (item) => {
            const check = await resolvePlayableYouTubeVideo({
              videoId: item.videoId,
              title: item.title,
              artist: item.channel,
            });
            return check.playableVideoId
              ? { ...item, videoId: check.playableVideoId }
              : null;
          })
        );
        const clean = validated.filter(Boolean) as LiveYouTubeMatch[];
        onAddFetched2026Drops(clean.length > 0 ? clean : results);
      }
    } finally {
      setFetchingLive2026(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text kafal-tabular">
            New Drops · {currentYear}
          </p>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary">
            Latest Releases
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPlayAllNewDrops(latestTracks)}
            className="px-4 py-2 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-transform duration-150 active:scale-95"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play New Drops</span>
          </button>

          <button
            type="button"
            onClick={handleFetchLive2026}
            disabled={fetchingLive2026}
            className="px-4 py-2 rounded-full kafal-card kafal-text-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-transform duration-150 active:scale-95 disabled:opacity-50"
          >
            {fetchingLive2026 ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 kafal-accent-text" />
            )}
            <span className="kafal-tabular">Fetch {currentYear} Drops</span>
          </button>
        </div>
      </div>

      {/* Horizontal Snap-Scroll Carousel */}
      <div className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2">
        {latestTracks.map((track, idx) => {
          const isCurrent = currentTrack.id === track.id;
          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track)}
              style={{ animationDelay: `${idx * 40}ms` }}
              className={`group snap-start w-44 sm:w-48 shrink-0 kafal-card rounded-2xl p-2.5 cursor-pointer transition-transform duration-150 active:scale-95 animate-fade-in-up ${
                isCurrent ? 'ring-2 ring-[#F43F5E]' : 'hover:-translate-y-0.5'
              }`}
            >
              {/* Clean Cover Art */}
              <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5">
                <TrackArtwork
                  trackId={track.id}
                  videoId={track.youtubeId}
                  thumbnailUrl={track.thumbnailUrl}
                  region={track.region}
                  alt={track.title}
                  artist={track.artist}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  isActive={isCurrent}
                  isPlaying={isPlaying}
                  showEqualizer={true}
                />

                {/* Subtle Single Corner Tag */}
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] font-bold text-white kafal-tabular">
                  {getDynamicDisplayYear(track)}
                </span>

                {/* Hover Play Overlay (when not already showing equalizer) */}
                {!isCurrent && (
                  <div className="absolute inset-0 bg-[#091318]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </div>
                  </div>
                )}

                {isCurrent && !isPlaying && (
                  <div className="absolute bottom-2 right-2 w-8 h-8 rounded-full kafal-btn-primary flex items-center justify-center shadow-md">
                    <Pause className="w-4 h-4 fill-current" />
                  </div>
                )}
              </div>

              <h3
                className={`font-display text-xs sm:text-sm font-bold truncate ${
                  isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                }`}
              >
                {track.title}
              </h3>
              <p className="font-devanagari text-xs kafal-text-secondary truncate">
                {track.devanagariTitle}
              </p>
              <p className="text-[11px] kafal-text-muted truncate mt-0.5">
                {track.artist}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
};
