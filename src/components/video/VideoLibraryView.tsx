import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Film, Info, Plus, RefreshCw } from 'lucide-react';
import {
  ImportProgress,
  LocalMediaItem,
  VideoMetadataFilter,
  VideoSortOption,
} from '../../utils/localMediaLibrary';
import { FolderBreadcrumbBar, FolderGridView, VideoFolderSummary } from './FolderBrowser';
import { VideoCard } from './VideoCard';
import { VideoFiltersBar, VideoSection, VideoViewMode } from './VideoFiltersBar';

export interface VirtualWindowSlice {
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
}

/**
 * Computes the visible row slice + top/bottom spacers when virtualizing > 100 videos.
 */
export function computeVirtualRowWindow(params: {
  totalItems: number;
  columns: number;
  rowHeightPx: number;
  scrollY: number;
  containerTopDoc: number;
  viewportHeight: number;
  overscanRows?: number;
}): VirtualWindowSlice {
  const {
    totalItems,
    columns,
    rowHeightPx,
    scrollY,
    containerTopDoc,
    viewportHeight,
    overscanRows = 3,
  } = params;
  const safeCols = Math.max(1, columns);
  const totalRows = Math.ceil(totalItems / safeCols);
  if (totalRows === 0 || rowHeightPx <= 0) {
    return { startIndex: 0, endIndex: 0, topSpacerPx: 0, bottomSpacerPx: 0 };
  }

  const relScrollTop = Math.max(0, scrollY - containerTopDoc);
  const startRow = Math.max(0, Math.floor(relScrollTop / rowHeightPx) - overscanRows);
  const endRow = Math.min(
    totalRows,
    Math.ceil((relScrollTop + Math.max(320, viewportHeight)) / rowHeightPx) + overscanRows
  );

  return {
    startIndex: startRow * safeCols,
    endIndex: Math.min(totalItems, endRow * safeCols),
    topSpacerPx: startRow * rowHeightPx,
    bottomSpacerPx: Math.max(0, (totalRows - endRow) * rowHeightPx),
  };
}

interface VideoLibraryViewProps {
  loading: boolean;
  isNativeAndroid: boolean;
  videoItems: LocalMediaItem[];
  filteredVideos: LocalMediaItem[];
  continueWatching: LocalMediaItem[];
  thumbnails: Record<string, string>;
  videoFolders: VideoFolderSummary[];
  pinnedFolders: string[];
  videoSection: VideoSection;
  onSelectVideoSection: (section: VideoSection) => void;
  selectedFolder: string | null;
  onSelectFolder: (folder: string | null) => void;
  onTogglePinFolder: (folder: string) => void;
  searchQuery: string;
  debouncedQuery: string;
  onChangeSearchQuery: (q: string) => void;
  videoMetaFilter: VideoMetadataFilter;
  onChangeVideoMetaFilter: (f: VideoMetadataFilter) => void;
  videoSort: VideoSortOption;
  onChangeVideoSort: (s: VideoSortOption) => void;
  videoViewMode: VideoViewMode;
  onChangeVideoViewMode: (m: VideoViewMode) => void;
  importProgress: ImportProgress | null;
  onCancelScan: () => void;
  onScanLibrary: () => void;
  onAddVideos: () => void;
  onPlayVideo: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onRequestThumbnail: (video: LocalMediaItem) => void;
  onResetFilters: () => void;
  activeVideoId: string | null;
}

const VIRTUALIZATION_THRESHOLD = 100;

