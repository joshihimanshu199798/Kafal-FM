import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  Activity,
  Bluetooth,
  Check,
  ChevronDown,
  ClipboardCopy,
  Disc3,
  Download,
  FlaskConical,
  Headphones,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Speaker,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useAudioEngine } from '../playback/useAudioEngine';
import {
  audioEngine,
  type PlaybackLogEntry,
  type SleepTimerSnapshot,
} from '../playback/audioEngine';
import { sharedAudioDspEngine } from '../services/audioDspEngine';
import {
  audioDiagnostics,
  formatAudioFocusLabel,
  isBluetoothRoute,
  type AudioPipelineSnapshot,
  type AudioRouteChangedEvent,
} from '../plugins/audioDiagnostics';
import {
  clearAllOfflineCache,
  getOfflineAudioCacheSummary,
} from '../utils/offlineCache';

interface AudioPipelineSheetProps {
  isOpen: boolean;
  onClose: () => void;
}

interface VerifiedTrackMeta {
  source: string;
  codecFormat: string;
  bitrate: string;
  sampleRateHz: number | null;
  channels: string;
}

function inferFormatFromUrl(url: string): string | null {
  if (!url) return null;
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (url.startsWith('data:audio/wav')) return 'WAV (PCM)';
  if (clean.endsWith('.flac')) return 'FLAC';
  if (clean.endsWith('.mp3')) return 'MP3';
  if (clean.endsWith('.m4a') || clean.endsWith('.mp4') || clean.endsWith('.aac')) return 'AAC / MP4';
  if (clean.endsWith('.opus')) return 'Opus';
  if (clean.endsWith('.ogg') || clean.endsWith('.oga')) return 'Ogg Vorbis';
  if (clean.endsWith('.webm')) return 'WebM (Opus/Vorbis)';
  if (clean.endsWith('.wav')) return 'WAV';
  return null;
}

function inferBufferedAheadSeconds(el: HTMLAudioElement | null): number | null {
  if (!el || !el.buffered || el.buffered.length === 0) return null;
  const cur = el.currentTime || 0;
  for (let i = 0; i < el.buffered.length; i += 1) {
    const start = el.buffered.start(i);
    const end = el.buffered.end(i);
    if (cur >= start - 0.15 && cur <= end) {
      return Math.max(0, end - cur);
    }
  }
  return null;
}

function formatHz(hz: number | null | undefined): string {
  if (typeof hz !== 'number' || !Number.isFinite(hz) || hz <= 0) {
    return 'Not exposed';
  }
  return `${Math.round(hz).toLocaleString()} Hz`;
}

function countRecentIssues(entries: readonly PlaybackLogEntry[]): {
  retries: number;
  underruns: number;
  errors: number;
} {
  let retries = 0;
  let underruns = 0;
  let errors = 0;
  for (const e of entries) {
    const s = `${e.stage} ${e.detail} ${e.reason || ''}`.toLowerCase();
    if (e.stage.includes('retry') || s.includes('retry') || s.includes('cors-fallback')) {
      retries += 1;
    }
    if (s.includes('underrun') || s.includes('stall') || s.includes('waiting') || s.includes('offline-wait')) {
      underruns += 1;
    }
    if (e.stage === 'error' || e.stage.endsWith('-error')) {
      errors += 1;
    }
  }
  return { retries, underruns, errors };
}

function formatRelativeTime(iso: string, nowMs: number): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSec < 4) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

function isRouteOrUnderrunEvent(entry: PlaybackLogEntry): boolean {
  const stage = entry.stage.toLowerCase();
  if (
    stage === 'route_change' ||
    stage === 'route-change' ||
    stage === 'output_disconnected_fallback' ||
    stage === 'route_reconnect_resume' ||
    stage === 'os_media_action' ||
    stage === 'cache_fallback' ||
    stage === 'focus_loss' ||
    stage === 'focus_duck' ||
    stage === 'focus_gain' ||
    stage === 'sleep_timer_pause' ||
    stage === 'buffer_stall'
  ) {
    return true;
  }
  const combined = `${stage} ${entry.detail} ${entry.reason || ''}`.toLowerCase();
  return (
    combined.includes('underrun') ||
    combined.includes('stall') ||
    combined.includes('offline-wait')
  );
}

function isExportBundleEvent(entry: PlaybackLogEntry): boolean {
  const stage = entry.stage.toLowerCase();
  return (
    stage === 'route_change' ||
    stage === 'output_disconnected_fallback' ||
    stage === 'route_reconnect_resume' ||
    stage === 'os_media_action' ||
    stage === 'cache_fallback' ||
    stage === 'focus_loss' ||
    stage === 'focus_duck' ||
    stage === 'focus_gain' ||
    stage === 'sleep_timer_pause' ||
    stage === 'buffer_stall' ||
    stage === 'error' ||
    stage.endsWith('-error')
  );
}

