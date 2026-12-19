/**
 * Local Media Library, IndexedDB Metadata & Thumbnail Store,
 * File/Folder Importer, and Honest Codec Capability Probe.
 */

export type LocalMediaKind = 'audio' | 'video';

export interface LocalMediaItem {
  id: string;
  kind: LocalMediaKind;
  title: string;
  fileName: string;
  extension: string;
  mimeType: string;
  codecLabel: string;
  artist: string;
  album: string;
  folder: string;
  size: number;
  lastModified: number;
  durationSec: number;
  width?: number;
  height?: number;
  bitrateKbps?: number;
  playbackPosSec: number;
  lastPlayedAt: number;
  addedAt: number;
  playCount: number;
  favorite: boolean;
  /** True when the browser session currently holds the File/Object URL in memory. */
  hasSessionFile?: boolean;
  /** Optional embedded or attached LRC/lyrics text for audio files. */
  lyrics?: string;
  /** Optional external subtitle filename attached during session. */
  subtitleFileName?: string;
  /** If native Android MediaStore returns a direct content:// or file:// URI. */
  nativeUri?: string;
  /** Source bucket label (e.g. Downloads, Movies, Music, Custom Folder). */
  sourceLabel?: string;
}

export interface LocalMediaPlaylist {
  id: string;
  name: string;
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}

export type CodecSupportStatus = 'supported' | 'partial' | 'unsupported';

export interface CodecSupportEntry {
  format: string;
  kind: LocalMediaKind;
  mimeTests: string[];
  status: CodecSupportStatus;
  note: string;
}

const DB_NAME = 'kafal_local_media_v1';
const DB_VERSION = 1;
const STORE_ITEMS = 'media_items';
const STORE_THUMBS = 'thumbnails';
const STORE_PLAYLISTS = 'local_playlists';

const AUDIO_EXTENSIONS = new Set([
  'mp3', 'aac', 'm4a', 'flac', 'wav', 'ogg', 'oga', 'opus',
  'wma', 'aiff', 'aif', 'alac', 'ape', 'ac3', 'dts', 'dsd',
  'dsf', 'dff', 'amr', 'webm', 'mka',
]);

const VIDEO_EXTENSIONS = new Set([
  'mp4', 'mkv', 'avi', 'mov', 'webm', 'flv', 'mpeg', 'mpg',
  '3gp', 'ts', 'm2ts', 'm4v', 'ogv', 'wmv', 'vob',
]);

// Runtime-only session File objects & cached Object URLs (never leaked or duplicated)
const sessionFiles = new Map<string, File>();
const sessionObjectUrls = new Map<string, string>();
const memoryThumbCache = new Map<string, string>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_THUMBS)) {
          db.createObjectStore(STORE_THUMBS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PLAYLISTS)) {
          db.createObjectStore(STORE_PLAYLISTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export function buildMediaItemId(file: Pick<File, 'name' | 'size' | 'lastModified'>): string {
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '_');
  return `lm_${safeName}_${file.size}_${file.lastModified}`;
}

export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '';
  return fileName.slice(dot + 1).toLowerCase();
}

export function classifyMediaFile(file: File): LocalMediaKind | null {
  const ext = getExtension(file.name);
  if (file.type.startsWith('video/')) return 'video';
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (AUDIO_EXTENSIONS.has(ext)) return 'audio';
  return null;
}

export function inferCodecLabel(ext: string, mimeType: string): string {
  const upper = ext.toUpperCase();
  if (upper) {
    if (upper === 'M4A' && mimeType.includes('alac')) return 'ALAC';
    if (upper === 'M4A') return 'AAC / M4A';
    if (upper === 'OGA') return 'OGG';
    if (upper === 'MPG') return 'MPEG';
    if (upper === 'M2TS') return 'TS';
    return upper;
  }
  if (mimeType.includes('mpeg')) return 'MP3/MPEG';
  if (mimeType.includes('mp4')) return 'MP4';
  if (mimeType.includes('webm')) return 'WEBM';
  if (mimeType.includes('flac')) return 'FLAC';
  return 'MEDIA';
}

