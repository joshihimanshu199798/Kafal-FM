import React, { memo, useMemo, useState } from 'react';
import { Disc3, Pause, Play, RefreshCw } from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';
import { SourceBadge } from './SourceBadge';
import { TrackCardQuickMenu } from './TrackCardQuickMenu';
import { getTrackAudioSourceKind } from '../services/audioSourceEngine';

interface CopyrightFreeShelfProps {
  tracks: Track[];
  currentTrackId?: string | null;
  isPlaying: boolean;
  isRefreshing: boolean;
  onSelectTrack: (track: Track, queue: Track[]) => void;
  onRefresh: () => void;
  standaloneMode?: boolean;
  onPlayNext?: (track: Track, e?: React.MouseEvent) => void;
  onAddToQueue?: (track: Track, e?: React.MouseEvent) => void;
  onStartArtistRadio?: (track: Track, e?: React.MouseEvent) => void;
}

type SourceTab = 'all' | 'cc0-starter' | 'audius' | 'archive';

export const CopyrightFreeShelf: React.FC<CopyrightFreeShelfProps> = memo(
  ({
    tracks,
    currentTrackId,
    isPlaying,
    isRefreshing,
    onSelectTrack,
    onRefresh,
    standaloneMode = false,
    onPlayNext,
    onAddToQueue,
    onStartArtistRadio,
  }) => {
    const [activeSourceTab, setActiveSourceTab] = useState<SourceTab>('all');

    const counts = useMemo(() => {
      let cc0 = 0;
      let audius = 0;
      let archive = 0;
      for (const t of tracks) {
        const k = getTrackAudioSourceKind(t);
        if (k === 'cc0-starter') cc0 += 1;
        else if (k === 'audius') audius += 1;
        else if (k === 'archive') archive += 1;
      }
      return { cc0, audius, archive };
    }, [tracks]);

    const visibleTracks = useMemo(() => {
      if (activeSourceTab === 'all') return tracks.slice(0, standaloneMode ? 24 : 14);
      return tracks
        .filter((t) => getTrackAudioSourceKind(t) === activeSourceTab)
        .slice(0, standaloneMode ? 24 : 14);
    }, [tracks, activeSourceTab, standaloneMode]);

    if (tracks.length === 0) return null;

    return (
      <section
        aria-label="Copyright-Free Direct MP3 Music"
        className="space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-[17px] sm:text-lg kafal-text-primary leading-tight flex items-center gap-2">
              <Disc3 className="w-4 h-4 kafal-accent-text shrink-0" />
              <span className="truncate">
                Copyright-Free Focus &amp; Chill
              </span>
            </h2>
            <p className="text-[11.5px] kafal-text-secondary mt-0.5 truncate">
              Instant CC0 starters, Audius independents &amp; Internet Archive audio
            </p>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh Audius and Internet Archive catalog"
            className="px-2.5 py-1.5 rounded-full text-[11px] font-bold kafal-card kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Clean Source Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: `All (${tracks.length})` },
              { id: 'cc0-starter', label: `CC0 Instant (${counts.cc0})` },
              ...(counts.audius > 0
                ? [{ id: 'audius', label: `Audius (${counts.audius})` }]
                : []),
              ...(counts.archive > 0
                ? [{ id: 'archive', label: `Archive (${counts.archive})` }]
                : []),
            ] as Array<{ id: SourceTab; label: string }>
          ).map((tab) => {
            const active = activeSourceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSourceTab(tab.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'kafal-btn-primary'
                    : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Responsive Grid (Standalone Mode) or Horizontal Carousel (Explore Mode) */}
        <div
          className={
            standaloneMode
              ? 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5'
              : 'flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0'
          }
        >
          {visibleTracks.map((track) => {
            const isCurrent = currentTrackId === track.id;
            const isActivePlaying = isCurrent && isPlaying;
            return (
              <div
                key={track.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectTrack(track, visibleTracks)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectTrack(track, visibleTracks);
                  }
                }}
                className={`group text-left flex flex-col gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xl ${
                  standaloneMode
                    ? 'w-full'
                    : 'w-[146px] sm:w-[158px] shrink-0'
                }`}
              >
                <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                  <SafeCoverImage
                    trackId={track.id}
                    videoId={track.youtubeId}
                    src={track.thumbnailUrl}
                    title={track.title}
                    artist={track.artist}
                    alt={track.title}
                    variant="card"
                    loading="lazy"
                    isActive={isCurrent}
                    isPlaying={isActivePlaying}
                    showEqualizer={isCurrent}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
                  />

                  <span
                    aria-hidden="true"
                    className={`absolute bottom-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-transform duration-200 ${
                      isCurrent
                        ? 'kafal-btn-primary scale-100'
                        : 'bg-[#0D1318]/85 text-white ring-1 ring-white/20 group-hover:scale-105'
                    }`}
                  >
                    {isActivePlaying ? (
                      <Pause className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    )}
                  </span>
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-1">
                    <p
                      className={`font-display text-[12.5px] font-bold truncate leading-snug ${
                        isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                      }`}
                    >
                      {track.title}
                    </p>
                    <TrackCardQuickMenu
                      trackTitle={track.title}
                      onPlayNext={
                        onPlayNext ? (e) => onPlayNext(track, e) : undefined
                      }
                      onAddToQueue={
                        onAddToQueue ? (e) => onAddToQueue(track, e) : undefined
                      }
                      onStartArtistRadio={
                        onStartArtistRadio
                          ? (e) => onStartArtistRadio(track, e)
                          : undefined
                      }
                    />
                  </div>
                  <p className="text-[11px] kafal-text-secondary truncate leading-tight">
                    {track.artist}
                  </p>
                  <div className="pt-0.5 flex items-center gap-1.5">
                    <SourceBadge track={track} compact />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }
);

CopyrightFreeShelf.displayName = 'CopyrightFreeShelf';
