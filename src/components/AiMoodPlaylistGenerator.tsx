import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Play,
  BookmarkPlus,
  Check,
  AlertCircle,
  Loader2,
  Download,
  RefreshCw,
  Pencil,
} from 'lucide-react';
import { RegionType, Track } from '../data/tracks';
import { TrackArtwork } from './TrackArtwork';

interface AiMoodPlaylistResult {
  playlistTitle: string;
  devanagariTitle: string;
  description: string;
  curatorNote: string;
  moodTags: string[];
  tracks: Track[];
  mode: 'ai' | 'local-keyword';
}

interface AiMoodPlaylistGeneratorProps {
  allTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onSelectTrack: (track: Track, customQueue?: Track[]) => void;
  onSavePlaylist: (playlist: {
    name: string;
    description: string;
    curatorNote?: string;
    moodTags?: string[];
    trackIds: string[];
  }) => void;
  onCachePlaylistOffline?: (tracks: Track[]) => Promise<void>;
}

const MOOD_PRESETS: Array<{
  keyword: string;
  label: string;
  hint: string;
}> = [
  { keyword: 'Jagar', label: 'Jagar', hint: 'Sacred spiritual & Dhol-Damau' },
  { keyword: 'Bansuri', label: 'Bansuri', hint: 'Flute & mountain pastoral' },
  { keyword: 'Upbeat', label: 'Upbeat', hint: 'High-energy Chholiya & dance' },
  { keyword: 'Khuded', label: 'Khuded', hint: 'Nostalgia & mountain longing' },
  { keyword: 'Wedding', label: 'Wedding', hint: 'Barat, Maangal & celebration' },
  { keyword: 'Roadtrip', label: 'Roadtrip', hint: 'Breezy Uttarakhand drive' },
  { keyword: 'Golden Classics', label: '90s Classics', hint: 'Evergreen cassette legends' },
];

