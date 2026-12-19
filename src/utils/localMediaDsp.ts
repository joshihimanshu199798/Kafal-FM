/**
 * Real 10-Band Web Audio Equalizer & DSP Controller for Local Media Playback.
 * Signal chain:
 *   MediaElementAudioSourceNode
 *     -> 10 peaking BiquadFilterNodes (31Hz..16kHz)
 *     -> Bass Boost lowshelf BiquadFilterNode (85Hz)
 *     -> Stereo Virtualizer (subtle Haas cross-delay wet mix)
 *     -> StereoPannerNode (L/R balance -1..+1)
 *     -> Master GainNode
 *     -> AudioContext.destination
 *
 * Honesty note: This applies browser-side floating-point DSP processing and
 * does NOT bypass OS audio mixing or claim bit-perfect output.
 */

export const LOCAL_EQ_FREQUENCIES = [
  31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
] as const;

export const LOCAL_EQ_LABELS = [
  '31', '62', '125', '250', '500', '1K', '2K', '4K', '8K', '16K',
] as const;

export type LocalEqPresetName =
  | 'Normal'
  | 'Bass Boost'
  | 'Rock'
  | 'Pop'
  | 'Classical'
  | 'Jazz'
  | 'Dance'
  | 'Vocal'
  | 'Custom';

