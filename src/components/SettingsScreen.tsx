import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardCopy,
  Clock,
  Download,
  FileText,
  Globe2,
  HardDrive,
  Keyboard,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  Volume2,
  Wifi,
} from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  normalizeLanguageId,
} from '../data/multiLanguageCatalog';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { LanguageMultiSelectPicker } from './LanguageMultiSelectPicker';
import { SleepTimerMode } from './PlayerOptionsSheet';
import { AudioPipelineSheet } from './AudioPipelineSheet';
import { EqualizerPreset } from '../utils/audioEqualizer';
import {
  AudioSourceFilterMode,
  BottomNavStyle,
  CornerRadiusScale,
  LocalStorageBreakdown,
  StreamQualityMode,
  ThemePreference,
  formatStorageBytes,
  inspectLocalStorageUsage,
} from '../utils/settingsStorage';
import { useAccentTheme } from '../utils/accentTheme';
import {
  AudioDspRuntimeStatus,
  AudioDspSettings,
  readAudioDspSettings,
  sharedAudioDspEngine,
  subscribeAudioDspSettings,
} from '../services/audioDspEngine';
import { audioEngine } from '../playback/audioEngine';
import { useAudioEngine } from '../playback/useAudioEngine';

interface SettingsScreenProps {
  // 1. Listening Languages & Preferred Artists
  selectedLanguages: LanguageId[];
  selectedArtists: string[];
  allArtists: ArtistProfile[];
  customLanguages: CustomLanguageEntry[];
  onChangeSelectedLanguages: (next: LanguageId[]) => void;
  onUpdateLanguagesAndPickArtists: (next: LanguageId[]) => void;
  onOpenArtistPicker: () => void;
  onAddCustomLanguage: (
    name: string,
    nativeName?: string
  ) => CustomLanguageEntry | null;
  onRemoveCustomLanguage: (languageId: LanguageId) => void;

  // 2. Appearance (Single Matched Light/Dark Theme Pair)
  themePreference: ThemePreference;
  resolvedTheme: 'nanda-devi-light' | 'nanda-devi-dark';
  onChangeThemePreference: (pref: ThemePreference) => void;
  bottomNavStyle?: BottomNavStyle;
  onChangeBottomNavStyle?: (style: BottomNavStyle) => void;
  cornerRadius?: CornerRadiusScale;
  onChangeCornerRadius?: (scale: CornerRadiusScale) => void;
  regionAccentTintEnabled?: boolean;
  onToggleRegionAccentTint?: () => void;
  dynamicThumbnailAccentEnabled?: boolean;
  onToggleDynamicThumbnailAccent?: () => void;
  activeTintLabel?: string;

  // 3. Audio & Streaming Quality + Multi-Source Catalog Filter + Equalizer
  streamQuality: StreamQualityMode;
  onChangeStreamQuality: (mode: StreamQualityMode) => void;
  audioSourceFilter: AudioSourceFilterMode;
  onChangeAudioSourceFilter: (mode: AudioSourceFilterMode) => void;
  copyrightFreeSourceCounts?: {
    cc0: number;
    audius: number;
    archive: number;
    total: number;
  };
  onRefreshCopyrightFree?: () => void;
  eqPreset: EqualizerPreset;
  onOpenEqualizer: () => void;
  backgroundPlayEnabled: boolean;
  onToggleBackgroundPlay: () => void;
  crossfadeEnabled: boolean;
  onToggleCrossfade: () => void;

  // 4. Sleep Timer
  sleepTimerMode: SleepTimerMode;
  sleepTimeRemainingSec: number | null;
  isSleepFadingOut: boolean;
  onSelectSleepTimer: (mode: SleepTimerMode) => void;

  // 5. Offline & Local Storage
  offlineCachedCount: number;
  totalThumbnailBlobBytes: number;
  favoritesCount: number;
  isRefreshingCatalog?: boolean;
  onRefreshCatalogAndClearStaleCache: () => void;
  onClearCachedMetadata: () => void;
  onResetAllPreferences: () => void;

  // 6. Local Personalization & Privacy Controls
  onResetRecommendations?: () => void;
  onClearPersonalizationHistory?: () => void;
  onClearArtworkCache?: () => void;

  // 7. Playback Diagnostics
  playbackLogCount?: number;
  onCopyPlaybackLog?: () => Promise<boolean>;
  onClearPlaybackLog?: () => void;

  // 8. Full Library Backup (JSON)
  onExportBackup?: () => void;
  onImportBackupJson?: (jsonText: string) => { ok: boolean; message: string };
}

const SLEEP_TIMER_PRESETS: Array<{
  id: SleepTimerMode;
  label: string;
  shortNote: string;
}> = [
  { id: 'off', label: 'Off', shortNote: 'Continuous' },
  { id: 15, label: '15 min', shortNote: 'Quick rest' },
  { id: 30, label: '30 min', shortNote: 'Power nap' },
  { id: 45, label: '45 min', shortNote: 'Evening unwind' },
  { id: 60, label: '60 min', shortNote: 'Full hour' },
  {
    id: 'end-of-song',
    label: 'End of Current Track',
    shortNote: 'Finish song',
  },
];

function formatCountdownClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  }
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

interface M3SwitchProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  description: string;
  id: string;
}