const formatDuration = (secs: number): string => {
  if (!Number.isFinite(secs) || secs <= 0) return '3:30';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const AiMoodPlaylistGenerator: React.FC<AiMoodPlaylistGeneratorProps> = ({
  allTracks,
  currentTrack,
  isPlaying,
  onSelectTrack,
  onSavePlaylist,
  onCachePlaylistOffline,
}) => {
  const [moodInput, setMoodInput] = useState('Jagar & Bansuri Spiritual');
  const [regionFilter, setRegionFilter] = useState<RegionType | 'All'>('All');
  const [trackCount, setTrackCount] = useState<number>(8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generated, setGenerated] = useState<AiMoodPlaylistResult | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isCachingOffline, setIsCachingOffline] = useState(false);
  const [cachedNotice, setCachedNotice] = useState(false);

  // Editable custom Vault save metadata
  const [isEditingSaveMeta, setIsEditingSaveMeta] = useState(false);
  const [customSaveName, setCustomSaveName] = useState('');
  const [customSaveDescription, setCustomSaveDescription] = useState('');
  const [customSaveCuratorNote, setCustomSaveCuratorNote] = useState('');
  const [customSaveTagsInput, setCustomSaveTagsInput] = useState('');

  const syncEditableMetaFromResult = (result: AiMoodPlaylistResult) => {
    setCustomSaveName(result.playlistTitle);
    setCustomSaveDescription(result.description);
    setCustomSaveCuratorNote(result.curatorNote || '');
    setCustomSaveTagsInput(result.moodTags.join(', '));
    setIsEditingSaveMeta(false);
  };

  const trackLookupMap = useMemo(
    () => new Map(allTracks.map((t) => [t.id, t])),
    [allTracks]
  );

  // Clear or prune generated mix immediately when language-scoped `allTracks` changes
  useEffect(() => {
    setGenerated((prev) => {
      if (!prev) return null;
      const validTracks = prev.tracks.filter((t) => trackLookupMap.has(t.id));
      if (validTracks.length === 0) return null;
      if (validTracks.length === prev.tracks.length) return prev;
      return { ...prev, tracks: validTracks };
    });
  }, [trackLookupMap]);

  const runLocalKeywordMatch = (rawQuery: string) => {
    const q = rawQuery.trim().toLowerCase();
    const tokens = q
      .split(/[\s,+&/]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const pool =
      regionFilter === 'All'
        ? allTracks
        : allTracks.filter((t) => t.region === regionFilter);

    const scored = pool.map((track) => {
      const haystack = [
        track.title,
        track.devanagariTitle,
        track.artist,
        track.region,
        track.folkForm,
        track.era,
        track.culturalNote,
        ...(track.instruments || []),
        ...(track.moods || []),
        track.musicology?.raagInfluence || '',
        track.musicology?.folkFormDescription || '',
      ]
        .join(' ')
        .toLowerCase();

      let score = 0;
      for (const tok of tokens) {
        if (haystack.includes(tok)) score += 3;
      }
      if (q.includes('upbeat') || q.includes('dance') || q.includes('energetic')) {
        if ((track.musicology?.bpm || 100) >= 112) score += 4;
        if (track.moods.includes('wedding') || track.moods.includes('roadtrip')) {
          score += 2;
        }
      }
      if (q.includes('bansuri') || q.includes('flute') || q.includes('calm')) {
        if (track.instruments.some((i) => /bansuri|flute/i.test(i))) score += 4;
        if ((track.musicology?.bpm || 105) <= 108) score += 2;
      }
      if (q.includes('jagar') || q.includes('spiritual') || q.includes('devotional')) {
        if (track.moods.includes('jagar') || /jagar|maangal/i.test(track.folkForm)) {
          score += 5;
        }
      }
      if (q.includes('khuded') || q.includes('nostalg') || q.includes('sad')) {
        if (track.moods.includes('khuded')) score += 5;
      }
      return { track, score };
    });

    const matches = scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, trackCount)
      .map((item) => item.track);

    const finalTracks =
      matches.length > 0 ? matches : pool.slice(0, Math.min(trackCount, pool.length));

    const localResult: AiMoodPlaylistResult = {
      playlistTitle: `${rawQuery.trim() || 'Uttarakhand'} Keyword Mix`,
      devanagariTitle: `${rawQuery.trim() || 'पहाड़ी'} विशेष मिक्स`,
      description: `Offline catalog keyword match for "${rawQuery.trim()}" (${finalTracks.length} songs).`,
      curatorNote:
        'Curated directly from local catalog moods, folk forms, instrumentation, and tempo.',
      moodTags: tokens.slice(0, 4),
      tracks: finalTracks,
      mode: 'local-keyword',
    };
    setGenerated(localResult);
    syncEditableMetaFromResult(localResult);
    setErrorMessage(null);
    setSavedNotice(false);
    setCachedNotice(false);
  };

  const handleGenerate = async (overrideMood?: string) => {
    const query = (overrideMood ?? moodInput).trim();
    if (!query) {
      setErrorMessage('Enter an emotional mood or keyword such as Jagar, Bansuri, or Upbeat.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setSavedNotice(false);
    setCachedNotice(false);

    const candidatePool =
      regionFilter === 'All'
        ? allTracks
        : allTracks.filter((t) => t.region === regionFilter);

    const catalogPayload = candidatePool.slice(0, 110).map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      region: t.region,
      folkForm: t.folkForm,
      instruments: t.instruments,
      moods: t.moods,
      era: t.era,
      bpm: t.musicology?.bpm || 105,
      raagInfluence: t.musicology?.raagInfluence || '',
      culturalNote: t.culturalNote,
    }));

    try {
      const response = await fetch('/api/ai-mood-playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moodQuery: query,
          regionFilter,
          trackCount,
          catalog: catalogPayload,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data?.error || `Playlist service returned HTTP ${response.status}.`
        );
      }

      const rawIds: string[] = Array.isArray(data?.trackIds)
        ? data.trackIds.map((id: unknown) => String(id))
        : [];
      const resolvedTracks = rawIds
        .map((id) => trackLookupMap.get(id))
        .filter((t): t is Track => Boolean(t));

      if (resolvedTracks.length === 0) {
        throw new Error(
          'AI curator did not find matching track IDs for that prompt. Try broadening your mood keywords.'
        );
      }

      const aiResult: AiMoodPlaylistResult = {
        playlistTitle: data.playlistTitle || `${query} Uttarakhand Mix`,
        devanagariTitle: data.devanagariTitle || `${query} पहाड़ी प्लेलिस्ट`,
        description: data.description || `Curated for "${query}"`,
        curatorNote: data.curatorNote || '',
        moodTags: Array.isArray(data.moodTags) ? data.moodTags : [query],
        tracks: resolvedTracks,
        mode: 'ai',
      };
      setGenerated(aiResult);
      syncEditableMetaFromResult(aiResult);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to reach AI mood curation endpoint.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePresetClick = (keyword: string) => {
    setMoodInput(keyword);
    void handleGenerate(keyword);
  };

  return (
    <div className="kafal-card rounded-2xl p-3.5 sm:p-4 space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg kafal-btn-primary border-[1.5px] border-[var(--border-ink)] flex items-center justify-center shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider kafal-accent-text">
                Smart Mood Curation
              </span>
              <h3 className="font-display font-extrabold text-sm sm:text-base kafal-text-primary leading-tight">
                AI-Driven Mood Playlist Generator
              </h3>
            </div>
          </div>
          <p className="text-[11px] kafal-text-muted">
            Describe a Uttarakhand emotion, instrument, or vibe (e.g. Jagar, Bansuri, Upbeat, Khuded) to curate tracks directly from your catalog.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Region filter"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value as RegionType | 'All')}
            className="px-3 py-1.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs font-bold kafal-text-primary focus:outline-none cursor-pointer"
          >
            <option value="All">All Regions</option>
            <option value="Garhwali">Garhwali</option>
            <option value="Kumaoni">Kumaoni</option>
            <option value="Jaunsari">Jaunsari</option>
          </select>

          <select
            aria-label="Playlist length"
            value={trackCount}
            onChange={(e) => setTrackCount(Number(e.target.value))}
            className="px-3 py-1.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs font-bold kafal-text-primary focus:outline-none cursor-pointer"
          >
            <option value={6}>6 Songs</option>
            <option value={8}>8 Songs</option>
            <option value={12}>12 Songs</option>
          </select>
        </div>
      </div>

      {/* Emotional Keyword Presets */}
      <div className="flex flex-wrap gap-2">
        {MOOD_PRESETS.map((preset) => {
          const isSelected =
            moodInput.trim().toLowerCase() === preset.keyword.toLowerCase();
          return (
            <button
              key={preset.keyword}
              type="button"
              disabled={isGenerating}
              onClick={() => handlePresetClick(preset.keyword)}
              title={preset.hint}
              className={`px-3 py-1 rounded-xl text-xs font-bold kafal-tactile cursor-pointer disabled:opacity-60 ${
                isSelected
                  ? 'kafal-btn-primary'
                  : 'bg-[var(--bg-card)] kafal-text-primary'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Custom Prompt Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleGenerate();
        }}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={moodInput}
          onChange={(e) => setMoodInput(e.target.value)}
          placeholder="Try 'Sacred Jagar', 'Calm Bansuri flute', 'Upbeat dance folk'..."
          className="flex-1 px-4 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs sm:text-sm kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
        />
        <button
          type="submit"
          disabled={isGenerating}
          className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center justify-center gap-2 kafal-tactile cursor-pointer disabled:opacity-60 shrink-0"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Curating Mood...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate Playlist</span>
            </>
          )}
        </button>
      </form>

      {/* Transparent Error & Optional Offline Keyword Fallback */}
      {errorMessage && (
        <div className="p-3.5 rounded-2xl kafal-card-active space-y-2.5">
          <div className="flex items-start gap-2.5 text-xs kafal-text-primary">
            <AlertCircle className="w-4 h-4 kafal-highlight-text shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">AI Curation Unavailable</p>
              <p className="kafal-text-secondary">{errorMessage}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <button
              type="button"
              onClick={() => runLocalKeywordMatch(moodInput)}
              className="px-3.5 py-1.5 rounded-xl kafal-btn-primary text-[11px] font-bold kafal-tactile cursor-pointer"
            >
              Match Locally by Catalog Keywords
            </button>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-card)] kafal-text-primary text-[11px] font-bold kafal-tactile flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Generated Playlist Preview */}
      {generated && (() => {
        const parsedCustomTags = customSaveTagsInput
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean);
        const displayTitle = customSaveName.trim() || generated.playlistTitle;
        const displayDescription =
          customSaveDescription.trim() || generated.description;
        const displayCuratorNote = customSaveCuratorNote.trim();
        const displayTags =
          parsedCustomTags.length > 0 ? parsedCustomTags : generated.moodTags;

        const handleConfirmSaveToVault = () => {
          onSavePlaylist({
            name: displayTitle,
            description: displayDescription,
            curatorNote: displayCuratorNote || undefined,
            moodTags: displayTags,
            trackIds: generated.tracks.map((t) => t.id),
          });
          setSavedNotice(true);
          setIsEditingSaveMeta(false);
        };

        return (
          <div className="rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] p-4 space-y-4 animate-fade-in-up">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md kafal-feature-pill">
                    {generated.mode === 'ai' ? 'Curated Mix' : 'Keyword Match'} ·{' '}
                    {generated.tracks.length} Tracks
                  </span>
                  {displayTags.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-bold kafal-text-primary px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-ink)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <h4 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
                  {displayTitle}
                </h4>
                <p className="font-devanagari text-xs font-bold kafal-accent-text">
                  {generated.devanagariTitle}
                </p>
                <p className="text-xs kafal-text-secondary leading-relaxed">
                  {displayDescription}
                </p>
                {displayCuratorNote && (
                  <p className="text-[11px] kafal-text-muted italic">
                    {displayCuratorNote}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {generated.tracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onSelectTrack(generated.tracks[0], generated.tracks)
                    }
                    className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Mix</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIsEditingSaveMeta((prev) => !prev)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer ${
                    isEditingSaveMeta
                      ? 'kafal-feature-pill'
                      : 'bg-[var(--bg-card)] kafal-text-primary'
                  }`}
                  title="Customize playlist name, description, tags & note before saving"
                >
                  <Pencil className="w-3.5 h-3.5 kafal-accent-text" />
                  <span>{isEditingSaveMeta ? 'Hide Editor' : 'Customize'}</span>
                </button>

                <button
                  type="button"
                  disabled={savedNotice}
                  onClick={handleConfirmSaveToVault}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer ${
                    savedNotice
                      ? 'kafal-sync-pill'
                      : 'bg-[var(--bg-card)] kafal-text-primary'
                  }`}
                >
                  {savedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved to Vault</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5 kafal-accent-text" />
                      <span>Save to Vault</span>
                    </>
                  )}
                </button>

                {onCachePlaylistOffline && (
                  <button
                    type="button"
                    disabled={isCachingOffline || cachedNotice}
                    onClick={async () => {
                      setIsCachingOffline(true);
                      try {
                        await onCachePlaylistOffline(generated.tracks);
                        setCachedNotice(true);
                      } finally {
                        setIsCachingOffline(false);
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer ${
                      cachedNotice
                        ? 'kafal-feature-pill'
                        : 'bg-[var(--bg-card)] kafal-text-primary'
                    }`}
                    title="Download songs & cover art Blobs for offline playback"
                  >
                    {isCachingOffline ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                    ) : cachedNotice ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5 kafal-accent-text" />
                    )}
                    <span>
                      {isCachingOffline
                        ? 'Caching...'
                        : cachedNotice
                        ? 'Cached Offline'
                        : 'Cache Offline'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Custom Name & Metadata Save Editor */}
            {isEditingSaveMeta && (
              <div className="rounded-xl kafal-card p-3.5 space-y-3 border border-[var(--border-hairline)] animate-fade-in-up">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text">
                    Customize Vault Playlist Details
                  </p>
                  <button
                    type="button"
                    onClick={() => syncEditableMetaFromResult(generated)}
                    className="text-[11px] font-semibold kafal-text-muted hover:kafal-text-primary cursor-pointer"
                  >
                    Reset defaults
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold kafal-text-secondary">
                      Playlist Name
                    </span>
                    <input
                      type="text"
                      value={customSaveName}
                      onChange={(e) => {
                        setCustomSaveName(e.target.value);
                        setSavedNotice(false);
                      }}
                      placeholder="e.g. Evening Mountain Drive"
                      className="w-full px-3 py-2 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="text-[11px] font-bold kafal-text-secondary">
                      Mood Tags (comma-separated)
                    </span>
                    <input
                      type="text"
                      value={customSaveTagsInput}
                      onChange={(e) => {
                        setCustomSaveTagsInput(e.target.value);
                        setSavedNotice(false);
                      }}
                      placeholder="e.g. bansuri, chill, evening"
                      className="w-full px-3 py-2 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                    />
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold kafal-text-secondary">
                    Description
                  </span>
                  <input
                    type="text"
                    value={customSaveDescription}
                    onChange={(e) => {
                      setCustomSaveDescription(e.target.value);
                      setSavedNotice(false);
                    }}
                    placeholder="Short description shown in your Vault..."
                    className="w-full px-3 py-2 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[11px] font-bold kafal-text-secondary">
                    Curator Note (optional)
                  </span>
                  <input
                    type="text"
                    value={customSaveCuratorNote}
                    onChange={(e) => {
                      setCustomSaveCuratorNote(e.target.value);
                      setSavedNotice(false);
                    }}
                    placeholder="Add personal listening notes or occasion..."
                    className="w-full px-3 py-2 rounded-xl kafal-elevated text-xs kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                  />
                </label>

                <div className="flex justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={handleConfirmSaveToVault}
                    className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>Save with Custom Details</span>
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t-[1.5px] border-[var(--border-ink)]/15">
            {generated.tracks.map((track, idx) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <div
                  key={`${track.id}-${idx}`}
                  onClick={() => onSelectTrack(track, generated.tracks)}
                  className={`flex items-center justify-between gap-3 p-2.5 rounded-xl cursor-pointer transition-all ${
                    isCurrent ? 'kafal-card-active' : 'kafal-card'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[11px] font-mono tabular-nums kafal-text-muted w-4 shrink-0 text-right">
                      {idx + 1}
                    </span>
                    <TrackArtwork
                      trackId={track.id}
                      videoId={track.youtubeId}
                      thumbnailUrl={track.thumbnailUrl}
                      alt={track.title}
                      artist={track.artist}
                      isActive={isCurrent}
                      isPlaying={isCurrent && isPlaying}
                      showEqualizer={true}
                      className="w-11 h-11 rounded-lg border border-[var(--border-ink)] shrink-0"
                    />
                    <div className="min-w-0">
                      <h5
                        className={`font-display font-bold text-xs truncate ${
                          isCurrent ? 'kafal-highlight-text' : 'kafal-text-primary'
                        }`}
                      >
                        {track.title}
                      </h5>
                      <p className="font-devanagari text-[11px] kafal-accent-text truncate">
                        {track.devanagariTitle}
                      </p>
                      <p className="text-[10px] kafal-text-muted truncate font-mono tabular-nums">
                        {track.artist} · {track.folkForm} · {formatDuration(track.durationSeconds)}
                      </p>
                    </div>
                  </div>
                  <Play className="w-4 h-4 kafal-accent-text shrink-0" />
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}
    </div>
  );
};
