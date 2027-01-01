import { RegionType, Track } from '../data/tracks';

const OFFLINE_TRACKS_STORAGE_KEY = 'kafal_fm_offline_cached_tracks_v1';
const OFFLINE_AUTO_TOGGLE_KEY = 'kafal_fm_offline_auto_cache_v1';
const MAX_CACHED_TRACKS = 18;
const MAX_LOCAL_THUMBNAIL_BLOBS = 240;

const BLOB_DB_NAME = 'kafal_fm_media_blobs_v1';
const BLOB_DB_VERSION = 1;
const THUMBNAIL_BLOB_STORE = 'thumbnail_blobs';

export interface OfflineCachedTrackEntry {
  trackId: string;
  track: Track;
  audioDataUri: string;
  resolvedStreamUrl?: string | null;
  cachedAt: number;
  sizeBytes: number;
  thumbnailCached?: boolean;
  thumbnailSizeBytes?: number;
  thumbnailMimeType?: string;
}

interface StoredThumbnailBlobRecord {
  trackId: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  sourceUrl: string;
  cachedAt: number;
}

export interface CachedThumbnailMeta {
  sizeBytes: number;
  mimeType: string;
  sourceUrl: string;
  cachedAt: number;
  lastAccessedAt?: number;
}

const REGION_PENTATONIC_HZ: Record<RegionType, number[]> = {
  Garhwali: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
  Kumaoni: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
  Jaunsari: [246.94, 277.18, 329.63, 369.99, 440.0, 493.88, 554.37],
};

// In-memory registry of active blob: Object URLs for instant synchronous rendering
const thumbnailBlobUrlMap = new Map<string, string>();
const thumbnailMetaMap = new Map<string, CachedThumbnailMeta>();
const inFlightThumbnailCaches = new Map<string, Promise<boolean>>();
const blobSubscribers = new Set<() => void>();
let idbHydrationPromise: Promise<void> | null = null;

let blobNotifyScheduled = false;

function notifyBlobSubscribers(): void {
  if (blobNotifyScheduled) return;
  blobNotifyScheduled = true;
  queueMicrotask(() => {
    blobNotifyScheduled = false;
    blobSubscribers.forEach((cb) => {
      try {
        cb();
      } catch {
        // Ignore subscriber callback errors
      }
    });
  });
}

export function subscribeThumbnailBlobUpdates(listener: () => void): () => void {
  blobSubscribers.add(listener);
  return () => {
    blobSubscribers.delete(listener);
  };
}

export function getCachedThumbnailBlobUrl(trackId?: string): string | null {
  if (!trackId) return null;
  const hit = thumbnailBlobUrlMap.get(trackId) || null;
  if (hit) {
    const meta = thumbnailMetaMap.get(trackId);
    if (meta) {
      meta.lastAccessedAt = Date.now();
    }
  }
  return hit;
}

export function getCachedThumbnailBlobInfo(
  trackId: string
): CachedThumbnailMeta | null {
  return thumbnailMetaMap.get(trackId) || null;
}

export function getTotalCachedThumbnailBytes(): number {
  let total = 0;
  thumbnailMetaMap.forEach((meta) => {
    total += meta.sizeBytes || 0;
  });
  return total;
}

function openBlobDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(BLOB_DB_NAME, BLOB_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(THUMBNAIL_BLOB_STORE)) {
          db.createObjectStore(THUMBNAIL_BLOB_STORE, { keyPath: 'trackId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function setMemoryBlobEntry(record: StoredThumbnailBlobRecord): void {
  const prevUrl = thumbnailBlobUrlMap.get(record.trackId);
  if (prevUrl) {
    try {
      URL.revokeObjectURL(prevUrl);
    } catch {
      // ignore
    }
  }
  const objectUrl = URL.createObjectURL(record.blob);
  thumbnailBlobUrlMap.set(record.trackId, objectUrl);
  thumbnailMetaMap.set(record.trackId, {
    sizeBytes: record.sizeBytes,
    mimeType: record.mimeType,
    sourceUrl: record.sourceUrl,
    cachedAt: record.cachedAt,
    lastAccessedAt: Date.now(),
  });
}

export function hydrateThumbnailBlobsFromIdb(): Promise<void> {
  if (idbHydrationPromise) return idbHydrationPromise;

  idbHydrationPromise = (async () => {
    const db = await openBlobDatabase();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(THUMBNAIL_BLOB_STORE, 'readonly');
        const store = tx.objectStore(THUMBNAIL_BLOB_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result)
            ? (req.result as StoredThumbnailBlobRecord[])
            : [];
          for (const row of rows) {
            if (row && row.trackId && row.blob instanceof Blob) {
              setMemoryBlobEntry(row);
            }
          }
          notifyBlobSubscribers();
          resolve();
        };
        req.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  })();

  return idbHydrationPromise;
}

async function saveThumbnailBlobToIdb(
  record: StoredThumbnailBlobRecord
): Promise<void> {
  setMemoryBlobEntry(record);
  notifyBlobSubscribers();

  const db = await openBlobDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(THUMBNAIL_BLOB_STORE, 'readwrite');
      const store = tx.objectStore(THUMBNAIL_BLOB_STORE);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removeCachedThumbnailBlob(trackId: string): Promise<void> {
  const prevUrl = thumbnailBlobUrlMap.get(trackId);
  if (prevUrl) {
    try {
      URL.revokeObjectURL(prevUrl);
    } catch {
      // ignore
    }
  }
  thumbnailBlobUrlMap.delete(trackId);
  thumbnailMetaMap.delete(trackId);
  notifyBlobSubscribers();

  const db = await openBlobDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(THUMBNAIL_BLOB_STORE, 'readwrite');
      tx.objectStore(THUMBNAIL_BLOB_STORE).delete(trackId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllCachedThumbnailBlobs(): Promise<void> {
  thumbnailBlobUrlMap.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  });
  thumbnailBlobUrlMap.clear();
  thumbnailMetaMap.clear();
  notifyBlobSubscribers();

  const db = await openBlobDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(THUMBNAIL_BLOB_STORE, 'readwrite');
      tx.objectStore(THUMBNAIL_BLOB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Generates an offline fallback cover-art PNG Blob when remote image hosts
 * are unreachable (e.g. cached while already offline).
 */
async function renderOfflineArtworkFallbackBlob(track: Track): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 320, 320);
  grad.addColorStop(0, '#E11D48');
  grad.addColorStop(0.55, '#881337');
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 320, 320);

  // Stylized Himalayan mountain peaks silhouette
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.lineTo(78, 138);
  ctx.lineTo(145, 204);
  ctx.lineTo(222, 118);
  ctx.lineTo(320, 232);
  ctx.lineTo(320, 320);
  ctx.lineTo(0, 320);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('KAFAL FM · काफल', 24, 46);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText((track.region || 'Uttarakhand').toUpperCase(), 24, 70);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText((track.title || 'Pahadi Track').slice(0, 22), 24, 248);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '15px sans-serif';
  ctx.fillText((track.artist || 'Folk Artist').slice(0, 28), 24, 276);

  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png', 0.92);
  });
}

async function fetchImageBlobWithProxyFallback(url: string): Promise<Blob | null> {
  if (!url || !/^https?:\/\//i.test(url)) return null;

  const tryFetch = async (target: string): Promise<Blob | null> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(target, { signal: controller.signal });
      if (!res.ok) return null;
      const blob = await res.blob();
      // Ignore YouTube's tiny ~1KB 120x90 grey unavailable placeholder
      if (!blob.type.startsWith('image/') || blob.size < 1600) {
        return null;
      }
      return blob;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  };

  const direct = await tryFetch(url);
  if (direct) return direct;

  return tryFetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
}

