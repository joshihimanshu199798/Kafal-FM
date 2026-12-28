import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  HardDrive,
  Pause,
  Play,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { MovieDownloadTask } from '../../../types/movie';
import {
  formatBytes,
  getLicenseShortLabel,
  getLicenseToneClass,
} from '../../../utils/movieCatalogService';
import {
  cancelDownload,
  deleteDownload,
  estimateStorageUsage,
  MovieStorageStats,
  pauseDownload,
  resumeDownload,
  retryDownload,
  saveDownloadToDevice,
  useMovieDownloads,
} from '../../../utils/movieDownloadManager';

interface MovieDownloadsPanelProps {
  onPlayOffline: (task: MovieDownloadTask) => void;
  onBrowseMovies: () => void;
}

type DownloadFilter = 'active' | 'completed' | 'failed';

export const MovieDownloadsPanel: React.FC<MovieDownloadsPanelProps> = ({
  onPlayOffline,
  onBrowseMovies,
}) => {
  const tasks = useMovieDownloads();
  const [filter, setFilter] = useState<DownloadFilter>('active');
  const [storage, setStorage] = useState<MovieStorageStats | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void estimateStorageUsage().then((stats) => {
      if (active) setStorage(stats);
    });
    return () => {
      active = false;
    };
  }, [tasks.length, tasks.filter((t) => t.status === 'completed').length]);

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let failed = 0;
    for (const t of tasks) {
      if (t.status === 'downloading' || t.status === 'queued' || t.status === 'paused') {
        active += 1;
      } else if (t.status === 'completed') {
        completed += 1;
      } else if (t.status === 'failed' || t.status === 'canceled') {
        failed += 1;
      }
    }
    return { active, completed, failed };
  }, [tasks]);

  // Auto-switch to completed if nothing is active
  useEffect(() => {
    if (filter === 'active' && counts.active === 0 && counts.completed > 0) {
      setFilter('completed');
    }
  }, [counts.active, counts.completed, filter]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (filter === 'active') {
        return t.status === 'downloading' || t.status === 'queued' || t.status === 'paused';
      }
      if (filter === 'completed') return t.status === 'completed';
      return t.status === 'failed' || t.status === 'canceled';
    });
  }, [tasks, filter]);

  const usedPct =
    storage && storage.quotaBytes > 0
      ? Math.min(100, Math.round((storage.browserUsageBytes / storage.quotaBytes) * 100))
      : 0;

  const handleSaveToDevice = async (taskId: string) => {
    const ok = await saveDownloadToDevice(taskId);
    setNotice(
      ok
        ? 'Saved video file to your browser downloads.'
        : 'Could not export this file from offline storage.'
    );
    window.setTimeout(() => setNotice(null), 3500);
  };

  return (
    <div className="space-y-4">
      {/* Storage Meter */}
      <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
            <HardDrive className="w-4 h-4 text-purple-400" />
            <span>Offline Movie Storage</span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
            {storage ? formatBytes(storage.downloadedBytes) : '—'} saved
            {storage && storage.quotaBytes > 0
              ? ` · ${formatBytes(storage.quotaBytes)} browser quota`
              : ''}
          </span>
        </div>
        {storage && storage.quotaBytes > 0 && (
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-600 to-pink-500 transition-all"
              style={{ width: `${Math.max(usedPct, storage.downloadedBytes > 0 ? 2 : 0)}%` }}
            />
          </div>
        )}
        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          Only verified, non-DRM authorized streams with explicit offline download rights can be saved here. Subscription and rental provider downloads remain inside their official apps.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'active', label: `Active (${counts.active})` },
            { id: 'completed', label: `Completed (${counts.completed})` },
            { id: 'failed', label: `Failed (${counts.failed})` },
          ] as Array<{ id: DownloadFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition ${
              filter === tab.id
                ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white border-transparent'
                : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Empty State */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-purple-500/15 text-purple-300 mx-auto flex items-center justify-center">
            <Download className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              {filter === 'completed'
                ? 'No offline movies saved yet'
                : filter === 'failed'
                  ? 'No failed downloads'
                  : 'No active downloads'}
            </h3>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
              Authorized downloadable streams appear here with pause, resume, and offline playback controls.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseMovies}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold cursor-pointer"
          >
            Browse Movies
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const pct = Math.min(100, Math.max(0, task.progressPercent || 0));
            return (
              <div
                key={task.id}
                className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h4 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {task.title}
                    </h4>
                    <p className="text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                      {task.providerName} · {task.quality} {task.format} ·{' '}
                      <span className={getLicenseToneClass(task.license)}>
                        {getLicenseShortLabel(task.license)}
                      </span>
                    </p>
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                    {task.status}
                  </span>
                </div>

                {/* Progress bar */}
                {task.status !== 'completed' && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          task.status === 'failed'
                            ? 'bg-pink-500'
                            : 'bg-gradient-to-r from-purple-500 to-pink-400'
                        }`}
                        style={{ width: `${Math.max(pct, task.downloadedBytes > 0 ? 2 : 0)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>
                        {formatBytes(task.downloadedBytes)}
                        {task.totalBytes > 0 ? ` / ${formatBytes(task.totalBytes)}` : ''}
                        {task.totalBytes > 0 ? ` (${pct.toFixed(0)}%)` : ''}
                      </span>
                      {task.status === 'downloading' && task.speedBytesPerSec > 0 && (
                        <span>{formatBytes(task.speedBytesPerSec)}/s</span>
                      )}
                    </div>
                  </div>
                )}

                {task.errorMessage && (
                  <p className="text-[11px] text-pink-300 flex items-start gap-1.5 leading-snug">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{task.errorMessage}</span>
                  </p>
                )}

                {/* Controls */}
                <div className="flex items-center flex-wrap gap-2 pt-0.5">
                  {task.status === 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPlayOffline(task)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Play Offline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveToDevice(task.id)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Save File</span>
                      </button>
                      <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatBytes(task.totalBytes || task.downloadedBytes)}
                      </span>
                    </>
                  )}

                  {task.status === 'downloading' && (
                    <button
                      type="button"
                      onClick={() => void pauseDownload(task.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}

                  {(task.status === 'paused' || task.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => void resumeDownload(task.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Resume</span>
                    </button>
                  )}

                  {(task.status === 'failed' || task.status === 'canceled') && (
                    <button
                      type="button"
                      onClick={() => void retryDownload(task.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  )}

                  {(task.status === 'downloading' ||
                    task.status === 'paused' ||
                    task.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => void cancelDownload(task.id)}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-white/5 hover:bg-pink-500/15 text-xs font-semibold text-white/75 hover:text-pink-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void deleteDownload(task.id)}
                    aria-label={`Delete ${task.title}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white/5 hover:bg-pink-500/15 text-xs font-semibold text-white/70 hover:text-pink-200 flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>

                  <a
                    href={task.originalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-purple-300 hover:text-pink-300 inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Source</span>
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
