/**
 * Kafal FM — License-Aware Resumable Offline Movie Download Manager
 * - Strictly enforces validateDownloadLicense() before downloading any file.
 * - Supports HTTP Range (bytes=start-) pause/resume when upstream supports 206 Partial Content.
 * - Graceful fallback to clean restart if upstream returns 200 OK instead of 206.
 * - Persists metadata & blobs in IndexedDB (kafal_movies_cache_v1).
 * - Concurrent queue limit: 2 simultaneous downloads.
 */

import { useEffect, useSyncExternalStore } from 'react';
import type {
  MovieCatalogItem,
  MovieDownloadTask,
  MovieFormatStream,
  MovieProviderSource,
} from '../types/movie';
import {
  STORES,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  validateDownloadLicense,
} from './movieCatalogService';

interface StoredBlobRecord {
  id: string;
  blob: Blob;
  updatedAt: number;
}

const MAX_CONCURRENT_DOWNLOADS = 2;
const CHECKPOINT_INTERVAL_BYTES = 4 * 1024 * 1024; // 4 MB
const NOTIFY_THROTTLE_MS = 220;

let tasksMap = new Map<string, MovieDownloadTask>();
let tasksSnapshot: MovieDownloadTask[] = [];
let hydrated = false;
let hydratePromise: Promise<void> | null = null;

const listeners = new Set<() => void>();
const activeControllers = new Map<string, AbortController>();
const objectUrlCache = new Map<string, string>();
let lastNotifyAt = 0;
let pendingNotifyTimer: number | null = null;

