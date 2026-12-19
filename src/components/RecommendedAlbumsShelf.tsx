import React from 'react';
import { Play, Sparkles } from 'lucide-react';
import { RecommendedAlbumItem } from '../utils/albumRecommendations';
import { TrackArtwork } from './TrackArtwork';

interface Props {
  items: RecommendedAlbumItem[];
  onPlayAlbum: (tracks: import('../data/tracks').Track[]) => void;
}
export const RecommendedAlbumsShelf: React.FC<Props> = ({ items, onPlayAlbum }) => {
  if (!items.length) return null;
  return <section className="space-y-3">
    <div className="flex items-end justify-between gap-2">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text flex items-center gap-1"><Sparkles className="w-3 h-3"/>Personalized discovery</p>
        <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary">Albums picked for you</h2>
      </div>
      <span className="text-xs kafal-text-secondary">Based on your taste</span>
    </div>
    <div className="-mx-4 px-4 sm:-mx-6 sm:px-6 flex gap-3.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1">
      {items.map(({ album, tracks, reason }) => <button key={album.id} type="button"
        onClick={() => onPlayAlbum(tracks)} className="snap-start w-[156px] sm:w-[174px] shrink-0 text-left group cursor-pointer">
        <div className="relative aspect-square rounded-xl overflow-hidden bg-[var(--bg-elevated)] shadow-sm">
          <TrackArtwork trackId={album.id} videoId={album.coverYoutubeId} alt={album.title}
            artist={album.artist} variant="tile" className="w-full h-full"
            imgClassName="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"/>
          <span className="absolute bottom-2 right-2 w-9 h-9 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg"><Play className="w-4 h-4 fill-current"/></span>
        </div>
        <p className="mt-2 text-sm font-bold kafal-text-primary line-clamp-2">{album.title}</p>
        <p className="text-xs kafal-text-secondary truncate mt-0.5">{album.artist}</p>
        <p className="text-[10px] kafal-accent-text mt-1 truncate">{reason}</p>
      </button>)}
    </div>
  </section>;
};
