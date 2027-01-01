import {
  EQ_BANDS,
  EqualizerPreset,
  getPresetBands,
  normalizeEqPreset,
  saveStoredEqBands,
  saveStoredEqPreset,
} from '../utils/audioEqualizer';
import { supportsCorsAudioStream } from './audioResolver';
import { saveCrossfadeEnabled } from '../utils/settingsStorage';
import {
  clampHeadroomTrimDb,
  headroomDbToLinear,
} from '../utils/deviceAudioProfiles';

export type DspEqPreset =
  | 'Balanced'
  | 'Deep Bass'
  | 'Vocal Clarity'
  | 'Late Night'
  | 'Custom';

export interface AudioDspSettings {
  crossfadeSeconds: number;
  eqPreset: DspEqPreset;
  eqBands: number[];
  nightDriveLeveler: boolean;
  vocalReduce: boolean;
}

export interface AudioDspRuntimeStatus {
  isDspActive: boolean;
  corsFallbackActive: boolean;
  activeDeck: 'A' | 'B';
  isCrossfading: boolean;
  analyserNode: AnalyserNode | null;
}

export const AUDIO_DSP_SETTINGS_KEY = 'kafal_audio_dsp_v1';

export const DSP_EQ_PRESET_OPTIONS: Exclude<DspEqPreset, 'Custom'>[] = [
  'Balanced',
  'Deep Bass',
  'Vocal Clarity',
  'Late Night',
];

export const DSP_EQ_PRESET_BANDS: Record<
  Exclude<DspEqPreset, 'Custom'>,
  [number, number, number, number, number]
> = {
  Balanced: [0, 0, 0, 0, 0],
  'Deep Bass': [6.5, 4, 0, 1.5, 2],
  'Vocal Clarity': [-2, 0.5, 4.5, 4, 2],
  'Late Night': [3.5, 2, -1, -2.5, -3],
};

export const DEFAULT_AUDIO_DSP_SETTINGS: AudioDspSettings = {
  crossfadeSeconds: 3,
  eqPreset: 'Balanced',
  eqBands: [...DSP_EQ_PRESET_BANDS.Balanced],
  nightDriveLeveler: false,
  vocalReduce: false,
};

const dspSettingsListeners = new Set<(settings: AudioDspSettings) => void>();

export function clampCrossfadeSeconds(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_DSP_SETTINGS.crossfadeSeconds;
  return Math.max(0, Math.min(8, Math.round(value * 2) / 2));
}

export function normalizeDspEqPreset(raw?: string | null): DspEqPreset {
  if (!raw) return 'Balanced';
  if (raw === 'Flat' || raw === 'Balanced') return 'Balanced';
  if (raw === 'Bass Boost' || raw === 'Deep Bass' || raw === 'Warm Bass') {
    return 'Deep Bass';
  }
  if (raw === 'Vocal Clarity') return 'Vocal Clarity';
  if (raw === 'Midnight Chill' || raw === 'Late Night') return 'Late Night';
  if (raw === 'Acoustic') return 'Custom';
  if (raw === 'Custom') return 'Custom';
  return 'Balanced';
}

export function mapLegacyEqPresetToDsp(preset: EqualizerPreset): DspEqPreset {
  return normalizeDspEqPreset(preset);
}

export function mapDspPresetToLegacyEq(preset: DspEqPreset): EqualizerPreset {
  if (preset === 'Balanced') return 'Flat';
  if (preset === 'Deep Bass') return 'Bass Boost';
  if (preset === 'Vocal Clarity') return 'Vocal Clarity';
  if (preset === 'Late Night') return 'Midnight Chill';
  return 'Custom';
}

export function getDspPresetBands(preset: DspEqPreset): number[] {
  if (preset === 'Custom') {
    return [...DSP_EQ_PRESET_BANDS.Balanced];
  }
  return [...(DSP_EQ_PRESET_BANDS[preset] || DSP_EQ_PRESET_BANDS.Balanced)];
}

