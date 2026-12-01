import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Download,
  Edit3,
  Heart,
  History,
  ListMusic,
  ListPlus,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shuffle,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { Album, ArtistProfile, Track } from '../data/tracks';
import { CuratedPlaylist } from '../data/cultureAndMediaData';
import {
  getArtistLanguageLabel,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import { TrackArtwork } from './TrackArtwork';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { CuratedPlaylistsList } from './CuratedPlaylistsList';
import { AlbumView } from './AlbumView';

export type VaultSubTab = 'liked' | 'playlists' | 'artists' | 'history';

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
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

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
  const displayArtist = parsed.primaryArtist || track.artist || 'Unknown Artist';
  const languageBadge = getTrackLanguageLabel(track);

  return (
    <div
      className={`group relative flex items-center gap-3 px-2.5 py-2.5 rounded-2xl transition-colors ${
        isCurrent
          ? 'bg-[var(--bg-active-card)]'
          : 'hover:bg-[var(--bg-elevated)]/75'
      }`}
    >
      {/* Main Tap Area: 48x48 Square Cover Art + Sanitized Title + Artist + Subtle Language Badge */}
      <button
        type="button"
        onClick={onPlay}
        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-xl"
      >
        <div className="relative w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)]">
          <TrackArtwork
            trackId={track.id}
            videoId={track.youtubeId}
            thumbnailUrl={track.thumbnailUrl}
            region={track.region}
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
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showOfflinePanel, setShowOfflinePanel] = useState(false);

  // Create custom playlist inline state
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');

  // Expanded & inline-renaming custom playlist state
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string | null>(
    null
  );
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(
    null
  );
  const [renamePlaylistDraft, setRenamePlaylistDraft] = useState('');

  // Modal state for "Add to Playlist" and "Rename Song"
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<Track | null>(
    null
  );
  const [quickPlaylistName, setQuickPlaylistName] = useState('');

  const [renameSongTrack, setRenameSongTrack] = useState<Track | null>(null);
  const [renameSongDraft, setRenameSongDraft] = useState('');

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

  const filteredLikedTracks = useMemo(
    () => likedTracks.filter(matchesTrackQuery),
    [likedTracks, normalizedQuery, customSongNames]
  );

  const filteredRecentTracks = useMemo(
    () => recentlyPlayedTracks.filter(matchesTrackQuery),
    [recentlyPlayedTracks, normalizedQuery, customSongNames]
  );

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
      id: 'playlists',
      label: 'Playlists & Mixes',
      count: customPlaylists.length + curatedPlaylists.length,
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
    <div className="space-y-4 animate-fade-in-up">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
            Personal Library
          </p>
          <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
            Your Vault
          </h2>
        </div>

        {/* Compact Offline Stash Toggle & CC Sync Pill */}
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

      {/* Segmented 4-Tab Bar (Liked Songs · Playlists & Mixes · Followed Artists · Recently Played) */}
      <div
        role="tablist"
        aria-label="Vault library sections"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)]"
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
          placeholder="Filter Vault songs, playlists, artists, or history..."
          aria-label="Filter Vault library items"
          className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear Vault search"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center kafal-text-muted hover:kafal-text-primary cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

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
                  Tap the heart icon on any track in Explore or Now Playing to save it to your personal Vault.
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
                <p className="text-xs font-semibold kafal-text-secondary kafal-tabular">
                  {filteredLikedTracks.length}{' '}
                  {filteredLikedTracks.length === 1
                    ? 'liked song'
                    : 'liked songs'}
                </p>
                <div className="flex items-center gap-2">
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
                    : 'Create a playlist above or tap ⋮ → Add to Playlist on any song in your Vault.'}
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
                {filteredCustomPlaylists.map((pl) => {
                  const plTracks = pl.trackIds
                    .map((id) => trackById.get(id))
                    .filter((t): t is Track => Boolean(t));
                  const isExpanded = expandedPlaylistId === pl.id;
                  const isRenaming = renamingPlaylistId === pl.id;
                  const leadTrack = plTracks[0] || null;

                  return (
                    <div
                      key={pl.id}
                      className="kafal-card rounded-3xl p-4 space-y-3"
                    >
                      <div className="flex items-start gap-3">
                        {/* 48x48 Square Playlist Thumbnail */}
                        <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] flex items-center justify-center">
                          {leadTrack ? (
                            <TrackArtwork
                              trackId={leadTrack.id}
                              videoId={leadTrack.youtubeId}
                              thumbnailUrl={leadTrack.thumbnailUrl}
                              region={leadTrack.region}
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
                              <h4 className="font-display font-bold text-[15px] kafal-text-primary truncate">
                                {pl.name}
                              </h4>
                              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full kafal-feature-pill kafal-tabular shrink-0">
                                {plTracks.length}{' '}
                                {plTracks.length === 1 ? 'song' : 'songs'}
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
                        <div className="flex items-center gap-2">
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

                      {/* Expanded Tracklist Inside Custom Playlist */}
                      {isExpanded && (
                        <div className="pt-1 border-t border-[var(--border-hairline)]">
                          {plTracks.length === 0 ? (
                            <p className="text-xs kafal-text-muted py-4 text-center">
                              This playlist has no songs yet. Use the ⋮ menu on any song to add it here.
                            </p>
                          ) : (
                            <div className="divide-y divide-[var(--border-hairline)]">
                              {plTracks.map((track) => (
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
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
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
                  Follow your favorite vocalists and bands to keep their mixes and discographies right here in your Vault.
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
