import React, { useState } from 'react';
import { MapPin, Play, Sparkles } from 'lucide-react';
import { Track } from '../data/tracks';

interface SonicAtlasMapProps {
  allTracks: Track[];
  onPlayValleyQueue: (tracks: Track[], valleyName: string) => void;
}

const REGION_PINS = [
  { id: 'pauri', name: 'Pauri & Nayar', region: 'Garhwali', coords: { x: '35%', y: '45%' }, desc: 'Nayar valley folk, Jagars & Narendra Singh Negi classics' },
  { id: 'dehradun', name: 'Dehradun & Tehri', region: 'Garhwali', coords: { x: '25%', y: '35%' }, desc: 'Chaita Ki Chaitwal, Pandavaas & Garhwali orchestral ballads' },
  { id: 'kumaon', name: 'Kumaon Highlands', region: 'Kumaoni', coords: { x: '70%', y: '60%' }, desc: 'Jhora, Chanchari & Pappu Karki festive dance anthems' },
  { id: 'pithoragarh', name: 'Pithoragarh & Johar', region: 'Kumaoni', coords: { x: '82%', y: '30%' }, desc: 'High-Altitude Uttarakhand trade route melodies & Johar folk' },
];

export const SonicAtlasMap: React.FC<SonicAtlasMapProps> = ({
  allTracks,
  onPlayValleyQueue,
}) => {
  const [selectedPinId, setSelectedPinId] = useState<string>('pauri');

  const activePin = REGION_PINS.find((p) => p.id === selectedPinId) || REGION_PINS[0];
  const valleyTracks = allTracks.filter((t) => t.region === activePin.region);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#E89B3C]" />
          <h2 className="font-display text-base font-bold kafal-text-primary">
            Sonic Atlas · Uttarakhand Explorer
          </h2>
        </div>
        <span className="text-xs text-white/50">Interactive Map</span>
      </div>

      <div className="rounded-2xl kafal-card p-4 space-y-4 border border-white/10 relative overflow-hidden">
        {/* Stylized Topographic Map Card Background */}
        <div className="relative h-48 sm:h-56 rounded-xl bg-gradient-to-br from-zinc-900 via-[#18161F] to-zinc-950 border border-white/10 overflow-hidden flex items-center justify-center shadow-inner">
          {/* Subtle topographic contour overlay lines */}
          <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#E89B3C_1px,transparent_1px)] [background-size:16px_16px]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:32px_32px]" />

          {/* Interactive Glowing Region Pins */}
          {REGION_PINS.map((pin) => {
            const isSelected = pin.id === selectedPinId;
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => setSelectedPinId(pin.id)}
                className={`absolute group flex flex-col items-center cursor-pointer transition-transform duration-200 ${
                  isSelected ? 'scale-110 z-25' : 'scale-90 hover:scale-100 z-10'
                }`}
                style={{ left: pin.coords.x, top: pin.coords.y }}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center shadow-lg transition-colors ${
                    isSelected
                      ? 'bg-[#E89B3C] text-slate-950 ring-4 ring-[#E89B3C]/30'
                      : 'bg-zinc-800 text-white/90 border border-white/20 hover:bg-zinc-700'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 fill-current" />
                </div>
                <span
                  className={`mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-tight shadow-md whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#E89B3C] text-slate-955'
                      : 'bg-black/70 text-white/90 border border-white/10'
                  }`}
                >
                  {pin.name.split('&')[0].trim()}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Region Summary Strip + Play Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#E89B3C]">
                {activePin.name}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-white/70">
                {valleyTracks.length} Songs Available
              </span>
            </div>
            <p className="text-xs text-white/70 truncate">
              {activePin.desc}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onPlayValleyQueue(valleyTracks, activePin.name)}
            className="px-4 py-2 rounded-xl bg-[#E89B3C] hover:bg-[#d68b32] text-slate-955 text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md transition-all active:scale-95 shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Valley ({valleyTracks.length})</span>
          </button>
        </div>
      </div>
    </section>
  );
};