export function readAudioDspSettings(): AudioDspSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_AUDIO_DSP_SETTINGS, eqBands: [...DEFAULT_AUDIO_DSP_SETTINGS.eqBands] };
  }
  try {
    const raw = localStorage.getItem(AUDIO_DSP_SETTINGS_KEY);
    if (!raw) {
      // Seed cleanly from legacy EQ / crossfade preferences if present
      const legacyCrossfade = localStorage.getItem('kafal_crossfade_enabled');
      const legacyEq = normalizeEqPreset(localStorage.getItem('kafal_fm_eq_preset_v1'));
      const mappedPreset = mapLegacyEqPresetToDsp(legacyEq);
      let bands = getDspPresetBands(mappedPreset);
      if (legacyEq === 'Acoustic' || legacyEq === 'Custom') {
        try {
          const rawBands = localStorage.getItem('kafal_fm_eq_bands_v1');
          const parsedBands = rawBands ? JSON.parse(rawBands) : null;
          if (
            Array.isArray(parsedBands) &&
            parsedBands.length === EQ_BANDS.length &&
            parsedBands.every((n) => typeof n === 'number' && Number.isFinite(n))
          ) {
            bands = parsedBands.map((n) => Math.max(-12, Math.min(12, n)));
          } else if (legacyEq === 'Acoustic') {
            bands = getPresetBands('Acoustic');
          }
        } catch {
          // ignore
        }
      }
      return {
        crossfadeSeconds: legacyCrossfade === 'false' ? 0 : 3,
        eqPreset: mappedPreset,
        eqBands: bands,
        nightDriveLeveler: false,
        vocalReduce: false,
      };
    }

    const parsed = JSON.parse(raw) as Partial<AudioDspSettings>;
    const eqPreset = normalizeDspEqPreset(parsed?.eqPreset);
    const validBands =
      Array.isArray(parsed?.eqBands) &&
      parsed.eqBands.length === EQ_BANDS.length &&
      parsed.eqBands.every((v) => typeof v === 'number' && Number.isFinite(v))
        ? parsed.eqBands.map((v) => Math.max(-12, Math.min(12, v)))
        : getDspPresetBands(eqPreset);

    return {
      crossfadeSeconds: clampCrossfadeSeconds(
        typeof parsed?.crossfadeSeconds === 'number'
          ? parsed.crossfadeSeconds
          : DEFAULT_AUDIO_DSP_SETTINGS.crossfadeSeconds
      ),
      eqPreset,
      eqBands: validBands,
      nightDriveLeveler: Boolean(parsed?.nightDriveLeveler),
      vocalReduce: Boolean(parsed?.vocalReduce),
    };
  } catch {
    return { ...DEFAULT_AUDIO_DSP_SETTINGS, eqBands: [...DEFAULT_AUDIO_DSP_SETTINGS.eqBands] };
  }
}

export function saveAudioDspSettings(
  partial: Partial<AudioDspSettings>
): AudioDspSettings {
  const current = readAudioDspSettings();
  const nextPreset =
    partial.eqPreset !== undefined
      ? normalizeDspEqPreset(partial.eqPreset)
      : current.eqPreset;
  const nextBands =
    Array.isArray(partial.eqBands) && partial.eqBands.length === EQ_BANDS.length
      ? partial.eqBands.map((v) =>
          Math.max(-12, Math.min(12, Math.round((Number(v) || 0) * 10) / 10))
        )
      : partial.eqPreset !== undefined && nextPreset !== 'Custom'
        ? getDspPresetBands(nextPreset)
        : current.eqBands;

  const next: AudioDspSettings = {
    crossfadeSeconds:
      partial.crossfadeSeconds !== undefined
        ? clampCrossfadeSeconds(partial.crossfadeSeconds)
        : current.crossfadeSeconds,
    eqPreset: nextPreset,
    eqBands: nextBands,
    nightDriveLeveler:
      partial.nightDriveLeveler !== undefined
        ? Boolean(partial.nightDriveLeveler)
        : current.nightDriveLeveler,
    vocalReduce:
      partial.vocalReduce !== undefined
        ? Boolean(partial.vocalReduce)
        : current.vocalReduce,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(AUDIO_DSP_SETTINGS_KEY, JSON.stringify(next));
      // Keep legacy crossfade & EQ keys synchronized for existing UI consumers
      saveCrossfadeEnabled(next.crossfadeSeconds > 0);
      saveStoredEqPreset(mapDspPresetToLegacyEq(next.eqPreset));
      saveStoredEqBands(next.eqBands);
    } catch {
      // ignore storage quota errors
    }
  }

  for (const listener of dspSettingsListeners) {
    try {
      listener(next);
    } catch {
      // ignore subscriber error
    }
  }
  return next;
}

export function subscribeAudioDspSettings(
  listener: (settings: AudioDspSettings) => void
): () => void {
  dspSettingsListeners.add(listener);
  return () => {
    dspSettingsListeners.delete(listener);
  };
}

function getStreamOrigin(url: string): string {
  try {
    return new URL(url, typeof window !== 'undefined' ? window.location.href : 'https://localhost').origin;
  } catch {
    return '';
  }
}

export interface DeckLoadOptions {
  volume?: number;
  muted?: boolean;
  playbackRate?: number;
  startTimeSec?: number;
  autoplay?: boolean;
  loop?: boolean;
  preload?: 'auto' | 'metadata' | 'none';
  loadTimeoutMs?: number;
  forceStandardPlayback?: boolean;
  onCorsFallback?: (url: string) => void;
  onFatalError?: (err: unknown) => void;
}