const M3SwitchRow: React.FC<M3SwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  id,
}) => (
  <button
    type="button"
    id={id}
    role="switch"
    aria-checked={checked}
    onClick={onChange}
    className="w-full flex items-center justify-between gap-4 py-3 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xl"
  >
    <div className="min-w-0">
      <p className="text-sm font-semibold kafal-text-primary leading-snug">
        {label}
      </p>
      <p className="text-xs kafal-text-secondary mt-0.5 leading-relaxed">
        {description}
      </p>
    </div>
    <span
      aria-hidden="true"
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 ${
        checked
          ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
          : 'bg-[var(--bg-elevated)] border-[var(--border-ink)]'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ${
          checked
            ? 'translate-x-6 bg-white dark:bg-[#0c161d]'
            : 'translate-x-1 bg-[var(--text-secondary)]'
        }`}
      />
    </span>
  </button>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  selectedLanguages,
  selectedArtists,
  allArtists,
  customLanguages,
  onChangeSelectedLanguages,
  onUpdateLanguagesAndPickArtists,
  onOpenArtistPicker,
  onAddCustomLanguage,
  onRemoveCustomLanguage,
  themePreference,
  resolvedTheme,
  onChangeThemePreference,
  bottomNavStyle,
  onChangeBottomNavStyle,
  cornerRadius,
  onChangeCornerRadius,
  regionAccentTintEnabled,
  onToggleRegionAccentTint,
  dynamicThumbnailAccentEnabled,
  onToggleDynamicThumbnailAccent,
  activeTintLabel,
  streamQuality,
  onChangeStreamQuality,
  audioSourceFilter,
  onChangeAudioSourceFilter,
  copyrightFreeSourceCounts,
  onRefreshCopyrightFree,
  eqPreset,
  onOpenEqualizer,
  backgroundPlayEnabled,
  onToggleBackgroundPlay,
  crossfadeEnabled,
  onToggleCrossfade,
  sleepTimerMode,
  sleepTimeRemainingSec,
  isSleepFadingOut,
  onSelectSleepTimer,
  offlineCachedCount,
  totalThumbnailBlobBytes,
  favoritesCount,
  isRefreshingCatalog = false,
  onRefreshCatalogAndClearStaleCache,
  onClearCachedMetadata,
  onResetAllPreferences,
  onResetRecommendations,
  onClearPersonalizationHistory,
  onClearArtworkCache,
  playbackLogCount,
  onCopyPlaybackLog,
  onClearPlaybackLog,
  onExportBackup,
  onImportBackupJson,
}) => {
  const [confirmPrivacyAction, setConfirmPrivacyAction] = useState<
    null | 'history' | 'recommendations' | 'artwork'
  >(null);
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupStatus, setBackupStatus] = useState<{
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);
  const playbackEngine = useAudioEngine();
  const { accentHex, setAccent, presets } = useAccentTheme();
  const [isAudioPipelineOpen, setIsAudioPipelineOpen] = useState(false);
  const [logCopyStatus, setLogCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const resolvedLogCount =
    typeof playbackLogCount === 'number'
      ? playbackLogCount
      : playbackEngine.logCount;

  const handleBackupFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !onImportBackupJson) return;
      try {
        const text = await file.text();
        const result = onImportBackupJson(text);
        setBackupStatus({
          tone: result.ok ? 'ok' : 'error',
          text:
            result.message ||
            (result.ok ? 'Library backup restored.' : 'Invalid backup JSON file.'),
        });
      } catch {
        setBackupStatus({
          tone: 'error',
          text: 'Could not read that JSON file.',
        });
      }
      window.setTimeout(() => setBackupStatus(null), 5000);
    },
    [onImportBackupJson]
  );

  const handleCopyLogClick = useCallback(async () => {
    let ok = false;
    if (onCopyPlaybackLog) {
      ok = await onCopyPlaybackLog();
    } else {
      const text = audioEngine.formatPlaybackLog();
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch {
        ok = false;
      }
    }
    setLogCopyStatus(ok ? 'copied' : 'error');
    window.setTimeout(() => setLogCopyStatus('idle'), 2400);
  }, [onCopyPlaybackLog]);
  const [releaseAlertsEnabled, setReleaseAlertsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kafal_release_alerts_v1') === 'true';
    } catch {
      return false;
    }
  });
  // Draft language multi-select state so tapping Continue saves & opens Artist Picker
  const [draftLanguages, setDraftLanguages] =
    useState<LanguageId[]>(selectedLanguages);

  useEffect(() => {
    setDraftLanguages(selectedLanguages);
  }, [selectedLanguages]);

  const hasPendingLanguageChanges = React.useMemo(() => {
    const a = Array.from(
      new Set(draftLanguages.map((id) => normalizeLanguageId(id)))
    ).sort();
    const b = Array.from(
      new Set(selectedLanguages.map((id) => normalizeLanguageId(id)))
    ).sort();
    return a.length !== b.length || a.some((val, i) => val !== b[i]);
  }, [draftLanguages, selectedLanguages]);

  const selectedArtistProfiles = React.useMemo(() => {
    const byId = new Map(allArtists.map((a) => [a.id, a]));
    return selectedArtists
      .map((id) => byId.get(id))
      .filter((a): a is ArtistProfile => Boolean(a));
  }, [allArtists, selectedArtists]);

  // Custom language form state
  const [customLangName, setCustomLangName] = useState('');
  const [customLangError, setCustomLangError] = useState<string | null>(null);
  const [customSleepInput, setCustomSleepInput] = useState('25');
  const [dspSettings, setDspSettings] = useState<AudioDspSettings>(() =>
    readAudioDspSettings()
  );
  const [dspStatus, setDspStatus] = useState<AudioDspRuntimeStatus>(() =>
    sharedAudioDspEngine.getStatus()
  );

  useEffect(() => {
    setDspSettings(readAudioDspSettings());
    const unsubSettings = subscribeAudioDspSettings((next) =>
      setDspSettings(next)
    );
    const unsubStatus = sharedAudioDspEngine.subscribeStatus((status) =>
      setDspStatus(status)
    );
    return () => {
      unsubSettings();
      unsubStatus();
    };
  }, []);

  // Storage & reset modal state
  const [storageStats, setStorageStats] = useState<LocalStorageBreakdown>(() =>
    inspectLocalStorageUsage()
  );
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const cancelModalBtnRef = useRef<HTMLButtonElement | null>(null);

  const refreshStorageStats = useCallback(() => {
    setStorageStats(inspectLocalStorageUsage());
  }, []);

  // Re-inspect localStorage whenever settings change
  useEffect(() => {
    refreshStorageStats();
  }, [
    selectedLanguages,
    selectedArtists,
    customLanguages,
    themePreference,
    bottomNavStyle,
    cornerRadius,
    regionAccentTintEnabled,
    dynamicThumbnailAccentEnabled,
    streamQuality,
    audioSourceFilter,
    eqPreset,
    backgroundPlayEnabled,
    crossfadeEnabled,
    offlineCachedCount,
    favoritesCount,
    refreshStorageStats,
  ]);

  // Modal keyboard & focus management
  useEffect(() => {
    if (!isResetModalOpen) return;
    cancelModalBtnRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsResetModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isResetModalOpen]);

  const handleCustomLanguageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customLangName.trim();
    if (!trimmed) {
      setCustomLangError('Enter a language or dialect name first.');
      return;
    }
    const created = onAddCustomLanguage(trimmed);
    if (!created) {
      setCustomLangError('Could not add custom language. Try a different name.');
      return;
    }
    setCustomLangName('');
    setCustomLangError(null);
  };

  const combinedUsedBytes =
    storageStats.totalBytes + Math.max(0, totalThumbnailBlobBytes);
  const usagePercent = Math.min(
    100,
    Math.max(1, (combinedUsedBytes / storageStats.quotaBytes) * 100)
  );
  const totalMeasuredForBars = Math.max(1, combinedUsedBytes);
  const favPct =
    (storageStats.favoritesAndLibraryBytes / totalMeasuredForBars) * 100;
  const prefPct = (storageStats.preferencesBytes / totalMeasuredForBars) * 100;
  const cachePct =
    ((storageStats.cachedMetadataBytes + Math.max(0, totalThumbnailBlobBytes)) /
      totalMeasuredForBars) *
    100;

  return (
    <div className="space-y-5 animate-fade-in-up">
      {/* Page Title Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-0.5">
        <div>
          <h1 className="font-display font-extrabold text-2xl sm:text-[26px] tracking-tight kafal-text-primary text-balance">
            Settings
          </h1>
          <p className="text-xs sm:text-sm kafal-text-secondary mt-1">
            Customize your listening languages, theme, playback quality, and storage.
          </p>
        </div>
        <div className="text-xs text-[#52525B] dark:text-[#A1A1AA] kafal-tabular shrink-0">
          <span>
            {selectedLanguages.length}{' '}
            {selectedLanguages.length === 1 ? 'language' : 'languages'} active
          </span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span className="text-[#E11D48] dark:text-[#FF3B5C] font-semibold">
            {resolvedTheme === 'nanda-devi-dark' ? 'Obsidian Pulse' : 'White'}
          </span>
        </div>
      </div>

      {/* ================================================================== */}
      {/* CARD 1: LISTENING LANGUAGES (Flat Multi-Select with Instant Save)  */}
      {/* ================================================================== */}
      <section
        aria-labelledby="settings-languages-heading"
        className="kafal-card rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 kafal-accent-text">
              <Globe2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-languages-heading"
                className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary leading-snug text-balance"
              >
                Listening Languages
              </h2>
              <p className="text-xs sm:text-sm kafal-text-secondary mt-1 leading-relaxed">
                Pick one or more languages. Changes save automatically and update your feed without interrupting playback.
              </p>
            </div>
          </div>

          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] font-medium kafal-text-secondary shrink-0">
            <Check className="w-3 h-3 kafal-accent-text" />
            <span>Saved automatically</span>
          </span>
        </div>

        {/* Shared Flat Multi-Select Language Picker */}
        <LanguageMultiSelectPicker
          selectedLanguages={draftLanguages}
          customLanguages={customLanguages}
          onChangeSelected={setDraftLanguages}
          showBulkActions={true}
          minSelected={1}
          onAddCustomLanguage={(name) => onAddCustomLanguage(name)}
          onRemoveCustomLanguage={onRemoveCustomLanguage}
          listMaxHeightClass="max-h-[360px]"
          emptySelectionHint="Select at least 1 language below to personalize your feed."
        />

        {hasPendingLanguageChanges && (
          <div className="rounded-2xl p-3.5 bg-[#FF3B5C]/10 border border-[#FF3B5C]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold kafal-text-primary">
                Languages updated ({draftLanguages.length} selected)
              </p>
              <p className="text-[11.5px] kafal-text-secondary">
                Continue to pick favorite artists for your updated languages.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onChangeSelectedLanguages(draftLanguages)}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer kafal-press"
              >
                Save Only
              </button>
              <button
                type="button"
                onClick={() => onUpdateLanguagesAndPickArtists(draftLanguages)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press shadow-sm"
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        )}

        {/* Inline "+ Add Custom Language" Input */}
        <form
          onSubmit={handleCustomLanguageSubmit}
          className="pt-4 border-t kafal-hairline space-y-2"
        >
          <label
            htmlFor="kafal-custom-language-input"
            className="block text-xs font-semibold kafal-text-secondary"
          >
            Add Custom Language or Dialect
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="kafal-custom-language-input"
              type="text"
              value={customLangName}
              onChange={(e) => {
                setCustomLangName(e.target.value);
                if (customLangError) setCustomLangError(null);
              }}
              placeholder="e.g., Bhotiya, Kulluvi, Tulu, Santali, Mizo..."
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-ink)] text-xs font-semibold kafal-text-primary hover:border-[var(--accent-primary)] hover:kafal-accent-text flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Language</span>
            </button>
          </div>
          {customLangError && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {customLangError}
            </p>
          )}
        </form>
      </section>

      {/* ================================================================== */}
      {/* CARD 1B: PREFERRED ARTISTS                                         */}
      {/* ================================================================== */}
      <section
        aria-labelledby="settings-preferred-artists-heading"
        className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[#E11D48] dark:text-[#FF3B5C]">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h2
                id="settings-preferred-artists-heading"
                className="font-display font-extrabold text-base sm:text-lg kafal-text-primary leading-snug"
              >
                Preferred Artists
              </h2>
              <span className="text-xs font-bold text-[#E11D48] dark:text-[#FF3B5C] kafal-tabular">
                {selectedArtistProfiles.length} selected
              </span>
            </div>
            <p className="text-xs sm:text-sm kafal-text-secondary leading-relaxed">
              Spotlight 2026, Fresh Drops, and Artist Mixes prioritize verified releases from these artists.
            </p>
            {selectedArtistProfiles.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <div className="flex items-center -space-x-2">
                  {selectedArtistProfiles.slice(0, 6).map((artist) => (
                    <ArtistPortraitAvatar
                      key={artist.id}
                      artist={artist}
                      name={artist.name}
                      sizeClass="w-8 h-8"
                      ringClass="ring-2 ring-[var(--bg-surface)]"
                    />
                  ))}
                </div>
                <span className="text-xs kafal-text-muted truncate max-w-[260px]">
                  {selectedArtistProfiles
                    .slice(0, 3)
                    .map((a) => a.name)
                    .join(', ')}
                  {selectedArtistProfiles.length > 3
                    ? ` +${selectedArtistProfiles.length - 3} more`
                    : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenArtistPicker}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press"
        >
          <span>Edit Artists</span>
          <ArrowRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </section>

      {/* ================================================================== */}
      {/* CARDS 2–5: RESPONSIVE 2-COLUMN DESKTOP GRID                        */}
      {/* ================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* ================================================================ */}
        {/* ================================================================ */}
        {/* CARD 2: APPEARANCE (White Light / Obsidian Pulse Dark / System) */}
        {/* ================================================================ */}
        <section
          aria-labelledby="settings-appearance-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <h2
                id="settings-appearance-heading"
                className="font-display font-bold text-base kafal-text-primary"
              >
                Appearance
              </h2>
              <p className="text-xs kafal-text-secondary leading-relaxed">
                Switch between light and dark mode, and customize your accent color anytime.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
              <span className="w-4 h-4 rounded-full bg-white border border-black/15" />
              <span className="w-4 h-4 rounded-full bg-[#09090B] border border-white/20" />
              <span
                className="w-4 h-4 rounded-full border border-black/10"
                style={{ backgroundColor: accentHex }}
              />
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Choose theme mode"
            className="grid grid-cols-2 gap-2.5"
          >
            {(
              [
                { id: 'light', label: 'White', icon: Sun },
                { id: 'dark', label: 'Obsidian Dark', icon: Moon },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = themePreference === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangeThemePreference(id)}
                  style={
                    active
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-on-solid, #080A09)' }
                      : undefined
                  }
                  className={`min-h-[44px] px-3 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-all cursor-pointer kafal-press ${
                    active
                      ? 'border-transparent shadow-sm'
                      : 'bg-[var(--bg-canvas)] text-[var(--text-primary)] border-[var(--border-hairline)] hover:border-[var(--accent)]/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Accent Color Picker */}
          <div className="space-y-2 pt-1 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] kafal-text-secondary">
                Accent Color
              </span>
              <span className="font-mono text-[11px] tabular-nums kafal-text-secondary">
                {accentHex}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {presets.map((preset) => {
                const isSelected = accentHex.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setAccent(preset.hex)}
                    title={preset.label}
                    aria-label={`Set accent color to ${preset.label}`}
                    aria-pressed={isSelected}
                    style={{ backgroundColor: preset.hex }}
                    className={`w-8 h-8 rounded-full transition-transform cursor-pointer active:scale-90 flex items-center justify-center ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--text-primary)] scale-105'
                        : 'hover:scale-105 border border-black/15 dark:border-white/15'
                    }`}
                  >
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" />
                    )}
                  </button>
                );
              })}
              <label
                title="Custom accent color"
                aria-label="Pick custom accent color"
                className="w-8 h-8 rounded-full border border-dashed border-[var(--border-ink)] bg-[var(--bg-canvas)] flex items-center justify-center text-[11px] font-bold kafal-text-secondary hover:border-[var(--accent)] cursor-pointer overflow-hidden"
              >
                +
                <input
                  type="color"
                  value={accentHex}
                  onChange={(e) => setAccent(e.target.value)}
                  className="sr-only"
                />
              </label>
            </div>
          </div>
        </section>

        {/* ================================================================ */}
        {/* CARD 3: AUDIO & STREAMING QUALITY                                */}
        {/* ================================================================ */}
        <section
          aria-labelledby="settings-audio-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 kafal-accent-text">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <div>
                <h2
                  id="settings-audio-heading"
                  className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
                >
                  Audio &amp; Streaming Quality
                </h2>
                <p className="text-xs kafal-text-secondary mt-0.5">
                  Optimize clarity for home Wi-Fi or low-signal Himalayan valleys
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Streaming quality"
              className="space-y-2"
            >
              {(
                [
                  {
                    id: 'auto',
                    title: 'Auto',
                    meta: 'Adaptive · ~192 kbps',
                    desc: 'Balances clarity and smooth playback automatically as signal shifts.',
                    icon: Sparkles,
                  },
                  {
                    id: 'data-saver',
                    title: 'Data Saver',
                    meta: 'Low Bandwidth for Hill Networks · ~96 kbps',
                    desc: 'Minimizes buffering and mobile data usage on mountain roads.',
                    icon: Wifi,
                  },
                  {
                    id: 'high-clarity',
                    title: 'High Clarity',
                    meta: 'Studio detail · up to 320 kbps',
                    desc: 'Preserves subtle bansuri, hurka, and acoustic vocal texture.',
                    icon: Volume2,
                  },
                ] as const
              ).map((opt) => {
                const active = streamQuality === opt.id;
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeStreamQuality(opt.id)}
                    className={`w-full min-h-[58px] px-3.5 py-3 rounded-2xl border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                      active
                        ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)]/65 border-transparent hover:border-[var(--border-ink)]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          active ? 'kafal-accent-text' : 'kafal-text-secondary'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-sm font-semibold kafal-text-primary">
                            {opt.title}
                          </span>
                          <span className="text-[11px] kafal-text-muted kafal-tabular">
                            {opt.meta}
                          </span>
                        </div>
                        <p className="text-[11.5px] kafal-text-secondary mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c161d]'
                          : 'border border-[var(--border-ink)]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t kafal-hairline space-y-2.5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider kafal-text-muted">
                Music Source Filter
              </p>
              <p className="text-[11.5px] kafal-text-secondary mt-0.5">
                Choose between direct MP3 copyright-free catalogs (CC0, Audius, Internet Archive) and regional streams
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Music source filter"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              {(
                [
                  {
                    id: 'all',
                    label: 'All Sources',
                    hint: 'Regional + CC MP3',
                  },
                  {
                    id: 'copyright-free',
                    label: 'Copyright-Free Only',
                    hint: 'CC0 · Audius · Archive',
                  },
                  {
                    id: 'regional-mainstream',
                    label: 'Regional & Mainstream',
                    hint: 'Selected languages',
                  },
                ] as const
              ).map((opt) => {
                const active = audioSourceFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeAudioSourceFilter(opt.id)}
                    className={`px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer kafal-press ${
                      active
                        ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)]/65 border-transparent hover:border-[var(--border-ink)]'
                    }`}
                  >
                    <p className="text-xs font-bold kafal-text-primary leading-tight">
                      {opt.label}
                    </p>
                    <p className="text-[10.5px] kafal-text-muted mt-0.5 leading-tight">
                      {opt.hint}
                    </p>
                  </button>
                );
              })}
            </div>
            {copyrightFreeSourceCounts && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] kafal-text-secondary">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] font-semibold">
                    CC0 Instant ({copyrightFreeSourceCounts.cc0})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] font-semibold">
                    Audius ({copyrightFreeSourceCounts.audius})
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] font-semibold">
                    Archive ({copyrightFreeSourceCounts.archive})
                  </span>
                </div>
                {onRefreshCopyrightFree && (
                  <button
                    type="button"
                    onClick={onRefreshCopyrightFree}
                    className="inline-flex items-center gap-1 text-[11px] font-bold kafal-accent-text hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync CC Sources</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t kafal-hairline flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold kafal-text-primary leading-snug">
                  Sound Studio · Audio DSP
                </p>
                {dspStatus.corsFallbackActive && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap">
                    Standard Fallback
                  </span>
                )}
              </div>
              <p className="text-xs kafal-text-secondary mt-0.5 leading-snug">
                <span className="font-bold kafal-accent-text">
                  {dspSettings.eqPreset !== 'Custom' ? dspSettings.eqPreset : eqPreset}
                </span>
                {' · '}
                {dspSettings.crossfadeSeconds > 0
                  ? `${dspSettings.crossfadeSeconds}s Crossfade`
                  : 'Crossfade Off'}
                {dspSettings.nightDriveLeveler ? ' · Night Drive' : ''}
                {dspSettings.vocalReduce ? ' · Karaoke' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenEqualizer}
              className="min-h-[44px] px-4 py-2 rounded-full bg-[var(--accent-primary)] text-white  hover:brightness-110 text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer kafal-press shadow-xs whitespace-nowrap"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>DSP / Sound</span>
            </button>
          </div>

          <div className="pt-3 border-t kafal-hairline divide-y divide-[var(--border-hairline)]">
            <M3SwitchRow
              id="settings-background-play-toggle"
              checked={backgroundPlayEnabled}
              onChange={onToggleBackgroundPlay}
              label="Background Play"
              description="Keep music playing when switching tabs, minimizing, or locking your screen with lock-screen controls."
            />
            <M3SwitchRow
              id="settings-crossfade-toggle"
              checked={crossfadeEnabled}
              onChange={onToggleCrossfade}
              label="Smooth Dual-Deck Crossfade"
              description="Seamlessly blends queued tracks across two audio decks with gentle fade transitions."
            />
            {crossfadeEnabled && (
              <div className="py-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="settings-crossfade-seconds"
                    className="font-semibold kafal-text-primary"
                  >
                    Crossfade Duration
                  </label>
                  <span className="font-mono font-bold kafal-accent-text kafal-tabular">
                    {dspSettings.crossfadeSeconds === 0
                      ? 'Off (0s)'
                      : `${dspSettings.crossfadeSeconds}s`}
                  </span>
                </div>
                <input
                  id="settings-crossfade-seconds"
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={dspSettings.crossfadeSeconds}
                  onChange={(e) =>
                    sharedAudioDspEngine.updateSettings({
                      crossfadeSeconds: Number(e.target.value),
                    })
                  }
                  aria-label="Crossfade duration in seconds"
                  className="w-full kafal-range min-h-[28px]"
                />
              </div>
            )}
            <M3SwitchRow
              id="settings-night-drive-toggle"
              checked={dspSettings.nightDriveLeveler}
              onChange={() =>
                sharedAudioDspEngine.updateSettings({
                  nightDriveLeveler: !dspSettings.nightDriveLeveler,
                })
              }
              label="Night Drive Smart Leveler"
              description="Uses Web Audio dynamic range compression so quiet vocals stay clear and loud drops stay smooth."
            />
            <M3SwitchRow
              id="settings-vocal-reduce-toggle"
              checked={dspSettings.vocalReduce}
              onChange={() =>
                sharedAudioDspEngine.updateSettings({
                  vocalReduce: !dspSettings.vocalReduce,
                })
              }
              label="Vocal Reduce / Karaoke Mode"
              description="Attenuates center-panned lead vocals via stereo mid-side processing when stream CORS allows."
            />
          </div>
        </section>

        {/* ================================================================ */}
        {/* CARD 4: SLEEP TIMER                                              */}
        {/* ================================================================ */}
        <section
          aria-labelledby="settings-sleep-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 kafal-accent-text">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="settings-sleep-heading"
                    className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
                  >
                    Sleep Timer
                  </h2>
                  <p className="text-xs kafal-text-secondary mt-0.5">
                    10-second gentle volume fade-out before pausing playback
                  </p>
                </div>
              </div>

              {/* Live Countdown Readout */}
              {sleepTimerMode !== 'off' && (
                <div className="text-right shrink-0">
                  <p className="text-xs font-bold kafal-accent-text kafal-tabular">
                    {sleepTimerMode === 'end-of-song'
                      ? 'After track'
                      : sleepTimeRemainingSec !== null
                        ? formatCountdownClock(sleepTimeRemainingSec)
                        : `${sleepTimerMode}:00`}
                  </p>
                  <p className="text-[11px] kafal-text-muted">
                    {isSleepFadingOut ? 'Fading out...' : 'Active'}
                  </p>
                </div>
              )}
            </div>

            {/* Sleep Timer Presets Grid */}
            <div
              role="radiogroup"
              aria-label="Sleep timer presets"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {SLEEP_TIMER_PRESETS.map((preset) => {
                const active = sleepTimerMode === preset.id;
                const isEndTrack = preset.id === 'end-of-song';
                return (
                  <button
                    key={String(preset.id)}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectSleepTimer(preset.id)}
                    className={`min-h-[54px] px-3 py-2.5 rounded-2xl border text-left transition-colors cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                      isEndTrack ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      active
                        ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)]/65 border-transparent hover:border-[var(--border-ink)]'
                    }`}
                  >
                    <span className="block text-xs font-bold kafal-text-primary leading-tight">
                      {preset.label}
                    </span>
                    <span className="block text-[11px] kafal-text-muted mt-0.5">
                      {preset.shortNote}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom Minutes Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const mins = Math.round(Number(customSleepInput));
                if (!Number.isFinite(mins) || mins < 1 || mins > 240) return;
                onSelectSleepTimer(mins);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="number"
                min={1}
                max={240}
                step={1}
                value={customSleepInput}
                onChange={(e) => setCustomSleepInput(e.target.value)}
                aria-label="Custom sleep timer minutes"
                placeholder="Custom minutes (1-240)"
                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold kafal-text-primary kafal-tabular focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-ink)] hover:border-[var(--accent-primary)] text-xs font-bold kafal-text-primary whitespace-nowrap cursor-pointer kafal-press"
              >
                Set Custom
              </button>
            </form>
          </div>

          <div className="pt-3 border-t kafal-hairline flex items-center justify-between gap-3">
            <p className="text-xs kafal-text-secondary kafal-tabular">
              {sleepTimerMode === 'off'
                ? 'Timer is currently off.'
                : sleepTimerMode === 'end-of-song'
                  ? isSleepFadingOut
                    ? 'Fading out the final 10 seconds of this track...'
                    : 'Playback will fade out smoothly at the end of the current track.'
                  : isSleepFadingOut
                    ? `Fading volume down · ${sleepTimeRemainingSec ?? 0}s left`
                    : `Pausing in ${
                        sleepTimeRemainingSec !== null
                          ? formatCountdownClock(sleepTimeRemainingSec)
                          : `${sleepTimerMode}:00`
                      } with 10s fade-out.`}
            </p>
            {sleepTimerMode !== 'off' && (
              <button
                type="button"
                onClick={() => onSelectSleepTimer('off')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-primary hover:kafal-accent-text whitespace-nowrap shrink-0 cursor-pointer kafal-press"
              >
                Cancel Timer
              </button>
            )}
          </div>
        </section>

        {/* ================================================================ */}
        {/* CARD 5: OFFLINE & LOCAL STORAGE                                  */}
        {/* ================================================================ */}
        <section
          aria-labelledby="settings-storage-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 kafal-accent-text">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <h2
                    id="settings-storage-heading"
                    className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
                  >
                    Offline &amp; Local Storage
                  </h2>
                  <p className="text-xs kafal-text-secondary mt-0.5 kafal-tabular">
                    {formatStorageBytes(combinedUsedBytes)} used of{' '}
                    {formatStorageBytes(storageStats.quotaBytes)} browser quota ·{' '}
                    {storageStats.keyCount} saved entries
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={refreshStorageStats}
                aria-label="Refresh local storage usage"
                title="Refresh usage"
                className="w-10 h-10 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center kafal-text-secondary hover:kafal-text-primary shrink-0 cursor-pointer kafal-press"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Usage Bar */}
            <div className="space-y-2.5">
              <div className="w-full h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
                <div
                  className="h-full bg-[var(--accent-primary)] transition-all duration-300"
                  style={{ width: `${Math.min(100, (favPct * usagePercent) / 100)}%` }}
                />
                <div
                  className="h-full bg-[var(--accent-secondary)] transition-all duration-300"
                  style={{ width: `${Math.min(100, (prefPct * usagePercent) / 100)}%` }}
                />
                <div
                  className="h-full bg-slate-400 dark:bg-slate-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, (cachePct * usagePercent) / 100)}%` }}
                />
              </div>

              {/* Clean Tabular Breakdown List */}
              <div className="divide-y divide-[var(--border-hairline)] text-xs">
                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 kafal-text-secondary">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full bg-[var(--accent-primary)] shrink-0"
                    />
                    <span>Favorites &amp; Library ({favoritesCount} saved)</span>
                  </span>
                  <span className="font-mono font-semibold kafal-text-primary kafal-tabular">
                    {formatStorageBytes(storageStats.favoritesAndLibraryBytes)}
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 kafal-text-secondary">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full bg-[var(--accent-secondary)] shrink-0"
                    />
                    <span>Languages &amp; Preferences</span>
                  </span>
                  <span className="font-mono font-semibold kafal-text-primary kafal-tabular">
                    {formatStorageBytes(storageStats.preferencesBytes)}
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 kafal-text-secondary">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0"
                    />
                    <span>
                      Media Player Downloads &amp; Cache ({offlineCachedCount} tracks)
                    </span>
                  </span>
                  <span className="font-mono font-semibold kafal-text-primary kafal-tabular">
                    {formatStorageBytes(
                      storageStats.cachedMetadataBytes +
                        Math.max(0, totalThumbnailBlobBytes)
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Storage Actions */}
          <div className="pt-3 border-t kafal-hairline flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRefreshingCatalog}
                onClick={() => {
                  onRefreshCatalogAndClearStaleCache();
                  window.setTimeout(refreshStorageStats, 120);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--accent-primary)] text-white dark:text-[#0B1120] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`}
                />
                <span>
                  {isRefreshingCatalog
                    ? 'Refreshing Catalog...'
                    : 'Refresh Catalog & Clear Stale Cache'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClearCachedMetadata();
                  onClearArtworkCache?.();
                  window.setTimeout(refreshStorageStats, 80);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold kafal-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
              >
                <Trash2 className="w-3.5 h-3.5 kafal-accent-text" />
                <span>
                  Reset Cache (
                  {formatStorageBytes(
                    storageStats.cachedMetadataBytes +
                      Math.max(0, totalThumbnailBlobBytes)
                  )}
                  )
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsResetModalOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Preferences</span>
            </button>
          </div>

          {(onExportBackup || onImportBackupJson) && (
            <div className="pt-3 border-t kafal-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-bold kafal-text-primary">
                  Full Library Backup (JSON)
                </p>
                <p className="text-[11px] kafal-text-secondary">
                  Export or restore favorites, playlists, albums, history, and preferences in one tap.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      onExportBackup();
                      setBackupStatus({
                        tone: 'ok',
                        text: 'Downloaded full library backup JSON.',
                      });
                      window.setTimeout(() => setBackupStatus(null), 4000);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold kafal-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
                  >
                    <Download className="w-3.5 h-3.5 kafal-accent-text" />
                    <span>Export Library JSON</span>
                  </button>
                )}
                {onImportBackupJson && (
                  <>
                    <input
                      ref={backupFileInputRef}
                      type="file"
                      accept=".json,application/json"
                      className="hidden"
                      onChange={handleBackupFileChange}
                    />
                    <button
                      type="button"
                      onClick={() => backupFileInputRef.current?.click()}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold kafal-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
                    >
                      <Upload className="w-3.5 h-3.5 kafal-accent-text" />
                      <span>Import Library JSON</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {backupStatus && (
            <p
              role="status"
              className={`text-xs font-semibold px-3 py-2 rounded-xl border ${
                backupStatus.tone === 'ok'
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300'
              }`}
            >
              {backupStatus.text}
            </p>
          )}
        </section>

        {/* ================================================================== */}
        {/* 6. LOCAL PERSONALIZATION & PRIVACY                                 */}
        {/* ================================================================== */}
        {(onResetRecommendations ||
          onClearPersonalizationHistory ||
          onClearArtworkCache) && (
          <section
            aria-labelledby="settings-privacy-heading"
            className="kafal-card rounded-3xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2
                id="settings-privacy-heading"
                className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
              >
                Personalization &amp; Privacy
              </h2>
              <p className="text-xs kafal-text-secondary leading-relaxed">
                All listening history, Discover Weekly picks, and artwork caches stay strictly on this device. No account or cloud upload is required.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {onResetRecommendations && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirmPrivacyAction === 'recommendations') {
                      onResetRecommendations();
                      setConfirmPrivacyAction(null);
                    } else {
                      setConfirmPrivacyAction('recommendations');
                    }
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer kafal-press border ${
                    confirmPrivacyAction === 'recommendations'
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-elevated)] kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {confirmPrivacyAction === 'recommendations'
                      ? 'Tap again to rebuild mixes'
                      : 'Reset Recommendations'}
                  </span>
                </button>
              )}

              {onClearPersonalizationHistory && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirmPrivacyAction === 'history') {
                      onClearPersonalizationHistory();
                      setConfirmPrivacyAction(null);
                      window.setTimeout(refreshStorageStats, 80);
                    } else {
                      setConfirmPrivacyAction('history');
                    }
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer kafal-press border ${
                    confirmPrivacyAction === 'history'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-[var(--bg-elevated)] kafal-text-primary border-[var(--border-hairline)] hover:border-red-500/50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {confirmPrivacyAction === 'history'
                      ? 'Confirm clear history'
                      : 'Clear Listening History'}
                  </span>
                </button>
              )}

              {onClearArtworkCache && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirmPrivacyAction === 'artwork') {
                      onClearArtworkCache();
                      setConfirmPrivacyAction(null);
                      window.setTimeout(refreshStorageStats, 80);
                    } else {
                      setConfirmPrivacyAction('artwork');
                    }
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer kafal-press border ${
                    confirmPrivacyAction === 'artwork'
                      ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-elevated)] kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" />
                  <span>
                    {confirmPrivacyAction === 'artwork'
                      ? 'Confirm clear artwork'
                      : 'Clear Cached Artwork'}
                  </span>
                </button>
              )}

              {confirmPrivacyAction && (
                <button
                  type="button"
                  onClick={() => setConfirmPrivacyAction(null)}
                  className="min-h-[44px] px-3 py-2 text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </section>
        )}

        {/* ================================================================== */}
        {/* 6.5 PLAYBACK DIAGNOSTICS                                           */}
        {/* ================================================================== */}
        <section
          aria-labelledby="settings-playback-diagnostics-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2
                id="settings-playback-diagnostics-heading"
                className="font-display font-extrabold text-base sm:text-lg kafal-text-primary flex items-center gap-2"
              >
                <FileText className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>Playback Diagnostics</span>
              </h2>
              <p className="text-xs kafal-text-secondary leading-relaxed">
                Copy the rolling 100-entry playback event log to inspect track selection, resolution races, prefetching, retries, and errors.
              </p>
            </div>
            <span className="shrink-0 px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] font-bold kafal-text-secondary tabular-nums">
              {resolvedLogCount} / 100
            </span>
          </div>

          <M3SwitchRow
            id="kafal-smart-buffering-toggle"
            checked={playbackEngine.smartBufferingEnabled}
            onChange={() => {
              playbackEngine.setSmartBufferingEnabled(
                !playbackEngine.smartBufferingEnabled
              );
            }}
            label="Smart Track Buffering"
            description="Off by default. Pre-buffers more audio ahead of playback to cushion short network drops during listening and seeking."
          />

          <button
            type="button"
            onClick={() => setIsAudioPipelineOpen(true)}
            className="w-full min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] flex items-center justify-between gap-3 text-left cursor-pointer kafal-press transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-text)] flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold kafal-text-primary leading-tight">
                  Audio Pipeline
                </p>
                <p className="text-[11px] kafal-text-secondary truncate mt-0.5">
                  Read-only signal path, mixer rate &amp; output route
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 kafal-text-muted shrink-0" />
          </button>

          {/* Compact Engine-Backed Sleep Timer Row (Diagnostics) */}
          <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold kafal-text-primary leading-tight">
                    Sleep Timer
                  </p>
                  <p className="text-[10.5px] kafal-text-secondary truncate">
                    10s fade-out (5s End of Track) with auto volume restore
                  </p>
                </div>
              </div>
              <span className="text-[10.5px] font-mono font-semibold kafal-accent-text whitespace-nowrap shrink-0 kafal-tabular">
                {playbackEngine.sleepTimer.mode === 'off'
                  ? 'Off'
                  : playbackEngine.sleepTimer.mode === 'end_of_track'
                    ? playbackEngine.sleepTimer.isFadingOut
                      ? 'Fading'
                      : 'End of Track'
                    : playbackEngine.sleepTimer.remainingSec !== null
                      ? formatCountdownClock(playbackEngine.sleepTimer.remainingSec)
                      : `${playbackEngine.sleepTimer.mode}:00`}
              </span>
            </div>
            <div
              className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
              role="group"
              aria-label="Diagnostics sleep timer presets"
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 15, label: '15m' },
                  { id: 30, label: '30m' },
                  { id: 45, label: '45m' },
                  { id: 60, label: '60m' },
                  { id: 'end_of_track', label: 'End of Track' },
                ] as const
              ).map((opt) => {
                const active = playbackEngine.sleepTimer.mode === opt.id;
                return (
                  <button
                    key={String(opt.id)}
                    type="button"
                    aria-pressed={active}
                    onClick={() => playbackEngine.setSleepTimer(opt.id)}
                    className={`min-h-[30px] px-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap truncate kafal-press ${
                      active
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-surface-solid)] border-[var(--border-hairline)] kafal-text-secondary hover:border-[var(--accent-primary)] hover:kafal-text-primary'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                void handleCopyLogClick();
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer kafal-press border transition-colors ${
                logCopyStatus === 'copied'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : logCopyStatus === 'error'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)] hover:brightness-110'
              }`}
            >
              {logCopyStatus === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Copied Playback Log</span>
                </>
              ) : logCopyStatus === 'error' ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Copy failed</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  <span>Copy Playback Log</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (onClearPlaybackLog) {
                  onClearPlaybackLog();
                } else {
                  audioEngine.clearPlaybackLog();
                }
                setLogCopyStatus('idle');
              }}
              disabled={resolvedLogCount === 0}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer kafal-press border bg-[var(--bg-elevated)] kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)] disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Log</span>
            </button>
          </div>
        </section>

        {/* ================================================================== */}
        {/* 7. NOTIFICATIONS                                                   */}
        {/* ================================================================== */}
        <section
          aria-labelledby="settings-notifications-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 space-y-2"
        >
          <h2
            id="settings-notifications-heading"
            className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
          >
            Notifications
          </h2>
          <M3SwitchRow
            id="kafal-release-alerts-toggle"
            checked={releaseAlertsEnabled}
            onChange={() => {
              const next = !releaseAlertsEnabled;
              setReleaseAlertsEnabled(next);
              try {
                localStorage.setItem('kafal_release_alerts_v1', String(next));
              } catch {
                // ignore
              }
            }}
            label="New Release & Weekly Mix Alerts"
            description="Show in-app reminders when new tracks or your weekly mix are refreshed."
          />
        </section>

        {/* ================================================================== */}
        {/* 8. DESKTOP KEYBOARD SHORTCUTS                                      */}
        {/* ================================================================== */}
        <section
          aria-labelledby="settings-shortcuts-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 space-y-3"
        >
          <div className="space-y-1">
            <h2
              id="settings-shortcuts-heading"
              className="font-display font-extrabold text-base sm:text-lg kafal-text-primary flex items-center gap-2"
            >
              <Keyboard className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>Keyboard Shortcuts</span>
            </h2>
            <p className="text-xs kafal-text-secondary">
              Quick controls when listening on a laptop or desktop keyboard.
            </p>
          </div>
          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            {[
              { keys: 'Space', label: 'Play / Pause' },
              { keys: '← / →', label: 'Seek -5s / +5s' },
              { keys: 'Shift + ← / →', label: 'Previous / Next track' },
              { keys: 'M', label: 'Mute / Unmute' },
              { keys: 'L', label: 'Like / Unlike current song' },
              { keys: '/', label: 'Open Search' },
              { keys: 'Esc', label: 'Close Search or player' },
            ].map((item) => (
              <div key={item.keys} className="py-2 flex items-center justify-between gap-3">
                <span className="kafal-text-secondary font-medium">{item.label}</span>
                <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[10.5px] font-semibold kafal-text-primary shrink-0">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* ================================================================== */}
      {/* ACCESSIBLE CONFIRMATION MODAL FOR "RESET ALL PREFERENCES"          */}
      {/* ================================================================== */}
      {isResetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-preferences-modal-title"
          aria-describedby="reset-preferences-modal-desc"
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-fade-in-up"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsResetModalOpen(false);
          }}
        >
          <div className="w-full max-w-md kafal-card rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-red-500/12 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3
                  id="reset-preferences-modal-title"
                  className="font-display font-extrabold text-lg kafal-text-primary"
                >
                  Reset all preferences?
                </h3>
                <p
                  id="reset-preferences-modal-desc"
                  className="text-xs sm:text-sm kafal-text-secondary leading-relaxed"
                >
                  This restores your listening languages to Pahadi default, Auto streaming quality, Smooth Crossfade, Sleep Timer, and clears cached metadata. Your saved favorites and custom playlists will remain untouched.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                ref={cancelModalBtnRef}
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] text-xs sm:text-sm font-semibold kafal-text-primary hover:opacity-90 cursor-pointer kafal-press"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAllPreferences();
                  setIsResetModalOpen(false);
                  window.setTimeout(refreshStorageStats, 80);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold cursor-pointer kafal-press"
              >
                Reset Preferences
              </button>
            </div>
          </div>
        </div>
      )}
      <AudioPipelineSheet
        isOpen={isAudioPipelineOpen}
        onClose={() => setIsAudioPipelineOpen(false)}
      />
    </div>
  );
};