function formatSleepTimerLabel(sleepTimer: SleepTimerSnapshot): string {
  if (sleepTimer.mode === 'off') return 'Off';
  if (sleepTimer.mode === 'end_of_track') {
    return sleepTimer.isFadingOut ? 'End of Track · Fading' : 'End of Track';
  }
  const totalSec = Math.max(0, sleepTimer.remainingSec ?? sleepTimer.mode * 60);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const countdown =
    mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s remaining` : `${secs}s remaining`;
  return sleepTimer.isFadingOut ? `${countdown} · Fading` : countdown;
}

interface StorageQuotaEstimate {
  available: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  percentUsed: number | null;
  isNearLimit: boolean;
}

function formatStorageBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
}

function formatStorageEstimateLabel(est: StorageQuotaEstimate): string {
  if (!est.available || est.usageBytes === null || est.quotaBytes === null) {
    return 'Storage estimate unavailable';
  }
  const availableBytes = Math.max(0, est.quotaBytes - est.usageBytes);
  return `${formatStorageBytes(est.usageBytes)} used · ${formatStorageBytes(availableBytes)} available`;
}

async function readStorageEstimateSafe(): Promise<StorageQuotaEstimate> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.estimate !== 'function'
    ) {
      return {
        available: false,
        usageBytes: null,
        quotaBytes: null,
        percentUsed: null,
        isNearLimit: false,
      };
    }
    const result = await navigator.storage.estimate();
    const usage =
      typeof result?.usage === 'number' && Number.isFinite(result.usage) && result.usage >= 0
        ? result.usage
        : null;
    const quota =
      typeof result?.quota === 'number' && Number.isFinite(result.quota) && result.quota > 0
        ? result.quota
        : null;
    if (usage === null || quota === null) {
      return {
        available: false,
        usageBytes: null,
        quotaBytes: null,
        percentUsed: null,
        isNearLimit: false,
      };
    }
    const percentUsed = Math.min(100, Math.round((usage / quota) * 100));
    return {
      available: true,
      usageBytes: usage,
      quotaBytes: quota,
      percentUsed,
      isNearLimit: usage / quota >= 0.85,
    };
  } catch {
    return {
      available: false,
      usageBytes: null,
      quotaBytes: null,
      percentUsed: null,
      isNearLimit: false,
    };
  }
}

function getSourceOriginDisplay(origin: 'cached' | 'streaming' | 'local' | 'idle'): {
  label: string;
  badgeLabel: string;
  badgeClass: string;
} {
  if (origin === 'cached') {
    return {
      label: 'Cached (Offline)',
      badgeLabel: 'Cached · Instant Start',
      badgeClass:
        'border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    };
  }
  if (origin === 'local') {
    return {
      label: 'Local File',
      badgeLabel: 'Local File',
      badgeClass:
        'border-[var(--border-ink)] bg-[var(--bg-elevated)] text-slate-700 dark:text-slate-200',
    };
  }
  if (origin === 'streaming') {
    return {
      label: 'Streaming (Network)',
      badgeLabel: 'Streaming',
      badgeClass:
        'border-[var(--border-ink)] bg-[var(--bg-elevated)] text-slate-700 dark:text-slate-200',
    };
  }
  return {
    label: 'Idle / None',
    badgeLabel: '',
    badgeClass: '',
  };
}

function formatUptime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function getResamplingBadgeInfo(status: AudioPipelineSnapshot['resamplingStatus']): {
  label: string;
  className: string;
} {
  if (status === 'Passthrough') {
    return {
      label: 'Passthrough',
      className:
        'border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
    };
  }
  if (status === 'Resampling Likely') {
    return {
      label: 'Resampling Likely',
      className:
        'border-amber-600/45 bg-amber-500/15 text-amber-800 dark:text-amber-200',
    };
  }
  return {
    label: 'Unknown / Managed',
    className:
      'border-[var(--border-ink)] bg-[var(--bg-elevated)] text-slate-700 dark:text-slate-200',
  };
}

function getRouteIcon(snapshot: AudioPipelineSnapshot | null) {
  if (!snapshot) return Volume2;
  if (snapshot.isBluetooth) return Bluetooth;
  if (snapshot.routeType === 'wired_headset' || snapshot.routeType === 'usb_audio') {
    return Headphones;
  }
  if (snapshot.routeType === 'speaker') return Speaker;
  return Volume2;
}

const MetricRow: React.FC<{
  label: string;
  value: string;
  mono?: boolean;
  truncateValue?: boolean;
}> = ({ label, value, mono = false, truncateValue = false }) => (
  <div className="flex items-start justify-between gap-3 py-1 min-w-0">
    <span className="text-[11.5px] kafal-text-secondary shrink-0">{label}</span>
    <span
      title={truncateValue ? value : undefined}
      className={`text-[11.5px] font-semibold kafal-text-primary text-right min-w-0 ${
        truncateValue ? 'truncate max-w-[62%]' : 'break-words [overflow-wrap:anywhere]'
      } ${mono ? 'font-mono kafal-tabular' : ''}`}
    >
      {value}
    </span>
  </div>
);

export const AudioPipelineSheet: React.FC<AudioPipelineSheetProps> = ({
  isOpen,
  onClose,
}) => {
  const engine = useAudioEngine();
  const [snapshot, setSnapshot] = useState<AudioPipelineSnapshot | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [toastText, setToastText] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isQaOpen, setIsQaOpen] = useState(false);
  const [simRateOverride, setSimRateOverride] = useState<{
    trackSampleRate: number;
    mixerSampleRate: number;
  } | null>(null);
  const [confirmClearLog, setConfirmClearLog] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [storageEstimate, setStorageEstimate] = useState<StorageQuotaEstimate>({
    available: false,
    usageBytes: null,
    quotaBytes: null,
    percentUsed: null,
    isNearLimit: false,
  });
  const [audioCacheSummary, setAudioCacheSummary] = useState(() =>
    getOfflineAudioCacheSummary()
  );
  const copyTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const confirmClearTimerRef = useRef<number | null>(null);
  const confirmClearCacheTimerRef = useRef<number | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const showTransientToast = useCallback((text: string) => {
    setToastText(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  const dspInfo = useMemo(() => {
    // Re-read whenever engine status/track or refreshTick changes
    void engine.status;
    void engine.volume;
    void engine.trackKey;
    void refreshTick;
    return sharedAudioDspEngine.getDiagnosticsGainInfo();
  }, [engine.status, engine.volume, engine.trackKey, refreshTick]);

  const trackMeta = useMemo<VerifiedTrackMeta>(() => {
    const track = engine.currentTrack;
    const rawSource = engine.sourceLabel || '';
    const activeUrl = dspInfo.currentUrl || '';

    let source = 'Idle / None';
    if (track) {
      if (rawSource) {
        const lower = rawSource.toLowerCase();
        if (lower.includes('offline') || lower.includes('cache')) source = `Cached (${rawSource})`;
        else if (lower.includes('local') || track.id.startsWith('local-')) source = 'Local File';
        else if (lower.includes('youtube') || track.youtubeId) source = rawSource;
        else source = rawSource;
      } else if (track.id.startsWith('local-') || activeUrl.startsWith('blob:')) {
        source = 'Local File';
      } else if (track.youtubeId) {
        source = 'YouTube';
      } else if (track.audioUrl) {
        source = 'Direct Stream';
      } else {
        source = 'Unknown';
      }
    }

    const detectedFormat =
      inferFormatFromUrl(activeUrl) ||
      inferFormatFromUrl(track?.audioUrl || '') ||
      null;

    // Only show bitrate if explicitly exposed on sourceLabel (e.g. "320kbps" or "128 kbps")
    const bitrateMatch = rawSource.match(/(\d{2,4}\s?kbps)/i);

    return {
      source,
      codecFormat: detectedFormat || 'Not exposed',
      bitrate: bitrateMatch ? bitrateMatch[1].replace(/\s+/g, ' ') : 'Not exposed',
      // Browser HTMLMediaElement & current resolver do not expose decoded track sample rate / channel count
      sampleRateHz: null,
      channels: 'Not exposed',
    };
  }, [engine.currentTrack, engine.sourceLabel, dspInfo.currentUrl]);

  const bufferAheadSec = useMemo(() => {
    void engine.currentTime;
    void engine.status;
    void refreshTick;
    const el = sharedAudioDspEngine.getActiveAudioElement();
    return inferBufferedAheadSeconds(el);
  }, [engine.currentTime, engine.status, refreshTick]);

  const playbackLogEntries = useMemo(() => {
    void engine.logCount;
    void refreshTick;
    return audioEngine.getPlaybackLog();
  }, [engine.logCount, refreshTick]);

  const issueCounts = useMemo(
    () => countRecentIssues(playbackLogEntries),
    [playbackLogEntries]
  );

  const recentRouteEvents = useMemo(
    () => playbackLogEntries.filter(isRouteOrUnderrunEvent).slice(-3).reverse(),
    [playbackLogEntries]
  );

  const refreshStorageTelemetry = useCallback(async () => {
    try {
      const [est, summary] = await Promise.all([
        readStorageEstimateSafe(),
        Promise.resolve(getOfflineAudioCacheSummary()),
      ]);
      if (!isOpenRef.current) return;
      setStorageEstimate(est);
      setAudioCacheSummary(summary);
    } catch {
      // ignore storage estimate errors
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [next] = await Promise.all([
        audioDiagnostics.getSnapshot(trackMeta.sampleRateHz ?? undefined),
        refreshStorageTelemetry(),
      ]);
      if (!isOpenRef.current) return;
      setSnapshot(next);
      setNowMs(Date.now());
      setRefreshTick((t) => t + 1);
    } catch {
      // Safe fallback; audioDiagnostics.getSnapshot already guards internally
    } finally {
      if (isOpenRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [trackMeta.sampleRateHz, refreshStorageTelemetry]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    let listenerRemove: (() => Promise<void>) | null = null;

    void loadSnapshot();

    const clockId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 10000);

    void audioDiagnostics
      .addListener('audioRouteChanged', (event: AudioRouteChangedEvent) => {
        if (!active) return;
        setSnapshot((prev) => {
          const nextRoute = event.outputRoute?.trim() || prev?.outputRoute || 'Unknown Route';
          const nextDevice = event.deviceName?.trim() || prev?.deviceName || 'Unknown Device';

          const nextSampleRate =
            typeof event.sampleRate === 'number' &&
            Number.isFinite(event.sampleRate) &&
            event.sampleRate > 0
              ? event.sampleRate
              : prev?.sampleRate ?? null;
          const nextFrames =
            typeof event.framesPerBuffer === 'number' &&
            Number.isFinite(event.framesPerBuffer) &&
            event.framesPerBuffer > 0
              ? event.framesPerBuffer
              : prev?.framesPerBuffer ?? null;
          const nextBt = isBluetoothRoute({
            isBluetooth: event.isBluetooth,
            routeType: event.routeType ?? prev?.routeType,
            outputRoute: nextRoute,
            deviceName: nextDevice,
          });
          const nextTrackRate = prev?.trackSampleRate ?? null;
          const isNative = prev?.isNativePlugin ?? audioDiagnostics.isNativeAvailable();
          const nextResampling: AudioPipelineSnapshot['resamplingStatus'] = !isNative
            ? 'Browser Managed'
            : event.resamplingStatus === 'Passthrough' ||
                event.resamplingStatus === 'Resampling Likely' ||
                event.resamplingStatus === 'Unknown'
              ? event.resamplingStatus
              : nextTrackRate && nextSampleRate
                ? Math.round(nextTrackRate) === Math.round(nextSampleRate)
                  ? 'Passthrough'
                  : 'Resampling Likely'
                : 'Unknown';
          const nextSupportedRates = Array.isArray(event.supportedSampleRates)
            ? event.supportedSampleRates.filter(
                (r): r is number => typeof r === 'number' && Number.isFinite(r) && r > 0
              )
            : prev?.supportedSampleRates ?? [];
          const nextResamplingLikely =
            typeof event.resamplingLikely === 'boolean'
              ? event.resamplingLikely
              : nextResampling === 'Resampling Likely';
          const nextCodecNote =
            typeof event.codecNote === 'string' && event.codecNote.trim()
              ? event.codecNote.trim()
              : nextBt
                ? 'System Managed (Not exposed by Android)'
                : null;

          return {
            platform: prev?.platform ?? 'web',
            isNativePlugin: isNative,
            timestamp: event.timestamp || new Date().toISOString(),
            outputRoute: nextRoute,
            routeType: event.routeType ?? prev?.routeType ?? 'unknown',
            deviceName: nextDevice,
            sampleRate: nextSampleRate,
            baseLatency: prev?.baseLatency ?? null,
            framesPerBuffer: nextFrames,
            trackSampleRate: nextTrackRate,
            supportedSampleRates: nextSupportedRates,
            resamplingLikely: nextResamplingLikely,
            resamplingStatus: nextResampling,
            isBluetooth: nextBt,
            codecNote: nextCodecNote,
            audioContextState: prev?.audioContextState ?? null,
          };
        });
        setRefreshTick((t) => t + 1);
      })
      .then((handle) => {
        if (!active) {
          void handle.remove();
        } else {
          listenerRemove = handle.remove;
        }
      })
      .catch(() => {});

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      active = false;
      window.clearInterval(clockId);
      window.removeEventListener('keydown', handleKey);
      setConfirmClearLog(false);
      setConfirmClearCache(false);
      if (confirmClearTimerRef.current !== null) {
        window.clearTimeout(confirmClearTimerRef.current);
        confirmClearTimerRef.current = null;
      }
      if (confirmClearCacheTimerRef.current !== null) {
        window.clearTimeout(confirmClearCacheTimerRef.current);
        confirmClearCacheTimerRef.current = null;
      }
      if (listenerRemove) {
        void listenerRemove();
      }
    };
  }, [isOpen, loadSnapshot, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (confirmClearTimerRef.current !== null) window.clearTimeout(confirmClearTimerRef.current);
      if (confirmClearCacheTimerRef.current !== null) {
        window.clearTimeout(confirmClearCacheTimerRef.current);
      }
    };
  }, []);

  const handleCopyDebugSnapshot = useCallback(async () => {
    const snap = snapshot || (await audioDiagnostics.getSnapshot());
    const filteredLastTen = audioEngine
      .getPlaybackLog()
      .filter(isExportBundleEvent)
      .slice(-10);
    const bufferText =
      bufferAheadSec !== null ? `${bufferAheadSec.toFixed(1)}s ahead` : 'Not exposed';
    const gainPercent = Math.round(
      (dspInfo.isMuted ? 0 : dspInfo.masterVolume) * 100
    );
    const profile = engine.activeDeviceProfile;
    const health = engine.sessionHealth;
    const avgStallText =
      health.stallCount > 0 ? `${(health.avgStallMs / 1000).toFixed(2)}s` : '0.00s';
    const filteredLines =
      filteredLastTen.length === 0
        ? ['  (no route, disconnect, stall, or error events recorded)']
        : filteredLastTen.map((e) => {
            const codePart = e.code !== undefined ? ` [code=${e.code}]` : '';
            const reasonPart = e.reason ? ` reason="${e.reason}"` : '';
            return `  [${e.timestamp}] (${e.trackKey}) ${e.stage}${codePart}: ${e.detail}${reasonPart}`;
          });

    const summary = [
      'Kafal FM — Audio Pipeline Debug Snapshot',
      `Timestamp: ${new Date().toISOString()}`,
      `Platform: ${snap.platform} (${snap.isNativePlugin ? 'Native AudioDiagnostics' : 'Web / Browser Fallback'})`,
      `trackKey: ${engine.trackKey || 'none'}`,
      `Status: ${engine.status}${engine.isPlaying ? ' (playing)' : ''}`,
      '',
      '[SESSION HEALTH]',
      `Total Stalls: ${health.stallCount}`,
      `Average Stall Duration: ${avgStallText}`,
      `Recovery Retries: ${health.retryCount}`,
      `Unexpected Time Jumps: ${health.timeJumpCount}`,
      `Session Uptime: ${formatUptime(health.uptimeSec)}`,
      '',
      '[DEVICE PROFILE]',
      `Profile: ${profile.displayName}`,
      `Loudness Normalization: ${profile.loudnessNormalization ? 'ON' : 'OFF'}`,
      `Headroom Trim: ${profile.headroomTrimDb.toFixed(1)} dB`,
      `Pause on Disconnect: ${profile.pauseOnDisconnect ? 'ON' : 'OFF'}`,
      `Auto-Resume on Quick Reconnect: ${engine.autoResumeOnReconnect ? 'ON' : 'OFF'}`,
      `Smooth Track Transition: ${engine.trackTransitionFadeSec === 0 ? 'Off' : `${engine.trackTransitionFadeSec.toFixed(1)}s`}`,
      '',
      '[TRACK INFO]',
      `Cache Source: ${getSourceOriginDisplay(engine.sourceOrigin).label}`,
      `Source Detail: ${trackMeta.source}`,
      `Format / Codec: ${trackMeta.codecFormat}`,
      `Bitrate: ${trackMeta.bitrate}`,
      `Sample Rate: ${formatHz(trackMeta.sampleRateHz)}`,
      `Channels: ${trackMeta.channels}`,
      `Storage Estimate: ${formatStorageEstimateLabel(storageEstimate)}`,
      `Offline Audio Cache: ${audioCacheSummary.trackCount} tracks · ${formatStorageBytes(audioCacheSummary.audioBytes)}`,
      '',
      '[RESAMPLER / MIXER]',
      `Track Sample Rate: ${formatHz(simRateOverride?.trackSampleRate ?? snap.trackSampleRate)}${simRateOverride ? ' [SIM]' : ''}`,
      `Device Mixer Sample Rate: ${formatHz(simRateOverride?.mixerSampleRate ?? snap.sampleRate)}${simRateOverride ? ' [SIM]' : ''}`,
      `Status: ${simRateOverride ? 'Resampling Likely' : snap.resamplingStatus}`,
      '',
      '[DSP & PLAYBACK]',
      `Path: ${dspInfo.activeMode === 'dsp' && !dspInfo.corsFallbackActive ? `Web Audio DSP (Deck ${dspInfo.activeDeck})` : 'Standard / Bypass'}`,
      `EQ Preset: ${dspInfo.eqPreset}`,
      `Master Gain: ${gainPercent}%${dspInfo.isMuted ? ' (Muted)' : ''} | Headroom Trim: ${dspInfo.headroomTrimDb.toFixed(1)} dB`,
      `Loudness Normalization: ${dspInfo.nightDriveLeveler ? 'ON (0 dB ceiling)' : 'OFF'}`,
      `Buffer Ahead: ${bufferText} | Smart Buffering: ${engine.smartBufferingEnabled ? 'ON' : 'OFF'}`,
      `Focus State: ${formatAudioFocusLabel(engine.focusState)}`,
      `Media Session: ${engine.mediaSessionSynced ? 'Synced' : 'Unavailable'}`,
      `Sleep Timer: ${formatSleepTimerLabel(engine.sleepTimer)}`,
      `Last OS Action: ${engine.lastOsAction ? `${engine.lastOsAction.action} · ${engine.lastOsAction.outputRoute} · ${formatRelativeTime(engine.lastOsAction.timestamp, Date.now())}` : 'None yet'}`,
      `Recent Log Counts: retries=${issueCounts.retries}, underruns=${issueCounts.underruns}, errors=${issueCounts.errors}`,
      '',
      '[OUTPUT DEVICE]',
      `Route: ${snap.outputRoute}`,
      `Device: ${snap.deviceName}`,
      `Mixer Sample Rate: ${formatHz(snap.sampleRate)}`,
      `Resampling Status: ${snap.resamplingStatus}`,
      `Frames per Buffer: ${snap.framesPerBuffer !== null ? `${snap.framesPerBuffer} frames` : 'Not exposed'}`,
      `codecNote: ${snap.codecNote || (snap.isBluetooth ? 'System Managed (Not exposed by Android)' : 'N/A')}`,
      ...(snap.baseLatency !== null
        ? [`Base Latency: ${(snap.baseLatency * 1000).toFixed(1)} ms`]
        : []),
      '',
      '[LAST 10 ROUTE / FOCUS / DISCONNECT / STALL / ERROR EVENTS]',
      ...filteredLines,
    ].join('\n');

    let ok = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = summary;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    setCopyState(ok ? 'copied' : 'error');
    showTransientToast(ok ? 'Debug snapshot copied to clipboard' : 'Could not copy snapshot');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2400);
  }, [
    snapshot,
    simRateOverride,
    bufferAheadSec,
    dspInfo,
    engine.trackKey,
    engine.status,
    engine.isPlaying,
    engine.smartBufferingEnabled,
    engine.autoResumeOnReconnect,
    engine.trackTransitionFadeSec,
    engine.mediaSessionSynced,
    engine.lastOsAction,
    engine.focusState,
    engine.sleepTimer,
    engine.sourceOrigin,
    engine.activeDeviceProfile,
    engine.sessionHealth,
    storageEstimate,
    audioCacheSummary,
    trackMeta,
    issueCounts,
    showTransientToast,
  ]);

  const handleExportDiagnosticsJson = useCallback(async () => {
    const snap = snapshot || (await audioDiagnostics.getSnapshot());
    const effectiveTrackRate = simRateOverride?.trackSampleRate ?? snap.trackSampleRate;
    const effectiveMixerRate = simRateOverride?.mixerSampleRate ?? snap.sampleRate;
    const effectiveResamplingStatus: AudioPipelineSnapshot['resamplingStatus'] = simRateOverride
      ? 'Resampling Likely'
      : snap.resamplingStatus;
    const filteredLastTwenty = audioEngine
      .getPlaybackLog()
      .filter(isExportBundleEvent)
      .slice(-20);

    const payload = {
      exportedAt: new Date().toISOString(),
      platform: snap.isNativePlugin ? 'Android Capacitor' : 'Web Fallback',
      trackInfo: {
        trackKey: engine.trackKey || 'none',
        status: engine.status,
        isPlaying: engine.isPlaying,
        source: trackMeta.source,
        codecFormat: trackMeta.codecFormat,
        bitrate: trackMeta.bitrate,
        channels: trackMeta.channels,
      },
      sampleRateComparison: {
        trackSampleRateHz: effectiveTrackRate,
        mixerSampleRateHz: effectiveMixerRate,
        resamplingStatus: effectiveResamplingStatus,
        simulatedOverride: Boolean(simRateOverride),
      },
      outputDevice: {
        route: snap.outputRoute,
        deviceName: snap.deviceName,
        framesPerBuffer: snap.framesPerBuffer,
        baseLatencySec: snap.baseLatency,
        supportedSampleRatesHz: snap.supportedSampleRates,
        codecNote:
          snap.codecNote ||
          (snap.isBluetooth ? 'System Managed (Not exposed by Android)' : null),
      },
      focusState: {
        state: engine.focusState,
        label: formatAudioFocusLabel(engine.focusState),
      },
      autoResumeOnReconnect: engine.autoResumeOnReconnect,
      trackTransitionFadeSec: engine.trackTransitionFadeSec,
      mediaSession: {
        status: engine.mediaSessionSynced ? 'Synced' : 'Unavailable',
        lastOsAction: engine.lastOsAction,
      },
      sleepTimer: {
        mode: engine.sleepTimer.mode,
        label: formatSleepTimerLabel(engine.sleepTimer),
        remainingSec: engine.sleepTimer.remainingSec,
        isFadingOut: engine.sleepTimer.isFadingOut,
      },
      cacheStatus: {
        sourceOrigin: engine.sourceOrigin,
        sourceLabel: getSourceOriginDisplay(engine.sourceOrigin).label,
        offlineCachedTracks: audioCacheSummary.trackCount,
        offlineCacheBytes: audioCacheSummary.audioBytes,
        thumbnailCacheBytes: audioCacheSummary.thumbnailBytes,
      },
      storageEstimate: {
        ...storageEstimate,
        formatted: formatStorageEstimateLabel(storageEstimate),
      },
      deviceProfile: engine.activeDeviceProfile,
      sessionHealth: engine.sessionHealth,
      recentEvents: filteredLastTwenty,
    };

    try {
      const json = JSON.stringify(payload, null, 2);
      const dateTag = new Date().toISOString().slice(0, 10);
      const fileName = `kafal-audio-diagnostics-${dateTag}.json`;
      const isNativeWebView = (() => {
        try {
          return Capacitor.isNativePlatform();
        } catch {
          return false;
        }
      })();

      if (isNativeWebView && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          const file = new File([json], fileName, { type: 'application/json' });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: 'Kafal FM Audio Diagnostics', files: [file] });
            showTransientToast('Shared diagnostics JSON');
            return;
          }
        } catch {
          // Fall through to standard download / clipboard fallback
        }
      }

      let downloaded = false;
      if (!isNativeWebView) {
        try {
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          a.rel = 'noopener';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          downloaded = true;
        } catch {
          downloaded = false;
        }
      }

      if (downloaded) {
        showTransientToast('Exported diagnostics JSON');
        return;
      }

      // Mobile WebView / restricted browser fallback: copy formatted JSON cleanly
      let copied = false;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(json);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (!copied) {
        try {
          const ta = document.createElement('textarea');
          ta.value = json;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {
          copied = false;
        }
      }
      showTransientToast(copied ? 'Diagnostics JSON copied to clipboard' : 'Could not export JSON');
    } catch {
      showTransientToast('Could not export JSON');
    }
  }, [
    snapshot,
    simRateOverride,
    engine.trackKey,
    engine.status,
    engine.isPlaying,
    engine.sleepTimer,
    engine.activeDeviceProfile,
    engine.sessionHealth,
    engine.autoResumeOnReconnect,
    engine.trackTransitionFadeSec,
    engine.mediaSessionSynced,
    engine.lastOsAction,
    engine.focusState,
    engine.sourceOrigin,
    storageEstimate,
    audioCacheSummary,
    trackMeta,
    showTransientToast,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const effectiveResamplingStatus: AudioPipelineSnapshot['resamplingStatus'] = simRateOverride
    ? 'Resampling Likely'
    : snapshot?.resamplingStatus ?? 'Unknown';
  const effectiveTrackRateHz = simRateOverride?.trackSampleRate ?? snapshot?.trackSampleRate ?? null;
  const effectiveMixerRateHz = simRateOverride?.mixerSampleRate ?? snapshot?.sampleRate ?? null;
  const badge = getResamplingBadgeInfo(effectiveResamplingStatus);
  const RouteIcon = getRouteIcon(snapshot);
  const gainTrimLabel = dspInfo.isMuted
    ? 'Muted (0%)'
    : `${Math.round(dspInfo.masterVolume * 100)}% · Trim ${dspInfo.headroomTrimDb.toFixed(1)} dB`;
  const health = engine.sessionHealth;
  const sessionHealthLabel =
    health.stallCount === 0
      ? 'Stable — 0 stalls'
      : `${health.stallCount} ${health.stallCount === 1 ? 'stall' : 'stalls'} (avg ${(health.avgStallMs / 1000).toFixed(1)}s)`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-pipeline-title"
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 animate-fade-in-up"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="kafal-sheet-frosted w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col max-h-[86vh] relative">
        {/* Mobile drag handle indicator */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[var(--border-ink)]" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-5 pt-2.5 sm:pt-4 pb-3 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary)]/12 text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="audio-pipeline-title"
                  className="font-display font-extrabold text-sm sm:text-base kafal-text-primary leading-tight truncate"
                >
                  Audio Pipeline
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap shrink-0 ${
                    snapshot?.isNativePlugin
                      ? 'border-emerald-600/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'border-[var(--border-ink)] bg-[var(--bg-elevated)] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full ${
                      snapshot?.isNativePlugin ? 'bg-emerald-500 animate-pulse' : 'bg-slate-500 dark:bg-slate-400'
                    }`}
                  />
                  {snapshot?.isNativePlugin ? 'Live' : 'Web Fallback'}
                </span>
              </div>
              <p className="text-[11px] kafal-text-secondary truncate">
                {snapshot?.isNativePlugin
                  ? 'Read-only Android hardware diagnostics'
                  : 'Read-only Web / Browser diagnostics'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Audio Pipeline"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-hairline)] kafal-text-secondary hover:kafal-text-primary cursor-pointer kafal-press shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Vertical Signal Path */}
        <div className="px-4 sm:px-5 py-4 overflow-y-auto overflow-x-hidden flex-1 space-y-0">
          {/* Compact Session Health Chip */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  health.stallCount === 0 ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className="text-[11px] font-bold kafal-text-primary truncate">
                Session Health: {sessionHealthLabel}
              </span>
            </div>
            <span className="text-[10px] font-mono kafal-text-muted whitespace-nowrap shrink-0">
              {formatUptime(health.uptimeSec)}
              {health.retryCount > 0 ? ` · ${health.retryCount} retries` : ''}
            </span>
          </div>

          {/* 1. TRACK INFO */}
          <div className="relative pl-7 pb-4 border-l border-[var(--border-hairline)] ml-2">
            <span
              aria-hidden="true"
              className="absolute -left-[11px] top-0 w-[22px] h-[22px] rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-ink)] flex items-center justify-center"
            >
              <Disc3 className="w-3 h-3 kafal-accent-text" />
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                Track Info
              </h3>
              <div className="flex items-center gap-1.5 min-w-0">
                {getSourceOriginDisplay(engine.sourceOrigin).badgeLabel && (
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap shrink-0 ${
                      getSourceOriginDisplay(engine.sourceOrigin).badgeClass
                    }`}
                  >
                    {getSourceOriginDisplay(engine.sourceOrigin).badgeLabel}
                  </span>
                )}
                <span className="text-[10px] font-mono kafal-text-muted truncate max-w-[120px] sm:max-w-[160px]">
                  {engine.trackKey || 'none'}
                </span>
              </div>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              <MetricRow
                label="Source"
                value={getSourceOriginDisplay(engine.sourceOrigin).label}
                truncateValue
              />
              <MetricRow label="Format / Codec" value={trackMeta.codecFormat} />
              <MetricRow label="Bitrate" value={trackMeta.bitrate} mono />
              <MetricRow label="Sample Rate" value={formatHz(trackMeta.sampleRateHz)} mono />
              <MetricRow label="Channels" value={trackMeta.channels} />
            </div>
          </div>

          {/* 2. RESAMPLER / MIXER */}
          <div className="relative pl-7 pb-4 border-l border-[var(--border-hairline)] ml-2">
            <span
              aria-hidden="true"
              className="absolute -left-[11px] top-0 w-[22px] h-[22px] rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-ink)] flex items-center justify-center"
            >
              <RefreshCw className="w-3 h-3 kafal-accent-text" />
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                Resampler / Mixer
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap shrink-0 ${badge.className}`}
              >
                {badge.label}
              </span>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              <MetricRow
                label="Track vs. Mixer Rate"
                value={`${effectiveTrackRateHz ? `${Math.round(effectiveTrackRateHz)} Hz` : 'Not exposed'} → ${effectiveMixerRateHz ? `${Math.round(effectiveMixerRateHz)} Hz` : 'Not exposed'}${simRateOverride ? ' [SIM]' : ''}`}
                mono
              />
              <MetricRow
                label="Pipeline Mode"
                value={effectiveResamplingStatus}
              />
            </div>
          </div>

          {/* 3. DSP & PLAYBACK */}
          <div className="relative pl-7 pb-4 border-l border-[var(--border-hairline)] ml-2">
            <span
              aria-hidden="true"
              className="absolute -left-[11px] top-0 w-[22px] h-[22px] rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-ink)] flex items-center justify-center"
            >
              <SlidersHorizontal className="w-3 h-3 kafal-accent-text" />
            </span>
            <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted mb-1">
              DSP &amp; Playback
            </h3>
            <div className="divide-y divide-[var(--border-hairline)]">
              <MetricRow
                label="Active Signal Path"
                value={
                  dspInfo.activeMode === 'dsp' && !dspInfo.corsFallbackActive
                    ? `Web Audio DSP · Deck ${dspInfo.activeDeck}`
                    : dspInfo.corsFallbackActive
                      ? 'Standard (CORS Bypass)'
                      : 'Standard HTML5 / Native'
                }
              />
              <MetricRow label="Gain / Trim" value={gainTrimLabel} mono />
              <MetricRow label="EQ Preset" value={dspInfo.eqPreset} />
              <MetricRow
                label="Buffer State"
                value={
                  bufferAheadSec !== null
                    ? `${bufferAheadSec.toFixed(1)}s ahead · ${engine.status}`
                    : `${engine.status} · Smart ${engine.smartBufferingEnabled ? 'ON' : 'OFF'}`
                }
                mono
              />
              <MetricRow
                label="Focus State"
                value={formatAudioFocusLabel(engine.focusState)}
              />
              <MetricRow
                label="Media Session"
                value={engine.mediaSessionSynced ? 'Synced' : 'Unavailable'}
              />
              <MetricRow
                label="Sleep Timer"
                value={formatSleepTimerLabel(engine.sleepTimer)}
                mono={typeof engine.sleepTimer.mode === 'number'}
              />
              <MetricRow
                label="Log Retries / Underruns"
                value={`${issueCounts.retries} retries · ${issueCounts.underruns} stalls · ${issueCounts.errors} errors`}
                mono
              />
            </div>
          </div>

          {/* 4. OUTPUT DEVICE */}
          <div className="relative pl-7 ml-2">
            <span
              aria-hidden="true"
              className="absolute -left-[11px] top-0 w-[22px] h-[22px] rounded-full bg-[var(--bg-surface-solid)] border border-[var(--border-ink)] flex items-center justify-center"
            >
              <RouteIcon className="w-3 h-3 kafal-accent-text" />
            </span>
            <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted mb-1">
              Output Device
            </h3>
            <div className="divide-y divide-[var(--border-hairline)]">
              <MetricRow
                label="Active Route"
                value={snapshot?.outputRoute ?? 'Checking...'}
                truncateValue
              />
              <MetricRow
                label="Device Name"
                value={snapshot?.deviceName ?? 'Checking...'}
                truncateValue
              />
              <MetricRow
                label="Native Mixer Rate"
                value={formatHz(snapshot?.sampleRate)}
                mono
              />
              <MetricRow
                label="Frames per Buffer"
                value={
                  snapshot?.framesPerBuffer !== null && snapshot?.framesPerBuffer !== undefined
                    ? `${snapshot.framesPerBuffer} frames`
                    : 'Not exposed'
                }
                mono
              />
              {snapshot?.supportedSampleRates && snapshot.supportedSampleRates.length > 0 && (
                <MetricRow
                  label="Supported Rates"
                  value={snapshot.supportedSampleRates
                    .map((r) => `${Math.round(r / 1000 * 10) / 10}k`)
                    .join(', ')}
                  mono
                />
              )}
              {snapshot?.baseLatency !== null && snapshot?.baseLatency !== undefined && (
                <MetricRow
                  label="Base Latency"
                  value={`${(snapshot.baseLatency * 1000).toFixed(1)} ms`}
                  mono
                />
              )}
            </div>

            {(snapshot?.isBluetooth || snapshot?.codecNote) && (
              <p className="mt-2 px-2.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] kafal-text-secondary leading-snug">
                Codec / A2DP Bitrate: {snapshot?.codecNote || 'System Managed (Not exposed by Android)'}
              </p>
            )}
          </div>

          {/* 5. PER-DEVICE AUDIO PROFILE */}
          <div className="mt-4 pt-3 border-t border-[var(--border-hairline)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                  Device Profile
                </h3>
                <p
                  title={engine.activeDeviceProfile.displayName}
                  className="text-xs font-bold kafal-text-primary truncate mt-0.5"
                >
                  {engine.activeDeviceProfile.displayName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  engine.resetActiveDeviceProfile();
                  showTransientToast('Device profile reset to defaults');
                }}
                className="min-h-[30px] px-2.5 rounded-lg border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[10.5px] font-semibold kafal-text-secondary hover:kafal-text-primary flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 space-y-3">
              {/* Loudness Normalization */}
              <button
                type="button"
                role="switch"
                aria-checked={engine.activeDeviceProfile.loudnessNormalization}
                onClick={() => {
                  engine.updateActiveDeviceProfile({
                    loudnessNormalization: !engine.activeDeviceProfile.loudnessNormalization,
                  });
                }}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold kafal-text-primary leading-snug">
                    Loudness Normalization
                  </p>
                  <p className="text-[10.5px] kafal-text-secondary leading-snug">
                    Smooth dynamics capped strictly at 0 dB ceiling.
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                    engine.activeDeviceProfile.loudnessNormalization
                      ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface-solid)] border-[var(--border-ink)]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
                      engine.activeDeviceProfile.loudnessNormalization
                        ? 'translate-x-[18px] bg-white dark:bg-[#0c161d]'
                        : 'translate-x-[2px] bg-[var(--text-secondary)]'
                    }`}
                  />
                </span>
              </button>

              {/* Headroom Trim Slider (-6 dB to 0 dB) */}
              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="kafal-device-headroom-trim"
                    className="text-xs font-semibold kafal-text-primary"
                  >
                    Headroom Trim
                  </label>
                  <span className="text-[11px] font-mono font-bold kafal-accent-text kafal-tabular">
                    {engine.activeDeviceProfile.headroomTrimDb.toFixed(1)} dB
                  </span>
                </div>
                <input
                  id="kafal-device-headroom-trim"
                  type="range"
                  min={-6}
                  max={0}
                  step={0.5}
                  value={engine.activeDeviceProfile.headroomTrimDb}
                  onChange={(e) => {
                    engine.updateActiveDeviceProfile({
                      headroomTrimDb: parseFloat(e.target.value),
                    });
                  }}
                  className="w-full h-1.5 accent-[var(--accent-primary)] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono kafal-text-muted">
                  <span>-6.0 dB</span>
                  <span>0.0 dB (Unity)</span>
                </div>
              </div>

              {/* Pause on Audio Output Disconnect */}
              <div className="pt-2 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={engine.pauseOnOutputDisconnect}
                  onClick={() => {
                    engine.setPauseOnOutputDisconnect(!engine.pauseOnOutputDisconnect);
                  }}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold kafal-text-primary leading-snug">
                      Pause on Audio Output Disconnect
                    </p>
                    <p className="text-[10.5px] kafal-text-secondary leading-snug">
                      Auto-pause if headphones drop to built-in speaker.
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                      engine.pauseOnOutputDisconnect
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-surface-solid)] border-[var(--border-ink)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
                        engine.pauseOnOutputDisconnect
                          ? 'translate-x-[18px] bg-white dark:bg-[#0c161d]'
                          : 'translate-x-[2px] bg-[var(--text-secondary)]'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* Auto-Resume on Quick Reconnect */}
              <div className="pt-2 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  role="switch"
                  aria-checked={engine.autoResumeOnReconnect}
                  onClick={() => {
                    engine.setAutoResumeOnReconnect(!engine.autoResumeOnReconnect);
                  }}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold kafal-text-primary leading-snug">
                      Auto-Resume on Quick Reconnect
                    </p>
                    <p className="text-[10.5px] kafal-text-secondary leading-snug">
                      Fade back in if the same device reconnects within 30s. Never overrides a manual pause.
                    </p>
                  </div>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-200 ${
                      engine.autoResumeOnReconnect
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-surface-solid)] border-[var(--border-ink)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 rounded-full shadow-sm transition-transform duration-200 ${
                        engine.autoResumeOnReconnect
                          ? 'translate-x-[18px] bg-white dark:bg-[#0c161d]'
                          : 'translate-x-[2px] bg-[var(--text-secondary)]'
                      }`}
                    />
                  </span>
                </button>
              </div>

              {/* Smooth Track Transition (Off / 1.5s / 3.0s) */}
              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold kafal-text-primary leading-snug">
                    Smooth Track Transition
                  </p>
                  <p className="text-[10.5px] kafal-text-secondary leading-snug">
                    Equal-power fade on switches. Skips during rapid skips or disconnects.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Smooth Track Transition duration">
                  {([0, 1.5, 3] as const).map((sec) => {
                    const active = engine.trackTransitionFadeSec === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={active}
                        onClick={() => engine.setTrackTransitionFadeSec(sec)}
                        className={`min-h-[30px] px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                            : 'bg-[var(--bg-surface-solid)] border-[var(--border-hairline)] kafal-text-secondary hover:border-[var(--accent-primary)] hover:kafal-text-primary'
                        }`}
                      >
                        {sec === 0 ? 'Off' : `${sec.toFixed(1)}s`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 5b. STORAGE & CACHE */}
          <div className="mt-3 pt-3 border-t border-[var(--border-hairline)]">
            <div className="rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                    Storage &amp; Cache
                  </h3>
                  {storageEstimate.isNearLimit && storageEstimate.percentUsed !== null && (
                    <span className="px-1.5 py-0.5 rounded-full border border-amber-600/45 bg-amber-500/15 text-[10px] font-bold text-amber-800 dark:text-amber-200 whitespace-nowrap shrink-0">
                      High usage · {storageEstimate.percentUsed}%
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold kafal-text-primary truncate">
                  {formatStorageEstimateLabel(storageEstimate)}
                </p>
                <p className="text-[10.5px] kafal-text-secondary truncate">
                  {audioCacheSummary.trackCount}{' '}
                  {audioCacheSummary.trackCount === 1 ? 'cached track' : 'cached tracks'} ·{' '}
                  {formatStorageBytes(audioCacheSummary.audioBytes)} audio cache
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (confirmClearCacheTimerRef.current !== null) {
                    window.clearTimeout(confirmClearCacheTimerRef.current);
                    confirmClearCacheTimerRef.current = null;
                  }
                  if (confirmClearCache) {
                    clearAllOfflineCache();
                    setConfirmClearCache(false);
                    showTransientToast('Audio cache cleared');
                    void refreshStorageTelemetry();
                  } else {
                    setConfirmClearCache(true);
                    confirmClearCacheTimerRef.current = window.setTimeout(() => {
                      setConfirmClearCache(false);
                      confirmClearCacheTimerRef.current = null;
                    }, 3500);
                  }
                }}
                className={`min-h-[30px] px-2.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  confirmClearCache
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] kafal-text-secondary hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-300'
                }`}
              >
                <Trash2 className="w-3 h-3 shrink-0" />
                <span>{confirmClearCache ? 'Tap again to clear' : 'Clear Audio Cache'}</span>
              </button>
            </div>
          </div>

          {/* 6. RECENT ROUTE EVENTS + SAFE CLEAR LOG */}
          <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                Recent Route Events
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (confirmClearTimerRef.current !== null) {
                    window.clearTimeout(confirmClearTimerRef.current);
                    confirmClearTimerRef.current = null;
                  }
                  if (confirmClearLog) {
                    engine.clearDiagnosticsLogOnly();
                    setConfirmClearLog(false);
                    showTransientToast('Diagnostics log cleared');
                  } else {
                    setConfirmClearLog(true);
                    confirmClearTimerRef.current = window.setTimeout(() => {
                      setConfirmClearLog(false);
                      confirmClearTimerRef.current = null;
                    }, 3500);
                  }
                }}
                className={`min-h-[26px] px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  confirmClearLog
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-[var(--border-hairline)] kafal-text-secondary hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-300'
                }`}
              >
                <Trash2 className="w-2.5 h-2.5 shrink-0" />
                <span>{confirmClearLog ? 'Tap again to clear' : 'Clear Diagnostics Log'}</span>
              </button>
            </div>
            {recentRouteEvents.length === 0 ? (
              <p className="text-[11px] kafal-text-muted">
                No route changes or stalls logged yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {recentRouteEvents.map((entry, idx) => (
                  <div
                    key={`${entry.timestamp}-${entry.stage}-${idx}`}
                    className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-mono font-bold kafal-text-primary truncate">
                        {entry.stage}
                      </p>
                      <p className="text-[10.5px] kafal-text-secondary break-words leading-snug">
                        {entry.detail}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono kafal-text-muted whitespace-nowrap shrink-0 mt-0.5">
                      {formatRelativeTime(entry.timestamp, nowMs)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <p className="pt-1 text-[10.5px] font-mono kafal-text-muted truncate">
              Last OS Action:{' '}
              {engine.lastOsAction
                ? `${engine.lastOsAction.action} · ${engine.lastOsAction.outputRoute} · ${formatRelativeTime(engine.lastOsAction.timestamp, nowMs)}`
                : 'None yet'}
            </p>
          </div>

          {/* 7. QA SIMULATION TOOLS (Collapsed by Default) */}
          <div className="mt-3 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              aria-expanded={isQaOpen}
              onClick={() => setIsQaOpen((prev) => !prev)}
              className="w-full py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider kafal-text-muted">
                <FlaskConical className="w-3 h-3" />
                <span>QA Simulation Tools</span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 kafal-text-muted transition-transform duration-200 ${
                  isQaOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isQaOpen && (
              <div className="mt-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] p-3 space-y-2">
                <p className="text-[10.5px] kafal-text-secondary leading-snug">
                  Synthetic triggers tagged <span className="font-mono font-semibold">[SIM]</span>. Real device profiles in storage are never overwritten.
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      engine.simulateBluetoothDisconnect();
                      showTransientToast('[SIM] Fired Bluetooth A2DP disconnect');
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[11px] font-semibold kafal-text-primary text-left cursor-pointer kafal-press"
                  >
                    Simulate Bluetooth Disconnect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      engine.simulateBufferStall(1200);
                      showTransientToast('[SIM] Logged 1.2s buffer_stall');
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[11px] font-semibold kafal-text-primary text-left cursor-pointer kafal-press"
                  >
                    Simulate Buffer Stall (1.2s)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimRateOverride({
                        trackSampleRate: 44100,
                        mixerSampleRate: 48000,
                      });
                      showTransientToast('[SIM] 44.1 kHz → 48 kHz mismatch active');
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] hover:border-amber-500/60 text-[11px] font-semibold kafal-text-primary text-left cursor-pointer kafal-press"
                  >
                    Simulate Sample-Rate Mismatch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimRateOverride(null);
                      void engine.resetSimulationState().then(() => loadSnapshot());
                      showTransientToast('Restored live device telemetry');
                    }}
                    className="min-h-[32px] px-3 rounded-xl border border-[var(--border-ink)] text-[11px] font-semibold kafal-text-secondary hover:kafal-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset Live State</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Transient Confirmation Toast inside sheet */}
        {toastText && (
          <div
            role="status"
            aria-live="polite"
            className="mx-4 sm:mx-5 mb-2 px-3 py-1.5 rounded-xl bg-emerald-600/15 border border-emerald-600/35 text-[11.5px] font-semibold text-emerald-800 dark:text-emerald-200 text-center"
          >
            {toastText}
          </div>
        )}

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-[var(--border-hairline)] space-y-2 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void loadSnapshot();
              }}
              disabled={isRefreshing}
              className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-xs font-semibold kafal-text-primary flex items-center justify-center gap-1.5 cursor-pointer kafal-press disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void handleCopyDebugSnapshot();
              }}
              className={`min-h-[40px] flex-1 min-w-0 px-3 sm:px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer kafal-press transition-colors ${
                copyState === 'copied'
                  ? 'bg-emerald-600 text-white'
                  : copyState === 'error'
                    ? 'bg-red-600 text-white'
                    : 'bg-[var(--accent-primary)] text-white hover:brightness-110'
              }`}
            >
              {copyState === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Copied Debug Snapshot</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Copy Debug Snapshot</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleExportDiagnosticsJson();
            }}
            className="w-full min-h-[34px] px-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[11px] font-semibold kafal-text-secondary hover:kafal-text-primary flex items-center justify-center gap-1.5 cursor-pointer kafal-press"
          >
            <Download className="w-3.5 h-3.5 kafal-accent-text" />
            <span>Export Diagnostics (.json)</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