interface DeckSlot {
  id: 'A' | 'B';
  corsAudio: HTMLAudioElement | null;
  standardAudio: HTMLAudioElement | null;
  activeMode: 'dsp' | 'standard';
  currentUrl: string;
  deckGainNode: GainNode | null;
  softwareGain: number;
  corsFailedForCurrentUrl: boolean;
}

/**
 * Dual-Deck CORS-Safe Web Audio DSP & Crossfade Engine.
 *
 * - Maintains Primary (A) & Secondary (B) HTML5 <audio> decks for smooth 0s–8s crossfades.
 * - Routes CORS-compatible streams through a Web Audio graph:
 *     MediaElementAudioSourceNode -> Deck Gain -> 5-Band BiquadFilterNode EQ ->
 *     Stereo Mid-Side Vocal Reduce (Karaoke) -> DynamicsCompressorNode (Night Drive Smart Leveler) ->
 *     AnalyserNode -> Master Gain -> destination.
 * - Critical CORS Safeguard: Never leaves an un-tainted stream silenced by MediaElementAudioSourceNode;
 *   if a remote stream rejects `crossOrigin="anonymous"`, immediately retries that track on a separate
 *   standard <audio> element (without `crossOrigin`) and gracefully disables DSP for that track.
 */
export class AudioDspEngine {
  private audioCtx: AudioContext | null = null;
  private preInputBus: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private normalDryGain: GainNode | null = null;
  private karaokeWetGain: GainNode | null = null;
  private postVocalBus: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private levelerMakeupGain: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private masterGainNode: GainNode | null = null;

  private connectedSourceMap = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();
  private corsBlockedOrigins = new Set<string>();
  private corsBlockedUrls = new Set<string>();

  private settings: AudioDspSettings = readAudioDspSettings();
  private activeDeckId: 'A' | 'B' = 'A';
  private masterVolume = 1;
  private headroomTrimDb = 0;
  private isMuted = false;
  private crossfadeIntervalId: number | null = null;
  private crossfadeToken = 0;
  private isCrossfading = false;

  private deckA: DeckSlot = {
    id: 'A',
    corsAudio: null,
    standardAudio: null,
    activeMode: 'standard',
    currentUrl: '',
    deckGainNode: null,
    softwareGain: 1,
    corsFailedForCurrentUrl: false,
  };

  private deckB: DeckSlot = {
    id: 'B',
    corsAudio: null,
    standardAudio: null,
    activeMode: 'standard',
    currentUrl: '',
    deckGainNode: null,
    softwareGain: 0,
    corsFailedForCurrentUrl: false,
  };

  private statusListeners = new Set<(status: AudioDspRuntimeStatus) => void>();

  constructor() {
    subscribeAudioDspSettings((next) => {
      this.settings = next;
      this.applySettingsToGraph();
    });
  }

  public getSettings(): AudioDspSettings {
    return { ...this.settings, eqBands: [...this.settings.eqBands] };
  }

  public updateSettings(partial: Partial<AudioDspSettings>): AudioDspSettings {
    const next = saveAudioDspSettings(partial);
    this.settings = next;
    this.applySettingsToGraph();
    this.emitStatus();
    return next;
  }