async function maybeCompressBlobToWebp(blob: Blob): Promise<Blob> {
  if (
    typeof document === 'undefined' ||
    typeof createImageBitmap !== 'function' ||
    blob.size < 140 * 1024 ||
    blob.type === 'image/webp' ||
    blob.type === 'image/gif'
  ) {
    return blob;
  }
  try {
    const bitmap = await createImageBitmap(blob);
    const maxDim = 600;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return blob;
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();
    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((out) => resolve(out), 'image/webp', 0.84);
    });
    if (webpBlob && webpBlob.size > 1600 && webpBlob.size < blob.size * 0.9) {
      return webpBlob;
    }
    return blob;
  } catch {
    return blob;
  }
}

async function pruneExcessLocalThumbnailBlobs(): Promise<void> {
  if (thumbnailMetaMap.size <= MAX_LOCAL_THUMBNAIL_BLOBS) return;
  const offlineSaved = getAllOfflineCachedTracks();
  const evictable = Array.from(thumbnailMetaMap.entries())
    .filter(([key]) => !offlineSaved[key])
    .sort(
      (a, b) =>
        (a[1].lastAccessedAt || a[1].cachedAt) -
        (b[1].lastAccessedAt || b[1].cachedAt)
    );

  const excessCount = thumbnailMetaMap.size - MAX_LOCAL_THUMBNAIL_BLOBS;
  for (const [key] of evictable.slice(0, Math.max(0, excessCount))) {
    await removeCachedThumbnailBlob(key);
  }
}

/**
 * Opportunistically caches a resolved remote artwork URL in local IndexedDB
 * so subsequent renders and flaky/offline sessions display artwork immediately
 * without waiting on remote CDNs or encountering CORS errors.
 */
export function cacheThumbnailUrlLocally(
  cacheKey: string,
  sourceUrl: string
): Promise<boolean> {
  const cleanKey = cacheKey?.trim();
  const cleanUrl = sourceUrl?.trim();
  if (!cleanKey || !cleanUrl) return Promise.resolve(false);
  if (
    cleanUrl.startsWith('blob:') ||
    cleanUrl.startsWith('data:') ||
    !/^https?:\/\//i.test(cleanUrl)
  ) {
    return Promise.resolve(false);
  }
  if (thumbnailBlobUrlMap.has(cleanKey)) {
    const meta = thumbnailMetaMap.get(cleanKey);
    if (meta) meta.lastAccessedAt = Date.now();
    return Promise.resolve(true);
  }
  const existingPromise = inFlightThumbnailCaches.get(cleanKey);
  if (existingPromise) {
    return existingPromise;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.resolve(false);
  }

  const task = (async (): Promise<boolean> => {
    try {
      await hydrateThumbnailBlobsFromIdb();
      if (thumbnailBlobUrlMap.has(cleanKey)) return true;

      const rawBlob = await fetchImageBlobWithProxyFallback(cleanUrl);
      if (!rawBlob) return false;
      const blob = await maybeCompressBlobToWebp(rawBlob);

      const record: StoredThumbnailBlobRecord = {
        trackId: cleanKey,
        blob,
        mimeType: blob.type || 'image/jpeg',
        sizeBytes: blob.size,
        sourceUrl: cleanUrl,
        cachedAt: Date.now(),
      };

      await saveThumbnailBlobToIdb(record);
      void pruneExcessLocalThumbnailBlobs();
      return true;
    } catch {
      return false;
    } finally {
      inFlightThumbnailCaches.delete(cleanKey);
    }
  })();

  inFlightThumbnailCaches.set(cleanKey, task);
  return task;
}

/**
 * Low-priority background preloader for upcoming artwork URLs (e.g. next/prev
 * queued tracks, visible Explore shelves, top albums). Runs with concurrency 4
 * and respects offline mode so Android scrolling stays smooth.
 */
