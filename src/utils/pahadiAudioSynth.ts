// Web Audio API synthesizer for authentic Pahadi Pentatonic Bansuri + Dhol-Damau cadence
// Provides a reliable studio preview stream when a YouTube video is restricted/unavailable in an iframe

const PAHADI_SCALES: Record<string, number[]> = {
  Garhwali: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25], // Durango/Bhupali pentatonic
  Kumaoni: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25], // Pahadi Jhinjhoti inflection
  Jaunsari: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33], // Harul folk mode
};

class PahadiStudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private intervalId: number | null = null;
  private isPlaying = false;
  private step = 0;
  private volume = 0.8;
  private muted = false;
  private region: string = 'Garhwali';

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.25;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public start(region: string = 'Garhwali') {
    this.region = region;
    this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.step = 0;

    this.intervalId = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx || !this.masterGain) return;
      this.triggerStep();
    }, 280);
  }

  public stop() {
    this.isPlaying = false;
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public setVolume(volZeroToHundred: number, isMuted: boolean) {
    this.volume = Math.max(0, Math.min(1, volZeroToHundred / 100));
    this.muted = isMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.25,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  private triggerStep() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const scale = PAHADI_SCALES[this.region] || PAHADI_SCALES.Garhwali;

    // Dhol-Damau / Hurka folk 6/8 Dadra / Kehrwa pulse
    const beatInBar = this.step % 6;
    if (beatInBar === 0 || beatInBar === 3) {
      this.playDholHit(now, beatInBar === 0 ? 110 : 145, beatInBar === 0 ? 0.55 : 0.35);
    } else if (beatInBar === 2 || beatInBar === 5) {
      this.playDamauChime(now, 240, 0.18);
    }

    // Bansuri Flute phrase
    if (this.step % 2 === 0 || beatInBar === 3) {
      const pattern = [0, 2, 3, 4, 5, 4, 3, 1, 2, 4, 6, 5, 4, 2, 1, 0];
      const noteIdx = pattern[Math.floor(this.step / 2) % pattern.length] % scale.length;
      const freq = scale[noteIdx];
      this.playBansuriNote(now, freq, 0.45);
    }

    this.step++;
  }

  private playBansuriNote(time: number, freq: number, duration: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const noteGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.98, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.06);

    noteGain.gain.setValueAtTime(0.001, time);
    noteGain.gain.linearRampToValueAtTime(0.35, time + 0.07);
    noteGain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(noteGain);
    noteGain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playDholHit(time: number, startFreq: number, amp: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.14);

    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.17);
  }

  private playDamauChime(time: number, freq: number, amp: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(160, time + 0.08);

    gain.gain.setValueAtTime(amp, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.1);
  }
}

export const pahadiSynth = new PahadiStudioSynth();
