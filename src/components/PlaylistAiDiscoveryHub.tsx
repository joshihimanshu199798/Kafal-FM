import React from 'react';
import {
  Play,
  Pause,
  Heart,
  ListPlus,
  Loader2,
  Upload,
  ChevronRight,
} from 'lucide-react';
import { Track } from '../data/tracks';
import {
  ExplainedTrackRecommendation,
  TasteDnaProfile,
} from '../utils/playlistTasteAnalyzer';
import { ImportedPlaylistRecord } from '../services/spotifyImport';
import {
  VibeBlendResult,
  VibeMixRatioMode,
} from '../services/vibeBlendEngine';
import { SafeCoverImage } from './SafeCoverImage';
import { AnimatedEqualizerIcon } from './AnimatedEqualizerIcon';
import { parseTrackEntities } from '../utils/trackMetadataParser';

interface PlaylistAiDiscoveryHubProps {
  tasteDna: TasteDnaProfile;
  vibeBlend?: VibeBlendResult | null;
  vibeMixRatio?: VibeMixRatioMode;
  onChangeVibeMixRatio?: (mode: VibeMixRatioMode) => void;
  onPlayVibeBlend?: (tracks: Track[]) => void;
  similarToVault: ExplainedTrackRecommendation[];
  newFromSimilarArtists: ExplainedTrackRecommendation[];
  isLoadingLivePeerReleases: boolean;
  currentTrackId: string | null;
  isPlaying: boolean;
  favorites: string[];
  importedPlaylists?: ImportedPlaylistRecord[];
  onOpenImportedPlaylist?: (playlist: ImportedPlaylistRecord) => void;
  onPlayImportedPlaylist?: (playlist: ImportedPlaylistRecord) => void;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onTogglePlayPause: () => void;
  onToggleFavorite: (trackId: string, e: React.MouseEvent) => void;
  onPlayNext: (track: Track) => void;
  onOpenVault?: () => void;
  onOpenImportPlaylist?: () => void;
}

