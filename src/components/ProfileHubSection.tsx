import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Globe2,
  Moon,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  getLanguageEntry,
  getTrackLanguageLabel,
  normalizeLanguageId,
} from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { LanguageMultiSelectPicker } from './LanguageMultiSelectPicker';

export interface ValidatedBackupPreview {
  exportedAt?: string;
  likedCount: number;
  playlistsCount: number;
  followedArtistsCount: number;
  historyCount: number;
  customSongNamesCount: number;
  languagesCount: number;
  customTracksCount: number;
}

export interface ParsedBackupResult {
  ok: boolean;
  error?: string;
  preview?: ValidatedBackupPreview;
  payload?: Record<string, unknown>;
}

interface ProfileHubSectionProps {
  selectedLanguages: LanguageId[];
  selectedArtists?: string[];
  allArtists?: ArtistProfile[];
  customLanguages: CustomLanguageEntry[];
  onChangeSelectedLanguages: (next: LanguageId[]) => void;
  onOpenArtistPicker?: () => void;
  onFinishedEditingLanguages?: () => void;
  onAddCustomLanguage: (
    name: string,
    nativeName?: string
  ) => CustomLanguageEntry | null;
  onRemoveCustomLanguage: (languageId: LanguageId) => void;
  allTracks: Track[];
  favorites: string[];
  recentTrackIds: string[];
  playCounts: Record<string, number>;
  followedArtists: ArtistProfile[];
  recentlyPlayedTracks: Track[];
  resolvedTheme: 'nanda-devi-light' | 'nanda-devi-dark';
  onSelectThemeMode: (mode: 'light' | 'dark') => void;
  dynamicThumbnailAccentEnabled: boolean;
  onToggleDynamicThumbnailAccent: () => void;
  onExportBackup: () => void;
  onParseBackupJson: (jsonText: string) => ParsedBackupResult;
  onApplyBackupPayload: (
    payload: Record<string, unknown>,
    mode: 'merge' | 'replace'
  ) => { ok: boolean; message: string };
  backupFeedback: { ok: boolean; message: string } | null;
  onDismissBackupFeedback: () => void;
  onOpenArtist: (artist: ArtistProfile) => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
}