  public subscribeStatus(
    listener: (status: AudioDspRuntimeStatus) => void
  ): () => void {
    this.statusListeners.add(listener);
    listener(this.getRuntimeStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public getStatus(): AudioDspRuntimeStatus {
    return this.getRuntimeStatus();
  }

  public getRuntimeStatus(): AudioDspRuntimeStatus {
    const activeDeck = this.getDeckSlot(this.activeDeckId);
    const hasUrl = Boolean(activeDeck.currentUrl);
    const isDspActive =
      hasUrl &&
      activeDeck.activeMode === 'dsp' &&
      Boolean(this.audioCtx) &&
      this.audioCtx?.state !== 'closed';
    return {
      isDspActive,
      corsFallbackActive: Boolean(hasUrl && activeDeck.corsFailedForCurrentUrl),
      activeDeck: this.activeDeckId,
      isCrossfading: this.isCrossfading,
      analyserNode: isDspActive ? this.analyserNode : null,
    };
  }

  private emitStatus(): void {
    const status = this.getRuntimeStatus();
    for (const listener of this.statusListeners) {
      try {
        listener(status);
      } catch {
        // ignore listener error
      }
    }
  }

  private getDeckSlot(id: 'A' | 'B'): DeckSlot {
    return id === 'A' ? this.deckA : this.deckB;
  }

  public getStandbyDeckId(): 'A' | 'B' {
    return this.activeDeckId === 'A' ? 'B' : 'A';
  }

  public getActiveAudioElement(): HTMLAudioElement | null {
    const slot = this.getDeckSlot(this.activeDeckId);
    return slot.activeMode === 'dsp' ? slot.corsAudio : slot.standardAudio;
  }

  public getDeckAudioElement(id: 'A' | 'B'): HTMLAudioElement | null {
    const slot = this.getDeckSlot(id);
    return slot.activeMode === 'dsp' ? slot.corsAudio : slot.standardAudio;
  }

  public getIncomingDeckAudioElement(): HTMLAudioElement | null {
    if (!this.isCrossfading) return null;
    const standbyId = this.getStandbyDeckId();
    const slot = this.getDeckSlot(standbyId);
    if (!slot.currentUrl) return null;
    return slot.activeMode === 'dsp' ? slot.corsAudio : slot.standardAudio;
  }

  public getDiagnosticsAudioContextInfo(): {
    sampleRate: number | null;
    baseLatency: number | null;
    state: AudioContextState | null;
  } {
    const ctx = this.audioCtx;
    if (!ctx) {
      return { sampleRate: null, baseLatency: null, state: null };
    }
    const rawBaseLatency = (ctx as AudioContext & { baseLatency?: number }).baseLatency;
    return {
      sampleRate: Number.isFinite(ctx.sampleRate) ? ctx.sampleRate : null,
      baseLatency:
        typeof rawBaseLatency === 'number' && Number.isFinite(rawBaseLatency)
          ? rawBaseLatency
          : null,
      state: ctx.state,
    };
  }

  public getDiagnosticsGainInfo(): {
    masterVolume: number;
    headroomTrimDb: number;
    isMuted: boolean;
    activeDeck: 'A' | 'B';
    activeMode: 'dsp' | 'standard';
    activeDeckGain: number;
    nightDriveLeveler: boolean;
    eqPreset: DspEqPreset;
    vocalReduce: boolean;
    crossfadeSeconds: number;
    isCrossfading: boolean;
    corsFallbackActive: boolean;
    currentUrl: string;
  } {
    const slot = this.getDeckSlot(this.activeDeckId);
    return {
      masterVolume: this.masterVolume,
      headroomTrimDb: this.headroomTrimDb,
      isMuted: this.isMuted,
      activeDeck: this.activeDeckId,
      activeMode: slot.activeMode,
      activeDeckGain: slot.softwareGain,
      nightDriveLeveler: this.settings.nightDriveLeveler,
      eqPreset: this.settings.eqPreset,
      vocalReduce: this.settings.vocalReduce,
      crossfadeSeconds: this.settings.crossfadeSeconds,
      isCrossfading: this.isCrossfading,
      corsFallbackActive: Boolean(slot.currentUrl && slot.corsFailedForCurrentUrl),
      currentUrl: slot.currentUrl,
    };
  }

  public getHeadroomTrimDb(): number {
    return this.headroomTrimDb;
  }

  public setHeadroomTrimDb(db: number): void {
    const clamped = clampHeadroomTrimDb(db);
    if (this.headroomTrimDb === clamped) return;
    this.headroomTrimDb = clamped;
    this.syncDeckElementVolumes();
    if (this.masterGainNode && this.audioCtx && this.audioCtx.state !== 'closed') {
      const eff = this.isMuted
        ? 0
        : Math.max(0, Math.min(1, this.masterVolume * headroomDbToLinear(this.headroomTrimDb)));
      this.masterGainNode.gain.setTargetAtTime(eff, this.audioCtx.currentTime, 0.03);
    }
  }

  public isCorsRestrictedUrl(url: string): boolean {
    if (!url) return true;
    if (url.startsWith('data:audio/wav')) return true;
    if (this.corsBlockedUrls.has(url)) return true;
    const origin = getStreamOrigin(url);
    return Boolean(origin && this.corsBlockedOrigins.has(origin));
  }

  public shouldPreferDspPath(url: string): boolean {
    if (!url || url.startsWith('data:audio/wav')) return false;
    if (this.isCorsRestrictedUrl(url)) return false;
    const dspFeaturesWanted =
      this.settings.eqPreset !== 'Balanced' ||
      this.settings.nightDriveLeveler ||
      this.settings.vocalReduce ||
      this.settings.eqBands.some((b) => Math.abs(b) >= 0.25);

    if (supportsCorsAudioStream(url)) return true;
    return dspFeaturesWanted;
  }

  private ensureAudioGraph(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioCtx();
        const ctx = this.audioCtx;

        this.preInputBus = ctx.createGain();
        this.preInputBus.gain.value = 1;

        // 5-Band BiquadFilterNode EQ Chain
        this.eqNodes = EQ_BANDS.map((spec) => {
          const filter = ctx.createBiquadFilter();
          filter.type = spec.filterType;
          filter.frequency.value = spec.frequencyHz;
          filter.Q.value = spec.q;
          filter.gain.value = 0;
          return filter;
        });

        let head: AudioNode = this.preInputBus;
        for (const filter of this.eqNodes) {
          head.connect(filter);
          head = filter;
        }

        // Stereo Mid-Side Vocal Reduce / Karaoke sub-graph + dry bypass
        this.postVocalBus = ctx.createGain();
        this.postVocalBus.gain.value = 1;

        this.normalDryGain = ctx.createGain();
        this.normalDryGain.gain.value = 1;
        head.connect(this.normalDryGain);
        this.normalDryGain.connect(this.postVocalBus);

        // Karaoke side extractor: (L - R) cancels center-panned vocals, while a
        // gentle 130Hz low-pass preserves center bass weight.
        const splitter = ctx.createChannelSplitter(2);
        const merger = ctx.createChannelMerger(2);
        const invertR = ctx.createGain();
        invertR.gain.value = -1;
        const sideMixGain = ctx.createGain();
        sideMixGain.gain.value = 0.9;

        const bassRetentionFilter = ctx.createBiquadFilter();
        bassRetentionFilter.type = 'lowpass';
        bassRetentionFilter.frequency.value = 130;
        const bassRetentionGain = ctx.createGain();
        bassRetentionGain.gain.value = 0.55;

        this.karaokeWetGain = ctx.createGain();
        this.karaokeWetGain.gain.value = 0;

        head.connect(splitter);
        splitter.connect(sideMixGain, 0);
        splitter.connect(invertR, 1);
        invertR.connect(sideMixGain);

        head.connect(bassRetentionFilter);
        bassRetentionFilter.connect(bassRetentionGain);

        sideMixGain.connect(merger, 0, 0);
        sideMixGain.connect(merger, 0, 1);
        bassRetentionGain.connect(merger, 0, 0);
        bassRetentionGain.connect(merger, 0, 1);
        merger.connect(this.karaokeWetGain);
        this.karaokeWetGain.connect(this.postVocalBus);

        // Night Drive Smart Leveler (DynamicsCompressorNode + subtle makeup gain)
        this.compressorNode = ctx.createDynamicsCompressor();
        this.levelerMakeupGain = ctx.createGain();
        this.analyserNode = ctx.createAnalyser();
        this.analyserNode.fftSize = 256;
        this.analyserNode.smoothingTimeConstant = 0.8;

        this.masterGainNode = ctx.createGain();
        this.masterGainNode.gain.value = 1;

        this.postVocalBus.connect(this.compressorNode);
        this.compressorNode.connect(this.levelerMakeupGain);
        this.levelerMakeupGain.connect(this.analyserNode);
        this.analyserNode.connect(this.masterGainNode);
        this.masterGainNode.connect(ctx.destination);

        this.deckA.deckGainNode = ctx.createGain();
        this.deckA.deckGainNode.gain.value = this.deckA.softwareGain;
        this.deckA.deckGainNode.connect(this.preInputBus);

        this.deckB.deckGainNode = ctx.createGain();
        this.deckB.deckGainNode.gain.value = this.deckB.softwareGain;
        this.deckB.deckGainNode.connect(this.preInputBus);
      }

      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }

      this.applySettingsToGraph();
      return true;
    } catch {
      return false;
    }
  }

  private ensureAudioElementForDeck(
    slot: DeckSlot,
    mode: 'dsp' | 'standard'
  ): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;

    if (mode === 'dsp') {
      if (!slot.corsAudio) {
        const el = new Audio();
        el.crossOrigin = 'anonymous';
        el.preload = 'auto';
        el.setAttribute('playsinline', '');
        slot.corsAudio = el;
      }
      if (this.ensureAudioGraph() && slot.deckGainNode && this.audioCtx) {
        if (!this.connectedSourceMap.has(slot.corsAudio)) {
          try {
            const source = this.audioCtx.createMediaElementSource(slot.corsAudio);
            source.connect(slot.deckGainNode);
            this.connectedSourceMap.set(slot.corsAudio, source);
          } catch {
            return null;
          }
        }
      }
      return slot.corsAudio;
    }

    if (!slot.standardAudio) {
      const el = new Audio();
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      slot.standardAudio = el;
    }
    return slot.standardAudio;
  }

  public applySettingsToGraph(): void {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state === 'closed') return;
    const now = ctx.currentTime;

    // 1. 5-Band EQ gains
    this.eqNodes.forEach((node, idx) => {
      const gainDb = Math.max(-12, Math.min(12, this.settings.eqBands[idx] ?? 0));
      node.gain.setTargetAtTime(gainDb, now, 0.03);
    });

    // 2. Vocal Reduce / Karaoke blend
    const karaokeOn = Boolean(this.settings.vocalReduce);
    if (this.normalDryGain && this.karaokeWetGain) {
      this.normalDryGain.gain.setTargetAtTime(karaokeOn ? 0 : 1, now, 0.04);
      this.karaokeWetGain.gain.setTargetAtTime(karaokeOn ? 1 : 0, now, 0.04);
    }

    // 3. Night Drive / Loudness Normalization (DynamicsCompressorNode, capped at 0 dB ceiling)
    if (this.compressorNode && this.levelerMakeupGain) {
      if (this.settings.nightDriveLeveler) {
        this.compressorNode.threshold.setTargetAtTime(-20, now, 0.04);
        this.compressorNode.knee.setTargetAtTime(18, now, 0.04);
        this.compressorNode.ratio.setTargetAtTime(3.5, now, 0.04);
        this.compressorNode.attack.setTargetAtTime(0.008, now, 0.02);
        this.compressorNode.release.setTargetAtTime(0.24, now, 0.04);
        this.levelerMakeupGain.gain.setTargetAtTime(1.0, now, 0.05);
      } else {
        this.compressorNode.threshold.setTargetAtTime(0, now, 0.04);
        this.compressorNode.knee.setTargetAtTime(0, now, 0.04);
        this.compressorNode.ratio.setTargetAtTime(1, now, 0.04);
        this.levelerMakeupGain.gain.setTargetAtTime(1, now, 0.05);
      }
    }

    // 4. Master gain synced with volume/mute + strictly non-positive headroom trim
    if (this.masterGainNode) {
      const trimLinear = headroomDbToLinear(this.headroomTrimDb);
      const effectiveMaster = this.isMuted
        ? 0
        : Math.max(0, Math.min(1, this.masterVolume * trimLinear));
      this.masterGainNode.gain.setTargetAtTime(effectiveMaster, now, 0.02);
    }
  }

  public setOutputGain(volume01: number, muted: boolean): void {
    this.masterVolume = Math.max(0, Math.min(1, volume01));
    this.isMuted = muted;
    this.syncDeckElementVolumes();
    if (this.masterGainNode && this.audioCtx && this.audioCtx.state !== 'closed') {
      const trimLinear = headroomDbToLinear(this.headroomTrimDb);
      const eff = muted ? 0 : Math.max(0, Math.min(1, this.masterVolume * trimLinear));
      this.masterGainNode.gain.setTargetAtTime(eff, this.audioCtx.currentTime, 0.02);
    }
  }

  private syncDeckElementVolumes(): void {
    const trimLinear = headroomDbToLinear(this.headroomTrimDb);
    const master = this.isMuted ? 0 : Math.max(0, Math.min(1, this.masterVolume * trimLinear));
    for (const slot of [this.deckA, this.deckB]) {
      if (slot.activeMode === 'dsp') {
        if (slot.corsAudio) {
          // Master & deck gain live in Web Audio GainNodes; keep element at 1
          slot.corsAudio.volume = 1;
          slot.corsAudio.muted = this.isMuted;
        }
        if (slot.deckGainNode && this.audioCtx && this.audioCtx.state !== 'closed') {
          slot.deckGainNode.gain.setValueAtTime(
            Math.max(0, Math.min(1, slot.softwareGain)),
            this.audioCtx.currentTime
          );
        }
      } else if (slot.standardAudio) {
        slot.standardAudio.muted = this.isMuted;
        slot.standardAudio.volume = Math.max(
          0,
          Math.min(1, master * slot.softwareGain)
        );
      }
    }
  }

  private pauseAndClearElement(el: HTMLAudioElement | null): void {
    if (!el) return;
    try {
      el.pause();
      if (el.getAttribute('src')) {
        el.removeAttribute('src');
        el.load();
      }
    } catch {
      // ignore cleanup error
    }
  }

  /**
   * Loads `streamUrl` into deck `A` or `B` with automatic CORS fallback:
   * if `crossOrigin="anonymous"` fails to load due to CORS, retries on a
   * clean non-CORS HTML5 `<audio>` element with DSP bypassed.
   */
  public async loadDeck(
    deckId: 'A' | 'B',
    streamUrl: string,
    options: DeckLoadOptions = {}
  ): Promise<{ element: HTMLAudioElement; mode: 'dsp' | 'standard'; corsFallback: boolean }> {
    const slot = this.getDeckSlot(deckId);
    slot.currentUrl = streamUrl;
    slot.corsFailedForCurrentUrl = false;
    slot.softwareGain =
      typeof options.volume === 'number'
        ? Math.max(0, Math.min(1, options.volume))
        : deckId === this.activeDeckId
          ? 1
          : 0;

    const tryDsp =
      !options.forceStandardPlayback && this.shouldPreferDspPath(streamUrl);

    if (tryDsp) {
      const corsEl = this.ensureAudioElementForDeck(slot, 'dsp');
      if (corsEl) {
        this.pauseAndClearElement(slot.standardAudio);
        slot.activeMode = 'dsp';
        const loadedOk = await this.attemptElementLoad(corsEl, streamUrl, options);
        if (loadedOk) {
          this.syncDeckElementVolumes();
          this.emitStatus();
          return { element: corsEl, mode: 'dsp', corsFallback: false };
        }
        // CORS restriction or tainted media load error -> remember host and fall back cleanly
        this.corsBlockedUrls.add(streamUrl);
        const origin = getStreamOrigin(streamUrl);
        if (origin) this.corsBlockedOrigins.add(origin);
        slot.corsFailedForCurrentUrl = true;
        this.pauseAndClearElement(corsEl);
        options.onCorsFallback?.(streamUrl);
      }
    }

    const stdEl = this.ensureAudioElementForDeck(slot, 'standard');
    if (!stdEl) {
      throw new Error('HTMLAudioElement unavailable in current runtime');
    }
    this.pauseAndClearElement(slot.corsAudio);
    slot.activeMode = 'standard';
    const stdOk = await this.attemptElementLoad(stdEl, streamUrl, options);
    this.syncDeckElementVolumes();
    this.emitStatus();
    if (!stdOk) {
      options.onFatalError?.(new Error('Standard audio playback failed to load'));
    }
    return {
      element: stdEl,
      mode: 'standard',
      corsFallback: slot.corsFailedForCurrentUrl,
    };
  }

  private attemptElementLoad(
    el: HTMLAudioElement,
    streamUrl: string,
    options: DeckLoadOptions
  ): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        el.removeEventListener('loadedmetadata', onReady);
        el.removeEventListener('canplay', onReady);
        el.removeEventListener('error', onError);
        if (timer) window.clearTimeout(timer);
        resolve(ok);
      };

      const onReady = () => {
        if (
          typeof options.startTimeSec === 'number' &&
          options.startTimeSec > 0
        ) {
          try {
            el.currentTime = options.startTimeSec;
          } catch {
            // ignore seek during load
          }
        }
        if (options.autoplay) {
          void el.play().catch(() => {});
        }
        finish(true);
      };

      const onError = () => finish(false);

      const loadTimeoutMs =
        typeof options.loadTimeoutMs === 'number' && options.loadTimeoutMs >= 1500
          ? options.loadTimeoutMs
          : options.autoplay === false
            ? 6500
            : 5500;

      const timer = window.setTimeout(() => {
        // Consider element ready if it has at least current frame data (readyState >= 2) or metadata
        finish(el.readyState >= 1);
      }, loadTimeoutMs);

      el.addEventListener('loadedmetadata', onReady);
      el.addEventListener('canplay', onReady);
      el.addEventListener('error', onError);

      try {
        el.preload = options.preload || 'auto';
        el.loop = Boolean(options.loop || streamUrl.startsWith('data:audio/wav'));
        el.playbackRate = options.playbackRate || 1;
        el.muted = Boolean(options.muted ?? this.isMuted);
        el.src = streamUrl;
        el.load();
      } catch {
        finish(false);
      }
    });
  }

  /**
   * Executes an equal-power dual-deck crossfade from the current active deck
   * to the standby deck over `durationSeconds` (0s to 8s).
   * - Waits briefly (up to 1.2s) for the incoming standby deck to actually buffer/start
   *   so slow networks never create an audible silence dip.
   * - Uses Web Audio sample-accurate gain curves when both decks share the DSP bus.
   * - Uses a background-safe 40ms interval timer instead of requestAnimationFrame so
   *   crossfades complete reliably even when the screen locks or tab backgrounds.
   */
  public startCrossfadeToStandby(
    durationSeconds: number,
    onComplete?: (newActiveDeck: 'A' | 'B') => void
  ): HTMLAudioElement | null {
    this.cancelCrossfade();
    const token = ++this.crossfadeToken;

    const clampedSec = Math.max(
      0,
      Math.min(8, Number.isFinite(durationSeconds) ? durationSeconds : 0)
    );
    const outgoing = this.getDeckSlot(this.activeDeckId);
    const incomingId = this.getStandbyDeckId();
    const incoming = this.getDeckSlot(incomingId);
    const incomingEl = this.getDeckAudioElement(incomingId);

    if (!incomingEl || !incoming.currentUrl) {
      return null;
    }

    const finalizeHandoff = () => {
      if (token !== this.crossfadeToken) return;
      if (this.crossfadeIntervalId !== null) {
        window.clearInterval(this.crossfadeIntervalId);
        this.crossfadeIntervalId = null;
      }
      this.isCrossfading = false;
      outgoing.softwareGain = 0;
      incoming.softwareGain = 1;
      this.syncDeckElementVolumes();
      this.pauseAndClearElement(this.getDeckAudioElement(outgoing.id));
      outgoing.currentUrl = '';
      this.activeDeckId = incomingId;
      this.emitStatus();
      onComplete?.(incomingId);
    };

    const runFadeCurve = () => {
      if (token !== this.crossfadeToken) return;
      if (clampedSec <= 0.05) {
        finalizeHandoff();
        return;
      }

      const bothDsp =
        outgoing.activeMode === 'dsp' &&
        incoming.activeMode === 'dsp' &&
        outgoing.deckGainNode &&
        incoming.deckGainNode &&
        this.audioCtx &&
        this.audioCtx.state === 'running';

      if (bothDsp && this.audioCtx && outgoing.deckGainNode && incoming.deckGainNode) {
        const steps = 64;
        const outCurve = new Float32Array(steps);
        const inCurve = new Float32Array(steps);
        for (let i = 0; i < steps; i += 1) {
          const p = i / (steps - 1);
          outCurve[i] = Math.cos(p * Math.PI * 0.5);
          inCurve[i] = Math.sin(p * Math.PI * 0.5);
        }
        const t0 = this.audioCtx.currentTime;
        try {
          outgoing.deckGainNode.gain.cancelScheduledValues(t0);
          incoming.deckGainNode.gain.cancelScheduledValues(t0);
          outgoing.deckGainNode.gain.setValueCurveAtTime(outCurve, t0, clampedSec);
          incoming.deckGainNode.gain.setValueCurveAtTime(inCurve, t0, clampedSec);
        } catch {
          // Fall through cleanly to interval stepping below
        }
      }

      const startTime = performance.now();
      const durationMs = clampedSec * 1000;

      this.crossfadeIntervalId = window.setInterval(() => {
        if (token !== this.crossfadeToken) {
          if (this.crossfadeIntervalId !== null) {
            window.clearInterval(this.crossfadeIntervalId);
            this.crossfadeIntervalId = null;
          }
          return;
        }
        const progress = Math.max(0, Math.min(1, (performance.now() - startTime) / durationMs));
        // Equal-power sinusoidal curve keeps perceived loudness smooth
        outgoing.softwareGain = Math.cos(progress * Math.PI * 0.5);
        incoming.softwareGain = Math.sin(progress * Math.PI * 0.5);
        if (!bothDsp) {
          this.syncDeckElementVolumes();
        }
        if (progress >= 1) {
          finalizeHandoff();
        }
      }, 40);
    };

    this.isCrossfading = true;
    this.emitStatus();
    incoming.softwareGain = 0;
    this.syncDeckElementVolumes();

    const waitForIncomingReady = new Promise<void>((resolve) => {
      if (incomingEl.readyState >= 2) {
        resolve();
        return;
      }
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        incomingEl.removeEventListener('playing', finish);
        incomingEl.removeEventListener('canplay', finish);
        window.clearTimeout(guardTimer);
        resolve();
      };
      incomingEl.addEventListener('playing', finish);
      incomingEl.addEventListener('canplay', finish);
      const guardTimer = window.setTimeout(finish, 800);
    });

    void incomingEl.play().catch(() => {});
    void waitForIncomingReady.then(() => {
      if (token !== this.crossfadeToken) return;
      runFadeCurve();
    });
    return incomingEl;
  }

  public cancelCrossfade(): void {
    this.crossfadeToken += 1;
    if (this.crossfadeIntervalId !== null) {
      window.clearInterval(this.crossfadeIntervalId);
      this.crossfadeIntervalId = null;
    }
    this.isCrossfading = false;
  }

  public stopAllDecks(): void {
    this.cancelCrossfade();
    for (const slot of [this.deckA, this.deckB]) {
      this.pauseAndClearElement(slot.corsAudio);
      this.pauseAndClearElement(slot.standardAudio);
      slot.currentUrl = '';
      slot.corsFailedForCurrentUrl = false;
    }
    this.emitStatus();
  }

  public destroy(): void {
    this.stopAllDecks();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
  }
}

export const sharedAudioDspEngine = new AudioDspEngine();

/**
 * Utility helper to attach a CORS-safe single <audio> element or determine whether
 * a stream URL can safely use `crossOrigin="anonymous"` with Web Audio DSP.
 */
export function attemptCorsAudioAttach(
  audioEl: HTMLAudioElement,
  streamUrl: string
): boolean {
  if (!streamUrl || sharedAudioDspEngine.isCorsRestrictedUrl(streamUrl)) {
    audioEl.removeAttribute('crossorigin');
    return false;
  }
  if (sharedAudioDspEngine.shouldPreferDspPath(streamUrl)) {
    audioEl.crossOrigin = 'anonymous';
    return true;
  }
  audioEl.removeAttribute('crossorigin');
  return false;
}