export const PlaylistAiDiscoveryHub: React.FC<PlaylistAiDiscoveryHubProps> = ({
  vibeBlend,
  vibeMixRatio = '70-30',
  onChangeVibeMixRatio,
  onPlayVibeBlend,
  similarToVault,
  newFromSimilarArtists,
  isLoadingLivePeerReleases,
  currentTrackId,
  isPlaying,
  favorites,
  importedPlaylists = [],
  onOpenImportedPlaylist,
  onPlayImportedPlaylist,
  onPlayTrack,
  onTogglePlayPause,
  onToggleFavorite,
  onPlayNext,
  onOpenVault,
  onOpenImportPlaylist,
}) => {
  const validImportedPlaylists = importedPlaylists.filter(
    (pl) => Boolean(pl && pl.id && Array.isArray(pl.tracks) && pl.tracks.length > 0)
  );

  const vaultQueue = similarToVault.map((item) => item.track);
  const peerQueue = newFromSimilarArtists.map((item) => item.track);

  const hasControls = Boolean(onChangeVibeMixRatio || onOpenImportPlaylist);
  if (
    !hasControls &&
    similarToVault.length === 0 &&
    newFromSimilarArtists.length === 0 &&
    validImportedPlaylists.length === 0
  ) {
    return null;
  }

  return (
    <div className="space-y-8">
      {/* Sleek Low-Profile Translucent Utility Strip: Vibe Mix Ratio + Import Spotify */}
      {hasControls && (
        <section
          aria-label="Vibe Mix Ratio and Import"
          className="rounded-2xl bg-[#F7F7F8]/90 dark:bg-[#141417]/75 backdrop-blur-xl border border-black/[0.08] dark:border-white/[0.06] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        >
          {onChangeVibeMixRatio && (
            <div
              role="radiogroup"
              aria-label="Vibe Mix Ratio"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
            >
              {(
                [
                  { id: 'my-languages', label: 'My Languages' },
                  { id: '70-30', label: '70/30 Blend' },
                  { id: 'global', label: 'Global Vibe' },
                ] as Array<{ id: VibeMixRatioMode; label: string }>
              ).map((opt) => {
                const active = vibeMixRatio === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeVibeMixRatio(opt.id)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#FF3B5C] text-white'
                        : 'text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {vibeBlend && vibeBlend.tracks.length > 0 && onPlayVibeBlend && (
              <button
                type="button"
                onClick={() => onPlayVibeBlend(vibeBlend.tracks)}
                className="min-h-[34px] px-3 rounded-full bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.10] dark:hover:bg-white/[0.12] text-[#09090B] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current text-[#FF3B5C]" />
                <span>Blend</span>
              </button>
            )}
            {onOpenImportPlaylist && (
              <button
                type="button"
                onClick={onOpenImportPlaylist}
                className="min-h-[34px] px-3 rounded-full bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.10] dark:hover:bg-white/[0.12] text-[#09090B] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-[#FF3B5C]" />
                <span>Import Spotify</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Borderless Shelf: Imported Playlists */}
      {validImportedPlaylists.length > 0 && onOpenImportedPlaylist && (
        <section className="space-y-4" aria-label="Imported Playlists">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Imported Playlists
            </h2>
            {onOpenVault && (
              <button
                type="button"
                onClick={onOpenVault}
                className="text-xs font-semibold text-[#FF3B5C] hover:text-[#FF6B81] inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              >
                <span>Vault</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 pr-4 flex items-start gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6">
            {validImportedPlaylists.map((pl) => {
              const isThisPlaylistActive = Boolean(
                currentTrackId && pl.tracks.some((t) => t.id === currentTrackId)
              );
              const isThisPlaying = isThisPlaylistActive && isPlaying;
              const leadTrack = pl.tracks[0];
              const fallbackCandidates = pl.tracks.slice(0, 5).map((t) => ({
                title: t.title,
                artist: t.artist,
              }));

              return (
                <div
                  key={pl.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenImportedPlaylist(pl)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenImportedPlaylist(pl);
                    }
                  }}
                  className="group w-[148px] sm:w-[168px] shrink-0 snap-start text-left flex flex-col gap-2 cursor-pointer"
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#F7F7F8] dark:bg-[#141417]">
                    <SafeCoverImage
                      trackId={pl.id}
                      uniqueOwnerId={`imported:${pl.id}`}
                      src={pl.coverUrl}
                      title={pl.title}
                      artist={leadTrack?.artist || pl.ownerName || 'Spotify'}
                      fallbackQueryTitle={leadTrack?.title || pl.title}
                      fallbackCandidates={fallbackCandidates}
                      artworkKind="mix"
                      loading="eager"
                      alt={pl.title}
                      variant="tile"
                      isActive={isThisPlaylistActive}
                      isPlaying={isThisPlaying}
                      showEqualizer={true}
                      className="w-full h-full aspect-square"
                      imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isThisPlaylistActive) {
                          onTogglePlayPause();
                        } else if (onPlayImportedPlaylist) {
                          onPlayImportedPlaylist(pl);
                        } else {
                          onOpenImportedPlaylist(pl);
                        }
                      }}
                      aria-label={isThisPlaying ? `Pause ${pl.title}` : `Play ${pl.title}`}
                      className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#FF3B5C] text-white flex items-center justify-center shadow-lg opacity-95 group-hover:scale-105 active:scale-95 transition-transform cursor-pointer"
                    >
                      {isThisPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`text-[13.5px] font-semibold truncate leading-snug ${
                        isThisPlaylistActive ? 'text-[#E11D48] dark:text-[#FF3B5C]' : 'text-[#09090B] dark:text-white'
                      }`}
                    >
                      {pl.title}
                    </p>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate kafal-tabular">
                      Spotify · {pl.tracks.length} tracks
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Borderless Shelf: Similar Songs */}
      {similarToVault.length > 0 && (
        <section className="space-y-4" aria-label="Similar Songs">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Similar Songs
            </h2>
            <button
              type="button"
              onClick={() => onPlayTrack(vaultQueue[0], [...vaultQueue, ...peerQueue])}
              className="text-xs font-semibold text-[#FF3B5C] hover:text-[#FF6B81] cursor-pointer whitespace-nowrap"
            >
              Play all
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-1">
            {similarToVault.slice(0, 6).map((item) => {
              const { track } = item;
              const isCurrent = currentTrackId === track.id;
              const isLiked = favorites.includes(track.id);

              return (
                <div
                  key={`vault-ai-${track.id}`}
                  className={`group flex items-center gap-3 px-2 py-2 rounded-xl transition-colors ${
                    isCurrent ? 'bg-[#F7F7F8] dark:bg-[#141417]' : 'hover:bg-[#F7F7F8]/80 dark:hover:bg-[#141417]/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isCurrent) {
                        onTogglePlayPause();
                      } else {
                        onPlayTrack(track, vaultQueue);
                      }
                    }}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] rounded-lg"
                  >
                    <div className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-[#EFEFF1] dark:bg-[#141417]">
                      <SafeCoverImage
                        trackId={track.id}
                        uniqueOwnerId={`ai-vault-sim:${track.id}`}
                        src={track.thumbnailUrl}
                        videoId={track.youtubeId}
                        alt={track.title}
                        title={track.title}
                        artist={track.artist}
                        fallbackQueryTitle={parseTrackEntities(track).cleanTitle || track.title}
                        artworkKind="track"
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                      {isCurrent && (
                        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                          <AnimatedEqualizerIcon
                            isPlaying={isPlaying}
                            size="sm"
                            barClassName="bg-[#FF3B5C]"
                          />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[14px] font-semibold truncate leading-snug ${
                          isCurrent ? 'text-[#E11D48] dark:text-[#FF3B5C]' : 'text-[#09090B] dark:text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate leading-snug">
                        {track.artist}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayNext(track);
                      }}
                      title="Play Next"
                      aria-label={`Play ${track.title} next`}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#09090B] dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => onToggleFavorite(track.id, e)}
                      aria-label={isLiked ? `Unlike ${track.title}` : `Like ${track.title}`}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        isLiked ? 'text-[#FF3B5C]' : 'text-[#71717A] hover:text-[#FF3B5C]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Borderless Shelf: New & Trending From Similar Artists */}
      {(newFromSimilarArtists.length > 0 || isLoadingLivePeerReleases) && (
        <section className="space-y-4" aria-label="More From Similar Artists">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#09090B] dark:text-white">
              Similar Artists
            </h2>
            {isLoadingLivePeerReleases && (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#52525B] dark:text-[#A1A1AA]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B5C]" />
                <span>Refreshing</span>
              </span>
            )}
          </div>

          <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 pr-4 flex items-start gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6">
            {newFromSimilarArtists.map((item) => {
              const { track } = item;
              const isCurrent = currentTrackId === track.id;

              return (
                <div
                  key={`peer-ai-${track.id}`}
                  onClick={() => {
                    if (isCurrent) {
                      onTogglePlayPause();
                    } else {
                      onPlayTrack(track, peerQueue);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (isCurrent) {
                        onTogglePlayPause();
                      } else {
                        onPlayTrack(track, peerQueue);
                      }
                    }
                  }}
                  className="group w-[144px] sm:w-[160px] shrink-0 snap-start cursor-pointer flex flex-col gap-2"
                >
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-[#F7F7F8] dark:bg-[#141417]">
                    <SafeCoverImage
                      trackId={track.id}
                      uniqueOwnerId={`ai-peer-sim:${track.id}`}
                      src={track.thumbnailUrl}
                      videoId={track.youtubeId}
                      alt={track.title}
                      title={track.title}
                      artist={track.artist}
                      fallbackQueryTitle={parseTrackEntities(track).cleanTitle || track.title}
                      artworkKind="track"
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isCurrent) {
                          onTogglePlayPause();
                        } else {
                          onPlayTrack(track, peerQueue);
                        }
                      }}
                      aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                      className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#FF3B5C] text-white flex items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer"
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current translate-x-[0.5px]" />
                      )}
                    </button>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`text-[13.5px] font-semibold truncate leading-snug ${
                        isCurrent ? 'text-[#E11D48] dark:text-[#FF3B5C]' : 'text-[#09090B] dark:text-white'
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-xs text-[#52525B] dark:text-[#A1A1AA] truncate">
                      {track.artist}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
