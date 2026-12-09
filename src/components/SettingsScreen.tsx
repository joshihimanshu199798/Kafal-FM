import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Globe2,
  HardDrive,
  Laptop,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Volume2,
  Wifi,
  X,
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
import {
  AudioSourceFilterMode,
  LocalStorageBreakdown,
  StreamQualityMode,
  ThemePreference,
  formatStorageBytes,
  inspectLocalStorageUsage,
} from '../utils/settingsStorage';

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

  // 2. Appearance & Theme
  themePreference: ThemePreference;
  resolvedTheme: 'nanda-devi-light' | 'nanda-devi-dark';
  onChangeThemePreference: (pref: ThemePreference) => void;
  regionAccentTintEnabled: boolean;
  onToggleRegionAccentTint: () => void;
  activeTintLabel: string;

  // 3. Audio & Streaming Quality + Multi-Source Catalog Filter
  streamQuality: StreamQualityMode;
  onChangeStreamQuality: (mode: StreamQualityMode) => void;
  audioSourceFilter: AudioSourceFilterMode;
  onChangeAudioSourceFilter: (mode: AudioSourceFilterMode) => void;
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
  onClearCachedMetadata: () => void;
  onResetAllPreferences: () => void;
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
  regionAccentTintEnabled,
  onToggleRegionAccentTint,
  activeTintLabel,
  streamQuality,
  onChangeStreamQuality,
  audioSourceFilter,
  onChangeAudioSourceFilter,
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
  onClearCachedMetadata,
  onResetAllPreferences,
}) => {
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
    regionAccentTintEnabled,
    streamQuality,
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
        <div className="text-xs kafal-text-muted kafal-tabular shrink-0">
          <span>
            {selectedLanguages.length}{' '}
            {selectedLanguages.length === 1 ? 'language' : 'languages'} active
          </span>
          <span aria-hidden="true" className="mx-1.5">
            ·
          </span>
          <span>
            {resolvedTheme === 'nanda-devi-dark'
              ? 'Midnight Ridge'
              : 'Alpine Snow'}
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
          <div className="rounded-2xl p-3.5 bg-[#0F766E]/10 dark:bg-[#2DD4BF]/12 border border-[#0F766E]/35 dark:border-[#2DD4BF]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0d655e] dark:bg-[#2DD4BF] dark:hover:bg-[#22b8a5] text-white dark:text-[#0C161D] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press shadow-sm"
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
          <div className="w-11 h-11 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 text-[#0F766E] dark:text-[#2DD4BF]">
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
              <span className="text-xs font-bold text-[#0F766E] dark:text-[#2DD4BF] kafal-tabular">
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
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#0d655e] dark:bg-[#2DD4BF] dark:hover:bg-[#22b8a5] text-white dark:text-[#0C161D] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press"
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
        {/* CARD 2: APPEARANCE & THEME                                       */}
        {/* ================================================================ */}
        <section
          aria-labelledby="settings-appearance-heading"
          className="kafal-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 kafal-accent-text">
                  {resolvedTheme === 'nanda-devi-dark' ? (
                    <Moon className="w-5 h-5" />
                  ) : (
                    <Sun className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2
                    id="settings-appearance-heading"
                    className="font-display font-extrabold text-base sm:text-lg kafal-text-primary"
                  >
                    Appearance &amp; Theme
                  </h2>
                  <p className="text-xs kafal-text-secondary mt-0.5">
                    Nanda Devi Glacier &amp; Copper dual palette
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1" aria-hidden="true">
                <span
                  className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                  style={{ backgroundColor: '#0284C7' }}
                />
                <span
                  className="w-3.5 h-3.5 rounded-full ring-1 ring-black/15 dark:ring-white/20"
                  style={{ backgroundColor: '#C2592B' }}
                />
              </div>
            </div>

            {/* 3-Way Theme Mode Selector */}
            <div
              role="radiogroup"
              aria-label="Theme mode"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
            >
              {(
                [
                  {
                    id: 'light',
                    title: 'Alpine Snow',
                    sub: 'Light mode',
                    icon: Sun,
                    previewBg: '#F0F7FA',
                    previewAccent: '#0284C7',
                  },
                  {
                    id: 'dark',
                    title: 'Midnight Ridge',
                    sub: 'Dark mode',
                    icon: Moon,
                    previewBg: '#0C161D',
                    previewAccent: '#38BDF8',
                  },
                  {
                    id: 'system',
                    title: 'System Auto',
                    sub:
                      resolvedTheme === 'nanda-devi-dark'
                        ? 'Auto · Dark'
                        : 'Auto · Light',
                    icon: Laptop,
                    previewBg:
                      resolvedTheme === 'nanda-devi-dark'
                        ? '#13222C'
                        : '#E2EFF5',
                    previewAccent: '#C2592B',
                  },
                ] as const
              ).map((option) => {
                const active = themePreference === option.id;
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeThemePreference(option.id)}
                    className={`min-h-[76px] p-3 rounded-2xl text-left border transition-colors flex flex-col justify-between gap-2 cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                      active
                        ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)]/65 border-transparent hover:border-[var(--border-ink)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'kafal-accent-text' : 'kafal-text-secondary'
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className="w-4 h-4 rounded-full border border-black/15 dark:border-white/20 flex items-center justify-center"
                        style={{ backgroundColor: option.previewBg }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: option.previewAccent }}
                        />
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold kafal-text-primary truncate">
                        {option.title}
                      </p>
                      <p className="text-[11px] kafal-text-muted truncate">
                        {option.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t kafal-hairline">
            <M3SwitchRow
              id="settings-region-accent-tint"
              checked={regionAccentTintEnabled}
              onChange={onToggleRegionAccentTint}
              label="Subtle region-adaptive accent tint"
              description={
                regionAccentTintEnabled
                  ? `Active · Gently adapts glacier highlights for ${activeTintLabel}`
                  : 'Off · Uses standard Nanda Devi Glacier & Copper tones'
              }
            />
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
              label="Smooth Crossfade & Gentle Fade-Out"
              description="Softly eases volume in on track changes and fades out smoothly at track end."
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
                      Cached Metadata &amp; Offline ({offlineCachedCount} tracks)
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
            <button
              type="button"
              onClick={() => {
                onClearCachedMetadata();
                window.setTimeout(refreshStorageStats, 80);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold kafal-text-primary flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
            >
              <Trash2 className="w-3.5 h-3.5 kafal-accent-text" />
              <span>Clear Cached Metadata</span>
            </button>

            <button
              type="button"
              onClick={() => setIsResetModalOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-red-500/35 text-red-600 dark:text-red-400 hover:bg-red-500/10 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer kafal-press"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Preferences</span>
            </button>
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
                  This restores your listening languages to Pahadi default, resets Alpine Snow Light mode, Auto streaming quality, Smooth Crossfade, Sleep Timer, and clears cached metadata. Your saved favorites and custom playlists will remain untouched.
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
    </div>
  );
};
