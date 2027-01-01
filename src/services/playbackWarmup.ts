import { Track } from '../data/tracks';
import { getCanonicalTrackKey } from '../playback/trackKey';
import {
  isResolvedStreamFresh,
  resolveTrackAudioStream,
  type ResolvedAudioStreamResult,
} from './audioResolver';

export type PlaybackStartPath =
  | 'standby_deck'
  | 'prefetched_url'
  | 'offline_cache'
  | 'live_resolve'
  | 'youtube_fallback'
  | 'local_file';

interface TapTimingState {
  trackKey: string;
  title: string;
  tapAtMs: number;
  resolveDoneAtMs: number | null;
  path: PlaybackStartPath;
  source: string;
  logged: boolean;
}

const activeTapTimingByKey = new Map<string, TapTimingState>();
let lastTapTimingKey = '';
let lastTapToSoundSummary: string | null = null;

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function markTrackTap(trackKey: string, title?: string): void {
  if (!trackKey) return;
  const entry: TapTimingState = {
    trackKey,
    title: title || '',
    tapAtMs: nowMs(),
    resolveDoneAtMs: null,
    path: 'live_resolve',
    source: 'unknown',
    logged: false,
  };
  activeTapTimingByKey.set(trackKey, entry);
  lastTapTimingKey = trackKey;
  if (activeTapTimingByKey.size > 24) {
    const oldest = activeTapTimingByKey.keys().next().value;
    if (oldest) activeTapTimingByKey.delete(oldest);
  }
}

export function markTrackResolveDone(
  trackKey: string,
  path: PlaybackStartPath,
  source: string
): void {
  if (!trackKey) return;
  const existing = activeTapTimingByKey.get(trackKey);
  if (!existing) {
    activeTapTimingByKey.set(trackKey, {
      trackKey,
      title: '',
      tapAtMs: nowMs(),
      resolveDoneAtMs: nowMs(),
      path,
      source,
      logged: false,
    });
    lastTapTimingKey = trackKey;
    return;
  }
  if (existing.logged) return;
  existing.resolveDoneAtMs = nowMs();
  existing.path = path;
  existing.source = source || existing.source;
}

export function markTrackFirstSound(
  trackKey: string,
  recordEvent: (stage: string, detail: string, trackKey?: string) => void
): number | null {
  const key = trackKey || lastTapTimingKey;
  if (!key) return null;
  const entry = activeTapTimingByKey.get(key);
  if (!entry || entry.logged) return null;
  entry.logged = true;
  const soundAt = nowMs();
  const totalMs = Math.max(0, Math.round(soundAt - entry.tapAtMs));
  const resolveMs =
    entry.resolveDoneAtMs !== null
      ? Math.max(0, Math.round(entry.resolveDoneAtMs - entry.tapAtMs))
      : totalMs;
  const bufferMs = Math.max(0, totalMs - resolveMs);
  const summary = `total=${totalMs}ms resolve=${resolveMs}ms buffer=${bufferMs}ms path=${entry.path} source=${entry.source}`;
  lastTapToSoundSummary = summary;
  recordEvent('tap_to_sound', summary, key);
  return totalMs;
}

export function getLastTapToSoundSummary(): string | null {
  return lastTapToSoundSummary;
}

/* ============================================================================
   Wi-Fi-Aware Light Visible-Song Warmup (Never downloads full audio files)
   ============================================================================ */

interface NetworkInformationLike {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

function getNetworkConnection(): NetworkInformationLike | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  return nav.connection || nav.mozConnection || nav.webkitConnection || null;
}

export function isWifiLikeConnection(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const conn = getNetworkConnection();
  if (!conn) {
    // Desktop / WebView without NetworkInformation API: avoid wasting data on mobile UA
    if (typeof navigator !== 'undefined') {
      const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent || '');
      return !isMobile;
    }
    return false;
  }
  if (conn.saveData) return false;
  if (conn.type === 'wifi' || conn.type === 'ethernet') return true;
  if (conn.type === 'cellular' || conn.type === 'wimax' || conn.type === 'bluetooth') {
    return false;
  }
  // When `type` is unavailable (Chromium desktop), treat 4g without saveData as broadband
  if (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g' || conn.effectiveType === '3g') {
    return false;
  }
  if (typeof navigator !== 'undefined') {
    const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent || '');
    if (isMobile) return false;
  }
  return conn.effectiveType === '4g' || !conn.effectiveType;
}

