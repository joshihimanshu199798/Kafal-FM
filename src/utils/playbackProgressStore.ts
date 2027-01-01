import { useSyncExternalStore } from 'react';

export interface PlaybackProgressSnapshot {
  trackId: string | null;
  currentTime: number;
  duration: number;
  isBuffering: boolean;
}

type Listener = () => void;

const listeners = new Set<Listener>();

let snapshot: PlaybackProgressSnapshot = {
  trackId: null,
  currentTime: 0,
  duration: 240,
  isBuffering: false,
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
  duration?: number,
  trackId?: string | null
): void {
  const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
  const resolvedTrackId =
    trackId !== undefined ? trackId : snapshot.trackId;
  const trackChanged = resolvedTrackId !== snapshot.trackId;
  const nextDuration =
    typeof duration === 'number' && Number.isFinite(duration) && duration > 0
      ? duration
      : trackChanged
        ? 240
        : snapshot.duration;

  const timeChanged =
    safeTime === 0
      ? snapshot.currentTime !== 0
      : Math.abs(safeTime - snapshot.currentTime) >= 0.25;
  const durationChanged = Math.abs(nextDuration - snapshot.duration) >= 0.5;

  if (!trackChanged && !timeChanged && !durationChanged) return;

  snapshot = {
    trackId: resolvedTrackId,
    currentTime: safeTime,
    duration: nextDuration,
    isBuffering: trackChanged ? false : snapshot.isBuffering,
  };
  emit();
}

export function setPlaybackBuffering(
  isBuffering: boolean,
  trackId?: string | null
): void {
  const resolvedTrackId = trackId !== undefined ? trackId : snapshot.trackId;
  if (snapshot.isBuffering === isBuffering && snapshot.trackId === resolvedTrackId) {
    return;
  }
  snapshot = {
    ...snapshot,
    trackId: resolvedTrackId,
    isBuffering,
  };
  emit();
}

export function resetPlaybackProgress(
  durationSeconds = 240,
  trackId: string | null = null
): void {
  const safeDuration =
    Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds
      : 240;
  if (
    snapshot.trackId === trackId &&
    snapshot.currentTime === 0 &&
    snapshot.duration === safeDuration
  ) {
    return;
  }
  snapshot = {
    trackId,
    currentTime: 0,
    duration: safeDuration,
    isBuffering: snapshot.trackId === trackId ? snapshot.isBuffering : false,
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