export const VideoLibraryView: React.FC<VideoLibraryViewProps> = ({
  loading,
  isNativeAndroid,
  videoItems,
  filteredVideos,
  continueWatching,
  thumbnails,
  videoFolders,
  pinnedFolders,
  videoSection,
  onSelectVideoSection,
  selectedFolder,
  onSelectFolder,
  onTogglePinFolder,
  searchQuery,
  debouncedQuery,
  onChangeSearchQuery,
  videoMetaFilter,
  onChangeVideoMetaFilter,
  videoSort,
  onChangeVideoSort,
  videoViewMode,
  onChangeVideoViewMode,
  importProgress,
  onCancelScan,
  onScanLibrary,
  onAddVideos,
  onPlayVideo,
  onToggleFavorite,
  onDeleteItem,
  onRequestThumbnail,
  onResetFilters,
  activeVideoId,
}) => {
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTick, setScrollTick] = useState(0);
  const [containerWidth, setContainerWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 390
  );

  const shouldVirtualize = filteredVideos.length > VIRTUALIZATION_THRESHOLD;

  // Track width & scroll position only when library exceeds 100 items
  useEffect(() => {
    if (!shouldVirtualize) return;
    const node = listContainerRef.current;
    const updateWidth = () => {
      if (node) {
        const w = node.clientWidth;
        if (w > 0) setContainerWidth(w);
      }
    };
    updateWidth();

    let ro: ResizeObserver | null = null;
    if (node && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        updateWidth();
        setScrollTick((t) => t + 1);
      });
      ro.observe(node);
    }

    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        setScrollTick((t) => t + 1);
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (ro) ro.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [shouldVirtualize, videoViewMode, filteredVideos.length]);

  const virtualWindow = useMemo<VirtualWindowSlice | null>(() => {
    if (!shouldVirtualize) return null;
    void scrollTick;

    // Match Tailwind `grid-cols-2 sm:grid-cols-3 lg:grid-cols-4` breakpoints
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : containerWidth;
    const cols =
      videoViewMode === 'list'
        ? 1
        : viewportW >= 1024
          ? 4
          : viewportW >= 640
            ? 3
            : 2;

    const gap = 12;
    const cardW = Math.max(120, (containerWidth - gap * (cols - 1)) / cols);
    const rowHeightPx =
      videoViewMode === 'list'
        ? 92
        : Math.round((cardW * 9) / 16 + 76);

    const rectTop = listContainerRef.current
      ? listContainerRef.current.getBoundingClientRect().top + window.scrollY
      : 0;

    return computeVirtualRowWindow({
      totalItems: filteredVideos.length,
      columns: cols,
      rowHeightPx,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
      containerTopDoc: rectTop,
      viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 800,
      overscanRows: 3,
    });
  }, [shouldVirtualize, scrollTick, containerWidth, videoViewMode, filteredVideos.length]);

  const renderedVideos = useMemo(() => {
    if (!shouldVirtualize || !virtualWindow) return filteredVideos;
    return filteredVideos.slice(virtualWindow.startIndex, virtualWindow.endIndex);
  }, [shouldVirtualize, virtualWindow, filteredVideos]);

  return (
    <div className="space-y-4">
      {/* Primary Action Strip: Native Scan Library (Android) + Add Videos + Honest Browser Note */}
      <div className="space-y-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          {isNativeAndroid && (
            <button
              type="button"
              disabled={Boolean(importProgress)}
              onClick={onScanLibrary}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${importProgress ? 'animate-spin' : ''}`} />
              <span>Scan Library</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddVideos}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              isNativeAndroid
                ? 'bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-[var(--text-primary)]'
                : 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Add videos</span>
          </button>
        </div>

        {!isNativeAndroid && (
          <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span>
              Browser security prevents automatic device scanning — tap Add videos to select files directly.
            </span>
          </p>
        )}
      </div>

      {/* Non-blocking Live Scan Progress Banner (user can keep browsing below while scanning runs) */}
      {importProgress && (
        <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="truncate">
              Scanning {importProgress.total} {importProgress.total === 1 ? 'video' : 'videos'}... (
              {importProgress.done}/{importProgress.total})
            </span>
            <button
              type="button"
              onClick={onCancelScan}
              className="min-h-[44px] px-2.5 text-xs font-bold text-pink-400 hover:underline shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all"
              style={{
                width: `${(importProgress.done / Math.max(1, importProgress.total)) * 100}%`,
              }}
            />
          </div>
          {importProgress.currentName && (
            <p className="text-[10.5px] text-[var(--text-muted)] truncate">
              {importProgress.currentName}
            </p>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs text-[var(--text-muted)]">
          Discovering your videos...
        </div>
      ) : videoItems.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-7 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-600/20 to-pink-500/20 border border-pink-400/30 flex items-center justify-center">
            <Film className="w-7 h-7 text-pink-300" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold">No local videos yet</h3>
            <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
              {isNativeAndroid
                ? 'Scan your device library or add video files for instant thumbnails and resume playback.'
                : 'Select video files from your device to index them with instant thumbnails and resume playback.'}
            </p>
          </div>
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onAddVideos}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add videos</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          <VideoFiltersBar
            searchQuery={searchQuery}
            onChangeSearchQuery={onChangeSearchQuery}
            videoSection={videoSection}
            onSelectVideoSection={(sec) => {
              onSelectVideoSection(sec);
              onSelectFolder(null);
            }}
            showMetaFilters={!(videoSection === 'folders' && !selectedFolder)}
            videoMetaFilter={videoMetaFilter}
            onChangeVideoMetaFilter={onChangeVideoMetaFilter}
            videoSort={videoSort}
            onChangeVideoSort={onChangeVideoSort}
            videoViewMode={videoViewMode}
            onChangeVideoViewMode={onChangeVideoViewMode}
          />

          {/* Continue Watching Strip */}
          {continueWatching.length > 0 &&
            videoSection === 'all' &&
            !debouncedQuery &&
            videoMetaFilter === 'all' && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-pink-400" /> Continue Watching
                </h2>
                <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 no-scrollbar pb-1.5">
                  {continueWatching.map((vid) => (
                    <VideoCard
                      key={vid.id}
                      video={vid}
                      thumbnailUrl={thumbnails[vid.id]}
                      variant="continue"
                      isActivePlaying={activeVideoId === vid.id}
                      onPlay={onPlayVideo}
                      onRequestThumbnail={onRequestThumbnail}
                    />
                  ))}
                  <div className="w-2 shrink-0" aria-hidden="true" />
                </div>
              </section>
            )}

          {videoSection === 'folders' && !selectedFolder ? (
            <FolderGridView
              folders={videoFolders}
              pinnedFolders={pinnedFolders}
              onSelectFolder={(folder) => onSelectFolder(folder)}
              onTogglePinFolder={onTogglePinFolder}
            />
          ) : (
            <div className="space-y-3">
              <FolderBreadcrumbBar
                selectedFolder={selectedFolder}
                pinnedFolders={pinnedFolders}
                onSelectFolder={onSelectFolder}
                onTogglePinFolder={onTogglePinFolder}
              />

              {filteredVideos.length === 0 ? (
                <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] py-10 px-4 text-center space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    No videos match this filter.
                  </p>
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="min-h-[44px] px-4 rounded-full bg-purple-500/20 text-purple-300 text-xs font-bold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div ref={listContainerRef}>
                  {shouldVirtualize && virtualWindow && virtualWindow.topSpacerPx > 0 && (
                    <div
                      aria-hidden="true"
                      style={{ height: `${virtualWindow.topSpacerPx}px` }}
                    />
                  )}

                  {videoViewMode === 'grid' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                      {renderedVideos.map((vid) => (
                        <VideoCard
                          key={vid.id}
                          video={vid}
                          thumbnailUrl={thumbnails[vid.id]}
                          variant="grid"
                          isActivePlaying={activeVideoId === vid.id}
                          onPlay={onPlayVideo}
                          onToggleFavorite={onToggleFavorite}
                          onDelete={onDeleteItem}
                          onRequestThumbnail={onRequestThumbnail}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {renderedVideos.map((vid) => (
                        <VideoCard
                          key={vid.id}
                          video={vid}
                          thumbnailUrl={thumbnails[vid.id]}
                          variant="list"
                          isActivePlaying={activeVideoId === vid.id}
                          onPlay={onPlayVideo}
                          onToggleFavorite={onToggleFavorite}
                          onDelete={onDeleteItem}
                          onRequestThumbnail={onRequestThumbnail}
                        />
                      ))}
                    </div>
                  )}

                  {shouldVirtualize && virtualWindow && virtualWindow.bottomSpacerPx > 0 && (
                    <div
                      aria-hidden="true"
                      style={{ height: `${virtualWindow.bottomSpacerPx}px` }}
                    />
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
