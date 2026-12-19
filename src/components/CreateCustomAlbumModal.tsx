import React, { useMemo, useState } from 'react';
import {
  X,
  Search,
  Check,
  Heart,
  Disc3,
  Plus,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
} from 'lucide-react';
import { Track, AlbumKind } from '../data/tracks';
import { CustomUserAlbumRecord } from '../utils/albumGroupingEngine';
import { SafeCoverImage } from './SafeCoverImage';

interface CreateCustomAlbumModalProps {
  isOpen: boolean;
  availableTracks: Track[];
  likedTrackIds: string[];
  defaultLanguage: string;
  onClose: () => void;
  onCreateAlbum: (
    payload: Omit<CustomUserAlbumRecord, 'id' | 'createdAt'>
  ) => void;
}

export const CreateCustomAlbumModal: React.FC<CreateCustomAlbumModalProps> = ({
  isOpen,
  availableTracks,
  likedTrackIds,
  defaultLanguage,
  onClose,
  onCreateAlbum,
}) => {
  const [title, setTitle] = useState('');
  const [artistName, setArtistName] = useState('My Kafal Mix');
  const [albumType, setAlbumType] = useState<AlbumKind>('Album');
  const [releaseYear, setReleaseYear] = useState<number>(2026);
  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [selectedCoverUrl, setSelectedCoverUrl] = useState<string>('');
  const [customCoverInput, setCustomCoverInput] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  const likedSet = useMemo(() => new Set(likedTrackIds), [likedTrackIds]);

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    availableTracks.forEach((t) => map.set(t.id, t));
    return map;
  }, [availableTracks]);

  const selectedTracks = useMemo(
    () =>
      selectedTrackIds
        .map((id) => trackById.get(id))
        .filter((t): t is Track => Boolean(t)),
    [selectedTrackIds, trackById]
  );

  const getTrackArtUrl = (t: Track): string => {
    if (t.thumbnailUrl && t.thumbnailUrl.trim()) return t.thumbnailUrl.trim();
    if (t.youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(t.youtubeId.trim())) {
      return `https://i.ytimg.com/vi/${t.youtubeId.trim()}/hqdefault.jpg`;
    }
    return '';
  };

  // Build candidate covers from selected tracks first, then liked/library tracks
  const coverChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: { url: string; label: string }[] = [];
    const pool = [...selectedTracks, ...availableTracks];
    for (const track of pool) {
      const artUrl = getTrackArtUrl(track);
      if (!artUrl || seen.has(artUrl)) continue;
      seen.add(artUrl);
      list.push({ url: artUrl, label: track.title });
      if (list.length >= 12) break;
    }
    return list;
  }, [selectedTracks, availableTracks]);

  const effectiveCoverUrl =
    customCoverInput.trim() ||
    selectedCoverUrl ||
    (selectedTracks[0] ? getTrackArtUrl(selectedTracks[0]) : '') ||
    coverChoices[0]?.url ||
    '';

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...availableTracks].sort((a, b) => {
      const aSelected = selectedTrackIds.includes(a.id) ? 1 : 0;
      const bSelected = selectedTrackIds.includes(b.id) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      const aLiked = likedSet.has(a.id) ? 1 : 0;
      const bLiked = likedSet.has(b.id) ? 1 : 0;
      if (aLiked !== bLiked) return bLiked - aLiked;
      return a.title.localeCompare(b.title);
    });

    if (!q) return sorted.slice(0, 60);
    return sorted
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          (t.album || '').toLowerCase().includes(q) ||
          t.language.toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [availableTracks, likedSet, searchQuery, selectedTrackIds]);

  if (!isOpen) return null;

  const toggleTrack = (trackId: string) => {
    setSelectedTrackIds((prev) =>
      prev.includes(trackId)
        ? prev.filter((id) => id !== trackId)
        : [...prev, trackId]
    );
  };

  const moveTrack = (index: number, direction: -1 | 1) => {
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= selectedTrackIds.length) return;
    setSelectedTrackIds((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || selectedTrackIds.length === 0) return;

    const inferredLang =
      selectedTracks[0]?.language || defaultLanguage || 'Punjabi';

    onCreateAlbum({
      title: cleanTitle,
      artist: artistName.trim() || 'My Kafal Mix',
      albumType,
      coverUrl: effectiveCoverUrl,
      releaseYear: Number.isFinite(releaseYear) ? releaseYear : 2026,
      language: inferredLang,
      trackIds: selectedTrackIds,
    });

    // Reset form for next use
    setTitle('');
    setSelectedTrackIds([]);
    setSelectedCoverUrl('');
    setCustomCoverInput('');
    setSearchQuery('');
    onClose();
  };

  const canSubmit = title.trim().length > 0 && selectedTrackIds.length > 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Create Custom Album"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[92vh] sm:max-h-[88vh] rounded-t-3xl sm:rounded-3xl kafal-surface border border-[var(--border-ink)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border-ink)]/70 shrink-0">
          <div className="flex items-center gap-2">
            <Disc3 className="w-4 h-4 text-[#FF3B5C]" />
            <h2 className="font-display font-extrabold text-base kafal-text-primary">
              Create Custom Album
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close create custom album modal"
            className="w-10 h-10 rounded-full kafal-elevated flex items-center justify-center kafal-text-primary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
          {/* Top Identity + Cover Preview */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="w-28 h-28 rounded-2xl overflow-hidden shrink-0 border border-[var(--border-ink)] shadow-md bg-[var(--bg-elevated)] mx-auto sm:mx-0">
              {effectiveCoverUrl ? (
                <SafeCoverImage
                  src={effectiveCoverUrl}
                  alt={title || 'Custom Album Cover'}
                  title={title || 'Custom Album'}
                  artist={artistName}
                  className="w-full h-full"
                  imgClassName="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-1 kafal-text-muted">
                  <ImageIcon className="w-6 h-6" />
                  <span className="text-[10px] font-bold">Cover</span>
                </div>
              )}
            </div>

            <div className="flex-1 w-full space-y-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted mb-1">
                  Album Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Late Night Nanda Devi Drive"
                  className="w-full px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-ink)] text-sm font-semibold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted mb-1">
                    Artist / Curator
                  </label>
                  <input
                    type="text"
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="My Kafal Mix"
                    className="w-full px-3 py-2 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs font-semibold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted mb-1">
                    Format
                  </label>
                  <select
                    value={albumType}
                    onChange={(e) => setAlbumType(e.target.value as AlbumKind)}
                    className="w-full px-3 py-2 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs font-bold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
                  >
                    <option value="Album">Album</option>
                    <option value="EP">EP</option>
                    <option value="Single">Single</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted mb-1">
                    Year
                  </label>
                  <input
                    type="number"
                    min={1980}
                    max={2030}
                    value={releaseYear}
                    onChange={(e) =>
                      setReleaseYear(Number(e.target.value) || 2026)
                    }
                    className="w-full px-3 py-2 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs font-mono font-bold kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Cover Artwork Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted">
                Choose Album Cover
              </span>
              <span className="text-[11px] kafal-text-muted">
                Tap art or paste URL
              </span>
            </div>

            {coverChoices.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {coverChoices.map((choice) => {
                  const isActive =
                    !customCoverInput.trim() &&
                    effectiveCoverUrl === choice.url;
                  return (
                    <button
                      key={choice.url}
                      type="button"
                      onClick={() => {
                        setCustomCoverInput('');
                        setSelectedCoverUrl(choice.url);
                      }}
                      title={choice.label}
                      className={`relative w-12 h-12 aspect-square rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#FF3B5C] scale-105 shadow-md'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <SafeCoverImage
                        src={choice.url}
                        alt={choice.label}
                        title={choice.label}
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <input
              type="url"
              value={customCoverInput}
              onChange={(e) => setCustomCoverInput(e.target.value)}
              placeholder="Optional custom cover image URL (https://...)"
              className="w-full px-3 py-2 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
            />
          </div>

          {/* Selected Tracklist Order Preview */}
          {selectedTracks.length > 0 && (
            <div className="space-y-2 p-3 rounded-2xl kafal-elevated border border-[var(--border-ink)]/70">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-accent-text">
                  Track Order ({selectedTracks.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTrackIds([])}
                  className="text-[11px] font-bold kafal-text-muted hover:text-red-500 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                {selectedTracks.map((track, idx) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg kafal-surface border border-[var(--border-ink)]/50 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-bold text-[11px] kafal-accent-text shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-semibold kafal-text-primary truncate">
                        {track.title}
                      </span>
                      <span className="kafal-text-muted truncate hidden sm:inline">
                        · {track.artist}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTrack(idx, -1)}
                        className="w-7 h-7 rounded-md flex items-center justify-center kafal-text-muted hover:kafal-text-primary disabled:opacity-30 cursor-pointer"
                        aria-label="Move track up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedTracks.length - 1}
                        onClick={() => moveTrack(idx, 1)}
                        className="w-7 h-7 rounded-md flex items-center justify-center kafal-text-muted hover:kafal-text-primary disabled:opacity-30 cursor-pointer"
                        aria-label="Move track down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleTrack(track.id)}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-red-500 hover:bg-red-500/10 cursor-pointer"
                        aria-label={`Remove ${track.title}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Library Track Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] kafal-text-muted">
                Pick Tracks from Your Library *
              </span>
              <span className="text-[11px] font-semibold kafal-text-secondary">
                {selectedTrackIds.length} added
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 kafal-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs, artists, or languages..."
                className="w-full pl-9 pr-3 py-2 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs sm:text-sm kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]"
              />
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {filteredTracks.map((track) => {
                const selectedIndex = selectedTrackIds.indexOf(track.id);
                const isSelected = selectedIndex >= 0;
                const isLiked = likedSet.has(track.id);

                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => toggleTrack(track.id)}
                    className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#FF3B5C] bg-[#FF3B5C]/12'
                        : 'border-[var(--border-ink)]/50 kafal-card hover:border-[var(--accent-primary)]/40'
                    }`}
                  >
                    <div className="w-10 h-10 aspect-square rounded-lg overflow-hidden shrink-0 border border-[var(--border-ink)]/50">
                      <SafeCoverImage
                        src={getTrackArtUrl(track)}
                        videoId={track.youtubeId}
                        alt={track.title}
                        title={track.title}
                        artist={track.artist}
                        loading="lazy"
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs sm:text-sm font-bold kafal-text-primary truncate">
                          {track.title}
                        </p>
                        {isLiked && (
                          <Heart className="w-3 h-3 text-[#FF3B5C] fill-current shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] kafal-text-secondary truncate">
                        {track.artist} · {track.language}
                      </p>
                    </div>

                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-mono font-extrabold shrink-0 ${
                        isSelected
                          ? 'bg-[#FF3B5C] text-white '
                          : 'kafal-elevated kafal-text-muted'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Submit Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--border-ink)]/70 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-full kafal-elevated border border-[var(--border-ink)] text-xs sm:text-sm font-bold kafal-text-primary cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="min-h-[44px] px-5 py-2 rounded-full bg-[#FF3B5C] text-white  text-xs sm:text-sm font-extrabold shadow-md disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 transition-all cursor-pointer kafal-press"
          >
            Create & Save Album ({selectedTrackIds.length})
          </button>
        </div>
      </form>
    </div>
  );
};
