import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Globe2,
  Music,
  Play,
  Plus,
  Share2,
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
import { readListeningSignals } from '../utils/personalizationEngine';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { LanguageMultiSelectPicker } from './LanguageMultiSelectPicker';
import { SafeCoverImage } from './SafeCoverImage';
import { SpotifySyncPanel } from './SpotifySyncPanel';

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
  spotifySyncProps?: Omit<
    React.ComponentProps<typeof SpotifySyncPanel>,
    'compact' | 'onOpenOtherImportModal'
  >;
  onOpenOtherImportModal?: () => void;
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
  spotifySyncProps,
  onOpenOtherImportModal,
}) => {
  const [isLanguagePickerOpen, setIsLanguagePickerOpen] = useState(false);
  const [languagesModifiedWhileOpen, setLanguagesModifiedWhileOpen] =
    useState(false);
  const [languageGuardWarning, setLanguageGuardWarning] = useState<
    string | null
  >(null);
  const [recapCopied, setRecapCopied] = useState(false);

  const preferredArtistProfiles = useMemo(() => {
    const byId = new Map(allArtists.map((a) => [a.id, a]));
    return selectedArtists
      .map((id) => byId.get(id))
      .filter((a): a is ArtistProfile => Boolean(a));
  }, [allArtists, selectedArtists]);

  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const recentStripRef = useRef<HTMLDivElement | null>(null);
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

  // Compute accurate Listening Statistics & Monthly Recap from real recorded playback events
  const snapshot = useMemo(() => {
    const signals = readListeningSignals();
    const now = new Date();
    const monthStartMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    const totalPlaySum = Object.values(playCounts).reduce(
      (sum, c) => sum + (Number.isFinite(c) && c > 0 ? c : 0),
      0
    );
    const hasHistory = totalPlaySum > 0 || recentTrackIds.length > 0;

    let estimatedSeconds = 0;
    let countedPlayEvents = 0;
    let monthPlays = 0;
    const artistWeights = new Map<string, number>();
    const artistPlays = new Map<string, number>();
    const languageWeights = new Map<string, number>();
    const genreWeights = new Map<string, number>();
    const activeDays = new Set<string>();
    let topTrackCandidate: { track: Track; score: number; plays: number } | null =
      null;
    const topTrackRows: Array<{ track: Track; plays: number }> = [];

    for (const track of allTracks) {
      const plays = Math.max(0, Number(playCounts[track.id]) || 0);
      const isRecent = recentTrackIds.includes(track.id);
      const lastTs = signals.lastPlayedAt[track.id] || 0;

      if (lastTs >= monthStartMs) {
        monthPlays += Math.max(1, plays);
        activeDays.add(new Date(lastTs).toDateString());
      }

      if (plays > 0) {
        estimatedSeconds += plays * (track.durationSeconds || 210);
        countedPlayEvents += plays;
        topTrackRows.push({ track, plays });
      }

      if (plays > 0 || isRecent) {
        const weight = plays > 0 ? plays : 1;
        if (
          !topTrackCandidate ||
          plays > topTrackCandidate.plays ||
          (plays === topTrackCandidate.plays && isRecent)
        ) {
          topTrackCandidate = { track, score: weight, plays };
        }
        const artistName = parseTrackEntities(track).primaryArtist;
        if (artistName) {
          artistWeights.set(artistName, (artistWeights.get(artistName) || 0) + weight);
          artistPlays.set(artistName, (artistPlays.get(artistName) || 0) + plays);
        }
        const langLabel = getTrackLanguageLabel(track);
        if (langLabel && langLabel !== 'Unmapped') {
          languageWeights.set(langLabel, (languageWeights.get(langLabel) || 0) + weight);
        }
        const genreLabel = track.folkForm || track.era || '';
        if (genreLabel) {
          genreWeights.set(genreLabel, (genreWeights.get(genreLabel) || 0) + weight);
        }
      }
    }

    if (countedPlayEvents === 0 && recentTrackIds.length > 0) {
      estimatedSeconds = recentTrackIds.length * 210;
    }
    const totalMinutes = Math.round(estimatedSeconds / 60);

    const sortedArtists = Array.from(artistWeights.entries()).sort(
      (a, b) => b[1] - a[1]
    );
    const maxArtistWeight = sortedArtists[0]?.[1] || 1;
    const artistByName = new Map(
      allArtists.map((a) => [a.name.trim().toLowerCase(), a])
    );

    const topArtists = sortedArtists.slice(0, 3).map(([name, weight]) => ({
      name,
      weight,
      plays: artistPlays.get(name) || 0,
      percent: Math.max(12, Math.round((weight / maxArtistWeight) * 100)),
      profile: artistByName.get(name.trim().toLowerCase()),
    }));

    const topTracks = topTrackRows
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 3);

    const topLanguages = Array.from(languageWeights.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([label]) => label);

    const topGenreEntry = Array.from(genreWeights.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0];

    const primaryLanguage = topLanguages[0] || '—';
    const topArtist = sortedArtists[0]?.[0] || '—';
    const topGenre = topGenreEntry?.[0] || '—';

    const monthLabel = now.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const totalPlays = totalPlaySum > 0 ? totalPlaySum : recentTrackIds.length;
    const tod = signals.timeOfDayPlays;
    const totalTod = tod.morning + tod.afternoon + tod.evening + tod.night;

    return {
      hasHistory,
      monthLabel,
      monthPlays,
      activeDaysCount: activeDays.size,
      totalPlays,
      totalMinutes,
      likedSongs: favorites.length,
      followedCount: followedArtists.length,
      topArtist,
      topGenre,
      topArtists,
      topTracks,
      topTrack: topTrackCandidate,
      topLanguages,
      primaryLanguage,
      timeOfDay: tod,
      totalTod,
    };
  }, [
    allTracks,
    allArtists,
    playCounts,
    favorites,
    recentTrackIds,
    followedArtists,
  ]);

  const handleShareOrCopyRecap = async () => {
    const topTrackLabel = snapshot.topTrack
      ? parseTrackEntities(snapshot.topTrack.track).cleanTitle
      : 'None yet';
    const lines = [
      `Kafal FM · ${snapshot.monthLabel} Recap`,
      `Plays: ${snapshot.totalPlays} · Minutes: ${snapshot.totalMinutes}`,
      `Most Played Artist: ${snapshot.topArtist}`,
      `Most Played Genre: ${snapshot.topGenre}`,
      `Top Track: ${topTrackLabel}`,
      `Favorite Languages: ${snapshot.topLanguages.join(', ') || 'None yet'}`,
    ];
    const summaryText = lines.join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Kafal FM ${snapshot.monthLabel} Recap`,
          text: summaryText,
        });
        return;
      } catch {
        // User cancelled or share unavailable — fall through to clipboard copy
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(summaryText).catch(() => {});
    }
    setRecapCopied(true);
    window.setTimeout(() => setRecapCopied(false), 2200);
  };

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

  const heroBackdropTrack =
    snapshot.topTrack?.track || recentlyPlayedTracks[0] || allTracks[0] || null;
  const heroRecentStripTracks = useMemo(() => {
    const base =
      recentlyPlayedTracks.length > 0
        ? recentlyPlayedTracks
        : snapshot.topTracks.length > 0
          ? snapshot.topTracks.map((r) => r.track)
          : allTracks.slice(0, 10);
    const seen = new Set<string>();
    const unique: Track[] = [];
    for (const t of base) {
      if (!seen.has(t.id)) {
        seen.add(t.id);
        unique.push(t);
      }
      if (unique.length >= 12) break;
    }
    return unique;
  }, [recentlyPlayedTracks, snapshot.topTracks, allTracks]);

  const scrollRecentStrip = (direction: -1 | 1) => {
    const el = recentStripRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 220, behavior: 'smooth' });
  };

  return (
    <div className="space-y-5">
      {/* ================================================================ */}
      {/* 0. GLASSMORPHIC PROFILE HERO CARD (REFERENCE SHEET STYLE)        */}
      {/* ================================================================ */}
      <section
        aria-label="Kafal FM Profile Summary"
        className="relative w-full rounded-[32px] overflow-hidden bg-[#141417] text-white border border-black/[0.08] dark:border-white/[0.1] shadow-[0_22px_52px_-18px_rgba(9,9,11,0.34)] dark:shadow-[0_26px_60px_-16px_rgba(0,0,0,0.82)]"
      >
        {/* Soft Blurred Album Artwork Backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden pointer-events-none select-none"
        >
          {heroBackdropTrack ? (
            <SafeCoverImage
              trackId={heroBackdropTrack.id}
              videoId={heroBackdropTrack.youtubeId}
              src={heroBackdropTrack.thumbnailUrl}
              title={heroBackdropTrack.title}
              alt=""
              variant="backdrop"
              enableRecovery={false}
              className="w-full h-full"
              imgClassName="w-full h-full object-cover object-center scale-125 blur-2xl opacity-55"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#FF3B5C]/35 via-[#18181D] to-[#09090B]" />
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(16, 16, 20, 0.36) 0%, rgba(12, 12, 16, 0.72) 52%, rgba(9, 9, 11, 0.94) 100%)',
            }}
          />
        </div>

        <div className="relative z-10 p-5 sm:p-6 space-y-5">
          {/* Subtle Sheet Grabber Handle */}
          <div className="flex justify-center">
            <span
              aria-hidden="true"
              className="w-10 h-1 rounded-full bg-white/40"
            />
          </div>

          {/* Display Title + Right Circular Action Controls */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <h1 className="font-display font-bold text-[30px] sm:text-[34px] tracking-tight text-white leading-[1.05]">
                Your Studio
              </h1>
              <p className="text-[12.5px] font-medium text-white/75 truncate">
                Kafal FM · {activeLanguageChips.length}{' '}
                {activeLanguageChips.length === 1 ? 'language' : 'languages'}
                {snapshot.topArtist && snapshot.topArtist !== '—'
                  ? ` · Top: ${snapshot.topArtist}`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {snapshot.hasHistory && (
                <button
                  type="button"
                  onClick={() => void handleShareOrCopyRecap()}
                  aria-label="Share monthly recap"
                  title="Share Recap"
                  className="w-11 h-11 rounded-full bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  {recapCopied ? (
                    <Check className="w-[18px] h-[18px] text-[#FF6B81]" />
                  ) : (
                    <Share2 className="w-[18px] h-[18px]" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setLanguagesModifiedWhileOpen(false);
                  setIsLanguagePickerOpen(true);
                  setLanguageGuardWarning(null);
                }}
                aria-label="Add or edit listening languages"
                title="Edit Languages"
                className="w-11 h-11 rounded-full bg-white text-[#09090B] hover:bg-white/90 flex items-center justify-center transition-colors cursor-pointer active:scale-95 shadow-md"
              >
                <Globe2 className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>

          {/* Signature 3-Column Unboxed Tabular Stats Row */}
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <p className="font-display font-bold text-2xl sm:text-[26px] text-white tabular-nums leading-none">
                {snapshot.likedSongs}
              </p>
              <p className="text-[12px] font-medium text-white/65 mt-1">
                Likes
              </p>
            </div>
            <div>
              <p className="font-display font-bold text-2xl sm:text-[26px] text-white tabular-nums leading-none">
                {snapshot.followedCount}
              </p>
              <p className="text-[12px] font-medium text-white/65 mt-1">
                Following
              </p>
            </div>
            <div>
              <p className="font-display font-bold text-2xl sm:text-[26px] text-white tabular-nums leading-none">
                {snapshot.totalPlays}
              </p>
              <p className="text-[12px] font-medium text-white/65 mt-1">
                Plays
              </p>
            </div>
          </div>

          {/* Compact Active Language Tags */}
          {activeLanguageChips.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {activeLanguageChips.slice(0, 5).map((chip) => (
                <span
                  key={chip.id}
                  className="px-2.5 py-1 rounded-full bg-white/12 backdrop-blur-md border border-white/12 text-[11px] font-semibold text-white/90 whitespace-nowrap"
                >
                  {chip.label}
                </span>
              ))}
              {activeLanguageChips.length > 5 && (
                <span className="text-[11px] font-medium text-white/65 pl-1">
                  +{activeLanguageChips.length - 5} more
                </span>
              )}
            </div>
          )}

          {/* Horizontal Mini Rounded-Square Artwork Strip + Circular Arrows */}
          {heroRecentStripTracks.length > 0 && (
            <div className="space-y-3 pt-1">
              <div
                ref={recentStripRef}
                className="flex items-center gap-2.5 overflow-x-auto no-scrollbar -mx-1 px-1"
              >
                {heroRecentStripTracks.map((t) => {
                  const parsed = parseTrackEntities(t);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onPlayTrack(t, heroRecentStripTracks)}
                      aria-label={`Play ${parsed.cleanTitle || t.title}`}
                      className="group relative w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-[18px] overflow-hidden shrink-0 ring-1 ring-white/15 cursor-pointer transition-transform duration-150 hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
                    >
                      <SafeCoverImage
                        trackId={t.id}
                        videoId={t.youtubeId}
                        src={t.thumbnailUrl}
                        title={parsed.cleanTitle || t.title}
                        artist={parsed.primaryArtist}
                        alt={parsed.cleanTitle || t.title}
                        variant="tile"
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover object-center"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center transition-colors"
                      >
                        <Play className="w-5 h-5 text-white fill-current opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollRecentStrip(-1)}
                  aria-label="Scroll recent tracks left"
                  className="w-9 h-9 rounded-full bg-white/16 hover:bg-white/26 text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRecentStrip(1)}
                  aria-label="Scroll recent tracks right"
                  className="w-9 h-9 rounded-full bg-white/16 hover:bg-white/26 text-white flex items-center justify-center transition-colors cursor-pointer active:scale-95"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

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
              <Users className="w-4 h-4 text-[#FF3B5C] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold kafal-text-primary">
                  Preferred Artists ({preferredArtistProfiles.length})
                  <span className="font-medium kafal-text-muted"> · Discovery seeds</span>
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
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[#FF3B5C] text-xs font-bold kafal-text-primary shrink-0 cursor-pointer kafal-press"
            >
              Edit Artists
            </button>
          </div>
        )}
      </section>

      {/* ================================================================ */}
      {/* 2. LISTENING STATISTICS & MONTHLY RECAP                          */}
      {/* ================================================================ */}
      <section
        aria-label="Listening Statistics and Monthly Recap"
        className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4 overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-400">
              {snapshot.monthLabel} Recap
            </p>
            <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary truncate">
              Listening Statistics
            </h2>
          </div>
          {snapshot.hasHistory && (
            <button
              type="button"
              onClick={() => void handleShareOrCopyRecap()}
              className="min-h-[36px] px-3 rounded-full kafal-elevated border border-[var(--border-hairline)] hover:border-pink-400/50 text-xs font-semibold kafal-text-primary inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
            >
              {recapCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-pink-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                    <Share2 className="w-3.5 h-3.5 text-purple-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-purple-400" />
                  )}
                  <span>Share Recap</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Core Live Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted truncate">
              Total Plays
            </p>
            <p className="font-display font-extrabold text-xl kafal-text-primary mt-1 kafal-tabular leading-tight">
              {snapshot.totalPlays}
            </p>
          </div>

          <div className="p-3 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted truncate">
              Minutes Listened
            </p>
            <p className="font-display font-extrabold text-xl kafal-text-primary mt-1 kafal-tabular leading-tight">
              {snapshot.totalMinutes}
            </p>
          </div>

          <div className="p-3 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted truncate">
              Most Played Artist
            </p>
            <p
              className="font-display font-extrabold text-xs sm:text-sm text-purple-400 mt-1.5 truncate leading-tight"
              title={snapshot.topArtist}
            >
              {snapshot.topArtist}
            </p>
          </div>

          <div className="p-3 rounded-2xl kafal-elevated min-w-0">
            <p className="text-[11px] font-semibold kafal-text-muted truncate">
              Most Played Genre
            </p>
            <p
              className="font-display font-extrabold text-xs sm:text-sm text-pink-400 mt-1.5 truncate leading-tight"
              title={snapshot.topGenre}
            >
              {snapshot.topGenre}
            </p>
          </div>
        </div>

        {/* Empty state when genuinely no playback history exists */}
        {!snapshot.hasHistory ? (
          <div className="rounded-2xl kafal-elevated border border-dashed border-[var(--border-hairline)] p-6 text-center space-y-2">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-purple-500/12 flex items-center justify-center">
              <Music className="w-5 h-5 text-purple-400" />
            </div>
            <p className="text-sm font-bold kafal-text-primary">
              No listening history yet
            </p>
            <p className="text-xs kafal-text-muted max-w-xs mx-auto leading-relaxed">
              Play songs across Explore or Media Player to build your real {snapshot.monthLabel} recap, top artists, and listening activity.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-br from-purple-600/[0.1] via-pink-500/[0.06] to-transparent border border-purple-400/20 p-4 space-y-4">
            {/* Monthly Summary Chips */}
            <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold kafal-text-secondary">
              <span className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] kafal-tabular">
                {snapshot.monthPlays} plays recorded this month
              </span>
              {snapshot.activeDaysCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] kafal-tabular">
                  {snapshot.activeDaysCount} active {snapshot.activeDaysCount === 1 ? 'day' : 'days'}
                </span>
              )}
              {snapshot.topLanguages.length > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] truncate max-w-full">
                  Languages: {snapshot.topLanguages.join(', ')}
                </span>
              )}
            </div>

            {snapshot.topTrack && (
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-pink-400">
                    Most Played Song
                  </p>
                  <p className="font-display text-sm sm:text-[15px] font-bold kafal-text-primary truncate mt-0.5">
                    {parseTrackEntities(snapshot.topTrack.track).cleanTitle}
                  </p>
                  <p className="text-[11px] kafal-text-muted truncate">
                    {parseTrackEntities(snapshot.topTrack.track).displayArtistLine}
                    {snapshot.topTrack.plays > 0
                      ? ` · ${snapshot.topTrack.plays} plays`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onPlayTrack(snapshot.topTrack!.track, recentlyPlayedTracks)
                  }
                  aria-label="Play top track"
                  className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-600 to-pink-500 text-white flex items-center justify-center shadow-md cursor-pointer shrink-0 active:scale-95 transition-transform"
                >
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </button>
              </div>
            )}

            {snapshot.topArtists.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                  Top Artists
                </p>
                {snapshot.topArtists.map((entry, idx) => (
                  <div key={entry.name} className="flex items-center gap-3">
                    <span className="text-[11px] font-bold kafal-text-muted w-3 kafal-tabular">
                      {idx + 1}
                    </span>
                    {entry.profile && (
                      <ArtistPortraitAvatar
                        artist={entry.profile}
                        name={entry.name}
                        photoVideoId={entry.profile.photoVideoId}
                        sizeClass="w-8 h-8"
                        roundedClass="rounded-full"
                        ringClass="ring-1 ring-black/10 dark:ring-white/10"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold kafal-text-primary truncate">
                          {entry.name}
                        </span>
                        {entry.plays > 0 && (
                          <span className="text-[11px] kafal-text-muted kafal-tabular shrink-0">
                            {entry.plays} plays
                          </span>
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
                          style={{ width: `${entry.percent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Real Time-of-Day Listening Activity */}
            {snapshot.totalTod > 0 && (
              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                  Listening Activity
                </p>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      { key: 'morning', label: 'Morning', value: snapshot.timeOfDay.morning },
                      { key: 'afternoon', label: 'Afternoon', value: snapshot.timeOfDay.afternoon },
                      { key: 'evening', label: 'Evening', value: snapshot.timeOfDay.evening },
                      { key: 'night', label: 'Night', value: snapshot.timeOfDay.night },
                    ] as const
                  ).map((bucket) => {
                    const pct = Math.round((bucket.value / Math.max(1, snapshot.totalTod)) * 100);
                    return (
                      <div key={bucket.key} className="rounded-xl bg-[var(--bg-card)]/70 p-2 space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[10px] font-semibold kafal-text-secondary truncate">
                          {bucket.label}
                        </p>
                        <p className="text-[10px] font-mono kafal-text-muted kafal-tabular">
                          {pct}%
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Quick Links to Followed Artists & Recent Plays */}
        {(followedArtists.length > 0 || recentlyPlayedTracks.length > 0) && (
          <div className="pt-2.5 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-2 gap-3">
            {followedArtists.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                  Followed Artists ({followedArtists.length})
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
      {/* 2B. SPOTIFY PLAYLIST & TASTE SYNC                                */}
      {/* ================================================================ */}
      {spotifySyncProps && (
        <SpotifySyncPanel
          {...spotifySyncProps}
          onOpenOtherImportModal={onOpenOtherImportModal}
        />
      )}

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