export const ProfileHubSection: React.FC<ProfileHubSectionProps> = ({
  selectedLanguages,
  selectedArtists = [],
  allArtists = [],
  customLanguages,
  onChangeSelectedLanguages,
  onOpenArtistPicker,
  onFinishedEditingLanguages,
  onAddCustomLanguage,
  onRemoveCustomLanguage,
  allTracks,
  favorites,
  recentTrackIds,
  playCounts,
  followedArtists,
  recentlyPlayedTracks,
  resolvedTheme,
  onSelectThemeMode,
  dynamicThumbnailAccentEnabled,
  onToggleDynamicThumbnailAccent,
  onExportBackup,
  onParseBackupJson,
  onApplyBackupPayload,
  backupFeedback,
  onDismissBackupFeedback,
  onOpenArtist,
  onPlayTrack,
}) => {
  const [isLanguagePickerOpen, setIsLanguagePickerOpen] = useState(false);
  const [languagesModifiedWhileOpen, setLanguagesModifiedWhileOpen] =
    useState(false);
  const [languageGuardWarning, setLanguageGuardWarning] = useState<
    string | null
  >(null);

  const preferredArtistProfiles = useMemo(() => {
    const byId = new Map(allArtists.map((a) => [a.id, a]));
    return selectedArtists
      .map((id) => byId.get(id))
      .filter((a): a is ArtistProfile => Boolean(a));
  }, [allArtists, selectedArtists]);

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    preview: ValidatedBackupPreview;
    payload: Record<string, unknown>;
  } | null>(null);
  const [localImportError, setLocalImportError] = useState<string | null>(null);

  const normalizedSelected = useMemo(
    () =>
      Array.from(
        new Set(selectedLanguages.map((id) => normalizeLanguageId(id)))
      ),
    [selectedLanguages]
  );

  const activeLanguageChips = useMemo(
    () =>
      normalizedSelected.map((id) => {
        const entry = getLanguageEntry(id, customLanguages);
        return {
          id,
          label: entry?.name || entry?.shortLabel || id,
          nativeName:
            entry?.nativeName &&
            entry.nativeName.toLowerCase() !==
              (entry.name || '').toLowerCase()
              ? entry.nativeName
              : '',
        };
      }),
    [normalizedSelected, customLanguages]
  );

  // Compute Listening Snapshot strictly from localStorage-backed state
  const snapshot = useMemo(() => {
    const totalPlaySum = Object.values(playCounts).reduce(
      (sum, c) => sum + (Number.isFinite(c) ? c : 0),
      0
    );
    const totalPlays = Math.max(totalPlaySum, recentTrackIds.length);

    const artistWeights = new Map<string, number>();
    const languageWeights = new Map<string, number>();

    for (const track of allTracks) {
      const plays = playCounts[track.id] || 0;
      const isLiked = favorites.includes(track.id);
      const isRecent = recentTrackIds.includes(track.id);
      if (plays > 0 || isLiked || isRecent) {
        const score = plays * 3 + (isLiked ? 2 : 0) + (isRecent ? 1 : 0);
        const artistName = parseTrackEntities(track).primaryArtist;
        if (artistName) {
          artistWeights.set(
            artistName,
            (artistWeights.get(artistName) || 0) + score
          );
        }
        const langLabel = getTrackLanguageLabel(track);
        if (langLabel && langLabel !== 'Unmapped') {
          languageWeights.set(
            langLabel,
            (languageWeights.get(langLabel) || 0) + score
          );
        }
      }
    }

    const topArtistEntry = Array.from(artistWeights.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];
    const topLanguageEntry = Array.from(languageWeights.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];

    const primaryLanguage =
      topLanguageEntry?.[0] || activeLanguageChips[0]?.label || 'Not set';
    const topArtist =
      topArtistEntry?.[0] || followedArtists[0]?.name || 'No plays yet';

    return {
      totalPlays,
      vaultedTracks: favorites.length,
      topArtist,
      primaryLanguage,
    };
  }, [
    allTracks,
    playCounts,
    favorites,
    recentTrackIds,
    followedArtists,
    activeLanguageChips,
  ]);

  const handleRemoveLanguageChip = (langId: LanguageId) => {
    if (normalizedSelected.length <= 1) {
      setLanguageGuardWarning(
        'Keep at least 1 active language so Explore, Artists, and queues stay populated. Add another language first before removing this one.'
      );
      return;
    }
    setLanguageGuardWarning(null);
    onChangeSelectedLanguages(
      normalizedSelected.filter((id) => id !== langId)
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalImportError(null);
    setPendingImport(null);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const parsed = onParseBackupJson(text);
      if (!parsed.ok || !parsed.preview || !parsed.payload) {
        setLocalImportError(
          parsed.error || 'Invalid Kafal FM backup file.'
        );
        return;
      }
      setPendingImport({
        fileName: file.name,
        preview: parsed.preview,
        payload: parsed.payload,
      });
    };
    reader.onerror = () => {
      setLocalImportError('Could not read the selected JSON file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmImport = (mode: 'merge' | 'replace') => {
    if (!pendingImport) return;
    const result = onApplyBackupPayload(pendingImport.payload, mode);
    if (result.ok) {
      setPendingImport(null);
      setLocalImportError(null);
    } else {
      setLocalImportError(result.message);
    }
  };

  return (
    <div className="space-y-5">
      {/* ================================================================ */}
      {/* 1. MY LANGUAGES MANAGER                                          */}
      {/* ================================================================ */}
      <section
        aria-label="My Languages"
        className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text flex items-center gap-1.5">
              <Globe2 className="w-3.5 h-3.5" />
              <span>Language Hub</span>
            </p>
            <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
              My Languages
            </h2>
            <p className="text-xs kafal-text-secondary leading-relaxed">
              Changes update Explore mixes, Artists, and playback queues immediately.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isLanguagePickerOpen) {
                setIsLanguagePickerOpen(false);
                if (languagesModifiedWhileOpen) {
                  setLanguagesModifiedWhileOpen(false);
                  onFinishedEditingLanguages?.();
                }
              } else {
                setLanguagesModifiedWhileOpen(false);
                setIsLanguagePickerOpen(true);
              }
              setLanguageGuardWarning(null);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press shrink-0"
          >
            {isLanguagePickerOpen ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>{languagesModifiedWhileOpen ? 'Continue · Pick Artists' : 'Done'}</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Add / Edit Languages</span>
              </>
            )}
          </button>
        </div>

        {/* Active Language Interactive Chips */}
        <div
          aria-label="Active listening languages"
          className="flex items-center gap-2 flex-wrap"
        >
          {activeLanguageChips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 rounded-full bg-[var(--bg-active-card)] border border-[var(--accent-primary)]/40 text-xs font-semibold kafal-text-primary"
            >
              <span>{chip.label}</span>
              {chip.nativeName && (
                <span className="kafal-text-muted font-normal">
                  {chip.nativeName}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleRemoveLanguageChip(chip.id)}
                aria-label={`Remove ${chip.label}`}
                className="w-6 h-6 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>

        {languageGuardWarning && (
          <div
            role="alert"
            className="rounded-2xl px-3.5 py-2.5 bg-amber-500/12 border border-amber-500/35 flex items-start justify-between gap-2.5 text-xs text-amber-900 dark:text-amber-200"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p className="leading-relaxed">{languageGuardWarning}</p>
            </div>
            <button
              type="button"
              onClick={() => setLanguageGuardWarning(null)}
              aria-label="Dismiss language warning"
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Expandable Multi-Select Language Picker */}
        {isLanguagePickerOpen && (
          <div className="pt-3 border-t border-[var(--border-hairline)]">
            <LanguageMultiSelectPicker
              selectedLanguages={selectedLanguages}
              customLanguages={customLanguages}
              onChangeSelected={(next) => {
                setLanguageGuardWarning(null);
                setLanguagesModifiedWhileOpen(true);
                onChangeSelectedLanguages(next);
              }}
              showBulkActions={true}
              minSelected={1}
              onAddCustomLanguage={(name) => {
                setLanguagesModifiedWhileOpen(true);
                return onAddCustomLanguage(name);
              }}
              onRemoveCustomLanguage={(langId) => {
                setLanguagesModifiedWhileOpen(true);
                onRemoveCustomLanguage(langId);
              }}
              listMaxHeightClass="max-h-[300px]"
            />
          </div>
        )}

        {/* Preferred Artists Quick Row */}
        {onOpenArtistPicker && (
          <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Users className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold kafal-text-primary">
                  Preferred Artists ({preferredArtistProfiles.length})
                </p>
                {preferredArtistProfiles.length > 0 ? (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex items-center -space-x-1.5">
                      {preferredArtistProfiles.slice(0, 5).map((artist) => (
                        <ArtistPortraitAvatar
                          key={artist.id}
                          artist={artist}
                          name={artist.name}
                          sizeClass="w-6 h-6"
                          ringClass="ring-1 ring-[var(--bg-surface)]"
                        />
                      ))}
                    </div>
                    <span className="text-[11px] kafal-text-muted truncate">
                      {preferredArtistProfiles
                        .slice(0, 3)
                        .map((a) => a.name)
                        .join(', ')}
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] kafal-text-muted">
                    Pick artists to tailor Spotlight 2026 &amp; Fresh Drops.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenArtistPicker}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[#0F766E] dark:hover:border-[#2DD4BF] text-xs font-bold kafal-text-primary shrink-0 cursor-pointer kafal-press"
            >
              Edit Artists
            </button>
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* 2. LISTENING SNAPSHOT & QUICK APPEARANCE TOGGLES                 */}
      {/* ================================================================ */}
      <section
        aria-label="Listening Snapshot and Appearance"
        className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-0.5">
          <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
            Listening Insights
          </p>
          <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
            Listening Snapshot
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3.5 rounded-2xl kafal-elevated">
            <p className="text-[11px] font-semibold kafal-text-muted">
              Total Plays
            </p>
            <p className="font-display font-extrabold text-xl kafal-text-primary mt-1 kafal-tabular leading-tight">
              {snapshot.totalPlays}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl kafal-elevated">
            <p className="text-[11px] font-semibold kafal-text-muted">
              Vaulted Tracks
            </p>
            <p className="font-display font-extrabold text-xl kafal-text-primary mt-1 kafal-tabular leading-tight">
              {snapshot.vaultedTracks}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted">
              Top Artist
            </p>
            <p
              className="font-display font-extrabold text-sm sm:text-[15px] kafal-text-primary mt-1.5 truncate leading-tight"
              title={snapshot.topArtist}
            >
              {snapshot.topArtist}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted">
              Primary Language
            </p>
            <p
              className="font-display font-extrabold text-sm sm:text-[15px] kafal-accent-text mt-1.5 truncate leading-tight"
              title={snapshot.primaryLanguage}
            >
              {snapshot.primaryLanguage}
            </p>
          </div>
        </div>

        {/* Quick Theme & Dynamic Thumbnail Accent Controls */}
        <div className="pt-3 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Alpine Snow Light / Midnight Ridge Dark Toggle */}
          <div className="p-3 rounded-2xl bg-[var(--bg-elevated)]/70 border border-[var(--border-hairline)] space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold kafal-text-primary">
              <Palette className="w-3.5 h-3.5 kafal-accent-text" />
              <span>Theme Mode</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onSelectThemeMode('light')}
                aria-pressed={resolvedTheme === 'nanda-devi-light'}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors kafal-press ${
                  resolvedTheme === 'nanda-devi-light'
                    ? 'kafal-btn-primary shadow-xs'
                    : 'bg-[var(--bg-surface)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Alpine Snow</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectThemeMode('dark')}
                aria-pressed={resolvedTheme === 'nanda-devi-dark'}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors kafal-press ${
                  resolvedTheme === 'nanda-devi-dark'
                    ? 'kafal-btn-primary shadow-xs'
                    : 'bg-[var(--bg-surface)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Midnight Ridge</span>
              </button>
            </div>
          </div>

          {/* Dynamic Thumbnail Accent Toggle */}
          <div className="p-3 rounded-2xl bg-[var(--bg-elevated)]/70 border border-[var(--border-hairline)] flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold kafal-text-primary">
                <Sparkles className="w-3.5 h-3.5 kafal-accent-copper-text" />
                <span>Dynamic Thumbnail Accent</span>
              </div>
              <p className="text-[11px] kafal-text-muted leading-snug">
                Tint Now Playing &amp; mini-player from cover artwork.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={dynamicThumbnailAccentEnabled}
              aria-label="Toggle Dynamic Thumbnail Accent"
              onClick={onToggleDynamicThumbnailAccent}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                dynamicThumbnailAccentEnabled
                  ? 'bg-[var(--accent-primary)]'
                  : 'bg-[var(--border-ink)]/35'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  dynamicThumbnailAccentEnabled
                    ? 'translate-x-5'
                    : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Quick Links to Followed Artists & Recent Plays */}
        {(followedArtists.length > 0 || recentlyPlayedTracks.length > 0) && (
          <div className="pt-2.5 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            {followedArtists.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                  Followed Artists
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {followedArtists.slice(0, 4).map((artist) => (
                    <button
                      key={artist.id}
                      type="button"
                      onClick={() => onOpenArtist(artist)}
                      className="px-2.5 py-1 rounded-full kafal-elevated text-[11px] font-semibold kafal-text-primary hover:kafal-accent-text cursor-pointer truncate max-w-[150px]"
                    >
                      {artist.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {recentlyPlayedTracks.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                  Jump Back In
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {recentlyPlayedTracks.slice(0, 3).map((t) => {
                    const parsed = parseTrackEntities(t);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onPlayTrack(t, recentlyPlayedTracks)}
                        className="px-2.5 py-1 rounded-full kafal-elevated text-[11px] font-semibold kafal-text-primary hover:kafal-accent-text cursor-pointer truncate max-w-[165px]"
                      >
                        {parsed.cleanTitle || t.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* 3. DATA & BACKUP (JSON Export + Validated Merge/Replace Import)  */}
      {/* ================================================================ */}
      <section
        aria-label="Data and Backup"
        className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-1">
          <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
            Zero-Cost Local Portability
          </p>
          <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
            Data &amp; Backup
          </h3>
          <p className="text-xs kafal-text-secondary leading-relaxed">
            Export or restore your liked songs, custom playlists, followed artists, history, custom song titles, and language settings across devices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[42px] px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold inline-flex items-center gap-2 cursor-pointer kafal-press"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Export Backup (.json)</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-bold kafal-text-primary inline-flex items-center gap-2 cursor-pointer kafal-press"
          >
            <Upload className="w-4 h-4 kafal-accent-text shrink-0" />
            <span>Import / Restore (.json)</span>
          </button>
        </div>

        {/* Validated Merge vs Replace Confirmation Card */}
        {pendingImport && (
          <div
            role="region"
            aria-label="Confirm backup restore mode"
            className="rounded-2xl p-4 bg-[var(--bg-active-card)] border border-[var(--accent-primary)]/45 space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                  Backup Verified
                </p>
                <p className="text-sm font-bold kafal-text-primary truncate">
                  {pendingImport.fileName}
                </p>
                {pendingImport.preview.exportedAt && (
                  <p className="text-[11px] kafal-text-muted">
                    Saved{' '}
                    {new Date(
                      pendingImport.preview.exportedAt
                    ).toLocaleDateString()}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Cancel backup import"
                className="w-7 h-7 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center kafal-text-muted cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold kafal-text-secondary kafal-tabular">
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.likedCount} liked
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.playlistsCount} playlists
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.followedArtistsCount} artists
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.historyCount} history
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.customSongNamesCount} renamed
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                {pendingImport.preview.languagesCount} languages
              </span>
            </div>

            <p className="text-xs kafal-text-secondary leading-relaxed">
              Choose <strong>Merge</strong> to combine this backup with your current library, or <strong>Replace</strong> to overwrite your local data with this snapshot.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleConfirmImport('merge')}
                className="min-h-[38px] px-4 py-1.5 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer kafal-press"
              >
                Merge with Current
              </button>
              <button
                type="button"
                onClick={() => handleConfirmImport('replace')}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer kafal-press"
              >
                Replace All Data
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Validation / Read Error Banner */}
        {localImportError && (
          <div
            role="alert"
            className="rounded-2xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 border bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed font-medium">
                {localImportError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLocalImportError(null)}
              aria-label="Dismiss import error"
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Success / Status Feedback Banner */}
        {backupFeedback && !pendingImport && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-2xl px-3.5 py-2.5 text-xs flex items-start justify-between gap-2.5 border ${
              backupFeedback.ok
                ? 'kafal-sync-pill border-transparent'
                : 'bg-red-500/10 border-red-500/35 text-red-700 dark:text-red-300'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              {backupFeedback.ok ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed font-medium">
                {backupFeedback.message}
              </span>
            </div>
            <button
              type="button"
              onClick={onDismissBackupFeedback}
              aria-label="Dismiss backup notice"
              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
