import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Disc3,
  Download,
  Edit3,
  FileAudio,
  FileJson,
  Heart,
  History,
  ImageDown,
  ListMusic,
  ListPlus,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Album, ArtistProfile, LanguageId, Track } from '../data/tracks';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import {
  getArtistLanguageLabel,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import {
  CatalogAlbum,
  formatAlbumDuration,
} from '../utils/albumGroupingEngine';
import { TasteDnaProfile } from '../utils/playlistTasteAnalyzer';
import {
  buildCustomPlaylistExportPayload,
  exportCustomPlaylistToJson,
} from '../utils/playlistTransfer';
import { precachePlaylistArtworkWithProgress } from '../utils/squareArtworkResolver';
import { TrackArtwork } from './TrackArtwork';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { CuratedPlaylistsList } from './CuratedPlaylistsList';
import { AlbumView } from './AlbumView';
import { SafeCoverImage } from './SafeCoverImage';
import { SmartRecommendationsPanel } from './SmartRecommendationsPanel';
import { SpotifySyncPanel } from './SpotifySyncPanel';
import { ImportedPlaylistRecord } from '../services/spotifyImport';

export type VaultSubTab =
  | 'liked'
  | 'albums'
  | 'playlists'
  | 'artists'
  | 'history';

export interface SavedCustomPlaylist {
  id: string;
  name: string;
  description: string;
  curatorNote?: string;
  moodTags?: string[];
  trackIds: string[];
  createdAt: number;
}

export interface OfflineVaultEntry {
  track: Track;
}

interface VaultScreenProps {
  activeSubTab: VaultSubTab;
  onChangeSubTab: (tab: VaultSubTab) => void;
  allTracks: Track[];
  likedTracks: Track[];
  recentlyPlayedTracks: Track[];
  customPlaylists: SavedCustomPlaylist[];
  curatedPlaylists: Array<CuratedPlaylist & { languageLabel?: string }>;
  allAlbums: Album[];
  followedArtists: ArtistProfile[];
  customSongNames: Record<string, string>;
  favorites: string[];
  playCounts?: Record<string, number>;
  cachedTrackIds: Set<string>;
  offlineEntries: OfflineVaultEntry[];
  offlineSyncProgress: {
    active: boolean;
    completed: number;
    total: number;
    currentTitle?: string;
  };
  totalEligibleOfflineCount: number;
  syncedLicensedCount: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  playbackRate: number;
  selectedCuratedPlaylist: CuratedPlaylist | null;
  activeCuratedPlaylistId: string | null;
  selectedAlbumId: string | null;
  onSelectCuratedPlaylist: (pl: CuratedPlaylist | null) => void;
  onSelectAlbumId: (id: string | null) => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onPlayPause: () => void;
  onShuffleTracks: (tracks: Track[]) => void;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track, e?: React.MouseEvent) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onToggleCacheTrack: (track: Track, e?: React.MouseEvent) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onCreateCustomPlaylist: (
    name: string,
    description?: string,
    initialTrackId?: string
  ) => void;
  onRenameCustomPlaylist: (playlistId: string, newName: string) => void;
  onDeleteCustomPlaylist: (playlistId: string) => void;
  onRenameSong: (trackId: string, customTitle: string | null) => void;
  onRemoveFromHistory: (trackId: string) => void;
  onClearHistory: () => void;
  onToggleFollowArtist: (artistId: string, e?: React.MouseEvent) => void;
  onOpenArtist: (artist: ArtistProfile) => void;
  onPlayCuratedPlaylist: (pl: CuratedPlaylist, tracks: Track[]) => void;
  onShuffleCuratedPlaylist: (pl: CuratedPlaylist, tracks: Track[]) => void;
  onSyncOfflineStash: () => void;
  onGoToExplore: () => void;
  onGoToArtists: () => void;
  savedAlbums?: CatalogAlbum[];
  allScopedAlbums?: CatalogAlbum[];
  savedAlbumIds?: string[];
  onOpenCatalogAlbum?: (album: CatalogAlbum) => void;
  onPlayCatalogAlbum?: (album: CatalogAlbum) => void;
  onToggleSaveAlbum?: (album: CatalogAlbum) => void;
  onOpenCreateAlbum?: () => void;
  selectedLanguages?: LanguageId[];
  scopedDiscoveryTracks?: Track[];
  tasteDna?: TasteDnaProfile;
  localAudioTracks?: Track[];
  onImportLocalAudioFiles?: (files: FileList) => void;
  onRemoveLocalAudioTrack?: (trackId: string) => void;
  onOpenImportPlaylist?: () => void;
  onExportPlaylistFeedback?: (message: string) => void;
  highlightedPlaylistId?: string | null;
  importedPlaylists?: ImportedPlaylistRecord[];
  refreshingImportedPlaylistId?: string | null;
  onOpenImportedPlaylist?: (playlist: ImportedPlaylistRecord) => void;
  onPlayImportedPlaylist?: (playlist: ImportedPlaylistRecord) => void;
  onRefreshImportedPlaylist?: (playlist: ImportedPlaylistRecord) => Promise<void> | void;
  onDeleteImportedPlaylist?: (playlist: ImportedPlaylistRecord) => void;
  spotifySyncProps?: Omit<
    React.ComponentProps<typeof SpotifySyncPanel>,
    'compact' | 'onOpenOtherImportModal'
  >;
}

interface VaultTrackRowProps {
  track: Track;
  customSongName?: string;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  removeLabel: string;
  onPlay: () => void;
  onPlayNext: () => void;
  onOpenAddToPlaylist: () => void;
  onOpenRenameSong: () => void;
  onRemove: () => void;
  onToggleFavorite?: (e: React.MouseEvent) => void;
  bulkSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  onSwipeQueue?: () => void;
}

