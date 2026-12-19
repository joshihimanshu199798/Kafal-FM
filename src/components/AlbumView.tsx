import React from 'react';
import { Disc3, Play, Sparkles, X } from 'lucide-react';
import { Album, Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';

interface AlbumViewProps {
  albums: Album[];
  allTracks: Track[];
  selectedAlbumId: string | null;
  onSelectAlbum: (albumId: string | null) => void;
  currentTrack: Track | null;
  isPlaying: boolean;
  onSelectTrack: (track: Track) => void;
}

export const AlbumView: React.FC<AlbumViewProps> = ({
  albums,
  allTracks,
  selectedAlbumId,
  onSelectAlbum,
  currentTrack,
  onSelectTrack,
}) => {
  const activeAlbum = albums.find((a) => a.id === selectedAlbumId) || null;
  const albumTracks = activeAlbum
    ? allTracks.filter(
        (t) =>
          t.albumId === activeAlbum.id ||
          (activeAlbum.title &&
            t.albumTitle?.trim().toLowerCase() ===
              activeAlbum.title.trim().toLowerCase()) ||
          `album-single-${t.id}` === activeAlbum.id
      )
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Disc3 className="w-4 h-4 kafal-accent-text" />
          <h2 className="font-display text-base sm:text-lg font-extrabold tracking-tight kafal-text-primary">
            Iconic Albums & Cassettes
          </h2>
        </div>
        {selectedAlbumId && (
          <button
            type="button"
            onClick={() => onSelectAlbum(null)}
            className="text-xs font-semibold kafal-accent-text hover:underline flex items-center gap-1 cursor-pointer transition-transform duration-150 active:scale-95"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close Album View</span>
          </button>
        )}
      </div>

      {/* Horizontal Snap-Scroll Albums Carousel */}
      <div className="flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2">
        {albums.map((album, idx) => {
          const isSelected = album.id === selectedAlbumId;
          const trackCount = allTracks.filter((t) => t.albumId === album.id).length;

          return (
            <div
              key={album.id}
              onClick={() => onSelectAlbum(isSelected ? null : album.id)}
              style={{ animationDelay: `${idx * 40}ms` }}
              className={`snap-start w-52 sm:w-56 shrink-0 rounded-2xl p-2.5 kafal-card cursor-pointer flex flex-col justify-between transition-transform duration-150 active:scale-95 animate-fade-in-up ${
                isSelected ? 'ring-2 ring-[#FF3B5C]' : 'hover:-translate-y-0.5'
              }`}
            >
              <div>
                <div className="relative w-full aspect-square rounded-xl overflow-hidden mb-2.5">
                  <TrackArtwork
                    trackId={album.id}
                    uniqueOwnerId={`iconic-album:${album.id}`}
                    videoId={album.coverYoutubeId}
                    region={album.region}
                    alt={album.title}
                    artist={album.artist}
                    fallbackCandidates={allTracks
                      .filter((t) => t.albumId === album.id)
                      .slice(0, 6)
                      .map((t) => ({ title: t.title, artist: t.artist }))}
                    artworkKind="album"
                    className="w-full h-full"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[10px] font-bold text-white">
                    {album.region} · {album.releaseYear}
                  </span>
                </div>

                <h3 className="font-display text-sm font-bold kafal-text-primary truncate">
                  {album.title}
                </h3>
                <p className="font-devanagari text-xs kafal-accent-text truncate">
                  {album.devanagariTitle}
                </p>
                <p className="text-[11px] kafal-text-secondary truncate mt-0.5">
                  {album.artist}
                </p>
              </div>

              <div className="mt-2 pt-2 flex items-center justify-between text-[11px]">
                <span className="kafal-text-muted truncate">
                  {trackCount} Songs · {album.label}
                </span>
                <span className="kafal-accent-text font-semibold shrink-0 ml-1">
                  {isSelected ? 'Open' : '→'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Expanded Album Liner Notes & Sibling Tracklist */}
      {activeAlbum && (
        <div className="p-5 rounded-2xl kafal-card space-y-3.5 animate-fade-in-up">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                {activeAlbum.label} · {activeAlbum.releaseYear} · {activeAlbum.region}
              </p>
              <h3 className="font-display text-lg font-extrabold kafal-text-primary mt-0.5">
                {activeAlbum.title}{' '}
                <span className="font-devanagari kafal-accent-text">
                  ({activeAlbum.devanagariTitle})
                </span>
              </h3>
              <p className="text-xs kafal-text-secondary mt-1 max-w-3xl leading-relaxed">
                {activeAlbum.linerNotes} {activeAlbum.culturalLegacy}
              </p>
            </div>

            {albumTracks.length > 0 && (
              <button
                type="button"
                onClick={() => onSelectTrack(albumTracks[0])}
                className="px-4 py-2 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer transition-transform duration-150 active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Full Album</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
            {albumTracks.map((t, i) => {
              const isCurrent = t.id === currentTrack?.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrack(t)}
                  className={`flex items-center justify-between gap-2 p-3 rounded-xl text-left transition-transform duration-150 active:scale-95 cursor-pointer ${
                    isCurrent
                      ? 'kafal-card-active kafal-accent-text'
                      : 'kafal-elevated kafal-text-primary'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">
                      {i + 1}. {t.title}{' '}
                      <span className="font-devanagari font-normal opacity-85">
                        ({t.devanagariTitle})
                      </span>
                    </p>
                    <p className="text-[11px] kafal-text-secondary truncate">
                      {t.artist} · {t.folkForm}
                    </p>
                  </div>
                  <Sparkles className="w-3.5 h-3.5 shrink-0 kafal-accent-text" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
