import React from 'react';
import { ArrowUpDown, LayoutGrid, List, Search, X } from 'lucide-react';
import { VideoMetadataFilter, VideoSortOption } from '../../utils/localMediaLibrary';

export type VideoSection =
  | 'all'
  | 'recent'
  | 'continue'
  | 'folders'
  | 'favorites'
  | 'downloads'
  | 'large'
  | 'new';

export type VideoViewMode = 'grid' | 'list';

interface VideoFiltersBarProps {
  searchQuery: string;
  onChangeSearchQuery: (value: string) => void;
  videoSection: VideoSection;
  onSelectVideoSection: (section: VideoSection) => void;
  showMetaFilters: boolean;
  videoMetaFilter: VideoMetadataFilter;
  onChangeVideoMetaFilter: (filter: VideoMetadataFilter) => void;
  videoSort: VideoSortOption;
  onChangeVideoSort: (sort: VideoSortOption) => void;
  videoViewMode: VideoViewMode;
  onChangeVideoViewMode: (mode: VideoViewMode) => void;
  hideSectionsAndControls?: boolean;
}

const VIDEO_SECTION_TABS: ReadonlyArray<{ id: VideoSection; label: string }> = [
  { id: 'all', label: 'All Videos' },
  { id: 'recent', label: 'Recently Played' },
  { id: 'continue', label: 'Continue Watching' },
  { id: 'folders', label: 'Folders' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'large', label: 'Large Videos' },
  { id: 'new', label: 'New Videos' },
];

const VIDEO_META_FILTERS: ReadonlyArray<{ id: VideoMetadataFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'short', label: 'Short (<2m)' },
  { id: 'large', label: 'Large (100MB+)' },
  { id: 'recent', label: 'Added 7d' },
];

export const VideoFiltersBar: React.FC<VideoFiltersBarProps> = ({
  searchQuery,
  onChangeSearchQuery,
  videoSection,
  onSelectVideoSection,
  showMetaFilters,
  videoMetaFilter,
  onChangeVideoMetaFilter,
  videoSort,
  onChangeVideoSort,
  videoViewMode,
  onChangeVideoViewMode,
  hideSectionsAndControls = false,
}) => {
  return (
    <div className="space-y-3">
      {/* Search Bar (200ms debounced downstream) */}
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onChangeSearchQuery(e.target.value)}
          placeholder="Search local videos or folders..."
          aria-label="Search local videos or folders"
          className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-purple-400/60"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onChangeSearchQuery('')}
            className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Clear video search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {!hideSectionsAndControls && (
        <>
          {/* Section Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {VIDEO_SECTION_TABS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSelectVideoSection(sec.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold shrink-0 border transition cursor-pointer ${
                  videoSection === sec.id
                    ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-purple-400/50 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {/* Sort + Metadata Filters + View Toggle */}
          {showMetaFilters && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {VIDEO_META_FILTERS.map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => onChangeVideoMetaFilter(flt.id)}
                    className={`min-h-[44px] px-3 py-1.5 rounded-xl text-[11px] font-semibold shrink-0 border cursor-pointer transition ${
                      videoMetaFilter === flt.id
                        ? 'bg-purple-500/20 border-purple-400/55 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label className="relative inline-flex items-center">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 pointer-events-none" />
                  <select
                    value={videoSort}
                    onChange={(e) => onChangeVideoSort(e.target.value as VideoSortOption)}
                    aria-label="Sort videos"
                    className="min-h-[44px] pl-8 pr-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
                  >
                    <option value="recently-added">Recently Added</option>
                    <option value="name-asc">Name A–Z</option>
                    <option value="name-desc">Name Z–A</option>
                    <option value="largest">Largest First</option>
                    <option value="smallest">Smallest First</option>
                    <option value="longest">Longest First</option>
                    <option value="shortest">Shortest First</option>
                  </select>
                </label>

                <div className="inline-flex rounded-xl p-0.5 bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                  <button
                    type="button"
                    onClick={() => onChangeVideoViewMode('grid')}
                    aria-label="Grid view"
                    aria-pressed={videoViewMode === 'grid'}
                    className={`min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center cursor-pointer ${
                      videoViewMode === 'grid'
                        ? 'bg-purple-500/25 text-purple-300'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeVideoViewMode('list')}
                    aria-label="List view"
                    aria-pressed={videoViewMode === 'list'}
                    className={`min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center cursor-pointer ${
                      videoViewMode === 'list'
                        ? 'bg-purple-500/25 text-purple-300'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