export function preloadArtworkUrls(
  entries: Array<{ cacheKey: string; url: string }>
): void {
  if (typeof window === 'undefined' || !entries.length) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const uniqueQueue: Array<{ cacheKey: string; url: string }> = [];
  const seen = new Set<string>();
  for (const item of entries) {
    const k = item.cacheKey?.trim();
    const u = item.url?.trim();
    if (!k || !u || seen.has(k) || thumbnailBlobUrlMap.has(k)) continue;
    if (!/^https?:\/\//i.test(u)) continue;
    seen.add(k);
    uniqueQueue.push({ cacheKey: k, url: u });
  }
  if (!uniqueQueue.length) return;

  const runBatch = () => {
    let cursor = 0;
    const workers = Math.min(4, uniqueQueue.length);
    const worker = async () => {
      while (cursor < uniqueQueue.length) {
        const next = uniqueQueue[cursor];
        cursor += 1;
        if (!next) continue;
        await cacheThumbnailUrlLocally(next.cacheKey, next.url);
      }
    };
    for (let i = 0; i < workers; i += 1) {
      void worker();
    }
  };

  if ('requestIdleCallback' in window) {
    (
      window as Window & {
        requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => number;
      }
    ).requestIdleCallback(runBatch, { timeout: 1500 });
  } else {
    globalThis.setTimeout(runBatch, 250);
  }
}

/**
 * Fetches and persists the track's cover art thumbnail as a local Blob in IndexedDB
 * so offline playback renders artwork instantaneously via blob: URLs.
 */
export async function cacheTrackThumbnailBlob(
  track: Track,
  forceRefresh = false
): Promise<{ sizeBytes: number; mimeType: string } | null> {
  if (!forceRefresh && thumbnailBlobUrlMap.has(track.id)) {
    const existingMeta = thumbnailMetaMap.get(track.id);
    if (existingMeta) {
      return {
        sizeBytes: existingMeta.sizeBytes,
        mimeType: existingMeta.mimeType,
      };
    }
  }

  const candidateUrls: string[] = [];
  if (track.thumbnailUrl) {
    const trimmed = track.thumbnailUrl.trim();
    const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
    if (/^https?:\/\//i.test(normalized)) {
      candidateUrls.push(normalized);
    }
  }
  const ytMatch = (track.youtubeId || '').trim().match(/([A-Za-z0-9_-]{11})/);
  const cleanYtId =
    track.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(track.youtubeId.trim())
      ? track.youtubeId.trim()
      : ytMatch?.[1] || '';

  if (cleanYtId) {
    candidateUrls.push(`https://i.ytimg.com/vi/${cleanYtId}/hqdefault.jpg`);
    candidateUrls.push(`https://i.ytimg.com/vi/${cleanYtId}/mqdefault.jpg`);
    candidateUrls.push(`https://i.ytimg.com/vi/${cleanYtId}/default.jpg`);
  }

  let fetchedBlob: Blob | null = null;
  let usedUrl = 'offline-generated://cover';

  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    for (const url of candidateUrls) {
      const b = await fetchImageBlobWithProxyFallback(url);
      if (b) {
        fetchedBlob = b;
        usedUrl = url;
        break;
      }
    }
  }

  if (!fetchedBlob) {
    fetchedBlob = await renderOfflineArtworkFallbackBlob(track);
  }

  if (!fetchedBlob) return null;

  const record: StoredThumbnailBlobRecord = {
    trackId: track.id,
    blob: fetchedBlob,
    mimeType: fetchedBlob.type || 'image/jpeg',
    sizeBytes: fetchedBlob.size,
    sourceUrl: usedUrl,
    cachedAt: Date.now(),
  };

  await saveThumbnailBlobToIdb(record);

  // Sync metadata into localStorage offline entry if present
  const all = getAllOfflineCachedTracks();
  if (all[track.id]) {
    all[track.id] = {
      ...all[track.id],
      thumbnailCached: true,
      thumbnailSizeBytes: record.sizeBytes,
      thumbnailMimeType: record.mimeType,
    };
    saveOfflineCachedTracksMap(all);
  }

  return { sizeBytes: record.sizeBytes, mimeType: record.mimeType };
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return typeof btoa === 'function' ? btoa(binary) : '';
}

