export type AudioFailureTier =
  | 'jiosaavn'
  | 'audius'
  | 'preview'
  | 'alternates'
  | 'html5_audio'
  | 'offline'
  | 'youtube_fallback';

export type PlaybackIssueStatus =
  | 'audio unavailable, video only'
  | 'stream unavailable'
  | 'stalled'
  | 'playback_error';

export interface PlaybackIssueEntry {
  trackId: string;
  title: string;
  artist?: string;
  reason: string;
  failedTiers: AudioFailureTier[];
  status: PlaybackIssueStatus;
  youtubeId?: string;
  updatedAt: number;
  occurrences: number;
}

const DB_NAME = 'kafal_playback_issues_v1';
const DB_VERSION = 1;
const STORE_NAME = 'playback_issues';

export const KNOWN_AUDIO_UNAVAILABLE_VIDEO_ONLY_TRACKS: ReadonlyArray<{
  trackId: string;
  title: string;
  artist: string;
}> = [
  {
    trackId: 'mulmul-ke-ko-hesni-che',
    title: 'Mulmul Ke Ko Hesni Che',
    artist: 'Narendra Singh Negi',
  },
  {
    trackId: 'ml-himachali-rohru-jana',
    title: 'Rohru Jana Meri Ammiye (Nati)',
    artist: 'Kuldeep Sharma (Nati King)',
  },
  {
    trackId: 'ml-punjabi-danabaad',
    title: 'Danabaad',
    artist: 'Arjan Dhillon',
  },
  {
    trackId: 'ml-tamil-why-this-melody',
    title: 'Kanave Kanave (Tamil Melody)',
    artist: 'Anirudh Ravichander',
  },
  {
    trackId: 'ml-korean-through-the-night',
    title: 'Through the Night (Bampyeonji)',
    artist: 'IU (Lee Ji-eun)',
  },
];

const memoryIssues = new Map<string, PlaybackIssueEntry>();
const issueListeners = new Set<() => void>();
let issuesVersion = 0;
let dbPromise: Promise<IDBDatabase | null> | null = null;
let seededKnown = false;

function notifyIssuesChanged(): void {
  issuesVersion += 1;
  issueListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  });
}

export function subscribePlaybackIssues(listener: () => void): () => void {
  issueListeners.add(listener);
  return () => {
    issueListeners.delete(listener);
  };
}

export function getPlaybackIssuesVersion(): number {
  return issuesVersion;
}

function openIssuesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'trackId' });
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

function persistIssueEntry(entry: PlaybackIssueEntry): void {
  memoryIssues.set(entry.trackId, entry);
  notifyIssuesChanged();
  void openIssuesDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(entry);
    } catch {
      // ignore IndexedDB quota/write errors
    }
  });
}

function ensureKnownFailingTracksSeeded(): void {
  if (seededKnown) return;
  seededKnown = true;
  const now = Date.now();
  for (const known of KNOWN_AUDIO_UNAVAILABLE_VIDEO_ONLY_TRACKS) {
    if (!memoryIssues.has(known.trackId)) {
      const entry: PlaybackIssueEntry = {
        trackId: known.trackId,
        title: known.title,
        artist: known.artist,
        reason: 'No direct audio match above >= 0.5 title overlap across JioSaavn, Audius, preview, or alternates',
        failedTiers: ['jiosaavn', 'audius', 'preview', 'alternates'],
        status: 'audio unavailable, video only',
        updatedAt: now,
        occurrences: 1,
      };
      persistIssueEntry(entry);
    }
  }
}

export async function hydratePlaybackIssuesStore(): Promise<PlaybackIssueEntry[]> {
  ensureKnownFailingTracksSeeded();
  const db = await openIssuesDb();
  if (!db) {
    return Array.from(memoryIssues.values());
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as PlaybackIssueEntry[]) || [];
        for (const row of rows) {
          if (row?.trackId) {
            memoryIssues.set(row.trackId, row);
          }
        }
        ensureKnownFailingTracksSeeded();
        notifyIssuesChanged();
        resolve(Array.from(memoryIssues.values()));
      };
      req.onerror = () => resolve(Array.from(memoryIssues.values()));
    } catch {
      resolve(Array.from(memoryIssues.values()));
    }
  });
}

export function getPlaybackIssue(trackId?: string | null): PlaybackIssueEntry | null {
  ensureKnownFailingTracksSeeded();
  if (!trackId) return null;
  return memoryIssues.get(trackId) || null;
}

export function getAllPlaybackIssues(): PlaybackIssueEntry[] {
  ensureKnownFailingTracksSeeded();
  return Array.from(memoryIssues.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function recordPlaybackIssue(input: {
  trackId: string;
  title: string;
  artist?: string;
  reason: string;
  failedTiers: AudioFailureTier[];
  youtubeId?: string;
  status?: PlaybackIssueStatus;
}): PlaybackIssueEntry {
  ensureKnownFailingTracksSeeded();
  const existing = memoryIssues.get(input.trackId);
  const mergedTiers = Array.from(
    new Set<AudioFailureTier>([
      ...(existing?.failedTiers || []),
      ...input.failedTiers,
    ])
  );
  const hasVideo = Boolean(input.youtubeId && input.youtubeId.trim());
  const computedStatus: PlaybackIssueStatus =
    input.status ||
    (hasVideo &&
    (mergedTiers.includes('jiosaavn') || mergedTiers.includes('alternates'))
      ? 'audio unavailable, video only'
      : 'stream unavailable');

  const entry: PlaybackIssueEntry = {
    trackId: input.trackId,
    title: input.title,
    artist: input.artist ?? existing?.artist,
    reason: input.reason,
    failedTiers: mergedTiers,
    status: computedStatus,
    youtubeId: input.youtubeId ?? existing?.youtubeId,
    updatedAt: Date.now(),
    occurrences: (existing?.occurrences || 0) + 1,
  };

  persistIssueEntry(entry);
  return entry;
}
