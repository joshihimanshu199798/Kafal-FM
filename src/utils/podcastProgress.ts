import { Track } from '../data/tracks';

export const PODCAST_PROGRESS_STORAGE_KEY = 'kafal_fm_podcast_progress_v1';

export interface PodcastProgressRecord {
  currentTime: number;
  duration: number;
  updatedAt: number;
}

export interface ParsedPodcastChapter {
  id: string;
  timestamp: string;
  seconds: number;
  title: string;
  speaker?: string;
}

export function isPodcastTrack(track: Track | null | undefined): boolean {
  if (!track) return false;
  if (track.albumId === 'podcast-episodes') return true;
  if (track.id.startsWith('pod-')) return true;
  const form = (track.folkForm || '').toLowerCase();
  return (
    form.includes('podcast') ||
    form.includes('interview') ||
    form.includes('storytelling') ||
    form.includes('folklore') ||
    form.includes('recorded radio')
  );
}

export function loadAllPodcastProgress(): Record<string, PodcastProgressRecord> {
  try {
    const raw = localStorage.getItem(PODCAST_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, PodcastProgressRecord>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function savePodcastProgress(
  episodeId: string,
  currentTime: number,
  duration: number
): Record<string, PodcastProgressRecord> {
  const existing = loadAllPodcastProgress();
  if (!episodeId || !Number.isFinite(currentTime) || currentTime < 0) {
    return existing;
  }
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 1800;
  const clampedCurrent = Math.min(Math.max(0, currentTime), safeDuration);

  const next: Record<string, PodcastProgressRecord> = {
    ...existing,
    [episodeId]: {
      currentTime: Math.floor(clampedCurrent),
      duration: Math.floor(safeDuration),
      updatedAt: Date.now(),
    },
  };

  try {
    localStorage.setItem(PODCAST_PROGRESS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function hasPartialPodcastProgress(
  record: PodcastProgressRecord | undefined
): boolean {
  if (!record) return false;
  const dur = Math.max(1, record.duration || 0);
  const pct = (record.currentTime / dur) * 100;
  return record.currentTime > 30 && record.currentTime < dur - 20 && pct < 96;
}

export function parseTimestampToSeconds(ts: string): number {
  const clean = ts.trim().replace(/^\[|\]$/g, '');
  const parts = clean.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export function formatSecondsToTimestamp(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatRemainingTime(currentTime: number, duration: number): string {
  const remainingSec = Math.max(0, Math.floor((duration || 0) - (currentTime || 0)));
  if (remainingSec < 60) return `${Math.max(1, remainingSec)}s left`;
  const totalMins = Math.ceil(remainingSec / 60);
  if (totalMins < 60) return `${totalMins}m left`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs}h ${mins}m left` : `${hrs}h left`;
}

/**
 * Extracts timestamped chapters from YouTube/RSS descriptions
 * Supports formats like:
 *   00:00 Introduction
 *   12:45 - Childhood in Pauri Garhwal
 *   1:04:20 | Sacred Dhol Sagar Rhythms
 *   [05:30] The Story of Jeetu Bagdwal
 */
export function parseDescriptionChapters(
  description: string | undefined
): ParsedPodcastChapter[] {
  if (!description || typeof description !== 'string') return [];
  const lines = description.split(/\r?\n/);
  const chapters: ParsedPodcastChapter[] = [];
  const seenSec = new Set<number>();

  const lineRegex =
    /^\s*(?:[-•*]\s*)?[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*(?:[-–—:|•]\s*|\s+)(.+?)\s*$/;
  const trailingRegex =
    /^\s*(?:[-•*]\s*)?(.+?)\s*(?:[-–—:|•]\s*|\s+)[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*$/;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.length < 5) continue;

    let rawTs = '';
    let rawTitle = '';

    const m1 = line.match(lineRegex);
    if (m1) {
      rawTs = m1[1];
      rawTitle = m1[2];
    } else {
      const m2 = line.match(trailingRegex);
      if (m2 && !/^https?:\/\//i.test(m2[1])) {
        rawTitle = m2[1];
        rawTs = m2[2];
      }
    }

    if (!rawTs || !rawTitle) continue;
    const cleanTitle = rawTitle
      .replace(/^[-–—:|•\s]+/, '')
      .replace(/[-–—:|•\s]+$/, '')
      .trim();
    if (cleanTitle.length < 2) continue;

    const seconds = parseTimestampToSeconds(rawTs);
    if (seenSec.has(seconds)) continue;
    seenSec.add(seconds);

    chapters.push({
      id: `desc-ch-${seconds}-${i}`,
      timestamp: rawTs,
      seconds,
      title: cleanTitle,
    });
  }

  return chapters.sort((a, b) => a.seconds - b.seconds);
}
