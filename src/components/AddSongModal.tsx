import React, { useState } from 'react';
import { X, PlusCircle, Youtube } from 'lucide-react';
import { EraType, RegionType, Track } from '../data/tracks';

interface AddSongModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTrack: (track: Track) => void;
}

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /[?&]v=([a-zA-Z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (match && match[1]) return match[1];
  }
  return null;
}

export const AddSongModal: React.FC<AddSongModalProps> = ({
  isOpen,
  onClose,
  onAddTrack,
}) => {
  const [title, setTitle] = useState('');
  const [devanagariTitle, setDevanagariTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [albumTitle, setAlbumTitle] = useState('');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [region, setRegion] = useState<RegionType>('Garhwali');
  const [era, setEra] = useState<EraType>('Modern Indie');
  const [folkForm, setFolkForm] = useState('Lok Geet');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ytId = extractYouTubeId(youtubeInput);
    if (!ytId) {
      setError('Please enter a valid YouTube URL or 11-character Video ID.');
      return;
    }
    if (!title.trim() || !artist.trim()) {
      setError('Please enter both the Song Title and Artist Name.');
      return;
    }

    const newTrack: Track = {
      id: `custom-${Date.now()}`,
      title: title.trim(),
      devanagariTitle: devanagariTitle.trim() || title.trim(),
      artist: artist.trim(),
      artistId: 'new-wave-2026',
      albumId: 'album-indie-fusion',
      albumTitle: albumTitle.trim() || 'Community Pahadi Collection',
      releaseYear: new Date().getFullYear().toString(),
      releaseDateTag: `${new Date().getFullYear()} Drop`,
      isLatestRelease: true,
      valley: `${region} Region, Uttarakhand`,
      era,
      region,
      folkForm: folkForm.trim() || 'Lok Geet',
      instruments: ['Dhol-Damau', 'Bansuri', 'Hurka'],
      youtubeId: ytId,
      durationSeconds: 250,
      moods: ['roadtrip'],
      culturalNote: `Added to your Kafal FM (काफल) library. Open the 360° Details sheet to explore credits and history.`,
      lyrics: {
        devanagari: [
          `${devanagariTitle.trim() || title.trim()} — ${artist.trim()}`,
          'डांडी-काँठ्यूं की छैल, उत्तराखंड की ठंडी बयार',
        ],
        romanized: [
          `${title.trim()} — ${artist.trim()}`,
          'Dandi-kanthyun ki chhail, Uttarakhand ki thandi bayar',
        ],
        meaning: [
          `${title.trim()} by ${artist.trim()}`,
          'Across the scenic mountain ridges blows the cool Uttarakhand breeze.',
        ],
      },
      credits: {
        leadSingers: artist.trim(),
        coSingers: 'Ensemble',
        lyricist: 'Traditional / Original',
        composer: artist.trim(),
        arranger: 'Uttarakhand Studio',
        studio: 'Dehradun / Haldwani',
        label: 'Custom Community Addition',
        director: 'Official Video',
        cast: artist.trim(),
      },
      behindTheScenes: {
        originAndInspiration: `Custom Uttarakhandi track added by listener.`,
        makingAndAnecdotes: `Use the "AI Enrich" button inside the 360° Sheet to fetch web-grounded facts.`,
      },
      glossary: [],
      musicology: {
        folkFormDescription: `${region} ${folkForm} tradition.`,
        bpm: 110,
        taal: 'Pahadi Dadra (6/8)',
        raagInfluence: 'Raag Pahadi',
        instrumentRoles: [
          { instrument: 'Bansuri', role: 'Carries the mountain melody.' },
          { instrument: 'Dhol-Damau', role: 'Provides rhythmic foundation.' },
        ],
      },
      mediaAppearances: [],
      isCustom: true,
    };

    onAddTrack(newTrack);
    setTitle('');
    setDevanagariTitle('');
    setArtist('');
    setAlbumTitle('');
    setYoutubeInput('');
    setError('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="w-full max-w-md rounded-2xl kafal-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PlusCircle className="w-5 h-5 kafal-accent-text" />
            <h3 className="font-display text-base font-extrabold kafal-text-primary">
              Add Pahadi Song via YouTube
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl kafal-elevated kafal-tactile kafal-text-secondary hover:kafal-text-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold kafal-text-secondary mb-1">
              YouTube Video URL or 11-Char Video ID *
            </label>
            <div className="relative">
              <Youtube className="w-4 h-4 kafal-accent-text absolute left-3.5 top-3" />
              <input
                type="text"
                value={youtubeInput}
                onChange={(e) => setYoutubeInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=Uui4VH3efXY"
                className="w-full pl-10 pr-3 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Song Title (English) *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sandhya Ka Jhutiya"
                className="w-full px-3 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                देवनागरी शीर्षक
              </label>
              <input
                type="text"
                value={devanagariTitle}
                onChange={(e) => setDevanagariTitle(e.target.value)}
                placeholder="e.g. संध्या का झुटिया"
                className="w-full px-3 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary font-devanagari focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Artist / Vocalist *
              </label>
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="e.g. Inder Arya"
                className="w-full px-3 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Album / Cassette
              </label>
              <input
                type="text"
                value={albumTitle}
                onChange={(e) => setAlbumTitle(e.target.value)}
                placeholder="e.g. 2026 Pahadi Drops"
                className="w-full px-3 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Region
              </label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RegionType)}
                className="w-full px-2.5 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
              >
                <option value="Garhwali">Garhwali</option>
                <option value="Kumaoni">Kumaoni</option>
                <option value="Jaunsari">Jaunsari</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Era
              </label>
              <select
                value={era}
                onChange={(e) => setEra(e.target.value as EraType)}
                className="w-full px-2.5 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
              >
                <option value="Golden Classics">Golden Classics</option>
                <option value="2000s Revival">2000s Revival</option>
                <option value="Modern Indie">Modern Indie</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold kafal-text-secondary mb-1">
                Folk Form
              </label>
              <input
                type="text"
                value={folkForm}
                onChange={(e) => setFolkForm(e.target.value)}
                placeholder="Chanchari"
                className="w-full px-2.5 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
              />
            </div>
          </div>

          {error && <p className="text-xs kafal-highlight-text font-semibold">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl kafal-elevated kafal-tactile text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl kafal-btn-primary kafal-tactile text-xs font-bold cursor-pointer"
            >
              Save &amp; Play Track
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
