import { useSyncExternalStore } from 'react';

export interface PlaybackProgressSnapshot {
  currentTime: number;
  duration: number;
}

type Listener = () => void;

const listeners = new Set<Listener>();

let snapshot: PlaybackProgressSnapshot = {
  currentTime: 0,
  duration: 240,
};

let emitScheduled = false;

function emit(): void {
  if (emitScheduled) return;
  emitScheduled = true;
  queueMicrotask(() => {
    emitScheduled = false;
    listeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // ignore subscriber errors
      }
    });
  });
}

export function getPlaybackProgressSnapshot(): PlaybackProgressSnapshot {
  return snapshot;
}

export function subscribePlaybackProgress(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Updates isolated playback progress without triggering React re-renders in App.tsx
 * or Explore feed shelves. Only Mini-Player & Now Playing progress bars subscribe.
 */
export function updatePlaybackProgress(
  currentTime: number,
  duration?: number
): void {
  const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const nextDuration =
    typeof duration === 'number' && Number.isFinite(duration) && duration > 0
      ? duration
      : snapshot.duration;

  const timeChanged =
    safeTime === 0
      ? snapshot.currentTime !== 0
      : Math.abs(safeTime - snapshot.currentTime) >= 0.25;
  const durationChanged = Math.abs(nextDuration - snapshot.duration) >= 0.5;

  if (!timeChanged && !durationChanged) return;

  snapshot = {
    currentTime: safeTime,
    duration: nextDuration,
  };
  emit();
}

export function resetPlaybackProgress(durationSeconds = 240): void {
  const safeDuration =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : 240;
  if (snapshot.currentTime === 0 && snapshot.duration === safeDuration) return;
  snapshot = {
    currentTime: 0,
    duration: safeDuration,
  };
  emit();
}

const noopSubscribe = (): (() => void) => () => {};

export function usePlaybackProgress(enabled = true): PlaybackProgressSnapshot {
  return useSyncExternalStore(
    enabled ? subscribePlaybackProgress : noopSubscribe,
    getPlaybackProgressSnapshot,
    getPlaybackProgressSnapshot
  );
}