const VaultTrackRow: React.FC<VaultTrackRowProps> = ({
  track,
  customSongName,
  isCurrent,
  isPlaying,
  isFavorite,
  removeLabel,
  onPlay,
  onPlayNext,
  onOpenAddToPlaylist,
  onOpenRenameSong,
  onRemove,
  onToggleFavorite,
  bulkSelectMode = false,
  isSelected = false,
  onToggleSelect,
  onSwipeQueue,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; locked: 'h' | 'v' | null } | null>(null);
  const [swipeX, setSwipeX] = useState(0);
  const SWIPE_THRESHOLD = 72;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const parsed = useMemo(() => parseTrackEntities(track), [track]);
  const displayTitle =
    customSongName?.trim() || parsed.cleanTitle || track.title;
  const displayArtist =
    parsed.primaryArtist ||
    track.artist ||
    track.credits?.leadSingers ||
    track.credits?.label ||
    'Independent Artist';
  const languageBadge = getTrackLanguageLabel(track);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (bulkSelectMode || menuOpen) return;
    const touch = e.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY, locked: null };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const start = swipeStartRef.current;
    if (!start || bulkSelectMode) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (!start.locked) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      start.locked = Math.abs(dx) > Math.abs(dy) * 1.25 && dx > 0 ? 'h' : 'v';
    }
    if (start.locked === 'h') {
      setSwipeX(Math.min(104, Math.max(0, dx)));
    }
  };

  const handleTouchEnd = () => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start?.locked === 'h' && swipeX >= SWIPE_THRESHOLD) {
      if (onSwipeQueue) onSwipeQueue();
      else onPlayNext();
    }
    setSwipeX(0);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl [content-visibility:auto] [contain-intrinsic-size:0_68px]">
      {/* Reveal background when swiping right to queue */}
      {swipeX > 6 && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 flex items-center gap-1.5 px-4 text-xs font-bold transition-colors ${
            swipeX >= SWIPE_THRESHOLD
              ? 'bg-[var(--accent-primary)] text-white'
              : 'bg-[var(--accent-primary)]/20 kafal-accent-text'
          }`}
          style={{ width: `${Math.max(88, swipeX + 16)}px` }}
        >
          <ListPlus className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">
            {swipeX >= SWIPE_THRESHOLD ? 'Release to queue' : 'Play next'}
          </span>
        </div>
      )}

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={
          swipeX > 0
            ? { transform: `translateX(${swipeX}px)` }
            : undefined
        }
        className={`group relative flex items-center gap-3 px-2.5 py-2.5 rounded-2xl ${
          swipeX === 0 ? 'transition-transform duration-200 ease-out' : ''
        } ${
          isSelected
            ? 'bg-[var(--accent-primary)]/12'
            : isCurrent
              ? 'bg-[var(--bg-active-card)]'
              : 'bg-[var(--bg-card)] hover:bg-[var(--bg-elevated)]/75'
        }`}
      >
        {bulkSelectMode && (
          <button
            type="button"
            aria-label={isSelected ? `Deselect ${displayTitle}` : `Select ${displayTitle}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.();
            }}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
              isSelected
                ? 'bg-[var(--accent-primary)] text-white'
                : 'border border-[var(--border-ink)] kafal-text-muted hover:border-[var(--accent-primary)]'
            }`}
          >
            {isSelected ? (
              <Check className="w-4 h-4" />
            ) : (
              <Square className="w-3.5 h-3.5 opacity-0" />
            )}
          </button>
        )}

        {/* Main Tap Area: 48x48 Square Cover Art + Sanitized Title + Artist + Subtle Language Badge */}
        <button
          type="button"
          onClick={() => {
            if (bulkSelectMode && onToggleSelect) {
              onToggleSelect();
            } else {
              onPlay();
            }
          }}
          className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xl"
        >
          <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)]">
          <TrackArtwork
            trackId={track.id}
            videoId={track.youtubeId}
            thumbnailUrl={track.thumbnailUrl}
            region={track.region}
            loading="lazy"
            alt={displayTitle}
            artist={displayArtist}
            className="w-full h-full"
            imgClassName="w-full h-full object-cover"
            isActive={isCurrent}
            isPlaying={isPlaying}
            showEqualizer={true}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p
              className={`text-[14px] font-bold truncate leading-snug ${
                isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
              }`}
              title={displayTitle}
            >
              {displayTitle}
            </p>
          </div>
          <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
            <p
              className="text-[12px] kafal-text-secondary truncate leading-snug"
              title={displayArtist}
            >
              {displayArtist}
            </p>
            {languageBadge && languageBadge !== 'Unmapped' && (
              <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-hairline)] kafal-text-muted leading-none">
                {languageBadge}
              </span>
            )}
          </div>
        </div>
      </button>

      {/* Right Action Cluster: Optional Quick Heart + ⋮ Context Menu */}
      <div className="flex items-center gap-0.5 shrink-0">
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(e);
            }}
            aria-label={isFavorite ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isFavorite
                ? 'kafal-accent-copper-text'
                : 'kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`}
            />
          </button>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-label={`More actions for ${displayTitle}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              menuOpen
                ? 'bg-[var(--bg-elevated)] kafal-text-primary'
                : 'kafal-text-muted hover:kafal-text-primary hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              aria-label={`Options for ${displayTitle}`}
              className="absolute right-0 top-10 z-40 w-52 rounded-2xl kafal-surface border border-[var(--border-ink)] shadow-xl p-1.5 space-y-0.5 animate-fade-in-up"
            >
              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onPlayNext();
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                <span>Play Next</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onOpenAddToPlaylist();
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer"
              >
                <ListPlus className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                <span>Add to Playlist</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onOpenRenameSong();
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-xs font-semibold kafal-text-primary hover:bg-[var(--bg-elevated)] flex items-center gap-2.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                <span>Rename Song</span>
              </button>

              <div className="my-1 border-t border-[var(--border-hairline)]" />

              <button
                type="button"
                role="menuitem"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen(false);
                  onRemove();
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl text-left text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{removeLabel}</span>
              </button>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

export const VaultScreen: React.FC<VaultScreenProps> = ({
  activeSubTab,
  onChangeSubTab,
  allTracks,
  likedTracks,
  recentlyPlayedTracks,
  customPlaylists,
  curatedPlaylists,
  allAlbums,
  followedArtists,
  customSongNames,
  favorites,
  playCounts = {},
  cachedTrackIds,
  offlineEntries,
  offlineSyncProgress,
  totalEligibleOfflineCount,
  syncedLicensedCount,
  currentTrack,
  isPlaying,
  playbackRate,
  selectedCuratedPlaylist,
  activeCuratedPlaylistId,
  selectedAlbumId,
  onSelectCuratedPlaylist,
  onSelectAlbumId,
  onPlayTrack,
  onPlayPause,
  onShuffleTracks,
  onPlayNext,
  onAddToQueue,
  onToggleFavorite,
  onToggleCacheTrack,
  onToggleTrackInPlaylist,
  onCreateCustomPlaylist,
  onRenameCustomPlaylist,
  onDeleteCustomPlaylist,
  onRenameSong,
  onRemoveFromHistory,
  onClearHistory,
  onToggleFollowArtist,
  onOpenArtist,
  onPlayCuratedPlaylist,
  onShuffleCuratedPlaylist,
  onSyncOfflineStash,
  onGoToExplore,
  onGoToArtists,
  savedAlbums = [],
  allScopedAlbums = [],
  savedAlbumIds = [],
  onOpenCatalogAlbum,
  onPlayCatalogAlbum,
  onToggleSaveAlbum,
  onOpenCreateAlbum,
  selectedLanguages = [],
  scopedDiscoveryTracks,
  tasteDna,
  localAudioTracks = [],
  onImportLocalAudioFiles,
  onRemoveLocalAudioTrack,
  onOpenImportPlaylist,
  onExportPlaylistFeedback,
  highlightedPlaylistId = null,
  importedPlaylists = [],
  refreshingImportedPlaylistId = null,
  onOpenImportedPlaylist,
  onPlayImportedPlaylist,
  onRefreshImportedPlaylist,
  onDeleteImportedPlaylist,
  spotifySyncProps,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [trackSortMode, setTrackSortMode] = useState<'recent' | 'title' | 'plays'>('recent');
  const [showOfflinePanel, setShowOfflinePanel] = useState(false);
  const [copiedPlaylistId, setCopiedPlaylistId] = useState<string | null>(null);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);

  // Create custom playlist inline state
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');

  // Expanded & inline-renaming custom playlist state
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(
    null
  );
  const [expandedTrackLimit, setExpandedTrackLimit] = useState(40);
  const [customPlaylistLimit, setCustomPlaylistLimit] = useState(24);
  const [importedPlaylistLimit, setImportedPlaylistLimit] = useState(24);
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(
    null
  );
  const [renamePlaylistDraft, setRenamePlaylistDraft] = useState('');

  useEffect(() => {
    setExpandedTrackLimit(40);
  }, [expandedPlaylistId]);

  useEffect(() => {
    if (highlightedPlaylistId) {
      setExpandedPlaylistId(highlightedPlaylistId);
    }
  }, [highlightedPlaylistId]);

  // Modal state for "Add to Playlist" and "Rename Song"
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<Track | null>(
    null
  );
  const [quickPlaylistName, setQuickPlaylistName] = useState('');

  const [renameSongTrack, setRenameSongTrack] = useState<Track | null>(null);
  const [renameSongDraft, setRenameSongDraft] = useState('');

  // Bulk select & batch artwork pre-cache state
  const [bulkScope, setBulkScope] = useState<string | null>(null); // 'liked' or playlist.id
  const [selectedBulkIds, setSelectedBulkIds] = useState<Set<string>>(new Set());
  const [bulkPlaylistPickerOpen, setBulkPlaylistPickerOpen] = useState(false);
  const [artCacheState, setArtCacheState] = useState<
    Record<string, { active: boolean; completed: number; total: number; cached: number }>
  >({});

  const toggleBulkMode = (scope: string) => {
    if (bulkScope === scope) {
      setBulkScope(null);
      setSelectedBulkIds(new Set());
      setBulkPlaylistPickerOpen(false);
    } else {
      setBulkScope(scope);
      setSelectedBulkIds(new Set());
      setBulkPlaylistPickerOpen(false);
    }
  };

  const toggleBulkTrackId = (trackId: string) => {
    setSelectedBulkIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const handleBulkQueueSelected = (tracks: Track[]) => {
    const picked = tracks.filter((t) => selectedBulkIds.has(t.id));
    if (picked.length === 0) return;
    picked.forEach((t) => onAddToQueue(t));
    onExportPlaylistFeedback?.(
      `Added ${picked.length} ${picked.length === 1 ? 'song' : 'songs'} to Up Next`
    );
    setBulkScope(null);
    setSelectedBulkIds(new Set());
  };

  const handleBulkAddToPlaylist = (playlistId: string, tracks: Track[]) => {
    const picked = tracks.filter((t) => selectedBulkIds.has(t.id));
    const targetPl = customPlaylists.find((p) => p.id === playlistId);
    if (!targetPl || picked.length === 0) return;
    let added = 0;
    picked.forEach((t) => {
      if (!targetPl.trackIds.includes(t.id)) {
        onToggleTrackInPlaylist(playlistId, t.id);
        added += 1;
      }
    });
    onExportPlaylistFeedback?.(
      added > 0
        ? `Added ${added} ${added === 1 ? 'song' : 'songs'} to "${targetPl.name}"`
        : `All selected songs are already in "${targetPl.name}"`
    );
    setBulkPlaylistPickerOpen(false);
    setBulkScope(null);
    setSelectedBulkIds(new Set());
  };

  const handleBulkRemoveSelected = (scope: string) => {
    const ids = Array.from(selectedBulkIds);
    if (ids.length === 0) return;
    if (scope === 'liked') {
      ids.forEach((id) => onToggleFavorite(id));
      onExportPlaylistFeedback?.(
        `Removed ${ids.length} ${ids.length === 1 ? 'song' : 'songs'} from Liked`
      );
    } else {
      ids.forEach((id) => onToggleTrackInPlaylist(scope, id));
      onExportPlaylistFeedback?.(
        `Removed ${ids.length} ${ids.length === 1 ? 'song' : 'songs'} from playlist`
      );
    }
    setBulkScope(null);
    setSelectedBulkIds(new Set());
  };

  const handlePrecacheArtwork = async (scopeKey: string, label: string, tracks: Track[]) => {
    if (tracks.length === 0) return;
    const current = artCacheState[scopeKey];
    if (current?.active) return;

    setArtCacheState((prev) => ({
      ...prev,
      [scopeKey]: { active: true, completed: 0, total: tracks.length, cached: 0 },
    }));

    const result = await precachePlaylistArtworkWithProgress(tracks, (progress) => {
      setArtCacheState((prev) => ({
        ...prev,
        [scopeKey]: { active: true, ...progress },
      }));
    });

    setArtCacheState((prev) => ({
      ...prev,
      [scopeKey]: {
        active: false,
        completed: result.total,
        total: result.total,
        cached: result.cached,
      },
    }));
    onExportPlaylistFeedback?.(
      `Cached ${result.cached}/${result.total} covers for "${label}"`
    );
  };

  const trackById = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of allTracks) {
      map.set(t.id, t);
    }
    return map;
  }, [allTracks]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesTrackQuery = (track: Track): boolean => {
    if (!normalizedQuery) return true;
    const parsed = parseTrackEntities(track);
    const customName = customSongNames[track.id] || '';
    const lang = getTrackLanguageLabel(track);
    const hay =
      `${customName} ${parsed.cleanTitle} ${track.title} ${parsed.primaryArtist} ${track.artist} ${lang} ${track.albumTitle || ''}`.toLowerCase();
    return hay.includes(normalizedQuery);
  };

  const sortTracks = (list: Track[]): Track[] => {
    if (trackSortMode === 'recent') return list;
    const copy = [...list];
    if (trackSortMode === 'title') {
      return copy.sort((a, b) => {
        const ta = (customSongNames[a.id] || parseTrackEntities(a).cleanTitle || a.title).toLowerCase();
        const tb = (customSongNames[b.id] || parseTrackEntities(b).cleanTitle || b.title).toLowerCase();
        return ta.localeCompare(tb);
      });
    }
    return copy.sort((a, b) => (playCounts[b.id] || 0) - (playCounts[a.id] || 0));
  };

  const filteredLikedTracks = useMemo(
    () => sortTracks(likedTracks.filter(matchesTrackQuery)),
    [likedTracks, normalizedQuery, customSongNames, trackSortMode, playCounts]
  );

  const filteredRecentTracks = useMemo(
    () => recentlyPlayedTracks.filter(matchesTrackQuery),
    [recentlyPlayedTracks, normalizedQuery, customSongNames]
  );

  // Real-data Smart Auto-Playlists synced live to playCounts, favorites, and history
  const smartAutoPlaylists = useMemo(() => {
    const mostPlayed = [...allTracks]
      .filter((t) => (playCounts[t.id] || 0) > 0)
      .sort((a, b) => (playCounts[b.id] || 0) - (playCounts[a.id] || 0))
      .slice(0, 30);

    const recentlyLiked = [...likedTracks];

    const recentRotation = [...recentlyPlayedTracks].slice(0, 25);

    return [
      {
        id: 'smart-most-played',
        title: 'Most Played',
        subtitle:
          mostPlayed.length > 0
            ? `${mostPlayed.length} songs · ranked by plays`
            : 'Play songs to build your chart',
        tracks: mostPlayed,
        icon: Sparkles,
        accent: 'from-[#FF3B5C]/25 via-[#FF3B5C]/10 to-transparent',
      },
      {
        id: 'smart-recently-liked',
        title: 'Liked Songs Mix',
        subtitle:
          recentlyLiked.length > 0
            ? `${recentlyLiked.length} saved favorites`
            : 'Tap heart on songs you love',
        tracks: recentlyLiked,
        icon: Heart,
        accent: 'from-rose-500/25 via-rose-500/10 to-transparent',
      },
      {
        id: 'smart-recent-rotation',
        title: 'Recent Rotation',
        subtitle:
          recentRotation.length > 0
            ? `${recentRotation.length} recently played`
            : 'Your latest listens appear here',
        tracks: recentRotation,
        icon: History,
        accent: 'from-zinc-500/20 via-zinc-500/10 to-transparent',
      },
    ];
  }, [allTracks, playCounts, likedTracks, recentlyPlayedTracks]);

  const filteredCustomPlaylists = useMemo(() => {
    if (!normalizedQuery) return customPlaylists;
    return customPlaylists.filter((pl) => {
      if (
        `${pl.name} ${pl.description || ''} ${(pl.moodTags || []).join(' ')}`
          .toLowerCase()
          .includes(normalizedQuery)
      ) {
        return true;
      }
      return pl.trackIds.some((id) => {
        const t = trackById.get(id);
        return t ? matchesTrackQuery(t) : false;
      });
    });
  }, [customPlaylists, normalizedQuery, trackById, customSongNames]);

  const filteredCuratedPlaylists = useMemo(() => {
    if (!normalizedQuery) return curatedPlaylists;
    return curatedPlaylists.filter((pl) =>
      `${pl.title} ${pl.subtitle} ${pl.description} ${pl.languageLabel || ''}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [curatedPlaylists, normalizedQuery]);

  const filteredFollowedArtists = useMemo(() => {
    if (!normalizedQuery) return followedArtists;
    return followedArtists.filter((artist) => {
      const hay =
        `${artist.name} ${artist.devanagariName || ''} ${artist.roleTitle || ''} ${getArtistLanguageLabel(artist)}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [followedArtists, normalizedQuery]);

  const syncProgressPct = offlineSyncProgress.active
    ? offlineSyncProgress.total > 0
      ? Math.round(
          (offlineSyncProgress.completed / offlineSyncProgress.total) * 100
        )
      : 0
    : totalEligibleOfflineCount > 0
      ? Math.round((syncedLicensedCount / totalEligibleOfflineCount) * 100)
      : 0;

  const isFullySynced =
    !offlineSyncProgress.active &&
    totalEligibleOfflineCount > 0 &&
    syncedLicensedCount >= totalEligibleOfflineCount;

  const handleSubmitCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPlaylistName.trim();
    if (!clean) return;
    onCreateCustomPlaylist(clean, newPlaylistDesc.trim() || undefined);
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setIsCreatingPlaylist(false);
  };

  const handleOpenRenameSongModal = (track: Track) => {
    const parsed = parseTrackEntities(track);
    setRenameSongTrack(track);
    setRenameSongDraft(
      customSongNames[track.id] || parsed.cleanTitle || track.title
    );
  };

  const handleSaveRenameSong = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameSongTrack) return;
    const trimmed = renameSongDraft.trim();
    onRenameSong(renameSongTrack.id, trimmed || null);
    setRenameSongTrack(null);
    setRenameSongDraft('');
  };

  const handleQuickCreatePlaylistForTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistPickerTrack) return;
    const clean = quickPlaylistName.trim();
    if (!clean) return;
    onCreateCustomPlaylist(clean, 'Custom playlist', playlistPickerTrack.id);
    setQuickPlaylistName('');
    setPlaylistPickerTrack(null);
  };

  const segmentedTabs: Array<{
    id: VaultSubTab;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'liked',
      label: 'Liked Songs',
      count: likedTracks.length,
      icon: Heart,
    },
    {
      id: 'albums',
      label: 'Saved Albums',
      count: savedAlbums.length,
      icon: Disc3,
    },
    {
      id: 'playlists',
      label: 'Playlists & Mixes',
      count:
        customPlaylists.length +
        curatedPlaylists.length +
        importedPlaylists.filter(
          (imp) => !customPlaylists.some((cp) => cp.id === imp.id)
        ).length,
      icon: ListMusic,
    },
    {
      id: 'artists',
      label: 'Followed Artists',
      count: followedArtists.length,
      icon: Users,
    },
    {
      id: 'history',
      label: 'Recently Played',
      count: recentlyPlayedTracks.length,
      icon: History,
    },
  ];

  return (
    <div className="space-y-4 pb-4 animate-fade-in-up">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
            Personal Library
          </p>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
            Streaming &amp; Saved
          </h2>
        </div>

        {/* Header Action Pills: Import Local Audio + Offline Stash Toggle */}
        <div className="flex items-center gap-2 flex-wrap">
          {onImportLocalAudioFiles && (
            <>
              <input
                ref={localAudioInputRef}
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) {
                    onImportLocalAudioFiles(files);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => localAudioInputRef.current?.click()}
                title="Play local audio files from your device (MP3, M4A, WAV, FLAC)"
                className="min-h-[34px] px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press border kafal-card kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40 transition-all"
              >
                <FileAudio className="w-3.5 h-3.5 shrink-0 kafal-accent-text" />
                <span>Local Audio</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowOfflinePanel((prev) => !prev)}
            title="Creative Commons & Artist-Approved Offline Stash"
            className={`min-h-[34px] px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer kafal-press border transition-all ${
              offlineSyncProgress.active
                ? 'kafal-amber-pill border-transparent'
                : showOfflinePanel
                  ? 'kafal-btn-primary border-transparent'
                  : isFullySynced
                    ? 'kafal-sync-pill border-transparent'
                    : 'kafal-card kafal-text-primary border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/40'
            }`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${
                offlineSyncProgress.active ? 'animate-spin' : ''
              }`}
            />
            <span className="kafal-tabular">
              {offlineSyncProgress.active
                ? `Syncing ${offlineSyncProgress.completed}/${offlineSyncProgress.total}`
                : isFullySynced
                  ? `Offline Ready · ${syncedLicensedCount}/${totalEligibleOfflineCount}`
                  : `Sync Offline · ${syncedLicensedCount}/${totalEligibleOfflineCount}`}
            </span>
          </button>
        </div>
      </div>

      {/* Local Device Audio Files Deck (when user imports audio files via URL.createObjectURL) */}
      {localAudioTracks.length > 0 && (
        <section
          aria-label="Local device audio files"
          className="kafal-card rounded-3xl p-3.5 sm:p-4 space-y-2.5 border border-[var(--accent-primary)]/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl kafal-elevated flex items-center justify-center shrink-0">
                <FileAudio className="w-4 h-4 kafal-accent-text" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm kafal-text-primary truncate">
                  Local Audio Files
                </h3>
                <p className="text-[11px] kafal-text-muted kafal-tabular">
                  {localAudioTracks.length}{' '}
                  {localAudioTracks.length === 1 ? 'file' : 'files'} loaded in this session
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onPlayTrack(localAudioTracks[0], localAudioTracks)
                }
                className="min-h-[32px] px-3 py-1 rounded-full kafal-btn-primary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play All</span>
              </button>
              <button
                type="button"
                onClick={() => onShuffleTracks(localAudioTracks)}
                className="min-h-[32px] px-3 py-1 rounded-full kafal-feature-pill text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer kafal-press"
              >
                <Shuffle className="w-3 h-3" />
                <span>Shuffle</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] max-h-60 overflow-y-auto">
            {localAudioTracks.map((track) => (
              <VaultTrackRow
                key={track.id}
                track={track}
                customSongName={customSongNames[track.id]}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isFavorite={favorites.includes(track.id)}
                removeLabel="Remove Local File"
                onPlay={() => onPlayTrack(track, localAudioTracks)}
                onPlayNext={() => onPlayNext(track)}
                onOpenAddToPlaylist={() => setPlaylistPickerTrack(track)}
                onOpenRenameSong={() => handleOpenRenameSongModal(track)}
                onRemove={() => onRemoveLocalAudioTrack?.(track.id)}
                onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Collapsible Offline Stash Panel (When toggled or actively syncing) */}
      {(showOfflinePanel || offlineSyncProgress.active) && (
        <section className="kafal-card rounded-2xl p-4 space-y-3 border border-[var(--accent-primary)]/25">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-0.5 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display font-bold text-sm kafal-text-primary">
                  Offline Stash (CC &amp; Artist-Approved)
                </h3>
                <span className="text-[11px] font-bold kafal-accent-text kafal-tabular">
                  {offlineEntries.length} cached · {syncProgressPct}%
                </span>
              </div>
              <p className="text-xs kafal-text-muted">
                Open-licensed and artist-approved tracks cached locally in your browser.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={offlineSyncProgress.active}
                onClick={onSyncOfflineStash}
                className="min-h-[34px] px-3 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {offlineSyncProgress.active
                    ? `${syncProgressPct}%`
                    : isFullySynced
                      ? 'Re-Sync'
                      : 'Sync Now'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowOfflinePanel(false)}
                aria-label="Close Offline Stash panel"
                className="w-8 h-8 rounded-full kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="h-1.5 rounded-full kafal-elevated overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ backgroundColor: 'var(--accent-primary)' }}
              initial={false}
              animate={{ width: `${Math.max(syncProgressPct, offlineSyncProgress.active ? 6 : 0)}%` }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            />
          </div>

          {offlineEntries.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold kafal-text-secondary">
                  Ready for offline playback
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const list = offlineEntries.map((e) => e.track);
                      if (list[0]) onPlayTrack(list[0], list);
                    }}
                    className="min-h-[30px] px-2.5 py-1 rounded-full kafal-btn-primary text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onShuffleTracks(offlineEntries.map((e) => e.track))
                    }
                    className="min-h-[30px] px-2.5 py-1 rounded-full kafal-feature-pill text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto">
                {offlineEntries.map(({ track }) => (
                  <VaultTrackRow
                    key={track.id}
                    track={track}
                    customSongName={customSongNames[track.id]}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isFavorite={favorites.includes(track.id)}
                    removeLabel="Remove Offline Copy"
                    onPlay={() =>
                      onPlayTrack(
                        track,
                        offlineEntries.map((e) => e.track)
                      )
                    }
                    onPlayNext={() => onPlayNext(track)}
                    onOpenAddToPlaylist={() => setPlaylistPickerTrack(track)}
                    onOpenRenameSong={() => handleOpenRenameSongModal(track)}
                    onRemove={() => onToggleCacheTrack(track)}
                    onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Segmented 5-Tab Bar (Liked Songs · Saved Albums · Playlists & Mixes · Followed Artists · Recently Played) */}
      <div
        role="tablist"
        aria-label="Saved music library sections"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
      >
        {segmentedTabs.map(({ id, label, count, icon: Icon }) => {
          const isActive = activeSubTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeSubTab(id)}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                isActive
                  ? 'kafal-btn-primary shadow-sm'
                  : 'kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-surface)]/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
              <span
                className={`text-[10.5px] px-1.5 py-0.5 rounded-md kafal-tabular shrink-0 ${
                  isActive
                    ? 'bg-white/20 text-current'
                    : 'bg-[var(--bg-surface)] kafal-text-muted'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Instant Search Input */}
      <div className="relative">
        <Search
          className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter liked songs, playlists, artists, or history..."
          aria-label="Filter saved library items"
          className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear library search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* ================================================================ */}
      {/* ANIMATED SUB-TAB CONTENT STAGE (Fade + Scale GPU Transitions)    */}
      {/* ================================================================ */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSubTab}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : { opacity: 0, scale: 0.972, y: 6 }
          }
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.982, y: -4 }
          }
          transition={{ duration: 0.19, ease: [0.16, 1, 0.3, 1] }}
          className="origin-top will-change-transform"
        >
      {/* ================================================================ */}
      {/* TAB 1: LIKED SONGS                                               */}
      {/* ================================================================ */}
      {activeSubTab === 'liked' && (
        <section className="space-y-3" aria-label="Liked Songs">
          {likedTracks.length === 0 ? (
            <div className="kafal-card rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl kafal-elevated mx-auto flex items-center justify-center">
                <Heart className="w-6 h-6 kafal-accent-copper-text" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-bold text-base kafal-text-primary">
                  No liked songs yet
                </p>
                <p className="text-xs kafal-text-secondary max-w-xs mx-auto leading-relaxed">
                  Tap the heart icon on any track in Explore or Now Playing to save it to Liked Songs.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToExplore}
                className="mt-1 min-h-[42px] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Browse Explore</span>
              </button>
            </div>
          ) : filteredLikedTracks.length === 0 ? (
            <div className="kafal-card rounded-2xl p-7 text-center space-y-2.5">
              <p className="font-display font-bold text-sm kafal-text-primary">
                No liked songs match &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer"
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <div
                    role="group"
                    aria-label="Sort songs"
                    className="inline-flex items-center rounded-full p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
                  >
                    {(
                      [
                        { id: 'recent', label: 'Recent' },
                        { id: 'title', label: 'A–Z' },
                        { id: 'plays', label: 'Plays' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={trackSortMode === opt.id}
                        onClick={() => setTrackSortMode(opt.id)}
                        className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                          trackSortMode === opt.id
                            ? 'bg-[#FF3B5C] text-white'
                            : 'kafal-text-secondary hover:kafal-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs font-semibold kafal-text-secondary kafal-tabular">
                    {filteredLikedTracks.length}{' '}
                    {filteredLikedTracks.length === 1
                      ? 'liked song'
                      : 'liked songs'}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={artCacheState['liked']?.active}
                    onClick={() =>
                      void handlePrecacheArtwork('liked', 'Liked Songs', filteredLikedTracks)
                    }
                    className="min-h-[38px] px-3 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press disabled:opacity-60"
                  >
                    <ImageDown className="w-3.5 h-3.5 shrink-0" />
                    <span className="kafal-tabular">
                      {artCacheState['liked']?.active
                        ? `${artCacheState['liked'].completed}/${artCacheState['liked'].total}`
                        : artCacheState['liked']
                          ? `Cached ${artCacheState['liked'].cached}`
                          : 'Cache Covers'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBulkMode('liked')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press border transition-colors ${
                      bulkScope === 'liked'
                        ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                        : 'kafal-feature-pill border-[var(--border-hairline)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{bulkScope === 'liked' ? 'Done' : 'Select'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onPlayTrack(filteredLikedTracks[0], filteredLikedTracks)
                    }
                    className="min-h-[38px] px-4 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onShuffleTracks(filteredLikedTracks)}
                    className="min-h-[38px] px-4 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>

              {bulkScope === 'liked' && (
                <div className="kafal-card rounded-2xl p-2.5 px-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--accent-primary)]/35">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold kafal-text-primary kafal-tabular">
                      {selectedBulkIds.size} selected
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedBulkIds(
                          selectedBulkIds.size === filteredLikedTracks.length
                            ? new Set()
                            : new Set(filteredLikedTracks.map((t) => t.id))
                        )
                      }
                      className="text-[11px] font-bold kafal-accent-text hover:underline cursor-pointer"
                    >
                      {selectedBulkIds.size === filteredLikedTracks.length
                        ? 'Clear'
                        : 'Select All'}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={selectedBulkIds.size === 0}
                      onClick={() => handleBulkQueueSelected(filteredLikedTracks)}
                      className="min-h-[34px] px-3 rounded-full bg-[var(--accent-primary)] text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Add to Queue
                    </button>
                    {customPlaylists.length > 0 && (
                      <button
                        type="button"
                        disabled={selectedBulkIds.size === 0}
                        onClick={() => setBulkPlaylistPickerOpen((v) => !v)}
                        className="min-h-[34px] px-3 rounded-full kafal-feature-pill text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Add to Playlist
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={selectedBulkIds.size === 0}
                      onClick={() => handleBulkRemoveSelected('liked')}
                      className="min-h-[34px] px-3 rounded-full border border-red-500/40 text-red-500 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                  {bulkPlaylistPickerOpen && (
                    <div className="w-full pt-2 border-t border-[var(--border-hairline)] flex flex-wrap gap-1.5">
                      {customPlaylists.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() =>
                            handleBulkAddToPlaylist(target.id, filteredLikedTracks)
                          }
                          className="min-h-[32px] px-3 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[11px] font-semibold kafal-text-primary cursor-pointer"
                        >
                          + {target.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] kafal-text-muted px-1 sm:hidden">
                Swipe right on any song to queue it next
              </p>

              <div className="kafal-card rounded-3xl p-1.5 sm:p-2 divide-y divide-[var(--border-hairline)]">
                {filteredLikedTracks.map((track) => (
                  <VaultTrackRow
                    key={track.id}
                    track={track}
                    customSongName={customSongNames[track.id]}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isFavorite={true}
                    removeLabel="Remove from Liked"
                    onPlay={() => onPlayTrack(track, filteredLikedTracks)}
                    onPlayNext={() => onPlayNext(track)}
                    onOpenAddToPlaylist={() => setPlaylistPickerTrack(track)}
                    onOpenRenameSong={() => handleOpenRenameSongModal(track)}
                    onRemove={() => onToggleFavorite(track.id)}
                    onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
                    bulkSelectMode={bulkScope === 'liked'}
                    isSelected={selectedBulkIds.has(track.id)}
                    onToggleSelect={() => toggleBulkTrackId(track.id)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 2: PLAYLISTS & MIXES                                         */}
      {/* ================================================================ */}
      {activeSubTab === 'playlists' && (
        <section className="space-y-6" aria-label="Playlists and Mixes">
          {/* Smart Auto-Playlists (Most Played, Liked Mix, Recent Rotation) */}
          <div className="space-y-3" aria-label="Smart Auto-Playlists">
            <div>
              <h3 className="font-display font-extrabold text-base kafal-text-primary">
                Smart Auto-Playlists
              </h3>
              <p className="text-xs kafal-text-muted">
                Updated automatically from your plays and favorites
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {smartAutoPlaylists.map((sp) => {
                const Icon = sp.icon;
                const leadTrack = sp.tracks[0];
                const isDisabled = sp.tracks.length === 0;
                const isThisPlaying = Boolean(
                  isPlaying &&
                    currentTrack &&
                    sp.tracks.some((t) => t.id === currentTrack.id)
                );
                return (
                  <div
                    key={sp.id}
                    className={`rounded-2xl p-3.5 bg-gradient-to-br ${sp.accent} bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex flex-col gap-3 transition-all ${
                      isDisabled ? 'opacity-65' : 'hover:border-[#FF3B5C]/45'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-black/10 dark:bg-white/10 flex items-center justify-center">
                        {leadTrack ? (
                          <SafeCoverImage
                            trackId={leadTrack.id}
                            videoId={leadTrack.youtubeId}
                            src={leadTrack.thumbnailUrl}
                            title={leadTrack.title}
                            artist={leadTrack.artist}
                            alt={sp.title}
                            variant="tile"
                            className="w-full h-full"
                            imgClassName="w-full h-full object-cover"
                          />
                        ) : (
                          <Icon className="w-5 h-5 kafal-accent-text" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm font-extrabold kafal-text-primary truncate">
                          {sp.title}
                        </p>
                        <p className="text-[11px] kafal-text-muted truncate kafal-tabular">
                          {sp.subtitle}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => {
                          if (sp.tracks[0]) onPlayTrack(sp.tracks[0], sp.tracks);
                        }}
                        className="flex-1 min-h-[36px] px-3 rounded-full bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer active:scale-95 transition-transform"
                      >
                        {isThisPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                        <span>{isThisPlaying ? 'Playing' : 'Play'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={sp.tracks.length === 0 || artCacheState[sp.id]?.active}
                        onClick={() =>
                          void handlePrecacheArtwork(sp.id, sp.title, sp.tracks)
                        }
                        title={`Cache cover artwork for ${sp.title}`}
                        aria-label={`Cache cover artwork for ${sp.title}`}
                        className="w-9 h-9 rounded-full kafal-card border border-[var(--border-hairline)] kafal-text-primary hover:border-[#FF3B5C]/45 flex items-center justify-center disabled:opacity-35 cursor-pointer active:scale-95 transition-transform"
                      >
                        {artCacheState[sp.id]?.active ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                        ) : (
                          <ImageDown className="w-3.5 h-3.5 kafal-accent-text" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={sp.tracks.length < 2}
                        onClick={() => onShuffleTracks(sp.tracks)}
                        aria-label={`Shuffle ${sp.title}`}
                        className="w-9 h-9 rounded-full kafal-card border border-[var(--border-hairline)] kafal-text-primary hover:border-[#FF3B5C]/45 flex items-center justify-center disabled:opacity-35 cursor-pointer active:scale-95 transition-transform"
                      >
                        <Shuffle className="w-3.5 h-3.5 kafal-accent-text" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Spotify Playlist & Taste Sync (Connect PKCE + Zero-Config Public Link) */}
          {spotifySyncProps && (
            <SpotifySyncPanel
              {...spotifySyncProps}
              compact={true}
              onOpenOtherImportModal={onOpenImportPlaylist}
            />
          )}

          {/* Dedicated Imported Playlists Shelf (Square-Art Cards + Play / Refresh / Remove Controls) */}
          {importedPlaylists.filter((pl) => pl && Array.isArray(pl.tracks) && pl.tracks.length > 0).length > 0 && (
            <div className="space-y-3" aria-label="Imported Playlists">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="font-display font-extrabold text-base kafal-text-primary">
                    Imported Playlists
                  </h3>
                  <p className="text-xs kafal-text-muted kafal-tabular">
                    {importedPlaylists.filter((pl) => pl && Array.isArray(pl.tracks) && pl.tracks.length > 0).length}{' '}
                    {importedPlaylists.filter((pl) => pl && Array.isArray(pl.tracks) && pl.tracks.length > 0).length === 1
                      ? 'playlist'
                      : 'playlists'}{' '}
                    · Tap any card to search &amp; play tracks
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {importedPlaylists
                  .filter((pl) => Boolean(pl && pl.id && Array.isArray(pl.tracks) && pl.tracks.length > 0))
                  .filter((pl) => {
                    if (!normalizedQuery) return true;
                    return (
                      pl.title.toLowerCase().includes(normalizedQuery) ||
                      (pl.ownerName || '').toLowerCase().includes(normalizedQuery) ||
                      pl.tracks.some(
                        (t) =>
                          t.title.toLowerCase().includes(normalizedQuery) ||
                          t.artist.toLowerCase().includes(normalizedQuery)
                      )
                    );
                  })
                  .slice(0, importedPlaylistLimit)
                  .map((pl) => {
                    const isRefreshingThis = refreshingImportedPlaylistId === pl.id;
                    const isThisPlaying = Boolean(
                      currentTrack &&
                        pl.tracks.some((t) => t.id === currentTrack.id)
                    );
                    const leadTrack = pl.tracks[0];
                    const fallbackCandidates = pl.tracks.slice(0, 5).map((t) => ({
                      title: t.title,
                      artist: t.artist,
                    }));

                    return (
                      <div
                        key={pl.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpenImportedPlaylist?.(pl)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenImportedPlaylist?.(pl);
                          }
                        }}
                        className={`group kafal-card rounded-3xl p-3 flex flex-col gap-3 border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                          isThisPlaying
                            ? 'border-[#FF3B5C]/65 ring-1 ring-[#FF3B5C]/20'
                            : 'border-[var(--border-hairline)] hover:border-[#FF3B5C]/45'
                        }`}
                      >
                        {/* Top Row: Crisp 1:1 Square Cover + Title + Spotify Source & Track Count + Quick Play */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-16 h-16 aspect-square rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] shadow-xs">
                            <SafeCoverImage
                              trackId={pl.id}
                              uniqueOwnerId={`vault-imported:${pl.id}`}
                              src={pl.coverUrl}
                              title={pl.title}
                              artist={leadTrack?.artist || pl.ownerName || 'Spotify'}
                              fallbackQueryTitle={leadTrack?.title || pl.title}
                              fallbackCandidates={fallbackCandidates}
                              artworkKind="mix"
                              loading="lazy"
                              alt={pl.title}
                              variant="card"
                              className="w-full h-full aspect-square"
                              imgClassName="w-full h-full object-cover object-center group-hover:scale-[1.04] transition-transform duration-300"
                              isActive={isThisPlaying}
                              isPlaying={isPlaying}
                              showEqualizer={true}
                            />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h4
                              className={`font-display text-sm font-extrabold truncate leading-snug ${
                                isThisPlaying
                                  ? 'text-[#FF3B5C]'
                                  : 'kafal-text-primary'
                              }`}
                              title={pl.title}
                            >
                              {pl.title}
                            </h4>
                            <p className="text-xs kafal-text-secondary truncate kafal-tabular">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                Spotify
                              </span>{' '}
                              · {pl.tracks.length}{' '}
                              {pl.tracks.length === 1 ? 'track' : 'tracks'}
                            </p>
                          </div>

                          {onPlayImportedPlaylist && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onPlayImportedPlaylist(pl);
                              }}
                              aria-label={
                                isThisPlaying && isPlaying
                                  ? `Pause ${pl.title}`
                                  : `Play ${pl.title}`
                              }
                              className="w-10 h-10 rounded-full bg-[#FF3B5C] text-white  flex items-center justify-center shadow-sm hover:scale-105 transition-transform shrink-0 cursor-pointer"
                            >
                              {isThisPlaying && isPlaying ? (
                                <Pause className="w-4 h-4 fill-current" />
                              ) : (
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Bottom Action Row: Clear Refresh & Remove Controls */}
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                          <span className="text-[11px] font-medium kafal-text-muted truncate">
                            {pl.ownerName ? `By ${pl.ownerName}` : 'Saved locally'}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {onRefreshImportedPlaylist && (
                              <button
                                type="button"
                                disabled={isRefreshingThis}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void onRefreshImportedPlaylist(pl);
                                }}
                                title={`Refresh ${pl.title}`}
                                aria-label={`Refresh ${pl.title}`}
                                className="min-h-[34px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-active-card)] border border-[var(--border-hairline)] text-[11px] font-bold kafal-text-secondary hover:kafal-accent-text inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${isRefreshingThis ? 'animate-spin kafal-accent-text' : ''}`}
                                />
                                <span>{isRefreshingThis ? 'Syncing' : 'Refresh'}</span>
                              </button>
                            )}
                            {onDeleteImportedPlaylist && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteImportedPlaylist(pl);
                                }}
                                title={`Remove ${pl.title}`}
                                aria-label={`Remove ${pl.title}`}
                                className="min-h-[34px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] hover:bg-red-500/12 border border-[var(--border-hairline)] hover:border-red-500/30 text-[11px] font-bold kafal-text-muted hover:text-red-500 inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
              {(() => {
                const matchingImportedCount = importedPlaylists
                  .filter((pl) => Boolean(pl && pl.id && Array.isArray(pl.tracks) && pl.tracks.length > 0))
                  .filter((pl) => {
                    if (!normalizedQuery) return true;
                    return (
                      pl.title.toLowerCase().includes(normalizedQuery) ||
                      (pl.ownerName || '').toLowerCase().includes(normalizedQuery) ||
                      pl.tracks.some(
                        (t) =>
                          t.title.toLowerCase().includes(normalizedQuery) ||
                          t.artist.toLowerCase().includes(normalizedQuery)
                      )
                    );
                  }).length;
                if (matchingImportedCount <= importedPlaylistLimit) return null;
                return (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setImportedPlaylistLimit((n) => n + 24)}
                      className="min-h-[38px] px-5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
                    >
                      Show more playlists ({matchingImportedCount - importedPlaylistLimit} remaining)
                    </button>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Custom Playlists Header + New Playlist CTA */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h3 className="font-display font-bold text-base kafal-text-primary">
                  Your Custom Playlists
                </h3>
                <p className="text-xs kafal-text-muted">
                  Stored locally on your device — create, rename, and organize freely.
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                {onOpenImportPlaylist && (
                  <button
                    type="button"
                    onClick={onOpenImportPlaylist}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full kafal-feature-pill hover:border-[var(--accent-primary)]/45 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 kafal-accent-text" />
                    <span>Import Spotify / App</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsCreatingPlaylist((prev) => !prev)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press shrink-0"
                >
                  {isCreatingPlaylist ? (
                    <>
                      <X className="w-3.5 h-3.5" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Playlist</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Inline Create Playlist Form */}
            {isCreatingPlaylist && (
              <form
                onSubmit={handleSubmitCreatePlaylist}
                className="kafal-card rounded-2xl p-4 space-y-3 border border-[var(--accent-primary)]/35"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Playlist name (e.g., Mountain Drive)"
                    maxLength={60}
                    autoFocus
                    required
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                  />
                  <input
                    type="text"
                    value={newPlaylistDesc}
                    onChange={(e) => setNewPlaylistDesc(e.target.value)}
                    placeholder="Short note (optional)"
                    maxLength={120}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingPlaylist(false);
                      setNewPlaylistName('');
                      setNewPlaylistDesc('');
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim()}
                    className="min-h-[36px] px-4 py-1.5 rounded-xl kafal-btn-primary text-xs font-bold disabled:opacity-45 cursor-pointer kafal-press"
                  >
                    Create Playlist
                  </button>
                </div>
              </form>
            )}

            {/* Custom Playlists List */}
            {filteredCustomPlaylists.length === 0 ? (
              <div className="kafal-card rounded-3xl p-6 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl kafal-elevated mx-auto flex items-center justify-center">
                  <ListMusic className="w-5 h-5 kafal-accent-text" />
                </div>
                <p className="font-display font-bold text-sm kafal-text-primary">
                  {normalizedQuery
                    ? `No custom playlists match "${searchQuery.trim()}"`
                    : 'No custom playlists yet'}
                </p>
                <p className="text-xs kafal-text-secondary max-w-xs mx-auto">
                  {normalizedQuery
                    ? 'Try a different search term or clear your filter.'
                    : 'Create a playlist above or tap ⋮ → Add to Playlist on any song in your library.'}
                </p>
                {!normalizedQuery && (
                  <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setIsCreatingPlaylist(true)}
                      className="min-h-[38px] px-4 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Playlist</span>
                    </button>
                    {onOpenImportPlaylist && (
                      <button
                        type="button"
                        onClick={onOpenImportPlaylist}
                        className="min-h-[38px] px-4 py-1.5 rounded-full kafal-feature-pill hover:border-[var(--accent-primary)]/45 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Upload className="w-3.5 h-3.5 kafal-accent-text" />
                        <span>Import From Spotify / App</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onGoToExplore}
                      className="min-h-[38px] px-4 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Browse Explore</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCustomPlaylists.slice(0, customPlaylistLimit).map((pl) => {
                  const plTracks = sortTracks(
                    pl.trackIds
                      .map((id) => trackById.get(id))
                      .filter((t): t is Track => Boolean(t))
                  );
                  const plTotalDuration = plTracks.reduce(
                    (sum, t) => sum + (t.durationSeconds || 210),
                    0
                  );
                  const isPlActive = Boolean(
                    currentTrack &&
                      plTracks.some((t) => t.id === currentTrack.id)
                  );
                  const isExpanded = expandedPlaylistId === pl.id;
                  const isRenaming = renamingPlaylistId === pl.id;
                  const leadTrack = plTracks[0] || null;

                  return (
                    <div
                      key={pl.id}
                      className={`kafal-card rounded-3xl p-4 space-y-3 border transition-colors ${
                        isPlActive
                          ? 'border-[#FF3B5C]/60 ring-1 ring-[#FF3B5C]/20'
                          : 'border-[var(--border-hairline)]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* 48x48 Square Playlist Thumbnail */}
                        <div className="w-12 h-12 aspect-square rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] flex items-center justify-center">
                          {leadTrack ? (
                            <TrackArtwork
                              trackId={leadTrack.id}
                              videoId={leadTrack.youtubeId}
                              thumbnailUrl={leadTrack.thumbnailUrl}
                              region={leadTrack.region}
                              loading="lazy"
                              alt={pl.name}
                              artist={leadTrack.artist}
                              className="w-full h-full"
                              imgClassName="w-full h-full object-cover"
                            />
                          ) : (
                            <ListMusic className="w-5 h-5 kafal-accent-text" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const clean = renamePlaylistDraft.trim();
                                if (clean) {
                                  onRenameCustomPlaylist(pl.id, clean);
                                }
                                setRenamingPlaylistId(null);
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                value={renamePlaylistDraft}
                                onChange={(e) =>
                                  setRenamePlaylistDraft(e.target.value)
                                }
                                autoFocus
                                maxLength={60}
                                aria-label="Rename playlist"
                                className="flex-1 min-w-0 min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--accent-primary)] text-sm font-bold kafal-text-primary focus:outline-none"
                              />
                              <button
                                type="submit"
                                aria-label="Save playlist name"
                                className="w-8 h-8 rounded-lg kafal-btn-primary flex items-center justify-center cursor-pointer shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingPlaylistId(null)}
                                aria-label="Cancel rename"
                                className="w-8 h-8 rounded-lg kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4
                                className={`font-display font-bold text-[15px] truncate ${
                                  isPlActive
                                    ? 'text-[#FF3B5C]'
                                    : 'kafal-text-primary'
                                }`}
                              >
                                {pl.name}
                              </h4>
                              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full kafal-feature-pill kafal-tabular shrink-0">
                                {plTracks.length}{' '}
                                {plTracks.length === 1 ? 'song' : 'songs'}
                                {plTracks.length > 0
                                  ? ` · ${formatAlbumDuration(plTotalDuration)}`
                                  : ''}
                              </span>
                            </div>
                          )}

                          {pl.description && (
                            <p className="text-xs kafal-text-secondary line-clamp-2">
                              {pl.description}
                            </p>
                          )}
                        </div>

                        {/* Rename & Delete Icon Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingPlaylistId(pl.id);
                              setRenamePlaylistDraft(pl.name);
                            }}
                            title={`Rename ${pl.name}`}
                            aria-label={`Rename ${pl.name}`}
                            className="w-8 h-8 rounded-full kafal-elevated kafal-text-muted hover:kafal-text-primary flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCustomPlaylist(pl.id)}
                            title={`Delete ${pl.name}`}
                            aria-label={`Delete ${pl.name}`}
                            className="w-8 h-8 rounded-full kafal-elevated kafal-text-muted hover:text-red-500 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Play All / Shuffle / Expand Tracks Row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            disabled={plTracks.length === 0}
                            onClick={() => {
                              if (plTracks[0]) onPlayTrack(plTracks[0], plTracks);
                            }}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play All</span>
                          </button>
                          <button
                            type="button"
                            disabled={plTracks.length === 0}
                            onClick={() => onShuffleTracks(plTracks)}
                            className="min-h-[34px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Shuffle className="w-3 h-3" />
                            <span>Shuffle</span>
                          </button>
                          <button
                            type="button"
                            disabled={plTracks.length === 0 || artCacheState[pl.id]?.active}
                            onClick={() =>
                              void handlePrecacheArtwork(pl.id, pl.name, plTracks)
                            }
                            title={`Pre-cache all cover artwork for ${pl.name}`}
                            className="min-h-[34px] px-3 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <ImageDown className="w-3 h-3 kafal-accent-text" />
                            <span className="kafal-tabular">
                              {artCacheState[pl.id]?.active
                                ? `Caching ${artCacheState[pl.id].completed}/${artCacheState[pl.id].total}`
                                : artCacheState[pl.id]
                                  ? `Cached ${artCacheState[pl.id].cached}`
                                  : 'Cache Covers'}
                            </span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPlaylistId(isExpanded ? null : pl.id)
                          }
                          className="min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-semibold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>
                            {isExpanded ? 'Hide Songs' : 'View Songs'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>

                      {/* Expanded Playlist Detail View + Shareable JSON Export */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            key={`pl-detail-${pl.id}`}
                            initial={
                              prefersReducedMotion
                                ? { opacity: 1 }
                                : { opacity: 0, scale: 0.985, y: 4 }
                            }
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.985, y: -2 }
                            }
                            transition={{
                              duration: 0.18,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2.5 origin-top"
                          >
                            {/* Playlist Detail Export Bar */}
                            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                              <p className="text-[11px] font-semibold kafal-text-muted kafal-tabular">
                                Playlist Detail · {plTracks.length}{' '}
                                {plTracks.length === 1 ? 'track' : 'tracks'}
                                {plTracks.length > 0
                                  ? ` · ${formatAlbumDuration(plTotalDuration)}`
                                  : ''}
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  disabled={plTracks.length === 0}
                                  onClick={() => {
                                    const res = exportCustomPlaylistToJson(
                                      pl,
                                      plTracks,
                                      tasteDna
                                    );
                                    onExportPlaylistFeedback?.(
                                      `Exported "${pl.name}" as ${res.filename}`
                                    );
                                  }}
                                  title="Download this playlist as a shareable JSON file"
                                  className="min-h-[34px] px-3 py-1 rounded-full kafal-feature-pill hover:border-[var(--accent-primary)]/45 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                  <FileJson className="w-3.5 h-3.5 kafal-accent-text" />
                                  <span>Export JSON</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={plTracks.length === 0}
                                  onClick={async () => {
                                    const res = buildCustomPlaylistExportPayload(
                                      pl,
                                      plTracks,
                                      tasteDna
                                    );
                                    try {
                                      if (
                                        typeof navigator !== 'undefined' &&
                                        navigator.clipboard?.writeText
                                      ) {
                                        await navigator.clipboard.writeText(
                                          res.jsonString
                                        );
                                        setCopiedPlaylistId(pl.id);
                                        onExportPlaylistFeedback?.(
                                          `Copied shareable JSON for "${pl.name}"`
                                        );
                                        globalThis.setTimeout(() => {
                                          setCopiedPlaylistId((cur) =>
                                            cur === pl.id ? null : cur
                                          );
                                        }, 2000);
                                      }
                                    } catch {
                                      exportCustomPlaylistToJson(
                                        pl,
                                        plTracks,
                                        tasteDna
                                      );
                                      onExportPlaylistFeedback?.(
                                        `Downloaded "${pl.name}" JSON`
                                      );
                                    }
                                  }}
                                  title="Copy shareable playlist JSON to clipboard"
                                  className="min-h-[34px] px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/45 border border-[var(--border-hairline)] text-[11px] font-bold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1 cursor-pointer kafal-press disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                  {copiedPlaylistId === pl.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-500" />
                                      <span>Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Copy JSON</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {plTracks.length === 0 ? (
                              <p className="text-xs kafal-text-muted py-4 text-center">
                                This playlist has no songs yet. Use the ⋮ menu on any song to add it here.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                                  <button
                                    type="button"
                                    onClick={() => toggleBulkMode(pl.id)}
                                    className={`min-h-[30px] px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                                      bulkScope === pl.id
                                        ? 'bg-[var(--accent-primary)] text-white border-[var(--accent-primary)]'
                                        : 'bg-[var(--bg-elevated)] kafal-text-secondary border-[var(--border-hairline)] hover:kafal-text-primary'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{bulkScope === pl.id ? 'Done Selecting' : 'Select Songs'}</span>
                                  </button>
                                  {bulkScope === pl.id && (
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedBulkIds(
                                            selectedBulkIds.size === plTracks.length
                                              ? new Set()
                                              : new Set(plTracks.map((t) => t.id))
                                          )
                                        }
                                        className="text-[11px] font-bold kafal-accent-text hover:underline cursor-pointer px-1"
                                      >
                                        {selectedBulkIds.size === plTracks.length
                                          ? 'Clear'
                                          : 'All'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={selectedBulkIds.size === 0}
                                        onClick={() => handleBulkQueueSelected(plTracks)}
                                        className="min-h-[30px] px-2.5 rounded-full bg-[var(--accent-primary)] text-white text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                                      >
                                        Queue ({selectedBulkIds.size})
                                      </button>
                                      {customPlaylists.length > 1 && (
                                        <button
                                          type="button"
                                          disabled={selectedBulkIds.size === 0}
                                          onClick={() => setBulkPlaylistPickerOpen((v) => !v)}
                                          className="min-h-[30px] px-2.5 rounded-full kafal-feature-pill text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                                        >
                                          Copy to...
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        disabled={selectedBulkIds.size === 0}
                                        onClick={() => handleBulkRemoveSelected(pl.id)}
                                        className="min-h-[30px] px-2.5 rounded-full border border-red-500/40 text-red-500 text-[11px] font-bold disabled:opacity-40 cursor-pointer"
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  )}
                                </div>

                                {bulkScope === pl.id && bulkPlaylistPickerOpen && (
                                  <div className="px-1 flex flex-wrap gap-1.5 pb-1">
                                    {customPlaylists
                                      .filter((other) => other.id !== pl.id)
                                      .map((target) => (
                                        <button
                                          key={target.id}
                                          type="button"
                                          onClick={() =>
                                            handleBulkAddToPlaylist(target.id, plTracks)
                                          }
                                          className="min-h-[30px] px-3 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-[var(--accent-primary)] text-[11px] font-semibold kafal-text-primary cursor-pointer"
                                        >
                                          + {target.name}
                                        </button>
                                      ))}
                                  </div>
                                )}

                                <div className="divide-y divide-[var(--border-hairline)]">
                                  {plTracks.slice(0, expandedTrackLimit).map((track) => (
                                    <VaultTrackRow
                                      key={`${pl.id}-${track.id}`}
                                      track={track}
                                      customSongName={customSongNames[track.id]}
                                      isCurrent={currentTrack?.id === track.id}
                                      isPlaying={isPlaying}
                                      isFavorite={favorites.includes(track.id)}
                                      removeLabel="Remove from Playlist"
                                      onPlay={() => onPlayTrack(track, plTracks)}
                                      onPlayNext={() => onPlayNext(track)}
                                      onOpenAddToPlaylist={() =>
                                        setPlaylistPickerTrack(track)
                                      }
                                      onOpenRenameSong={() =>
                                        handleOpenRenameSongModal(track)
                                      }
                                      onRemove={() =>
                                        onToggleTrackInPlaylist(pl.id, track.id)
                                      }
                                      onToggleFavorite={(e) =>
                                        onToggleFavorite(track.id, e)
                                      }
                                      bulkSelectMode={bulkScope === pl.id}
                                      isSelected={selectedBulkIds.has(track.id)}
                                      onToggleSelect={() => toggleBulkTrackId(track.id)}
                                    />
                                  ))}
                                  {plTracks.length > expandedTrackLimit && (
                                    <div className="pt-3 flex justify-center">
                                      <button
                                        type="button"
                                        onClick={() => setExpandedTrackLimit((n) => n + 40)}
                                        className="min-h-[38px] px-5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
                                      >
                                        Load more ({plTracks.length - expandedTrackLimit} remaining)
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Smart Recommendations Panel for 1-tap playlist expansion */}
                            <SmartRecommendationsPanel
                              collectionName={pl.name}
                              collectionTracks={plTracks}
                              candidatePool={
                                scopedDiscoveryTracks &&
                                scopedDiscoveryTracks.length > 0
                                  ? scopedDiscoveryTracks
                                  : allTracks
                              }
                              selectedLanguages={selectedLanguages}
                              globalDna={tasteDna}
                              currentTrackId={currentTrack?.id || null}
                              isPlaying={isPlaying}
                              onAddTrack={(recTrack) =>
                                onToggleTrackInPlaylist(pl.id, recTrack.id)
                              }
                              onPlayTrack={(recTrack, recQueue) =>
                                onPlayTrack(recTrack, recQueue)
                              }
                              onTogglePlayPause={onPlayPause}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
                {filteredCustomPlaylists.length > customPlaylistLimit && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setCustomPlaylistLimit((n) => n + 24)}
                      className="min-h-[38px] px-5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer kafal-press"
                    >
                      Show more playlists ({filteredCustomPlaylists.length - customPlaylistLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Curated Mixes & Saved Editorial Playlists */}
          {filteredCuratedPlaylists.length > 0 && (
            <CuratedPlaylistsList
              playlists={filteredCuratedPlaylists}
              allTracks={allTracks}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              playbackRate={playbackRate}
              sectionTitle="Editorial Mixes & Playlists"
              favorites={favorites}
              cachedTrackIds={cachedTrackIds}
              selectedPlaylist={selectedCuratedPlaylist}
              activePlaylistId={activeCuratedPlaylistId}
              onSelectPlaylist={onSelectCuratedPlaylist}
              onPlayPlaylist={onPlayCuratedPlaylist}
              onShufflePlaylist={onShuffleCuratedPlaylist}
              onPlayPause={onPlayPause}
              onSelectTrack={(t, q) => onPlayTrack(t, q)}
              onToggleFavorite={onToggleFavorite}
              onToggleCacheTrack={onToggleCacheTrack}
              onAddTrackToQueue={onAddToQueue}
            />
          )}

          {!normalizedQuery && (
            <AlbumView
              albums={allAlbums}
              allTracks={allTracks}
              selectedAlbumId={selectedAlbumId}
              onSelectAlbum={onSelectAlbumId}
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              onSelectTrack={(t) => onPlayTrack(t)}
            />
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB: SAVED ALBUMS & CUSTOM ALBUM CREATOR                         */}
      {/* ================================================================ */}
      {activeSubTab === 'albums' && (
        <section className="space-y-4" aria-label="Saved Albums">
          {/* Header Action Row with Copper "+ Create Custom Album" CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
                Saved &amp; Custom Albums
              </h3>
              <p className="text-xs kafal-text-secondary">
                Heart any album to collect it here, or press your own custom album.
              </p>
            </div>
            {onOpenCreateAlbum && (
              <button
                type="button"
                onClick={onOpenCreateAlbum}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#FF3B5C] hover:brightness-110 text-white  text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-md transition-all cursor-pointer kafal-press"
              >
                <Plus className="w-4 h-4" />
                <span>Create Custom Album</span>
              </button>
            )}
          </div>

          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const filteredSaved = q
              ? savedAlbums.filter(
                  (alb) =>
                    alb.title.toLowerCase().includes(q) ||
                    alb.artist.toLowerCase().includes(q) ||
                    alb.language.toLowerCase().includes(q)
                )
              : savedAlbums;

            if (filteredSaved.length === 0) {
              const suggestedAlbums = allScopedAlbums
                .filter((a) => !savedAlbumIds.includes(a.id))
                .slice(0, 6);

              return (
                <div className="space-y-4">
                  <div className="kafal-card rounded-3xl p-7 text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl kafal-elevated mx-auto flex items-center justify-center">
                      <Disc3 className="w-6 h-6 kafal-accent-text" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-display font-bold text-base kafal-text-primary">
                        {q
                          ? `No saved albums match "${searchQuery.trim()}"`
                          : 'No saved albums yet'}
                      </p>
                      <p className="text-xs kafal-text-secondary max-w-xs mx-auto leading-relaxed">
                        Save full albums from Explore or Artist pages, or assemble a custom album from songs in your library.
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                      {onOpenCreateAlbum && (
                        <button
                          type="button"
                          onClick={onOpenCreateAlbum}
                          className="min-h-[42px] px-4 py-2 rounded-full bg-[#FF3B5C] text-white  text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Custom Album</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onGoToExplore}
                        className="min-h-[42px] px-4 py-2 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Browse Top Albums</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick-Save Suggested Albums from Active Languages */}
                  {!q && suggestedAlbums.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-extrabold uppercase tracking-[0.12em] kafal-text-muted">
                        Suggested Albums in Your Languages
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {suggestedAlbums.map((alb) => (
                          <div
                            key={alb.id}
                            onClick={() => onOpenCatalogAlbum?.(alb)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onOpenCatalogAlbum?.(alb);
                              }
                            }}
                            className="p-2.5 rounded-2xl kafal-card border border-[var(--border-ink)] hover:border-[var(--accent-primary)]/45 flex items-center gap-3 cursor-pointer"
                          >
                            <div className="w-14 h-14 aspect-square rounded-xl overflow-hidden border border-[var(--border-ink)]/60 shrink-0 bg-[var(--bg-elevated)]">
                              <SafeCoverImage
                                src={alb.coverUrl}
                                videoId={alb.coverYoutubeId}
                                alt={alb.title}
                                title={alb.title}
                                artist={alb.artist}
                                loading="lazy"
                                className="w-full h-full"
                                imgClassName="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-display font-bold text-sm kafal-text-primary truncate">
                                {alb.title}
                              </p>
                              <p className="text-xs kafal-text-secondary truncate">
                                {alb.artist}
                              </p>
                              <p className="text-[11px] kafal-text-muted truncate">
                                {alb.albumType} · {alb.tracks.length}{' '}
                                {alb.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                                {formatAlbumDuration(alb.totalDurationSeconds)}
                              </p>
                            </div>
                            {onToggleSaveAlbum && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleSaveAlbum(alb);
                                }}
                                aria-label={`Save ${alb.title}`}
                                className="w-10 h-10 rounded-full kafal-elevated flex items-center justify-center kafal-text-secondary hover:text-[#FF3B5C] shrink-0 cursor-pointer"
                              >
                                <Heart className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {filteredSaved.map((alb) => {
                  const isAlbActive = Boolean(
                    currentTrack &&
                      alb.tracks.some((t) => t.id === currentTrack.id)
                  );
                  const isAlbPlaying = isPlaying && isAlbActive;
                  const computedDurationSec =
                    alb.tracks.reduce(
                      (sum, t) => sum + (t.durationSeconds || 210),
                      0
                    ) || alb.totalDurationSeconds;
                  return (
                    <div
                      key={alb.id}
                      onClick={() => onOpenCatalogAlbum?.(alb)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onOpenCatalogAlbum?.(alb);
                        }
                      }}
                      className={`group p-2.5 rounded-2xl kafal-card border transition-all flex flex-col cursor-pointer ${
                        isAlbActive
                          ? 'border-[#FF3B5C] ring-1 ring-[#FF3B5C]/25'
                          : 'border-[var(--border-ink)] hover:border-[var(--accent-primary)]/50'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--border-ink)]/60 bg-[var(--bg-elevated)] mb-2.5">
                        <SafeCoverImage
                          src={alb.coverUrl}
                          videoId={alb.coverYoutubeId}
                          alt={alb.title}
                          title={alb.title}
                          artist={alb.artist}
                          loading="lazy"
                          isActive={isAlbActive}
                          isPlaying={isAlbPlaying}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                        {alb.isCustomAlbum && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-slate-950/75 text-white text-[10px] font-bold inline-flex items-center gap-1 backdrop-blur-sm">
                            <Sparkles className="w-2.5 h-2.5 text-[#FF6B81]" />
                            <span>Custom</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isAlbPlaying) {
                              onPlayPause();
                            } else {
                              onPlayCatalogAlbum?.(alb);
                            }
                          }}
                          aria-label={isAlbPlaying ? `Pause ${alb.title}` : `Play ${alb.title}`}
                          className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-[#FF3B5C] text-white  flex items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer"
                        >
                          {isAlbPlaying ? (
                            <Pause className="w-4 h-4 fill-current" />
                          ) : (
                            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-start justify-between gap-1.5 min-w-0">
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-display font-bold text-sm truncate leading-snug ${
                              isAlbActive
                                ? 'text-[#FF3B5C]'
                                : 'kafal-text-primary'
                            }`}
                          >
                            {alb.title}
                          </p>
                          <p className="text-xs kafal-text-secondary truncate">
                            {alb.artist}
                          </p>
                          <p className="text-[11px] font-semibold kafal-text-muted truncate mt-0.5">
                            {alb.albumType} · {alb.tracks.length}{' '}
                            {alb.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                            {formatAlbumDuration(computedDurationSec)}
                          </p>
                        </div>

                        {onToggleSaveAlbum && !alb.isCustomAlbum && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSaveAlbum(alb);
                            }}
                            aria-label={`Remove ${alb.title} from Saved Albums`}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-[#FF3B5C] hover:bg-[#FF3B5C]/10 shrink-0 cursor-pointer"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 3: FOLLOWED ARTISTS                                          */}
      {/* ================================================================ */}
      {activeSubTab === 'artists' && (
        <section className="space-y-3" aria-label="Followed Artists">
          {followedArtists.length === 0 ? (
            <div className="kafal-card rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl kafal-elevated mx-auto flex items-center justify-center">
                <Users className="w-6 h-6 kafal-accent-text" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-bold text-base kafal-text-primary">
                  No followed artists yet
                </p>
                <p className="text-xs kafal-text-secondary max-w-xs mx-auto leading-relaxed">
                  Follow your favorite vocalists and bands to keep their mixes and discographies right here in Media Player.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={onGoToArtists}
                  className="min-h-[42px] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Browse Artists</span>
                </button>
                <button
                  type="button"
                  onClick={onGoToExplore}
                  className="min-h-[42px] px-4 py-2 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Browse Explore</span>
                </button>
              </div>
            </div>
          ) : filteredFollowedArtists.length === 0 ? (
            <div className="kafal-card rounded-2xl p-7 text-center space-y-2.5">
              <p className="font-display font-bold text-sm kafal-text-primary">
                No followed artists match &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer"
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredFollowedArtists.map((artist) => (
                <div
                  key={artist.id}
                  className="kafal-card rounded-2xl p-3 flex items-center gap-3 hover:border-[var(--accent-primary)]/40 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenArtist(artist)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <ArtistPortraitAvatar
                      artist={artist}
                      name={artist.name}
                      sizeClass="w-12 h-12"
                      roundedClass="rounded-full"
                      textClass="text-sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-sm kafal-text-primary truncate">
                        {artist.name}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] kafal-text-secondary truncate">
                          {getArtistLanguageLabel(artist)}
                        </span>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => onToggleFollowArtist(artist.id, e)}
                    aria-label={`Unfollow ${artist.name}`}
                    className="min-h-[34px] px-3 py-1 rounded-full kafal-feature-pill text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer hover:text-red-500 shrink-0"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Following</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================ */}
      {/* TAB 4: RECENTLY PLAYED                                           */}
      {/* ================================================================ */}
      {activeSubTab === 'history' && (
        <section className="space-y-3" aria-label="Recently Played">
          {recentlyPlayedTracks.length === 0 ? (
            <div className="kafal-card rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl kafal-elevated mx-auto flex items-center justify-center">
                <History className="w-6 h-6 kafal-accent-text" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-bold text-base kafal-text-primary">
                  No listening history yet
                </p>
                <p className="text-xs kafal-text-secondary max-w-xs mx-auto leading-relaxed">
                  Play tracks from Explore or Artists to build your local listening timeline.
                </p>
              </div>
              <button
                type="button"
                onClick={onGoToExplore}
                className="mt-1 min-h-[42px] px-4 py-2 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Browse Explore</span>
              </button>
            </div>
          ) : filteredRecentTracks.length === 0 ? (
            <div className="kafal-card rounded-2xl p-7 text-center space-y-2.5">
              <p className="font-display font-bold text-sm kafal-text-primary">
                No recent tracks match &ldquo;{searchQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold cursor-pointer"
              >
                Clear Filter
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <p className="text-xs font-semibold kafal-text-secondary kafal-tabular">
                  {filteredRecentTracks.length}{' '}
                  {filteredRecentTracks.length === 1
                    ? 'recent play'
                    : 'recent plays'}
                </p>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() =>
                      onPlayTrack(filteredRecentTracks[0], filteredRecentTracks)
                    }
                    className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-btn-primary text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer kafal-press"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onShuffleTracks(filteredRecentTracks)}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-full kafal-feature-pill text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:kafal-accent-text kafal-press"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="min-h-[36px] px-3 py-1.5 rounded-full bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-muted hover:text-red-500 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="kafal-card rounded-3xl p-1.5 sm:p-2 divide-y divide-[var(--border-hairline)]">
                {filteredRecentTracks.map((track) => (
                  <VaultTrackRow
                    key={`hist-${track.id}`}
                    track={track}
                    customSongName={customSongNames[track.id]}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isFavorite={favorites.includes(track.id)}
                    removeLabel="Remove from History"
                    onPlay={() => onPlayTrack(track, filteredRecentTracks)}
                    onPlayNext={() => onPlayNext(track)}
                    onOpenAddToPlaylist={() => setPlaylistPickerTrack(track)}
                    onOpenRenameSong={() => handleOpenRenameSongModal(track)}
                    onRemove={() => onRemoveFromHistory(track.id)}
                    onToggleFavorite={(e) => onToggleFavorite(track.id, e)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}
        </motion.div>
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL: ADD TO PLAYLIST                                           */}
      {/* ================================================================ */}
      {playlistPickerTrack && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setPlaylistPickerTrack(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add to Playlist"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl kafal-surface border border-[var(--border-ink)] shadow-2xl p-5 space-y-4 animate-fade-in-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                  Add to Playlist
                </p>
                <h3 className="font-display font-extrabold text-base kafal-text-primary truncate mt-0.5">
                  {customSongNames[playlistPickerTrack.id] ||
                    parseTrackEntities(playlistPickerTrack).cleanTitle ||
                    playlistPickerTrack.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPlaylistPickerTrack(null)}
                aria-label="Close Add to Playlist dialog"
                className="w-8 h-8 rounded-full kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {customPlaylists.length > 0 ? (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {customPlaylists.map((pl) => {
                  const included = pl.trackIds.includes(playlistPickerTrack.id);
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() =>
                        onToggleTrackInPlaylist(pl.id, playlistPickerTrack.id)
                      }
                      className={`w-full min-h-[44px] px-3.5 py-2 rounded-2xl border flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        included
                          ? 'bg-[var(--bg-active-card)] border-[var(--accent-primary)]'
                          : 'bg-[var(--bg-elevated)]/70 border-[var(--border-hairline)] hover:border-[var(--border-ink)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold kafal-text-primary truncate">
                          {pl.name}
                        </p>
                        <p className="text-[11px] kafal-text-muted kafal-tabular">
                          {pl.trackIds.length}{' '}
                          {pl.trackIds.length === 1 ? 'song' : 'songs'}
                        </p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                          included
                            ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c161d]'
                            : 'border border-[var(--border-ink)]'
                        }`}
                      >
                        {included && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs kafal-text-secondary">
                Create your first custom playlist below to save this track.
              </p>
            )}

            <form
              onSubmit={handleQuickCreatePlaylistForTrack}
              className="pt-3 border-t border-[var(--border-hairline)] flex items-center gap-2"
            >
              <input
                type="text"
                value={quickPlaylistName}
                onChange={(e) => setQuickPlaylistName(e.target.value)}
                placeholder="New playlist name..."
                maxLength={60}
                className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              />
              <button
                type="submit"
                disabled={!quickPlaylistName.trim()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl kafal-btn-primary text-xs font-bold inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: RENAME SONG (Custom Display Title Override)               */}
      {/* ================================================================ */}
      {renameSongTrack && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setRenameSongTrack(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Rename Song"
            onSubmit={handleSaveRenameSong}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl kafal-surface border border-[var(--border-ink)] shadow-2xl p-5 space-y-4 animate-fade-in-up"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                  Custom Display Title
                </p>
                <h3 className="font-display font-extrabold text-base kafal-text-primary mt-0.5">
                  Rename Song
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRenameSongTrack(null)}
                aria-label="Close Rename Song dialog"
                className="w-8 h-8 rounded-full kafal-elevated flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="vault-rename-song-input"
                className="text-xs font-semibold kafal-text-secondary block"
              >
                Display title (saved locally &amp; included in backups)
              </label>
              <input
                id="vault-rename-song-input"
                type="text"
                value={renameSongDraft}
                onChange={(e) => setRenameSongDraft(e.target.value)}
                maxLength={100}
                autoFocus
                placeholder="Enter custom song title..."
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm font-semibold kafal-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
              {customSongNames[renameSongTrack.id] ? (
                <button
                  type="button"
                  onClick={() => {
                    onRenameSong(renameSongTrack.id, null);
                    setRenameSongTrack(null);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRenameSongTrack(null)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!renameSongDraft.trim()}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl kafal-btn-primary text-xs font-bold disabled:opacity-45 cursor-pointer kafal-press"
                >
                  Save Title
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
