import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  MicOff,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import {
  EQ_BANDS,
  EqualizerPreset,
} from '../utils/audioEqualizer';
import {
  AudioDspRuntimeStatus,
  AudioDspSettings,
  DSP_EQ_PRESET_OPTIONS,
  DspEqPreset,
  mapDspPresetToLegacyEq,
  readAudioDspSettings,
  sharedAudioDspEngine,
  subscribeAudioDspSettings,
} from '../services/audioDspEngine';

interface EqualizerModalProps {
  isOpen: boolean;
  isDark: boolean;
  eqPreset: EqualizerPreset;
  eqBands: number[];
  isWebAudioEqActive: boolean;
  isYouTubeFallbackActive?: boolean;
  currentTrackTitle?: string;
  onSelectPreset: (preset: Exclude<EqualizerPreset, 'Custom'>) => void;
  onChangeBand: (bandIndex: number, gainDb: number) => void;
  onResetFlat: () => void;
  onClose: () => void;
}

export const EqualizerModal: React.FC<EqualizerModalProps> = ({
  isOpen,
  eqPreset,
  eqBands,
  isWebAudioEqActive,
  isYouTubeFallbackActive = false,
  currentTrackTitle,
  onSelectPreset,
  onChangeBand,
  onResetFlat,
  onClose,
}) => {
  const [dspSettings, setDspSettings] = useState<AudioDspSettings>(() =>
    readAudioDspSettings()
  );
  const [dspStatus, setDspStatus] = useState<AudioDspRuntimeStatus>(() =>
    sharedAudioDspEngine.getStatus()
  );
  const [showFineTune, setShowFineTune] = useState<boolean>(false);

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

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isCorsFallback = Boolean(dspStatus.corsFallbackActive);
  const isDspLive =
    Boolean(dspStatus.isDspActive || isWebAudioEqActive) &&
    !isCorsFallback &&
    !isYouTubeFallbackActive;

  const formatDb = (db: number) => {
    const rounded = Math.round(db * 10) / 10;
    if (rounded > 0) return `+${rounded.toFixed(1)} dB`;
    if (rounded < 0) return `${rounded.toFixed(1)} dB`;
    return '0.0 dB';
  };

  const handleSelectDspPreset = (dspPreset: Exclude<DspEqPreset, 'Custom'>) => {
    const updated = sharedAudioDspEngine.updateSettings({ eqPreset: dspPreset });
    setDspSettings(updated);
    const legacy = mapDspPresetToLegacyEq(dspPreset);
    if (legacy !== 'Custom') {
      onSelectPreset(legacy);
    }
  };

  const handleToggleNightDrive = () => {
    const updated = sharedAudioDspEngine.updateSettings({
      nightDriveLeveler: !dspSettings.nightDriveLeveler,
    });
    setDspSettings(updated);
  };

  const handleToggleVocalReduce = () => {
    const updated = sharedAudioDspEngine.updateSettings({
      vocalReduce: !dspSettings.vocalReduce,
    });
    setDspSettings(updated);
  };

  const handleCrossfadeSecondsChange = (seconds: number) => {
    const updated = sharedAudioDspEngine.updateSettings({
      crossfadeSeconds: seconds,
    });
    setDspSettings(updated);
  };

  const handleResetAll = () => {
    const updated = sharedAudioDspEngine.updateSettings({
      eqPreset: 'Balanced',
      nightDriveLeveler: false,
      vocalReduce: false,
      crossfadeSeconds: 0,
    });
    setDspSettings(updated);
    onResetFlat();
  };

  const displayedPresetLabel =
    dspSettings.eqPreset !== 'Custom' ? dspSettings.eqPreset : eqPreset;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="kafal-sound-studio-title"
      className="fixed inset-0 z-[72] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      {/* Backdrop Scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
      />

      {/* Floating Island Sound Studio Sheet */}
      <div
        className="relative z-10 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden animate-fade-in-up max-h-[88dvh] flex flex-col"
        style={{
          paddingBottom:
            'max(1rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem))',
        }}
      >
        {/* Mobile Grab Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[var(--text-muted)]/35" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 pt-3 pb-3.5 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-primary)]/12 border border-[var(--accent-primary)]/20 flex items-center justify-center shrink-0">
              <Sliders className="w-5 h-5 text-[var(--accent-primary)]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="kafal-sound-studio-title"
                  className="font-display text-base sm:text-lg font-extrabold leading-tight kafal-text-primary"
                >
                  Sound Studio
                </h2>
                {isCorsFallback ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap">
                    <ShieldAlert className="w-3 h-3 shrink-0" />
                    <span>Standard Fallback</span>
                  </span>
                ) : isDspLive ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[var(--accent-primary)]/12 text-[var(--accent-primary)] border border-[var(--accent-primary)]/25 whitespace-nowrap">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>DSP Live</span>
                  </span>
                ) : null}
              </div>
              <p className="text-xs kafal-text-secondary truncate mt-0.5">
                {currentTrackTitle
                  ? `${currentTrackTitle} · ${displayedPresetLabel}`
                  : `Audio DSP & Crossfade · ${displayedPresetLabel}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sound Studio"
            className="w-11 h-11 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 cursor-pointer kafal-press kafal-text-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Sheet Body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          {isYouTubeFallbackActive && (
            <div className="rounded-2xl px-3.5 py-2 bg-[#FF3B5C]/10 border border-[#FF3B5C]/25 flex items-center gap-2 text-xs">
              <ShieldAlert className="w-3.5 h-3.5 text-[#FF3B5C] shrink-0" />
              <p className="font-semibold text-[#FF3B5C] whitespace-nowrap">
                EQ paused on YouTube stream
              </p>
            </div>
          )}

          {/* Subtle CORS Fallback Notice (Only when active on a CORS-restricted stream) */}
          {!isYouTubeFallbackActive && isCorsFallback && (
            <div className="rounded-2xl px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="kafal-text-secondary leading-snug">
                <span className="font-bold kafal-text-primary">
                  Standard playback fallback active.
                </span>{' '}
                This remote stream blocks browser DSP processing, so EQ &amp; vocal filters are bypassed automatically to keep playback smooth.
              </p>
            </div>
          )}

          {/* 1. EQ Preset Pill Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider kafal-text-secondary">
                EQ Preset
              </span>
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 text-xs font-semibold kafal-text-secondary hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DSP_EQ_PRESET_OPTIONS.map((preset) => {
                const active = dspSettings.eqPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectDspPreset(preset)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer kafal-press whitespace-nowrap ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white  border-transparent shadow-sm'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] kafal-text-primary hover:border-[var(--accent-primary)]/45'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Crossfade Slider (0s - 8s) */}
          <div className="rounded-2xl p-3.5 bg-[var(--bg-elevated)]/80 border border-[var(--border-hairline)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="kafal-sound-studio-crossfade"
                className="text-xs font-bold kafal-text-primary flex items-center gap-2"
              >
                <Disc3 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span>Crossfade</span>
              </label>
              <span className="text-xs font-extrabold font-mono kafal-tabular text-[var(--accent-primary)]">
                {dspSettings.crossfadeSeconds === 0
                  ? 'Off (0s)'
                  : `${dspSettings.crossfadeSeconds}s`}
              </span>
            </div>
            <input
              id="kafal-sound-studio-crossfade"
              type="range"
              min={0}
              max={8}
              step={1}
              value={dspSettings.crossfadeSeconds}
              onChange={(e) => handleCrossfadeSecondsChange(Number(e.target.value))}
              aria-label="Crossfade duration in seconds"
              className="w-full kafal-range min-h-[28px]"
            />
            <div className="flex items-center justify-between text-[10.5px] font-medium kafal-text-muted kafal-tabular">
              <span>0s (Gapless)</span>
              <span>4s</span>
              <span>8s (Smooth)</span>
            </div>
          </div>

          {/* 3. Smart DSP Toggles: Night Drive Leveler & Karaoke / Vocal Reduce */}
          <div className="rounded-2xl bg-[var(--bg-elevated)]/80 border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] overflow-hidden">
            {/* Night Drive Smart Leveler */}
            <button
              type="button"
              role="switch"
              aria-checked={dspSettings.nightDriveLeveler}
              onClick={handleToggleNightDrive}
              className="w-full px-3.5 py-3 min-h-[56px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--bg-card)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    dspSettings.nightDriveLeveler
                      ? 'bg-[var(--accent-primary)]/16 text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-card)] kafal-text-secondary'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold kafal-text-primary leading-snug">
                    Night Drive Smart Leveler
                  </span>
                  <span className="block text-[11px] kafal-text-secondary truncate mt-0.5">
                    Balances quiet verses and sudden volume peaks
                  </span>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  dspSettings.nightDriveLeveler
                    ? 'bg-[var(--accent-primary)] justify-end'
                    : 'bg-[var(--text-muted)]/30 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>

            {/* Karaoke / Vocal Reduce */}
            <button
              type="button"
              role="switch"
              aria-checked={dspSettings.vocalReduce}
              onClick={handleToggleVocalReduce}
              className="w-full px-3.5 py-3 min-h-[56px] flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--bg-card)]/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    dspSettings.vocalReduce
                      ? 'bg-[var(--accent-secondary)]/16 text-[var(--accent-secondary)]'
                      : 'bg-[var(--bg-card)] kafal-text-secondary'
                  }`}
                >
                  <MicOff className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold kafal-text-primary leading-snug">
                    Karaoke / Vocal Reduce
                  </span>
                  <span className="block text-[11px] kafal-text-secondary truncate mt-0.5">
                    Softens center lead vocals for sing-along sessions
                  </span>
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  dspSettings.vocalReduce
                    ? 'bg-[var(--accent-secondary)] justify-end'
                    : 'bg-[var(--text-muted)]/30 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>
          </div>

          {/* 4. Optional Collapsible 5-Band Fine Tuning */}
          <div className="rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowFineTune((prev) => !prev)}
              aria-expanded={showFineTune}
              className="w-full min-h-[44px] px-3.5 py-2.5 bg-[var(--bg-elevated)]/45 flex items-center justify-between gap-2 text-xs font-bold kafal-text-secondary hover:kafal-text-primary transition-colors cursor-pointer"
            >
              <span>5-Band Manual EQ Fine-Tune</span>
              {showFineTune ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showFineTune && (
              <div className="px-3.5 py-3.5 space-y-3 bg-[var(--bg-card)] border-t border-[var(--border-hairline)]">
                {EQ_BANDS.map((band, idx) => {
                  const db = eqBands[idx] ?? 0;
                  return (
                    <div key={band.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <label
                          htmlFor={`kafal-eq-slider-${band.id}`}
                          className="font-bold kafal-text-primary"
                        >
                          {band.label}
                          <span className="ml-2 text-[11px] font-normal kafal-text-secondary">
                            {band.filterType === 'lowshelf'
                              ? 'Sub & Bass'
                              : band.filterType === 'highshelf'
                                ? 'Air & Sparkle'
                                : idx === 1
                                  ? 'Warmth'
                                  : idx === 2
                                    ? 'Vocals'
                                    : 'Presence'}
                          </span>
                        </label>
                        <span className="font-mono text-xs font-bold kafal-tabular text-[var(--accent-primary)]">
                          {formatDb(db)}
                        </span>
                      </div>
                      <input
                        id={`kafal-eq-slider-${band.id}`}
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={db}
                        onChange={(e) => onChangeBand(idx, Number(e.target.value))}
                        aria-label={`${band.label} gain`}
                        className="w-full kafal-range min-h-[26px]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
