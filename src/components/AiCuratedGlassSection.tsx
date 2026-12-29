import React, { useState } from 'react';
import { Check, Disc3, Play, RefreshCw, Sparkles, Plus } from 'lucide-react';
import { Track } from '../data/tracks';
import { AiCurationResult, AiGeneratedAlbum } from '../services/aiCuratorService';
import { SafeCoverImage } from './SafeCoverImage';

interface AiCuratedGlassSectionProps {
  result: AiCurationResult | null;
  isLoading: boolean;
  error: string | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  hasSignals: boolean;
  onGenerate: () => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onSaveAlbum: (album: AiGeneratedAlbum) => void;
}

export const AiCuratedGlassSection: React.FC<AiCuratedGlassSectionProps> = ({
  result,
  isLoading,
  error,
  currentTrackId,
  hasSignals,
  onGenerate,
  onPlayTrack,
  onSaveAlbum,
}) => {
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());

  const handleSave = (album: AiGeneratedAlbum) => {
    onSaveAlbum(album);
    setSavedIds((prev) => {
      const next = new Set(prev);
      next.add(album.id);
      return next;
    });
  };

  return (
    <section
      aria-label="AI Curated For You"
      className="kafal-soft-glass rounded-[26px] p-4 sm:p-5 space-y-4 relative overflow-hidden"
    >
      {/* Subtle internal ambient highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-12 w-48 h-48 rounded-full opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129,0.55) 0%, rgba(168,85,247,0.28) 55%, transparent 75%)',
        }}
      />

      {/* Header Row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Curator</span>
          </div>
          <h3 className="font-display font-extrabold text-[18px] sm:text-[20px] kafal-text-primary leading-tight tracking-tight mt-0.5">
            Recommended &amp; Albums Built For You
          </h3>
          <p className="text-[12px] kafal-text-secondary mt-0.5 line-clamp-2">
            {result?.summary ||
              (hasSignals
                ? 'Tap Curate to build recommendations and fresh albums from what you like, search, and play.'
                : 'Like a song, play a track, or search — then tap Curate to generate your personal albums.')}
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={isLoading}
          className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-white px-3.5 py-2 text-xs font-bold cursor-pointer active:scale-[0.97] transition-all shadow-[0_6px_18px_-6px_rgba(16, 185, 129,0.55)]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{result ? 'Refresh' : 'Curate'}</span>
        </button>
      </div>

      {/* Real Error Banner */}
      {error && !isLoading && (
        <div className="relative z-10 rounded-2xl bg-[#10B981]/10 border border-[#10B981]/25 px-3.5 py-2.5 text-xs font-medium kafal-text-primary leading-relaxed">
          <span>{error}</span>
          {/prepayment credits|billing/i.test(error) && (
            <>
              {' '}
              <a
                href="https://aistudio.google.com/billing"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#10B981] underline underline-offset-2 hover:opacity-80"
              >
                Open AI Studio Billing
              </a>
            </>
          )}
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="relative z-10 space-y-3" aria-busy="true">
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="w-36 shrink-0 space-y-2"
              >
                <div className="aspect-square rounded-2xl bg-black/10 dark:bg-white/10 animate-pulse" />
                <div className="h-3 w-3/4 rounded bg-black/10 dark:bg-white/10 animate-pulse" />
                <div className="h-2.5 w-1/2 rounded bg-black/10 dark:bg-white/10 animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Songs Row */}
      {!isLoading && result && result.recommendations.length > 0 && (
        <div className="relative z-10 space-y-2.5">
          <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted">
            Picked From Your Taste · {result.recommendations.length} songs
          </p>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {result.recommendations.map(({ track, reason }) => {
              const isCurrent = currentTrackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() =>
                    onPlayTrack(
                      track,
                      result.recommendations.map((r) => r.track)
                    )
                  }
                  className="w-[138px] sm:w-[152px] shrink-0 text-left group cursor-pointer active:scale-[0.97] transition-transform"
                >
                  <div className="relative aspect-square w-full rounded-2xl overflow-hidden shadow-md mb-2 ring-1 ring-black/[0.06] dark:ring-white/[0.10]">
                    <SafeCoverImage
                      src={track.thumbnailUrl}
                      videoId={track.youtubeId}
                      trackId={track.id}
                      alt={track.title}
                      title={track.title}
                      artist={track.artist}
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className={`absolute right-2 bottom-2 w-8 h-8 rounded-full flex items-center justify-center shadow-lg transition-all ${
                        isCurrent
                          ? 'bg-[#10B981] text-white opacity-100'
                          : 'bg-black/55 backdrop-blur-md text-white opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </span>
                  </div>
                  <p
                    className={`font-display font-bold text-[12.5px] truncate ${
                      isCurrent ? 'text-[#10B981]' : 'kafal-text-primary'
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="text-[11px] kafal-text-secondary truncate">
                    {track.artist}
                  </p>
                  <p className="text-[10.5px] text-[#10B981] font-medium truncate mt-0.5">
                    {reason}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* AI-Created Albums */}
      {!isLoading && result && result.albums.length > 0 && (
        <div className="relative z-10 space-y-2.5 pt-1 border-t border-black/[0.06] dark:border-white/[0.08]">
          <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted pt-2">
            AI-Created Albums · {result.albums.length} albums
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {result.albums.map((album) => {
              const isSaved = savedIds.has(album.id);
              const coverTracks = album.tracks.slice(0, 4);
              return (
                <div
                  key={album.id}
                  className="rounded-2xl p-3 kafal-glass-tile flex items-center gap-3"
                >
                  {/* 2×2 Mosaic Album Cover */}
                  <button
                    type="button"
                    onClick={() => onPlayTrack(album.tracks[0], album.tracks)}
                    className="w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden shrink-0 grid grid-cols-2 grid-rows-2 gap-[1px] bg-black/15 cursor-pointer shadow-md"
                    aria-label={`Play ${album.title}`}
                  >
                    {coverTracks.length >= 4 ? (
                      coverTracks.map((ct) => (
                        <SafeCoverImage
                          key={ct.id}
                          src={ct.thumbnailUrl}
                          videoId={ct.youtubeId}
                          trackId={ct.id}
                          alt={ct.title}
                          title={ct.title}
                          artist={ct.artist}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover"
                        />
                      ))
                    ) : album.tracks[0] ? (
                      <div className="col-span-2 row-span-2">
                        <SafeCoverImage
                          src={album.tracks[0].thumbnailUrl}
                          videoId={album.tracks[0].youtubeId}
                          trackId={album.tracks[0].id}
                          alt={album.title}
                          title={album.tracks[0].title}
                          artist={album.tracks[0].artist}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="col-span-2 row-span-2 flex items-center justify-center bg-[#10B981]/20">
                        <Disc3 className="w-6 h-6 text-[#10B981]" />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display font-bold text-[13.5px] kafal-text-primary truncate leading-snug">
                      {album.title}
                    </p>
                    <p className="text-[11px] kafal-text-secondary truncate">
                      {album.mood} · {album.tracks.length} songs
                    </p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onPlayTrack(album.tracks[0], album.tracks)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#10B981] text-white px-2.5 py-1 text-[10.5px] font-bold cursor-pointer active:scale-[0.96]"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>Play</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSave(album)}
                        disabled={isSaved}
                        className="inline-flex items-center gap-1 rounded-full bg-black/[0.06] dark:bg-white/[0.10] hover:bg-black/[0.10] dark:hover:bg-white/[0.16] disabled:opacity-80 kafal-text-primary px-2.5 py-1 text-[10.5px] font-bold cursor-pointer transition-colors"
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-2.5 h-2.5 text-[#10B981]" />
                            <span>Saved</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-2.5 h-2.5" />
                            <span>Save Album</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