export const LOCAL_EQ_PRESETS: Record<Exclude<LocalEqPresetName, 'Custom'>, number[]> = {
  Normal:       [0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  'Bass Boost': [7,  6,  5,  3,  1,  0,  0,  0,  1,  1],
  Rock:         [5,  4,  3,  1, -1, -1,  1,  3,  4,  5],
  Pop:          [-1, 1,  3,  4,  3,  0, -1,  1,  3,  3],
  Classical:    [4,  3,  2,  1, -1, -1,  0,  2,  3,  4],
  Jazz:         [3,  2,  1,  2, -1, -1,  0,  2,  3,  3],
  Dance:        [6,  5,  3,  0, -1,  1,  3,  4,  4,  3],
  Vocal:        [-2, -1, 0,  2,  4,  4,  3,  1,  0, -1],
};

export interface LocalMediaDspState {
  enabled: boolean;
  preset: LocalEqPresetName;
  bands: number[]; // length 10, range -12..+12 dB
  bassBoost: number; // 0..100
  virtualizer: number; // 0..100
  balance: number; // -1..+1
  playbackRate: number; // 0.5..2.0 (audio)
  preservesPitch: boolean;
}

const DSP_STORAGE_KEY = 'kafal_local_dsp_v1';

export const DEFAULT_LOCAL_DSP_STATE: LocalMediaDspState = {
  enabled: true,
  preset: 'Normal',
  bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bassBoost: 0,
  virtualizer: 0,
  balance: 0,
  playbackRate: 1,
  preservesPitch: true,
};

export function loadLocalDspState(): LocalMediaDspState {
  try {
    const raw = localStorage.getItem(DSP_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_DSP_STATE, bands: [...DEFAULT_LOCAL_DSP_STATE.bands] };
    const p = JSON.parse(raw) as Partial<LocalMediaDspState>;
    const bands = Array.isArray(p.bands) && p.bands.length === 10
      ? p.bands.map((v) => Math.max(-12, Math.min(12, Number(v) || 0)))
      : [...DEFAULT_LOCAL_DSP_STATE.bands];
    return {
      enabled: typeof p.enabled === 'boolean' ? p.enabled : true,
      preset: (p.preset && (p.preset === 'Custom' || p.preset in LOCAL_EQ_PRESETS) ? p.preset : 'Normal') as LocalEqPresetName,
      bands,
      bassBoost: Math.max(0, Math.min(100, Number(p.bassBoost) || 0)),
      virtualizer: Math.max(0, Math.min(100, Number(p.virtualizer) || 0)),
      balance: Math.max(-1, Math.min(1, Number(p.balance) || 0)),
      playbackRate: Math.max(0.5, Math.min(2, Number(p.playbackRate) || 1)),
      preservesPitch: typeof p.preservesPitch === 'boolean' ? p.preservesPitch : true,
    };
  } catch {
    return { ...DEFAULT_LOCAL_DSP_STATE, bands: [...DEFAULT_LOCAL_DSP_STATE.bands] };
  }
}

export function saveLocalDspState(state: LocalMediaDspState): void {
  try {
    localStorage.setItem(DSP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export class LocalMediaDspController {
  private ctx: AudioContext | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private attachedEl: HTMLMediaElement | null = null;
  private filters: BiquadFilterNode[] = [];
  private bassNode: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetDelay: DelayNode | null = null;
  private wetGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private masterGain: GainNode | null = null;
  private state: LocalMediaDspState = loadLocalDspState();

  attach(el: HTMLMediaElement): boolean {
    if (this.attachedEl === el && this.ctx) {
      this.resume();
      this.applyState(this.state);
      return true;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.source && this.attachedEl !== el) {
        try {
          this.source.disconnect();
        } catch {
          // ignore
        }
        this.source = null;
      }

      if (!this.source) {
        this.source = this.ctx.createMediaElementSource(el);
      }

      this.attachedEl = el;

      if (this.filters.length === 0) {
        this.filters = LOCAL_EQ_FREQUENCIES.map((freq, idx) => {
          const f = this.ctx!.createBiquadFilter();
          f.type = idx === 0 ? 'lowshelf' : idx === LOCAL_EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
          f.frequency.value = freq;
          f.Q.value = idx === 0 || idx === LOCAL_EQ_FREQUENCIES.length - 1 ? 0.7 : 1.4;
          f.gain.value = 0;
          return f;
        });

        this.bassNode = this.ctx.createBiquadFilter();
        this.bassNode.type = 'lowshelf';
        this.bassNode.frequency.value = 85;
        this.bassNode.gain.value = 0;

        this.dryGain = this.ctx.createGain();
        this.dryGain.gain.value = 1;

        this.wetDelay = this.ctx.createDelay(0.05);
        this.wetDelay.delayTime.value = 0.014;

        this.wetGain = this.ctx.createGain();
        this.wetGain.gain.value = 0;

        this.panner = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1;

        // Wire internal filter chain once
        for (let i = 0; i < this.filters.length - 1; i++) {
          this.filters[i].connect(this.filters[i + 1]);
        }
        this.filters[this.filters.length - 1].connect(this.bassNode);

        // Parallel dry + subtle Haas delay virtualizer
        this.bassNode.connect(this.dryGain);
        this.bassNode.connect(this.wetDelay);
        this.wetDelay.connect(this.wetGain);

        const nextTarget = this.panner || this.masterGain;
        this.dryGain.connect(nextTarget);
        this.wetGain.connect(nextTarget);
        if (this.panner) {
          this.panner.connect(this.masterGain);
        }
        this.masterGain.connect(this.ctx.destination);
      }

      this.source.connect(this.filters[0]);
      this.resume();
      this.applyState(this.state);
      return true;
    } catch {
      return false;
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  applyState(next: LocalMediaDspState): void {
    this.state = { ...next, bands: [...next.bands] };

    if (this.attachedEl) {
      this.attachedEl.playbackRate = Math.max(0.25, Math.min(4, next.playbackRate));
      const pitchEl = this.attachedEl as HTMLMediaElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if ('preservesPitch' in pitchEl) pitchEl.preservesPitch = next.preservesPitch;
      if ('mozPreservesPitch' in pitchEl) pitchEl.mozPreservesPitch = next.preservesPitch;
      if ('webkitPreservesPitch' in pitchEl) pitchEl.webkitPreservesPitch = next.preservesPitch;
    }

    if (!this.ctx || this.filters.length === 0) return;

    const now = this.ctx.currentTime;
    for (let i = 0; i < this.filters.length; i++) {
      const targetGain = next.enabled ? next.bands[i] || 0 : 0;
      this.filters[i].gain.setTargetAtTime(targetGain, now, 0.02);
    }

    if (this.bassNode) {
      const bassDb = next.enabled ? (next.bassBoost / 100) * 10 : 0;
      this.bassNode.gain.setTargetAtTime(bassDb, now, 0.025);
    }

    if (this.wetGain && this.dryGain) {
      const virt = next.enabled ? Math.max(0, Math.min(1, next.virtualizer / 100)) : 0;
      this.wetGain.gain.setTargetAtTime(virt * 0.32, now, 0.03);
      this.dryGain.gain.setTargetAtTime(1 - virt * 0.12, now, 0.03);
    }

    if (this.panner) {
      this.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, next.balance)), now, 0.02);
    }
  }

  dispose(): void {
    try {
      this.source?.disconnect();
    } catch {
      // ignore
    }
    this.source = null;
    this.attachedEl = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.filters = [];
    this.bassNode = null;
    this.dryGain = null;
    this.wetDelay = null;
    this.wetGain = null;
    this.panner = null;
    this.masterGain = null;
  }
}