export function stripExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  return base.replace(/[_]+/g, ' ').replace(/\s{2,}/g, ' ').trim() || fileName;
}

/**
 * Attempts to split common "Artist - Title" filenames cleanly.
 */
function parseFileNameMeta(fileName: string): { title: string; artist: string } {
  const cleaned = stripExtension(fileName);
  const sepIdx = cleaned.indexOf(' - ');
  if (sepIdx > 1 && sepIdx < cleaned.length - 3) {
    const artist = cleaned.slice(0, sepIdx).trim();
    const title = cleaned.slice(sepIdx + 3).trim();
    if (artist && title) return { artist, title };
  }
  return { title: cleaned, artist: 'Unknown Artist' };
}

/**
 * Infers a clean folder label from File.webkitRelativePath when importing directories.
 */
function resolveFolderName(file: File, fallbackFolder?: string): string {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
  if (rel && rel.includes('/')) {
    const parts = rel.split('/').filter(Boolean);
    if (parts.length >= 2) {
      return parts.slice(0, -1).join('/');
    }
  }
  return fallbackFolder || 'Imported';
}

export function registerSessionFile(id: string, file: File): string {
  sessionFiles.set(id, file);
  const existing = sessionObjectUrls.get(id);
  if (existing) return existing;
  const url = URL.createObjectURL(file);
  sessionObjectUrls.set(id, url);
  return url;
}

export function getSessionPlaybackUrl(item: LocalMediaItem): string | null {
  if (item.nativeUri) return item.nativeUri;
  const existing = sessionObjectUrls.get(item.id);
  if (existing) return existing;
  const file = sessionFiles.get(item.id);
  if (!file) return null;
  const url = URL.createObjectURL(file);
  sessionObjectUrls.set(item.id, url);
  return url;
}

export function hasActiveSessionFile(item: LocalMediaItem): boolean {
  return Boolean(item.nativeUri || sessionFiles.has(item.id) || sessionObjectUrls.has(item.id));
}

export function getSessionFileCount(): number {
  return sessionFiles.size;
}

export function releaseSessionObjectUrl(id: string): void {
  const url = sessionObjectUrls.get(id);
  if (url) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
    sessionObjectUrls.delete(id);
  }
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openMediaDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPut(storeName: string, value: unknown): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbClear(storeName: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAllLocalMediaItems(): Promise<LocalMediaItem[]> {
  const items = await idbGetAll<LocalMediaItem>(STORE_ITEMS);
  return items
    .map((item) => ({
      ...item,
      hasSessionFile: hasActiveSessionFile(item),
    }))
    .sort((a, b) => b.addedAt - a.addedAt);
}

export async function loadAllThumbnailsMap(): Promise<Record<string, string>> {
  const rows = await idbGetAll<{ id: string; dataUrl: string }>(STORE_THUMBS);
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (row?.id && row?.dataUrl) {
      map[row.id] = row.dataUrl;
      memoryThumbCache.set(row.id, row.dataUrl);
    }
  }
  return map;
}

export async function saveThumbnailDataUrl(id: string, dataUrl: string): Promise<void> {
  memoryThumbCache.set(id, dataUrl);
  await idbPut(STORE_THUMBS, { id, dataUrl });
}

export async function saveLocalMediaItem(item: LocalMediaItem): Promise<void> {
  const { hasSessionFile: _ignored, ...persistable } = item;
  void _ignored;
  await idbPut(STORE_ITEMS, persistable);
}

export async function deleteLocalMediaItem(id: string): Promise<void> {
  releaseSessionObjectUrl(id);
  sessionFiles.delete(id);
  memoryThumbCache.delete(id);
  await idbDelete(STORE_ITEMS, id);
  await idbDelete(STORE_THUMBS, id);
}

export async function clearLocalMediaLibrary(): Promise<void> {
  for (const id of sessionObjectUrls.keys()) {
    releaseSessionObjectUrl(id);
  }
  sessionFiles.clear();
  memoryThumbCache.clear();
  await idbClear(STORE_ITEMS);
  await idbClear(STORE_THUMBS);
}