const preconnectedOrigins = new Set<string>();

export function preconnectStreamOrigin(streamUrl: string): void {
  if (typeof document === 'undefined' || !streamUrl || !streamUrl.startsWith('http')) {
    return;
  }
  try {
    const origin = new URL(streamUrl).origin;
    if (!origin || preconnectedOrigins.has(origin)) return;
    preconnectedOrigins.add(origin);
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = origin;
    link.crossOrigin = 'anonymous';
    document.head.appendChild(link);
  } catch {
    // ignore malformed URLs
  }
}

const warmedVisibleTracks = new Map<string, { at: number; result: ResolvedAudioStreamResult }>();
let warmupRunToken = 0;

function probeMetadataOnly(streamUrl: string): void {
  if (typeof Audio === 'undefined' || !streamUrl || !streamUrl.startsWith('http')) return;
  try {
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.muted = true;
    const cleanup = () => {
      probe.removeEventListener('loadedmetadata', cleanup);
      probe.removeEventListener('error', cleanup);
      try {
        probe.removeAttribute('src');
        probe.load();
      } catch {
        // ignore
      }
    };
    const timer = globalThis.setTimeout(cleanup, 3500);
    const onDone = () => {
      globalThis.clearTimeout(timer);
      cleanup();
    };
    probe.addEventListener('loadedmetadata', onDone, { once: true });
    probe.addEventListener('error', onDone, { once: true });
    probe.src = streamUrl;
  } catch {
    // ignore probe errors
  }
}

/**
 * Lightly prepares the first few visible songs on Wi-Fi only:
 * - Resolves their stream URLs into the in-memory cache
 * - Preconnects their CDN origins (DNS + TLS)
 * - Runs a metadata-only audio probe (preload="metadata", never full download)
 */
export function warmupVisibleTracksLightly(
  tracks: Track[],
  preferredQuality: '96kbps' | '192kbps' | '320kbps' = '320kbps',
  maxCount = 4
): void {
  if (typeof window === 'undefined' || !tracks || tracks.length === 0) return;
  if (!isWifiLikeConnection()) return;

  const candidates: Track[] = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    if (!t || t.audioUrl?.startsWith('blob:')) continue;
    const key = getCanonicalTrackKey(t);
    if (!key || seen.has(key)) continue;
    const existing = warmedVisibleTracks.get(key);
    if (existing && isResolvedStreamFresh(existing.result, 90_000)) continue;
    seen.add(key);
    candidates.push(t);
    if (candidates.length >= maxCount) break;
  }

  if (candidates.length === 0) return;
  const token = ++warmupRunToken;

  const runSequentially = async (idx: number): Promise<void> => {
    if (token !== warmupRunToken || idx >= candidates.length) return;
    if (!isWifiLikeConnection()) return;
    const track = candidates[idx];
    const key = getCanonicalTrackKey(track);
    try {
      const res = await resolveTrackAudioStream(track, {
        preferredQuality,
        skipCache: false,
      });
      if (token !== warmupRunToken) return;
      if (res?.streamUrl) {
        warmedVisibleTracks.set(key, { at: Date.now(), result: res });
        preconnectStreamOrigin(res.streamUrl);
        // Metadata-only probe for the very first 2 songs to keep bandwidth minimal
        if (idx < 2) {
          probeMetadataOnly(res.streamUrl);
        }
      }
    } catch {
      // ignore warmup misses silently
    }
    if (token !== warmupRunToken) return;
    globalThis.setTimeout(() => {
      void runSequentially(idx + 1);
    }, 380);
  };

  globalThis.setTimeout(() => {
    void runSequentially(0);
  }, 500);
}
