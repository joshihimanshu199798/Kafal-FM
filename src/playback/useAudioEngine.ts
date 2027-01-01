import { useCallback, useSyncExternalStore } from 'react';
import { Track } from '../data/tracks';
import {
  audioEngine,
  type AudioEngineSnapshot,
  type PlaybackLogEntry,
  type SleepTimerPreset,
  type TrackTransitionFadeSec,
} from './audioEngine';
import type { DeviceAudioProfilePatch } from '../utils/deviceAudioProfiles';

export interface UseAudioEngineResult extends AudioEngineSnapshot {
  loadTrack: (
    track: Track,
    options?: { queue?: Track[]; startAtSeconds?: number }
  ) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  stop: () => Promise<void>;
  seekTo: (seconds: number) => Promise<void>;
  playNext: () => void;
  playPrevious: () => void;
  retryCurrent: () => Promise<void>;
  setQueue: (queue: Track[], activeTrack?: Track | null) => void;
  setVolume: (volume: number) => void;
  setPlaybackRate: (rate: number) => void;
  setSmartBufferingEnabled: (enabled: boolean) => void;
  setPauseOnOutputDisconnect: (enabled: boolean) => void;
  setAutoResumeOnReconnect: (enabled: boolean) => void;
  setTrackTransitionFadeSec: (seconds: TrackTransitionFadeSec) => void;
  setSleepTimer: (preset: SleepTimerPreset) => void;
  clearSleepTimer: () => void;
  updateActiveDeviceProfile: (patch: DeviceAudioProfilePatch) => void;
  resetActiveDeviceProfile: () => void;
  simulateBluetoothDisconnect: () => void;
  simulateBufferStall: (durationMs?: number) => void;
  resetSimulationState: () => Promise<void>;
  clearDiagnosticsLogOnly: () => void;
  recordEvent: (
    stage: string,
    detail: string,
    trackKey?: string,
    meta?: { code?: string | number; reason?: string }
  ) => void;
  getPlaybackLog: () => readonly PlaybackLogEntry[];
  clearPlaybackLog: () => void;
  copyPlaybackLog: () => Promise<boolean>;
}

/**
 * React hook subscribing to the decoupled `audioEngine` singleton via
 * `useSyncExternalStore`. Safe to mount in any tab, mini-player, Now Playing
 * view, or Settings screen without resetting or unmounting active playback.
 */
export function useAudioEngine(): UseAudioEngineResult {
  const snapshot = useSyncExternalStore(
    audioEngine.subscribe,
    audioEngine.getSnapshot,
    audioEngine.getSnapshot
  );

  const loadTrack = useCallback(
    (track: Track, options?: { queue?: Track[]; startAtSeconds?: number }) =>
      audioEngine.loadTrack(track, options),
    []
  );

  const togglePlayPause = useCallback(() => audioEngine.togglePlayPause(), []);
  const play = useCallback(() => audioEngine.resume(), []);
  const pause = useCallback(() => audioEngine.pause(), []);
  const stop = useCallback(() => audioEngine.stop(), []);
  const seekTo = useCallback((seconds: number) => audioEngine.seekTo(seconds), []);
  const playNext = useCallback(() => audioEngine.playNext(), []);
  const playPrevious = useCallback(() => audioEngine.playPrevious(), []);
  const retryCurrent = useCallback(() => audioEngine.retryCurrent(), []);
  const setQueue = useCallback(
    (queue: Track[], activeTrack?: Track | null) =>
      audioEngine.setQueue(queue, activeTrack),
    []
  );
  const setVolume = useCallback((volume: number) => audioEngine.setVolume(volume), []);
  const setPlaybackRate = useCallback(
    (rate: number) => audioEngine.setPlaybackRate(rate),
    []
  );
  const setSmartBufferingEnabled = useCallback(
    (enabled: boolean) => audioEngine.setSmartBufferingEnabled(enabled),
    []
  );
  const setPauseOnOutputDisconnect = useCallback(
    (enabled: boolean) => audioEngine.setPauseOnOutputDisconnect(enabled),
    []
  );
  const setAutoResumeOnReconnect = useCallback(
    (enabled: boolean) => audioEngine.setAutoResumeOnReconnect(enabled),
    []
  );
  const setTrackTransitionFadeSec = useCallback(
    (seconds: TrackTransitionFadeSec) => audioEngine.setTrackTransitionFadeSec(seconds),
    []
  );
  const setSleepTimer = useCallback(
    (preset: SleepTimerPreset) => audioEngine.setSleepTimer(preset),
    []
  );
  const clearSleepTimer = useCallback(() => audioEngine.clearSleepTimer(), []);
  const updateActiveDeviceProfile = useCallback(
    (patch: DeviceAudioProfilePatch) => audioEngine.updateActiveDeviceProfile(patch),
    []
  );
  const resetActiveDeviceProfile = useCallback(
    () => audioEngine.resetActiveDeviceProfile(),
    []
  );
  const simulateBluetoothDisconnect = useCallback(
    () => audioEngine.simulateBluetoothDisconnect(),
    []
  );
  const simulateBufferStall = useCallback(
    (durationMs?: number) => audioEngine.simulateBufferStall(durationMs),
    []
  );
  const resetSimulationState = useCallback(
    () => audioEngine.resetSimulationState(),
    []
  );
  const clearDiagnosticsLogOnly = useCallback(
    () => audioEngine.clearDiagnosticsLogOnly(),
    []
  );
  const recordEvent = useCallback(
    (
      stage: string,
      detail: string,
      trackKey?: string,
      meta?: { code?: string | number; reason?: string }
    ) => audioEngine.recordEvent(stage, detail, trackKey, meta),
    []
  );
  const getPlaybackLog = useCallback(() => audioEngine.getPlaybackLog(), []);
  const clearPlaybackLog = useCallback(() => audioEngine.clearPlaybackLog(), []);

  const copyPlaybackLog = useCallback(async (): Promise<boolean> => {
    const text = audioEngine.formatPlaybackLog();
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
      }
    } catch {
      return false;
    }
    return false;
  }, []);

  return {
    ...snapshot,
    loadTrack,
    togglePlayPause,
    play,
    pause,
    stop,
    seekTo,
    playNext,
    playPrevious,
    retryCurrent,
    setQueue,
    setVolume,
    setPlaybackRate,
    setSmartBufferingEnabled,
    setPauseOnOutputDisconnect,
    setAutoResumeOnReconnect,
    setTrackTransitionFadeSec,
    setSleepTimer,
    clearSleepTimer,
    updateActiveDeviceProfile,
    resetActiveDeviceProfile,
    simulateBluetoothDisconnect,
    simulateBufferStall,
    resetSimulationState,
    clearDiagnosticsLogOnly,
    recordEvent,
    getPlaybackLog,
    clearPlaybackLog,
    copyPlaybackLog,
  };
}
