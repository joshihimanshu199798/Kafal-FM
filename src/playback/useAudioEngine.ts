import { useCallback, useSyncExternalStore } from 'react';
import { Track } from '../data/tracks';
import {
  audioEngine,
  type AudioEngineSnapshot,
  type PlaybackLogEntry,
} from './audioEngine';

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
    recordEvent,
    getPlaybackLog,
    clearPlaybackLog,
    copyPlaybackLog,
  };
}