export async function loadLocalPlaylists(): Promise<LocalMediaPlaylist[]> {
  const rows = await idbGetAll<LocalMediaPlaylist>(STORE_PLAYLISTS);
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveLocalPlaylist(playlist: LocalMediaPlaylist): Promise<void> {
  await idbPut(STORE_PLAYLISTS, playlist);
}

export async function deleteLocalPlaylist(id: string): Promise<void> {
  await idbDelete(STORE_PLAYLISTS, id);
}

interface ExtractedMeta {
  durationSec: number;
  width?: number;
  height?: number;
  thumbnailDataUrl?: string;
}

function extractMediaMetadata(
  url: string,
  kind: LocalMediaKind,
  needThumbnail: boolean
): Promise<ExtractedMeta> {
  return new Promise((resolve) => {
    const timeoutMs = kind === 'video' ? 5500 : 3500;
    let settled = false;

    const finish = (meta: ExtractedMeta) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      el.removeAttribute('src');
      el.load();
      resolve(meta);
    };

    const el = document.createElement(kind === 'video' ? 'video' : 'audio');
    el.preload = 'metadata';
    el.muted = true;
    if (kind === 'video') {
      (el as HTMLVideoElement).playsInline = true;
    }

    const timer = window.setTimeout(() => {
      finish({ durationSec: Number.isFinite(el.duration) ? el.duration : 0 });
    }, timeoutMs);

    el.onerror = () => finish({ durationSec: 0 });

    el.onloadedmetadata = () => {
      const durationSec = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      if (kind === 'audio') {
        finish({ durationSec });
        return;
      }

      const v = el as HTMLVideoElement;
      const width = v.videoWidth || undefined;
      const height = v.videoHeight || undefined;

      if (!needThumbnail || !width || !height) {
        finish({ durationSec, width, height });
        return;
      }

      const targetTime = durationSec > 4 ? Math.min(durationSec * 0.12, 18) : Math.min(durationSec * 0.4, 1);
      const captureFrame = () => {
        try {
          const maxW = 320;
          const scale = width > maxW ? maxW / width : 1;
          const cw = Math.max(1, Math.round(width * scale));
          const ch = Math.max(1, Math.round(height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(v, 0, 0, cw, ch);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
            finish({ durationSec, width, height, thumbnailDataUrl: dataUrl });
            return;
          }
        } catch {
          // Canvas tainted or decoder unsupported
        }
        finish({ durationSec, width, height });
      };

      v.onseeked = captureFrame;
      try {
        v.currentTime = Math.max(0.05, targetTime);
      } catch {
        captureFrame();
      }
    };

    el.src = url;
  });
}

export interface ImportProgress {
  done: number;
  total: number;
  currentName: string;
}

/**
 * Imports local audio/video files from file pickers or directory scans.
 * Re-attaches File references for previously known items so cached metadata
 * and thumbnails are preserved without regenerating thumbnails.
 */
export async function importLocalMediaFiles(
  fileList: FileList | File[],
  existingItems: LocalMediaItem[],
  options?: {
    fallbackFolder?: string;
    onProgress?: (progress: ImportProgress) => void;
    shouldCancel?: () => boolean;
  }
): Promise<{
  items: LocalMediaItem[];
  newThumbnails: Record<string, string>;
  importedCount: number;
  relinkedCount: number;
  skippedCount: number;
  canceled: boolean;
}> {
  const files = Array.from(fileList);
  const existingMap = new Map(existingItems.map((i) => [i.id, i]));
  const newThumbnails: Record<string, string> = {};
  let importedCount = 0;
  let relinkedCount = 0;
  let skippedCount = 0;
  let canceled = false;

  for (let idx = 0; idx < files.length; idx++) {
    if (options?.shouldCancel?.()) {
      canceled = true;
      break;
    }
    const file = files[idx];
    options?.onProgress?.({ done: idx, total: files.length, currentName: file.name });

    const kind = classifyMediaFile(file);
    if (!kind) {
      skippedCount++;
      continue;
    }

    const id = buildMediaItemId(file);
    const playbackUrl = registerSessionFile(id, file);
    const existing = existingMap.get(id);

    if (existing) {
      // Relinked existing record — keep saved metadata, progress, favorites & cached thumbnail
      const updated: LocalMediaItem = {
        ...existing,
        hasSessionFile: true,
      };
      existingMap.set(id, updated);
      relinkedCount++;
      continue;
    }

    const ext = getExtension(file.name);
    const { title, artist } = parseFileNameMeta(file.name);
    const folder = resolveFolderName(file, options?.fallbackFolder || (kind === 'video' ? 'Videos' : 'Music'));
    const hasCachedThumb = memoryThumbCache.has(id);
    const extracted = await extractMediaMetadata(playbackUrl, kind, kind === 'video' && !hasCachedThumb);

    if (extracted.thumbnailDataUrl) {
      newThumbnails[id] = extracted.thumbnailDataUrl;
      await saveThumbnailDataUrl(id, extracted.thumbnailDataUrl);
    }

    const durationSec = extracted.durationSec || 0;
    const bitrateKbps =
      durationSec > 0 && file.size > 0
        ? Math.round((file.size * 8) / durationSec / 1000)
        : undefined;

    const item: LocalMediaItem = {
      id,
      kind,
      title,
      fileName: file.name,
      extension: ext,
      mimeType: file.type || `${kind}/${ext || 'octet-stream'}`,
      codecLabel: inferCodecLabel(ext, file.type),
      artist: kind === 'audio' ? artist : folder,
      album: kind === 'audio' ? folder : 'Local Video',
      folder,
      size: file.size,
      lastModified: file.lastModified || Date.now(),
      durationSec,
      width: extracted.width,
      height: extracted.height,
      bitrateKbps,
      playbackPosSec: 0,
      lastPlayedAt: 0,
      addedAt: Date.now() + idx,
      playCount: 0,
      favorite: false,
      hasSessionFile: true,
      sourceLabel: options?.fallbackFolder || folder,
    };

    await saveLocalMediaItem(item);
    existingMap.set(id, item);
    importedCount++;
  }

  options?.onProgress?.({ done: files.length, total: files.length, currentName: '' });

  return {
    items: Array.from(existingMap.values()).sort((a, b) => b.addedAt - a.addedAt),
    newThumbnails,
    importedCount,
    relinkedCount,
    skippedCount,
    canceled,
  };
}

/**
 * Probes real browser/platform codec playback capability honestly.
 * Never claims native decoding for formats the engine reports as unsupported.
 */
export function probeMediaCodecSupport(): CodecSupportEntry[] {
  if (typeof document === 'undefined') return [];

  const audioEl = document.createElement('audio');
  const videoEl = document.createElement('video');

  const evaluate = (el: HTMLMediaElement, mimes: string[]): CodecSupportStatus => {
    let sawMaybe = false;
    for (const mime of mimes) {
      const res = el.canPlayType(mime);
      if (res === 'probably') return 'supported';
      if (res === 'maybe') sawMaybe = true;
      if (typeof MediaSource !== 'undefined' && MediaSource.isTypeSupported) {
        try {
          if (MediaSource.isTypeSupported(mime)) return 'supported';
        } catch {
          // ignore
        }
      }
    }
    return sawMaybe ? 'partial' : 'unsupported';
  };

  const audioFormats: Array<{ format: string; mimeTests: string[]; note: string }> = [
    { format: 'MP3', mimeTests: ['audio/mpeg', 'audio/mp3'], note: 'Universal browser playback' },
    { format: 'AAC', mimeTests: ['audio/aac', 'audio/mp4; codecs="mp4a.40.2"'], note: 'Native hardware/OS decode' },
    { format: 'M4A', mimeTests: ['audio/mp4; codecs="mp4a.40.2"', 'audio/x-m4a'], note: 'AAC inside MP4 container' },
    { format: 'FLAC', mimeTests: ['audio/flac', 'audio/x-flac'], note: 'Lossless PCM decode where supported' },
    { format: 'WAV', mimeTests: ['audio/wav; codecs="1"', 'audio/wav'], note: 'Uncompressed PCM audio' },
    { format: 'OGG', mimeTests: ['audio/ogg; codecs="vorbis"', 'audio/ogg'], note: 'Vorbis container' },
    { format: 'Opus', mimeTests: ['audio/ogg; codecs="opus"', 'audio/webm; codecs="opus"'], note: 'Modern low-latency codec' },
    { format: 'ALAC', mimeTests: ['audio/mp4; codecs="alac"'], note: 'Apple Lossless (Safari/iOS native)' },
    { format: 'AIFF', mimeTests: ['audio/aiff', 'audio/x-aiff'], note: 'Depends on OS media decoder' },
    { format: 'WMA', mimeTests: ['audio/x-ms-wma'], note: 'Requires OS or FFmpeg native decoder' },
    { format: 'APE', mimeTests: ['audio/x-ape', 'audio/ape'], note: 'Requires native Android FFmpeg build' },
    { format: 'AC3', mimeTests: ['audio/ac3', 'audio/mp4; codecs="ac-3"'], note: 'Dolby AC-3 (platform dependent)' },
    { format: 'DTS', mimeTests: ['audio/dts', 'audio/vnd.dts'], note: 'Requires native Android FFmpeg/ExoPlayer' },
    { format: 'DSD / DSF / DFF', mimeTests: ['audio/x-dsf', 'audio/dsd'], note: 'Requires native DSD/PCM converter' },
  ];

  const videoFormats: Array<{ format: string; mimeTests: string[]; note: string }> = [
    { format: 'MP4 (H.264)', mimeTests: ['video/mp4; codecs="avc1.42E01E, mp4a.40.2"', 'video/mp4'], note: 'Broadest hardware decode' },
    { format: 'WebM (VP9/VP8)', mimeTests: ['video/webm; codecs="vp9, opus"', 'video/webm; codecs="vp8, vorbis"', 'video/webm'], note: 'Open web container' },
    { format: 'MOV', mimeTests: ['video/quicktime', 'video/mp4'], note: 'QuickTime container (codec dependent)' },
    { format: 'M4V', mimeTests: ['video/x-m4v', 'video/mp4'], note: 'MP4-based video container' },
    { format: 'MKV', mimeTests: ['video/x-matroska', 'video/webm'], note: 'Container support varies by browser/codec' },
    { format: '3GP', mimeTests: ['video/3gpp'], note: 'Legacy mobile container' },
    { format: 'TS', mimeTests: ['video/mp2t'], note: 'Transport stream (native ExoPlayer best)' },
    { format: 'AVI', mimeTests: ['video/x-msvideo', 'video/avi'], note: 'Requires OS or native FFmpeg decoder' },
    { format: 'FLV', mimeTests: ['video/x-flv'], note: 'Requires native FFmpeg decoder' },
    { format: 'MPEG', mimeTests: ['video/mpeg'], note: 'Requires OS or native FFmpeg decoder' },
  ];

  return [
    ...audioFormats.map((f) => ({
      format: f.format,
      kind: 'audio' as const,
      mimeTests: f.mimeTests,
      status: evaluate(audioEl, f.mimeTests),
      note: f.note,
    })),
    ...videoFormats.map((f) => ({
      format: f.format,
      kind: 'video' as const,
      mimeTests: f.mimeTests,
      status: evaluate(videoEl, f.mimeTests),
      note: f.note,
    })),
  ];
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDurationClock(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec <= 0) return '0:00';
  const rounded = Math.floor(totalSec);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatResolutionLabel(width?: number, height?: number): string | null {
  if (!width || !height) return null;
  if (height >= 2160 || width >= 3840) return '4K';
  if (height >= 1440 || width >= 2560) return '1440p';
  if (height >= 1080 || width >= 1920) return '1080p';
  if (height >= 720 || width >= 1280) return '720p';
  if (height >= 480) return '480p';
  return `${width}×${height}`;
}