function rebuildSnapshot() {
  tasksSnapshot = Array.from(tasksMap.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
}

function notifyListeners(immediate = false) {
  rebuildSnapshot();
  const now = Date.now();
  if (immediate || now - lastNotifyAt >= NOTIFY_THROTTLE_MS) {
    lastNotifyAt = now;
    if (pendingNotifyTimer) {
      window.clearTimeout(pendingNotifyTimer);
      pendingNotifyTimer = null;
    }
    listeners.forEach((fn) => fn());
    return;
  }
  if (!pendingNotifyTimer) {
    pendingNotifyTimer = window.setTimeout(() => {
      pendingNotifyTimer = null;
      lastNotifyAt = Date.now();
      listeners.forEach((fn) => fn());
    }, NOTIFY_THROTTLE_MS);
  }
}

async function persistTaskMeta(task: MovieDownloadTask): Promise<void> {
  try {
    await idbPut<MovieDownloadTask>(STORES.downloadsMeta, task);
  } catch {
    // Non-fatal metadata write failure
  }
}

export async function ensureDownloadsHydrated(): Promise<void> {
  if (hydrated) return;
  if (hydratePromise) return hydratePromise;
  hydratePromise = (async () => {
    const stored = await idbGetAll<MovieDownloadTask>(STORES.downloadsMeta);
    for (const raw of stored) {
      // Any task left in "downloading" or "queued" when the app closed becomes paused/resumable
      const normalized: MovieDownloadTask =
        raw.status === 'downloading' || raw.status === 'queued'
          ? {
              ...raw,
              status: 'paused',
              speedBytesPerSec: 0,
            }
          : { ...raw, speedBytesPerSec: 0 };
      tasksMap.set(normalized.id, normalized);
      if (normalized.status !== raw.status) {
        void persistTaskMeta(normalized);
      }
    }
    hydrated = true;
    notifyListeners(true);
  })();
  return hydratePromise;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  void ensureDownloadsHydrated();
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MovieDownloadTask[] {
  return tasksSnapshot;
}

export function useMovieDownloads(): MovieDownloadTask[] {
  useEffect(() => {
    void ensureDownloadsHydrated();
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function getDownloadTaskById(id: string): MovieDownloadTask | undefined {
  return tasksMap.get(id);
}

export function getCompletedDownloadForMovie(
  movieId: string
): MovieDownloadTask | undefined {
  return tasksSnapshot.find(
    (t) => t.movieId === movieId && t.status === 'completed' && t.blobStored
  );
}

export function buildDownloadTaskId(
  movieId: string,
  providerId: string,
  streamId: string
): string {
  return `${movieId}::${providerId}::${streamId}`;
}

function pumpQueue() {
  const activeCount = Array.from(tasksMap.values()).filter(
    (t) => t.status === 'downloading'
  ).length;
  if (activeCount >= MAX_CONCURRENT_DOWNLOADS) return;

  const slots = MAX_CONCURRENT_DOWNLOADS - activeCount;
  const nextQueued = Array.from(tasksMap.values())
    .filter((t) => t.status === 'queued')
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, slots);

  for (const task of nextQueued) {
    void runDownloadTask(task.id);
  }
}

async function runDownloadTask(taskId: string): Promise<void> {
  const existing = tasksMap.get(taskId);
  if (!existing) return;

  // Double-check license permission right before starting network transfer
  const licenseCheck = validateDownloadLicense(existing.license);
  if (!licenseCheck.allowed) {
    const blocked: MovieDownloadTask = {
      ...existing,
      status: 'failed',
      speedBytesPerSec: 0,
      errorMessage:
        licenseCheck.reason || 'Download blocked: source license does not permit offline saving.',
      updatedAt: Date.now(),
    };
    tasksMap.set(taskId, blocked);
    await persistTaskMeta(blocked);
    notifyListeners(true);
    pumpQueue();
    return;
  }

  const controller = new AbortController();
  activeControllers.set(taskId, controller);

  // Load any previously saved partial blob so we can resume via HTTP Range
  let savedBlob: Blob | null = null;
  if (existing.downloadedBytes > 0) {
    const blobRec = await idbGet<StoredBlobRecord>(STORES.downloadBlobs, taskId);
    if (blobRec?.blob && blobRec.blob.size > 0) {
      savedBlob = blobRec.blob;
    }
  }
  const resumeOffset = savedBlob ? savedBlob.size : 0;

  let currentTask: MovieDownloadTask = {
    ...existing,
    status: 'downloading',
    downloadedBytes: resumeOffset,
    speedBytesPerSec: 0,
    errorMessage: undefined,
    updatedAt: Date.now(),
  };
  tasksMap.set(taskId, currentTask);
  await persistTaskMeta(currentTask);
  notifyListeners(true);

  try {
    const headers: Record<string, string> = {};
    if (resumeOffset > 0) {
      headers.Range = `bytes=${resumeOffset}-`;
    }

    const resp = await fetch(currentTask.proxyUrl, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });

    if (resp.status === 416 && savedBlob) {
      // Upstream says requested range is already past end — treat existing blob as complete
      const completed: MovieDownloadTask = {
        ...currentTask,
        status: 'completed',
        downloadedBytes: savedBlob.size,
        totalBytes: savedBlob.size,
        progressPercent: 100,
        speedBytesPerSec: 0,
        blobStored: true,
        completedAt: Date.now(),
        updatedAt: Date.now(),
      };
      tasksMap.set(taskId, completed);
      await persistTaskMeta(completed);
      notifyListeners(true);
      return;
    }

    if (!resp.ok) {
      let msg = `Download failed (HTTP ${resp.status})`;
      try {
        const json = (await resp.json()) as { error?: string };
        if (json?.error) msg = json.error;
      } catch {
        // non-JSON response
      }
      throw new Error(msg);
    }

    // If upstream ignored Range header (200 instead of 206), restart cleanly from 0
    const isResumedPartial = resp.status === 206 && Boolean(savedBlob);
    const chunks: BlobPart[] = isResumedPartial && savedBlob ? [savedBlob] : [];
    let bytesReceived = isResumedPartial && savedBlob ? savedBlob.size : 0;

    let totalBytes = currentTask.totalBytes || 0;
    const contentRange = resp.headers.get('content-range');
    if (contentRange) {
      const m = /\/(\d+)$/.exec(contentRange);
      if (m) totalBytes = Number(m[1]) || totalBytes;
    } else {
      const contentLength = Number(resp.headers.get('content-length') || 0);
      if (contentLength > 0) {
        totalBytes = isResumedPartial ? bytesReceived + contentLength : contentLength;
      }
    }

    if (!resp.body) {
      const fullBlob = await resp.blob();
      const mime = fullBlob.type || currentTask.mimeType || 'video/mp4';
      const typedBlob = fullBlob.type ? fullBlob : new Blob([fullBlob], { type: mime });
      await idbPut<StoredBlobRecord>(STORES.downloadBlobs, {
        id: taskId,
        blob: typedBlob,
        updatedAt: Date.now(),
      });
      const completed: MovieDownloadTask = {
        ...currentTask,
        status: 'completed',
        downloadedBytes: typedBlob.size,
        totalBytes: typedBlob.size,
        progressPercent: 100,
        speedBytesPerSec: 0,
        blobStored: true,
        completedAt: Date.now(),
        updatedAt: Date.now(),
      };
      tasksMap.set(taskId, completed);
      await persistTaskMeta(completed);
      notifyListeners(true);
      return;
    }

    const reader = resp.body.getReader();
    let lastSampleAt = Date.now();
    let lastSampleBytes = bytesReceived;
    let lastCheckpointBytes = bytesReceived;
    let smoothedSpeed = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        bytesReceived += value.byteLength;

        const now = Date.now();
        const dtSec = Math.max(0.15, (now - lastSampleAt) / 1000);
        if (now - lastSampleAt >= 350) {
          const instantSpeed = (bytesReceived - lastSampleBytes) / dtSec;
          smoothedSpeed =
            smoothedSpeed > 0
              ? smoothedSpeed * 0.65 + instantSpeed * 0.35
              : instantSpeed;
          lastSampleAt = now;
          lastSampleBytes = bytesReceived;
        }

        const pct =
          totalBytes > 0
            ? Math.min(99.9, (bytesReceived / totalBytes) * 100)
            : 0;

        currentTask = {
          ...currentTask,
          downloadedBytes: bytesReceived,
          totalBytes: totalBytes > 0 ? totalBytes : bytesReceived,
          progressPercent: pct,
          speedBytesPerSec: Math.max(0, smoothedSpeed),
          updatedAt: now,
        };
        tasksMap.set(taskId, currentTask);
        notifyListeners(false);

        // Periodic checkpoint to IndexedDB for safe pause/crash resume
        if (bytesReceived - lastCheckpointBytes >= CHECKPOINT_INTERVAL_BYTES) {
          lastCheckpointBytes = bytesReceived;
          const partialBlob = new Blob(chunks, {
            type: currentTask.mimeType || 'video/mp4',
          });
          await idbPut<StoredBlobRecord>(STORES.downloadBlobs, {
            id: taskId,
            blob: partialBlob,
            updatedAt: now,
          });
          await persistTaskMeta(currentTask);
        }
      }
    }

    const finalBlob = new Blob(chunks, {
      type: currentTask.mimeType || 'video/mp4',
    });
    await idbPut<StoredBlobRecord>(STORES.downloadBlobs, {
      id: taskId,
      blob: finalBlob,
      updatedAt: Date.now(),
    });

    const completed: MovieDownloadTask = {
      ...currentTask,
      status: 'completed',
      downloadedBytes: finalBlob.size,
      totalBytes: finalBlob.size,
      progressPercent: 100,
      speedBytesPerSec: 0,
      blobStored: true,
      completedAt: Date.now(),
      updatedAt: Date.now(),
      errorMessage: undefined,
    };
    tasksMap.set(taskId, completed);
    await persistTaskMeta(completed);
    notifyListeners(true);
  } catch (err) {
    const latest = tasksMap.get(taskId);
    if (controller.signal.aborted) {
      // User paused or canceled — keep status already set by caller
      if (latest && latest.status === 'paused') {
        await persistTaskMeta({ ...latest, speedBytesPerSec: 0, updatedAt: Date.now() });
      }
      notifyListeners(true);
      return;
    }

    const message =
      err instanceof Error ? err.message : 'Download interrupted. Tap Retry to resume.';
    const isQuotaError =
      message.toLowerCase().includes('quota') ||
      message.toLowerCase().includes('storage');
    const failed: MovieDownloadTask = {
      ...(latest || currentTask),
      status: 'failed',
      speedBytesPerSec: 0,
      errorMessage: isQuotaError
        ? 'Insufficient device storage to complete this offline download.'
        : message,
      updatedAt: Date.now(),
    };
    tasksMap.set(taskId, failed);
    await persistTaskMeta(failed);
    notifyListeners(true);
  } finally {
    activeControllers.delete(taskId);
    pumpQueue();
  }
}

export async function enqueueMovieDownload(params: {
  movie: MovieCatalogItem;
  provider: MovieProviderSource;
  stream: MovieFormatStream;
}): Promise<{ ok: boolean; task?: MovieDownloadTask; error?: string }> {
  await ensureDownloadsHydrated();

  const { movie, provider, stream } = params;
  const licenseCheck = validateDownloadLicense(provider.license);
  if (!licenseCheck.allowed) {
    return { ok: false, error: licenseCheck.reason };
  }
  if (!stream.downloadable || !stream.proxyUrl) {
    return {
      ok: false,
      error: 'Selected stream format does not allow offline download.',
    };
  }

  const taskId = buildDownloadTaskId(movie.id, provider.providerId, stream.id);
  const existing = tasksMap.get(taskId);
  if (existing && (existing.status === 'completed' || existing.status === 'downloading' || existing.status === 'queued')) {
    return { ok: true, task: existing };
  }

  const now = Date.now();
  const task: MovieDownloadTask = {
    id: taskId,
    movieId: movie.id,
    providerId: provider.providerId,
    streamId: stream.id,
    sourceId: provider.sourceId,
    providerName: provider.providerName,
    title: movie.title,
    posterUrl: movie.posterUrl,
    year: movie.year,
    language: provider.language || movie.language || 'Unknown',
    quality: stream.quality,
    format: stream.format,
    mimeType: stream.mimeType || 'video/mp4',
    sourceUrl: stream.url,
    proxyUrl: stream.proxyUrl,
    originalSourceUrl: provider.originalSourceUrl,
    license: provider.license,
    subtitleTracks: provider.subtitleTracks || [],
    status: 'queued',
    downloadedBytes: existing?.status === 'paused' ? existing.downloadedBytes : 0,
    totalBytes: stream.sizeBytes || existing?.totalBytes || 0,
    speedBytesPerSec: 0,
    progressPercent: existing?.status === 'paused' ? existing.progressPercent : 0,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    blobStored: existing?.blobStored,
    durationSec: movie.runtimeSeconds,
  };

  tasksMap.set(taskId, task);
  await persistTaskMeta(task);
  notifyListeners(true);
  pumpQueue();
  return { ok: true, task };
}

export async function pauseDownload(taskId: string): Promise<void> {
  const existing = tasksMap.get(taskId);
  if (!existing) return;
  const paused: MovieDownloadTask = {
    ...existing,
    status: 'paused',
    speedBytesPerSec: 0,
    updatedAt: Date.now(),
  };
  tasksMap.set(taskId, paused);
  const controller = activeControllers.get(taskId);
  if (controller) {
    controller.abort();
  }
  await persistTaskMeta(paused);
  notifyListeners(true);
  pumpQueue();
}

export async function resumeDownload(taskId: string): Promise<void> {
  const existing = tasksMap.get(taskId);
  if (!existing) return;
  if (existing.status === 'completed' || existing.status === 'downloading') return;
  const licenseCheck = validateDownloadLicense(existing.license);
  if (!licenseCheck.allowed) {
    const failed: MovieDownloadTask = {
      ...existing,
      status: 'failed',
      errorMessage: licenseCheck.reason,
      updatedAt: Date.now(),
    };
    tasksMap.set(taskId, failed);
    await persistTaskMeta(failed);
    notifyListeners(true);
    return;
  }
  const queued: MovieDownloadTask = {
    ...existing,
    status: 'queued',
    errorMessage: undefined,
    updatedAt: Date.now(),
  };
  tasksMap.set(taskId, queued);
  await persistTaskMeta(queued);
  notifyListeners(true);
  pumpQueue();
}

export async function retryDownload(taskId: string): Promise<void> {
  return resumeDownload(taskId);
}

export async function cancelDownload(taskId: string): Promise<void> {
  const existing = tasksMap.get(taskId);
  if (!existing) return;
  const controller = activeControllers.get(taskId);
  if (controller) controller.abort();
  const canceled: MovieDownloadTask = {
    ...existing,
    status: 'canceled',
    speedBytesPerSec: 0,
    downloadedBytes: 0,
    progressPercent: 0,
    blobStored: false,
    updatedAt: Date.now(),
  };
  tasksMap.set(taskId, canceled);
  revokeOfflineObjectUrl(taskId);
  await idbDelete(STORES.downloadBlobs, taskId);
  await persistTaskMeta(canceled);
  notifyListeners(true);
  pumpQueue();
}

export async function deleteDownload(taskId: string): Promise<void> {
  const controller = activeControllers.get(taskId);
  if (controller) controller.abort();
  tasksMap.delete(taskId);
  revokeOfflineObjectUrl(taskId);
  await Promise.all([
    idbDelete(STORES.downloadBlobs, taskId),
    idbDelete(STORES.downloadsMeta, taskId),
  ]);
  notifyListeners(true);
  pumpQueue();
}

export function revokeOfflineObjectUrl(taskId: string): void {
  const existing = objectUrlCache.get(taskId);
  if (existing) {
    URL.revokeObjectURL(existing);
    objectUrlCache.delete(taskId);
  }
}

export async function getOfflinePlaybackUrl(taskId: string): Promise<string | null> {
  const cached = objectUrlCache.get(taskId);
  if (cached) return cached;
  const record = await idbGet<StoredBlobRecord>(STORES.downloadBlobs, taskId);
  if (!record?.blob) return null;
  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(taskId, url);
  return url;
}

export async function saveDownloadToDevice(taskId: string): Promise<boolean> {
  const task = tasksMap.get(taskId);
  if (!task || task.status !== 'completed') return false;
  const record = await idbGet<StoredBlobRecord>(STORES.downloadBlobs, taskId);
  if (!record?.blob) return false;

  const url = URL.createObjectURL(record.blob);
  try {
    const ext = (task.format || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
    const safeTitle = task.title
      .replace(/[^a-z0-9\-_ ]+/gi, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 64) || 'kafal_movie';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTitle}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export interface MovieStorageStats {
  downloadedBytes: number;
  downloadedCount: number;
  quotaBytes: number;
  browserUsageBytes: number;
}

export async function estimateStorageUsage(): Promise<MovieStorageStats> {
  await ensureDownloadsHydrated();
  let downloadedBytes = 0;
  let downloadedCount = 0;
  for (const task of tasksMap.values()) {
    if (task.status === 'completed') {
      downloadedBytes += task.totalBytes || task.downloadedBytes || 0;
      downloadedCount += 1;
    } else if (task.status === 'paused' || task.status === 'downloading') {
      downloadedBytes += task.downloadedBytes || 0;
    }
  }
  let quotaBytes = 0;
  let browserUsageBytes = 0;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota || 0;
      browserUsageBytes = est.usage || 0;
    }
  } catch {
    // ignore
  }
  return {
    downloadedBytes,
    downloadedCount,
    quotaBytes,
    browserUsageBytes,
  };
}