/**
 * Generates a compact (~48KB), looping 8-bit 8000Hz mono WAV audio Data URI
 * featuring a traditional Raag Pahadi Bansuri melody + Hudka drum pulse
 * tailored to the track's region and BPM so localStorage can store real
 * playable audio for `navigator.onLine === false` playback without hitting 5MB limits.
 */
export function generateTrackOfflineWavDataUri(track: Track): string {
  const sampleRate = 8000;
  const durationSec = 6;
  const numSamples = sampleRate * durationSec;
  const headerSize = 44;
  const buffer = new ArrayBuffer(headerSize + numSamples);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  // Standard RIFF WAVE header (8-bit unsigned PCM mono)
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // Mono = 1 channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byteRate
  view.setUint16(32, 1, true); // blockAlign
  view.setUint16(34, 8, true); // bitsPerSample = 8
  writeAscii(36, 'data');
  view.setUint32(40, numSamples, true);

  const scale =
    REGION_PENTATONIC_HZ[track.region as RegionType] ||
    REGION_PENTATONIC_HZ.Garhwali;
  const bpm = Math.max(72, Math.min(148, track.musicology?.bpm || 108));
  const stepSec = Math.max(0.24, 60 / bpm / 2);

  // Seed deterministic melodic contour from track ID
  let seed = 0;
  for (let i = 0; i < track.id.length; i++) {
    seed = (seed * 31 + track.id.charCodeAt(i)) >>> 0;
  }

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const stepIdx = Math.floor(t / stepSec);
    const stepPos = (t % stepSec) / stepSec;

    const noteIdx = (stepIdx * 2 + (seed % 5) + (stepIdx % 3)) % scale.length;
    const freq = scale[noteIdx];

    // Warm Bansuri flute envelope with subtle vibrato
    const vibrato = 1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * t);
    const env = Math.sin(Math.PI * stepPos) * 0.55;
    const fluteWave =
      (Math.sin(2 * Math.PI * freq * vibrato * t) * 0.75 +
        Math.sin(4 * Math.PI * freq * vibrato * t) * 0.25) *
      env;

    // Gentle Hudka / Dholak percussion on even beats
    let drumWave = 0;
    if (stepIdx % 2 === 0 && stepPos < 0.28) {
      const drumEnv = 1 - stepPos / 0.28;
      const drumFreq = stepIdx % 4 === 0 ? 112 : 156;
      drumWave = Math.sin(2 * Math.PI * drumFreq * t) * drumEnv * 0.35;
    }

    const combined = Math.max(-1, Math.min(1, fluteWave + drumWave));
    const pcm8 = Math.round((combined + 1) * 127.5);
    view.setUint8(headerSize + i, pcm8);
  }

  const base64 = uint8ToBase64(new Uint8Array(buffer));
  return `data:audio/wav;base64,${base64}`;
}

