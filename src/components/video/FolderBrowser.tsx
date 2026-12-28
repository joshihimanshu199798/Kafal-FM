import React from 'react';
import { ArrowLeft, ChevronRight, Folder, Pin } from 'lucide-react';
import { formatFileSize } from '../../utils/localMediaLibrary';

export interface VideoFolderSummary {
  folder: string;
  count: number;
  totalBytes: number;
}

interface FolderBrowserProps {
  folders: VideoFolderSummary[];
  pinnedFolders: string[];
  selectedFolder: string | null;
  onSelectFolder: (folder: string | null) => void;
  onTogglePinFolder: (folder: string) => void;
}

export const FolderGridView: React.FC<{
  folders: VideoFolderSummary[];
  pinnedFolders: string[];
  onSelectFolder: (folder: string) => void;
  onTogglePinFolder: (folder: string) => void;
}> = ({ folders, pinnedFolders, onSelectFolder, onTogglePinFolder }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {folders.map(({ folder, count, totalBytes }) => {
        const isPinned = pinnedFolders.includes(folder);
        return (
          <div
            key={folder}
            className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3 flex items-center justify-between gap-2 transition"
          >
            <button
              type="button"
              onClick={() => onSelectFolder(folder)}
              className="flex items-center gap-3 min-w-0 min-h-[44px] flex-1 text-left cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-500/20 flex items-center justify-center shrink-0">
                <Folder className="w-5 h-5 text-pink-300" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate flex items-center gap-1.5">
                  <span className="truncate">{folder}</span>
                  {isPinned && (
                    <Pin className="w-3 h-3 text-purple-400 shrink-0 fill-purple-400" />
                  )}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {count} {count === 1 ? 'video' : 'videos'} · {formatFileSize(totalBytes)}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onTogglePinFolder(folder)}
              aria-label={isPinned ? `Unpin ${folder}` : `Pin ${folder}`}
              className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
                isPinned
                  ? 'text-purple-400 bg-purple-500/15'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Pin className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export const FolderBreadcrumbBar: React.FC<
  Pick<FolderBrowserProps, 'selectedFolder' | 'pinnedFolders' | 'onSelectFolder' | 'onTogglePinFolder'>
> = ({ selectedFolder, pinnedFolders, onSelectFolder, onTogglePinFolder }) => {
  if (!selectedFolder) return null;
  const isPinned = pinnedFolders.includes(selectedFolder);

  return (
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <nav aria-label="Folder breadcrumb" className="flex items-center gap-1 text-xs min-w-0">
        <button
          type="button"
          onClick={() => onSelectFolder(null)}
          className="min-h-[44px] px-2 inline-flex items-center gap-1 font-bold text-purple-400 hover:underline cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Internal Storage</span>
        </button>
        <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
        <span className="font-bold text-[var(--text-primary)] truncate">
          {selectedFolder}
        </span>
      </nav>
      <button
        type="button"
        onClick={() => onTogglePinFolder(selectedFolder)}
        className={`min-h-[44px] px-3.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
          isPinned
            ? 'bg-purple-500/20 text-purple-300'
            : 'bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-muted)]'
        }`}
      >
        <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : ''}`} />
        <span>{isPinned ? 'Pinned' : 'Pin Folder'}</span>
      </button>
    </div>
  );
};