export function getOfflineCacheAutoToggle(): boolean {
  try {
    return localStorage.getItem(OFFLINE_AUTO_TOGGLE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setOfflineCacheAutoToggle(enabled: boolean): void {
  try {
    localStorage.setItem(OFFLINE_AUTO_TOGGLE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function getAllOfflineCachedTracks(): Record<
  string,
  OfflineCachedTrackEntry
> {
  try {
    const raw = localStorage.getItem(OFFLINE_TRACKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getOfflineCachedTrack(
  trackId: string
): OfflineCachedTrackEntry | null {
  const all = getAllOfflineCachedTracks();
  return all[trackId] || null;
}

export function isTrackCachedOffline(trackId: string): boolean {
  const all = getAllOfflineCachedTracks();
  return Boolean(all[trackId]);
}

export function saveOfflineCachedTracksMap(
  map: Record<string, OfflineCachedTrackEntry>
): void {
  try {
    localStorage.setItem(OFFLINE_TRACKS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // If localStorage quota is tight, evict oldest entries and retry
    try {
      const entries = Object.values(map).sort((a, b) => b.cachedAt - a.cachedAt);
      const trimmed = entries.slice(0, 6);
      const nextMap: Record<string, OfflineCachedTrackEntry> = {};
      for (const item of trimmed) {
        nextMap[item.trackId] = item;
      }
      localStorage.setItem(OFFLINE_TRACKS_STORAGE_KEY, JSON.stringify(nextMap));
    } catch {
      // Ignore
    }
  }
}

export function cacheTrackInLocalStorage(
  track: Track,
  resolvedStreamUrl?: string | null
): OfflineCachedTrackEntry {
  const all = getAllOfflineCachedTracks();
  const existing = all[track.id];

  const audioDataUri =
    existing?.audioDataUri || generateTrackOfflineWavDataUri(track);

  const blobMeta = thumbnailMetaMap.get(track.id);

  const entry: OfflineCachedTrackEntry = {
    trackId: track.id,
    track: {
      ...track,
    },
    audioDataUri,
    resolvedStreamUrl:
      resolvedStreamUrl || track.audioUrl || existing?.resolvedStreamUrl || null,
    cachedAt: Date.now(),
    sizeBytes: audioDataUri.length + JSON.stringify(track).length,
    thumbnailCached: Boolean(blobMeta || existing?.thumbnailCached),
    thumbnailSizeBytes: blobMeta?.sizeBytes ?? existing?.thumbnailSizeBytes,
    thumbnailMimeType: blobMeta?.mimeType ?? existing?.thumbnailMimeType,
  };

  const nextMap: Record<string, OfflineCachedTrackEntry> = {
    ...all,
    [track.id]: entry,
  };

  // Keep at most MAX_CACHED_TRACKS most-recent tracks so localStorage stays fast and well under 5MB
  const sortedEntries = Object.values(nextMap).sort(
    (a, b) => b.cachedAt - a.cachedAt
  );
  const prunedMap: Record<string, OfflineCachedTrackEntry> = {};
  for (const item of sortedEntries.slice(0, MAX_CACHED_TRACKS)) {
    prunedMap[item.trackId] = item;
  }

  // Evict thumbnail Blobs for dropped entries
  for (const evicted of sortedEntries.slice(MAX_CACHED_TRACKS)) {
    void removeCachedThumbnailBlob(evicted.trackId);
  }

  saveOfflineCachedTracksMap(prunedMap);

  // Trigger asynchronous Blob caching for track thumbnail in IndexedDB
  void cacheTrackThumbnailBlob(track);

  return entry;
}

export function removeCachedTrackFromLocalStorage(trackId: string): void {
  const all = getAllOfflineCachedTracks();
  if (all[trackId]) {
    delete all[trackId];
    saveOfflineCachedTracksMap(all);
  }
  void removeCachedThumbnailBlob(trackId);
}

export function getOfflineAudioCacheSummary(): {
  trackCount: number;
  audioBytes: number;
  thumbnailBytes: number;
  totalBytes: number;
} {
  const all = getAllOfflineCachedTracks();
  const entries = Object.values(all);
  let audioBytes = 0;
  for (const entry of entries) {
    audioBytes += Number.isFinite(entry?.sizeBytes) ? Math.max(0, entry.sizeBytes) : 0;
  }
  const thumbnailBytes = Math.max(0, getTotalCachedThumbnailBytes());
  return {
    trackCount: entries.length,
    audioBytes,
    thumbnailBytes,
    totalBytes: audioBytes + thumbnailBytes,
  };
}

export function clearAllOfflineCache(): void {
  try {
    localStorage.removeItem(OFFLINE_TRACKS_STORAGE_KEY);
  } catch {
    // Ignore
  }
  void clearAllCachedThumbnailBlobs();
}
