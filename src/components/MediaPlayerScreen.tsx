import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Disc3,
  Film,
  Folder,
  FolderPlus,
  Heart,
  HelpCircle,
  ListMusic,
  Music,
  Play,
  Plus,
  Search,
  Sliders,
  Trash2,
  Upload,
  X,
  XCircle,
  AlertTriangle,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  CodecSupportEntry,
  ImportProgress,
  LocalMediaItem,
  LocalMediaPlaylist,
  clearLocalMediaLibrary,
  deleteLocalMediaItem,
  deleteLocalPlaylist,
  formatDurationClock,
  formatFileSize,
  formatResolutionLabel,
  importLocalMediaFiles,
  loadAllLocalMediaItems,
  loadAllThumbnailsMap,
  loadLocalPlaylists,
  probeMediaCodecSupport,
  registerSessionFile,
  saveLocalMediaItem,
  saveLocalPlaylist,
} from '../utils/localMediaLibrary';
import { getMediaPlatformLabel } from '../utils/nativeMediaBridge';
import { ImmersiveVideoPlayer } from './ImmersiveVideoPlayer';
import { LocalAudioPlayerModal } from './LocalAudioPlayerModal';

type MediaMode = 'music' | 'video';
type MusicSourceMode = 'streaming' | 'local';
type AudioSection = 'all' | 'recent' | 'most' | 'favorites' | 'albums' | 'artists' | 'folders' | 'playlists';
type VideoSection = 'all' | 'continue' | 'recent' | 'favorites' | 'folders' | 'imported';

interface MediaPlayerScreenProps {
  /** Existing VaultScreen JSX preserved verbatim so zero saved streaming data is lost. */
  vaultContent: React.ReactNode;
  /** Optional externally triggered focus mode (e.g. legacy #vault route opens Music -> Streaming & Saved). */
  preferredFocus?: { mode: MediaMode; musicSource?: MusicSourceMode; nonce: number } | null;
  /** Open the app's global equalizer shortcut when user taps EQ with no local song playing. */
  onOpenGlobalEqualizer?: () => void;
}

const PAGE_SIZE = 60;

export const MediaPlayerScreen: React.FC<MediaPlayerScreenProps> = ({
  vaultContent,
  preferredFocus,
  onOpenGlobalEqualizer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<MediaMode>('music');
  const [musicSource, setMusicSource] = useState<MusicSourceMode>('local');
  const [audioSection, setAudioSection] = useState<AudioSection>('all');
  const [videoSection, setVideoSection] = useState<VideoSection>('all');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Local media state
  const [items, setItems] = useState<LocalMediaItem[]>([]);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [playlists, setPlaylists] = useState<LocalMediaPlaylist[]>([]);
  const [loading, setLoading] = useState(true);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Modals / Sheets
  const [showDecoderInfo, setShowDecoderInfo] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [addingPlaylist, setAddingPlaylist] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [audioQueueIds, setAudioQueueIds] = useState<string[]>([]);
  const [audioQueueIndex, setAudioQueueIndex] = useState<number>(0);

  const codecMatrix = useMemo<CodecSupportEntry[]>(() => probeMediaCodecSupport(), []);
  const platformLabel = useMemo(() => getMediaPlatformLabel(), []);

  // Honor external focus hints (e.g. legacy #vault route)
  useEffect(() => {
    if (!preferredFocus) return;
    setMode(preferredFocus.mode);
    if (preferredFocus.musicSource) setMusicSource(preferredFocus.musicSource);
  }, [preferredFocus?.nonce]);

  // Load IndexedDB media metadata & cached thumbnails once on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedItems, loadedThumbs, loadedPlaylists] = await Promise.all([
        loadAllLocalMediaItems(),
        loadAllThumbnailsMap(),
        loadLocalPlaylists(),
      ]);
      if (!active) return;
      setItems(loadedItems);
      setThumbnails(loadedThumbs);
      setPlaylists(loadedPlaylists);
      setLoading(false);
      // If user has no local items yet, default smoothly to streaming Vault so they immediately see their saved music
      if (loadedItems.length === 0 && !preferredFocus) {
        setMusicSource('streaming');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Reset pagination when changing filters
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [mode, musicSource, audioSection, videoSection, selectedFolder, selectedGroup, searchQuery, selectedPlaylistId]);

  const showToast = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const handleImportFiles = async (fileList: FileList | null, fallbackFolder?: string) => {
    if (!fileList || fileList.length === 0) return;
    setImportProgress({ done: 0, total: fileList.length, currentName: fileList[0]?.name || '' });
    try {
      const result = await importLocalMediaFiles(fileList, items, {
        fallbackFolder,
        onProgress: setImportProgress,
      });
      setItems(result.items);
      if (Object.keys(result.newThumbnails).length > 0) {
        setThumbnails((prev) => ({ ...prev, ...result.newThumbnails }));
      }
      const addedAudio = result.items.some((i) => i.kind === 'audio' && i.hasSessionFile);
      const addedVideo = result.items.some((i) => i.kind === 'video' && i.hasSessionFile);
      if (result.importedCount > 0 || result.relinkedCount > 0) {
        const parts: string[] = [];
        if (result.importedCount > 0) parts.push(`${result.importedCount} added`);
        if (result.relinkedCount > 0) parts.push(`${result.relinkedCount} relinked`);
        if (result.skippedCount > 0) parts.push(`${result.skippedCount} skipped`);
        showToast(parts.join(' · '));
        if (mode === 'music' && addedAudio) setMusicSource('local');
        else if (mode === 'video' && !addedVideo && addedAudio) {
          setMode('music');
          setMusicSource('local');
        }
      } else {
        showToast('No supported audio or video files detected.');
      }
    } finally {
      setImportProgress(null);
    }
  };

  const handleAttachMissingFile = useCallback(
    async (target: LocalMediaItem, file: File) => {
      registerSessionFile(target.id, file);
      setItems((prev) =>
        prev.map((it) => (it.id === target.id ? { ...it, hasSessionFile: true } : it))
      );
      showToast(`Relinked ${file.name}`);
    },
    [showToast]
  );

  const handleProgress = useCallback(
    (itemId: string, posSec: number, durationSec: number, markPlayed = false) => {
      setItems((prev) => {
        let updatedItem: LocalMediaItem | null = null;
        const next = prev.map((it) => {
          if (it.id !== itemId) return it;
          const nextDur = durationSec > 0 ? durationSec : it.durationSec;
          const completed = nextDur > 0 && posSec >= nextDur * 0.94;
          const patched: LocalMediaItem = {
            ...it,
            durationSec: nextDur,
            playbackPosSec: completed ? 0 : Math.max(0, posSec),
            lastPlayedAt: Date.now(),
            playCount: markPlayed || completed ? it.playCount + 1 : it.playCount,
          };
          updatedItem = patched;
          return patched;
        });
        if (updatedItem) {
          void saveLocalMediaItem(updatedItem);
        }
        return next;
      });
    },
    []
  );

  const handleToggleFavorite = useCallback((itemId: string) => {
    setItems((prev) => {
      let updated: LocalMediaItem | null = null;
      const next = prev.map((it) => {
        if (it.id !== itemId) return it;
        updated = { ...it, favorite: !it.favorite };
        return updated;
      });
      if (updated) void saveLocalMediaItem(updated);
      return next;
    });
  }, []);

  const handleUpdateMeta = useCallback(
    (itemId: string, patch: Partial<Pick<LocalMediaItem, 'title' | 'artist' | 'album' | 'lyrics'>>) => {
      setItems((prev) => {
        let updated: LocalMediaItem | null = null;
        const next = prev.map((it) => {
          if (it.id !== itemId) return it;
          updated = { ...it, ...patch };
          return updated;
        });
        if (updated) void saveLocalMediaItem(updated);
        return next;
      });
      showToast('Updated metadata');
    },
    [showToast]
  );

  const handleDeleteItem = useCallback(
    async (itemId: string) => {
      await deleteLocalMediaItem(itemId);
      setItems((prev) => prev.filter((it) => it.id !== itemId));
      setAudioQueueIds((prev) => prev.filter((id) => id !== itemId));
      if (activeVideoId === itemId) setActiveVideoId(null);
      showToast('Removed from Media Player library');
    },
    [activeVideoId, showToast]
  );

  const handleClearLibrary = async () => {
    await clearLocalMediaLibrary();
    setItems([]);
    setThumbnails({});
    setConfirmClear(false);
    setAudioQueueIds([]);
    setActiveVideoId(null);
    showToast('Cleared local media index');
  };

  const handleCreatePlaylist = async () => {
    const clean = newPlaylistName.trim();
    if (!clean) return;
    const pl: LocalMediaPlaylist = {
      id: `lpl_${Date.now()}`,
      name: clean,
      itemIds: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveLocalPlaylist(pl);
    setPlaylists((prev) => [pl, ...prev]);
    setNewPlaylistName('');
    setAddingPlaylist(false);
    setSelectedPlaylistId(pl.id);
    showToast(`Created playlist "${clean}"`);
  };

  const handleAddToPlaylist = async (plId: string, itemId: string) => {
    const target = playlists.find((p) => p.id === plId);
    if (!target) return;
    if (target.itemIds.includes(itemId)) {
      showToast('Already in playlist');
      return;
    }
    const updated: LocalMediaPlaylist = {
      ...target,
      itemIds: [...target.itemIds, itemId],
      updatedAt: Date.now(),
    };
    await saveLocalPlaylist(updated);
    setPlaylists((prev) => prev.map((p) => (p.id === plId ? updated : p)));
    showToast(`Added to ${target.name}`);
  };

  const handleDeletePlaylist = async (plId: string) => {
    await deleteLocalPlaylist(plId);
    setPlaylists((prev) => prev.filter((p) => p.id !== plId));
    if (selectedPlaylistId === plId) setSelectedPlaylistId(null);
  };

  // Partition audio & video
  const audioItems = useMemo(() => items.filter((i) => i.kind === 'audio'), [items]);
  const videoItems = useMemo(() => items.filter((i) => i.kind === 'video'), [items]);

  const query = searchQuery.trim().toLowerCase();

  const matchesQuery = useCallback(
    (it: LocalMediaItem) => {
      if (!query) return true;
      return (
        it.title.toLowerCase().includes(query) ||
        it.artist.toLowerCase().includes(query) ||
        it.album.toLowerCase().includes(query) ||
        it.folder.toLowerCase().includes(query) ||
        it.codecLabel.toLowerCase().includes(query)
      );
    },
    [query]
  );

  const filteredAudio = useMemo(() => {
    let list = audioItems.filter(matchesQuery);
    if (audioSection === 'recent') {
      list = list.filter((i) => i.lastPlayedAt > 0).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (audioSection === 'most') {
      list = list.filter((i) => i.playCount > 0).sort((a, b) => b.playCount - a.playCount);
    } else if (audioSection === 'favorites') {
      list = list.filter((i) => i.favorite);
    } else if (audioSection === 'folders' && selectedFolder) {
      list = list.filter((i) => i.folder === selectedFolder);
    } else if (audioSection === 'albums' && selectedGroup) {
      list = list.filter((i) => i.album === selectedGroup);
    } else if (audioSection === 'artists' && selectedGroup) {
      list = list.filter((i) => i.artist === selectedGroup);
    } else if (audioSection === 'playlists' && selectedPlaylistId) {
      const pl = playlists.find((p) => p.id === selectedPlaylistId);
      const idSet = new Set(pl?.itemIds || []);
      list = list.filter((i) => idSet.has(i.id));
    }
    return list;
  }, [audioItems, audioSection, matchesQuery, playlists, selectedFolder, selectedGroup, selectedPlaylistId]);

  const filteredVideos = useMemo(() => {
    let list = videoItems.filter(matchesQuery);
    if (videoSection === 'continue') {
      list = list
        .filter((i) => i.playbackPosSec > 3 && (i.durationSec === 0 || i.playbackPosSec < i.durationSec * 0.94))
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (videoSection === 'recent') {
      list = list.filter((i) => i.lastPlayedAt > 0).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (videoSection === 'favorites') {
      list = list.filter((i) => i.favorite);
    } else if (videoSection === 'folders' && selectedFolder) {
      list = list.filter((i) => i.folder === selectedFolder);
    } else if (videoSection === 'imported') {
      list = list.filter((i) => (i.sourceLabel || i.folder).toLowerCase().includes('download') || i.folder === 'Imported' || i.folder === 'Videos');
    }
    return list;
  }, [videoItems, videoSection, matchesQuery]);

  const continueWatching = useMemo(
    () =>
      videoItems
        .filter((i) => i.playbackPosSec > 3 && (i.durationSec === 0 || i.playbackPosSec < i.durationSec * 0.94))
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
        .slice(0, 8),
    [videoItems]
  );

  const audioGroups = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of audioItems) {
      const key =
        audioSection === 'albums'
          ? it.album
          : audioSection === 'artists'
            ? it.artist
            : it.folder;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [audioItems, audioSection]);

  const videoFolders = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of videoItems) {
      map.set(it.folder, (map.get(it.folder) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [videoItems]);

  const openAudioQueue = (list: LocalMediaItem[], startItem: LocalMediaItem) => {
    const idx = list.findIndex((i) => i.id === startItem.id);
    setAudioQueueIds(list.map((i) => i.id));
    setAudioQueueIndex(idx >= 0 ? idx : 0);
  };

  const audioQueueItems = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return audioQueueIds.map((id) => byId.get(id)).filter((x): x is LocalMediaItem => Boolean(x));
  }, [audioQueueIds, items]);

  const activeVideoItem = useMemo(
    () => videoItems.find((i) => i.id === activeVideoId) || null,
    [videoItems, activeVideoId]
  );

  const openNextVideo = () => {
    if (!activeVideoItem) return;
    const idx = filteredVideos.findIndex((v) => v.id === activeVideoItem.id);
    if (idx >= 0 && idx < filteredVideos.length - 1) {
      setActiveVideoId(filteredVideos[idx + 1].id);
    }
  };

  return (
    <div className="min-h-full pb-36 pt-2 text-[var(--text-primary)]">
      {/* Hidden Import Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,video/*,.mkv,.avi,.mov,.flv,.mpeg,.mpg,.ts,.3gp,.m4v,.flac,.ogg,.opus,.wma,.aiff,.alac,.ape,.ac3,.dts,.dsf,.dff"
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files, 'Imported');
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        className="hidden"
        onChange={(e) => {
          void handleImportFiles(e.target.files, 'Folder');
          e.target.value = '';
        }}
      />

      {/* Top Header */}
      <header className="px-4 sm:px-6 pt-3 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-[var(--text-primary)] via-purple-400 to-pink-400 bg-clip-text text-transparent">
                Media Player
              </h1>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
              {items.length > 0
                ? `${audioItems.length} local songs · ${videoItems.length} videos · Streaming Vault preserved`
                : 'Streaming Vault, local audio & video in one deck'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((s) => !s)}
              className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center hover:border-purple-400/50 transition"
              aria-label="Search local media"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowDecoderInfo(true)}
              className="w-9 h-9 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center hover:border-purple-400/50 transition"
              aria-label="Decoder & codec info"
              title="Codec & decoder compatibility"
            >
              <Cpu className="w-4 h-4 text-purple-400" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (audioItems.length > 0) {
                  openAudioQueue(audioItems, audioItems[0]);
                } else {
                  onOpenGlobalEqualizer?.();
                }
              }}
              className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-600/25 to-pink-500/25 border border-purple-400/40 flex items-center justify-center hover:border-pink-400/60 transition"
              aria-label="Open Equalizer"
              title="Equalizer & DSP"
            >
              <Sliders className="w-4 h-4 text-pink-400" />
            </button>
          </div>
        </div>

        {/* Inline Search */}
        {searchOpen && (
          <div className="mt-3 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search local songs, videos, folders, or codecs..."
              className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-purple-400/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Primary Music / Video Segmented Switch */}
        <div className="mt-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex rounded-2xl p-1 bg-[var(--bg-card)] border border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setMode('music')}
              className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                mode === 'music'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              Music
            </button>
            <button
              type="button"
              onClick={() => setMode('video')}
              className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                mode === 'video'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Video
              {videoItems.length > 0 && (
                <span className="text-[10px] opacity-80">({videoItems.length})</span>
              )}
            </button>
          </div>

          {/* Import Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Upload className="w-3.5 h-3.5 text-purple-400" />
              Add Files
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-pink-400/50 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <FolderPlus className="w-3.5 h-3.5 text-pink-400" />
              Scan Folder
            </button>
          </div>
        </div>

        {/* Import Progress Bar */}
        {importProgress && (
          <div className="mt-3 rounded-xl bg-purple-500/10 border border-purple-400/30 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="truncate">
                Scanning {importProgress.done}/{importProgress.total}: {importProgress.currentName}
              </span>
              <span className="font-mono text-purple-300">
                {Math.round((importProgress.done / Math.max(1, importProgress.total)) * 100)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all"
                style={{ width: `${(importProgress.done / Math.max(1, importProgress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Toast Banner */}
        {statusBanner && (
          <div className="mt-3 rounded-xl bg-gradient-to-r from-purple-600/20 to-pink-500/20 border border-purple-400/35 px-3.5 py-2 text-xs font-semibold flex items-center justify-between">
            <span>{statusBanner}</span>
            <button type="button" onClick={() => setStatusBanner(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* MUSIC MODE */}
      {mode === 'music' && (
        <div>
          {/* Clean Source Split: Streaming & Saved Vault vs Local Device Music */}
          <div className="px-4 sm:px-6 mb-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMusicSource('streaming')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border transition ${
                musicSource === 'streaming'
                  ? 'bg-purple-500/15 border-purple-400/50 text-purple-300'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Streaming &amp; Saved
            </button>
            <button
              type="button"
              onClick={() => setMusicSource('local')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border transition ${
                musicSource === 'local'
                  ? 'bg-pink-500/15 border-pink-400/50 text-pink-300'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]'
              }`}
            >
              <Disc3 className="w-3.5 h-3.5" />
              Local Music ({audioItems.length})
            </button>
          </div>

          {musicSource === 'streaming' ? (
            <div>{vaultContent}</div>
          ) : (
            <div className="px-4 sm:px-6 space-y-4">
              {/* Sub-section Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {([
                  { id: 'all', label: 'All Songs' },
                  { id: 'recent', label: 'Recent' },
                  { id: 'most', label: 'Most Played' },
                  { id: 'favorites', label: 'Favorites' },
                  { id: 'albums', label: 'Albums' },
                  { id: 'artists', label: 'Artists' },
                  { id: 'folders', label: 'Folders' },
                  { id: 'playlists', label: 'Playlists' },
                ] as const).map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => {
                      setAudioSection(sec.id);
                      setSelectedFolder(null);
                      setSelectedGroup(null);
                      setSelectedPlaylistId(null);
                    }}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition border ${
                      audioSection === sec.id
                        ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-purple-400/45 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="py-16 text-center text-xs text-[var(--text-muted)]">Loading local library...</div>
              ) : audioItems.length === 0 ? (
                <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center space-y-4">
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-purple-600/25 to-pink-500/25 border border-purple-400/30 flex items-center justify-center">
                    <Music className="w-8 h-8 text-purple-300" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold">No local audio files yet</h3>
                    <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
                      Import MP3, FLAC, WAV, AAC, M4A, OGG, or Opus files from your device to play them with the 10-band equalizer, bass boost, A-B repeat, and synced .lrc lyrics.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg"
                    >
                      <Upload className="w-3.5 h-3.5" /> Import Audio Files
                    </button>
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      className="px-4 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-pink-400" /> Scan Folder
                    </button>
                  </div>
                </div>
              ) : audioSection === 'playlists' && !selectedPlaylistId ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">Local Playlists ({playlists.length})</h3>
                    <button
                      type="button"
                      onClick={() => setAddingPlaylist((v) => !v)}
                      className="px-3 py-1.5 rounded-full bg-purple-600/20 border border-purple-400/40 text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> New
                    </button>
                  </div>
                  {addingPlaylist && (
                    <div className="flex items-center gap-2">
                      <input
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="Playlist name..."
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreatePlaylist()}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold"
                      >
                        Create
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {playlists.map((pl) => (
                      <div
                        key={pl.id}
                        className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-3.5 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedPlaylistId(pl.id)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/30 to-pink-500/25 flex items-center justify-center shrink-0">
                            <ListMusic className="w-5 h-5 text-purple-300" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">{pl.name}</div>
                            <div className="text-xs text-[var(--text-muted)]">{pl.itemIds.length} songs</div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeletePlaylist(pl.id)}
                          className="p-2 text-[var(--text-muted)] hover:text-pink-400"
                          aria-label="Delete playlist"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (audioSection === 'folders' && !selectedFolder) ||
                ((audioSection === 'albums' || audioSection === 'artists') && !selectedGroup) ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {audioGroups.map(([name, count]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        if (audioSection === 'folders') setSelectedFolder(name);
                        else setSelectedGroup(name);
                      }}
                      className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3.5 flex items-center gap-3 text-left transition"
                    >
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-500/20 flex items-center justify-center shrink-0">
                        {audioSection === 'folders' ? (
                          <Folder className="w-5 h-5 text-pink-300" />
                        ) : (
                          <Disc3 className="w-5 h-5 text-purple-300" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold truncate">{name}</div>
                        <div className="text-xs text-[var(--text-muted)]">{count} tracks</div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {(selectedFolder || selectedGroup || selectedPlaylistId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolder(null);
                        setSelectedGroup(null);
                        setSelectedPlaylistId(null);
                      }}
                      className="text-xs font-bold text-purple-400 mb-1 inline-flex items-center gap-1"
                    >
                      ← Back to {audioSection}
                    </button>
                  )}

                  {filteredAudio.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                      No tracks match this filter.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {filteredAudio.slice(0, visibleLimit).map((track) => (
                          <div
                            key={track.id}
                            className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/40 p-2.5 flex items-center gap-3 transition"
                          >
                            <button
                              type="button"
                              onClick={() => openAudioQueue(filteredAudio, track)}
                              className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-700/40 to-pink-600/30 flex items-center justify-center shrink-0"
                              aria-label={`Play ${track.title}`}
                            >
                              <Play className="w-4.5 h-4.5 text-white fill-white ml-0.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => openAudioQueue(filteredAudio, track)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="text-sm font-bold truncate">{track.title}</div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                {track.artist} · {track.codecLabel} · {formatFileSize(track.size)}
                                {!track.hasSessionFile ? ' · Re-link needed' : ''}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <span className="text-[11px] font-mono text-[var(--text-muted)] mr-1">
                                {formatDurationClock(track.durationSec)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(track.id)}
                                className="p-1.5"
                                aria-label="Favorite"
                              >
                                <Heart className={`w-4 h-4 ${track.favorite ? 'fill-pink-500 text-pink-500' : 'text-[var(--text-muted)]'}`} />
                              </button>
                              {playlists.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleAddToPlaylist(playlists[0].id, track.id)}
                                  className="p-1.5 text-[var(--text-muted)] hover:text-purple-400"
                                  title={`Add to ${playlists[0].name}`}
                                >
                                  <Plus className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteItem(track.id)}
                                className="p-1.5 text-[var(--text-muted)] hover:text-pink-400"
                                aria-label="Remove track"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {filteredAudio.length > visibleLimit && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((l) => l + PAGE_SIZE)}
                          className="w-full py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold hover:border-purple-400/50"
                        >
                          Show more ({filteredAudio.length - visibleLimit} remaining)
                        </button>
                      )}
                    </>
                  )}

                  {/* Footer Clear Local Index */}
                  {items.length > 0 && (
                    <div className="pt-4 flex justify-end">
                      {!confirmClear ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClear(true)}
                          className="text-[11px] font-semibold text-[var(--text-muted)] hover:text-pink-400"
                        >
                          Clear local media index
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[var(--text-muted)]">Remove indexed metadata?</span>
                          <button
                            type="button"
                            onClick={() => void handleClearLibrary()}
                            className="px-2.5 py-1 rounded-full bg-pink-500 text-white font-bold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClear(false)}
                            className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VIDEO MODE */}
      {mode === 'video' && (
        <div className="px-4 sm:px-6 space-y-5">
          {/* Continue Watching Strip */}
          {continueWatching.length > 0 && videoSection === 'all' && !query && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-pink-400" /> Continue Watching
                </h2>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {continueWatching.map((vid) => {
                  const pct = vid.durationSec > 0 ? Math.min(100, (vid.playbackPosSec / vid.durationSec) * 100) : 0;
                  const thumb = thumbnails[vid.id];
                  const res = formatResolutionLabel(vid.width, vid.height);
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setActiveVideoId(vid.id)}
                      className="w-[210px] shrink-0 rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-left transition"
                    >
                      <div className="relative aspect-video bg-gradient-to-br from-purple-900/50 via-zinc-900 to-pink-900/40 flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={vid.title} className="w-full h-full object-cover" />
                        ) : (
                          <Film className="w-8 h-8 text-white/35" />
                        )}
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                          {formatDurationClock(vid.durationSec)}
                        </span>
                        {res && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-purple-600/80 text-[9px] font-bold text-white">
                            {res}
                          </span>
                        )}
                        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                          <div className="h-full bg-gradient-to-r from-purple-500 to-pink-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-bold truncate">{vid.title}</div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate">
                          Resume {formatDurationClock(vid.playbackPosSec)} · {vid.codecLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Video Section Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {([
              { id: 'all', label: 'All Videos' },
              { id: 'continue', label: 'Continue Watching' },
              { id: 'recent', label: 'Recently Played' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'folders', label: 'Folders' },
              { id: 'imported', label: 'Imported' },
            ] as const).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setVideoSection(sec.id);
                  setSelectedFolder(null);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 border transition ${
                  videoSection === sec.id
                    ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-purple-400/45 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)]'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-16 text-center text-xs text-[var(--text-muted)]">Loading videos...</div>
          ) : videoItems.length === 0 ? (
            <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center space-y-4">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-purple-600/25 to-pink-500/25 border border-pink-400/30 flex items-center justify-center">
                <Film className="w-8 h-8 text-pink-300" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">No local videos yet</h3>
                <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
                  Add MP4, WebM, MOV, M4V, MKV, or other video files to watch in full screen with swipe brightness/volume/seek gestures, aspect/zoom controls, Picture-in-Picture, and SRT/VTT/ASS subtitles.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg"
                >
                  <Upload className="w-3.5 h-3.5" /> Import Videos
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="px-4 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-bold flex items-center gap-1.5"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-pink-400" /> Scan Folder
                </button>
              </div>
            </div>
          ) : videoSection === 'folders' && !selectedFolder ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {videoFolders.map(([folder, count]) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setSelectedFolder(folder)}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3.5 flex items-center gap-3 text-left transition"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-500/20 flex items-center justify-center shrink-0">
                    <Folder className="w-5 h-5 text-pink-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{folder}</div>
                    <div className="text-xs text-[var(--text-muted)]">{count} videos</div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {selectedFolder && (
                <button
                  type="button"
                  onClick={() => setSelectedFolder(null)}
                  className="text-xs font-bold text-purple-400"
                >
                  ← Back to Folders
                </button>
              )}

              {filteredVideos.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  No videos match this filter.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {filteredVideos.slice(0, visibleLimit).map((vid) => {
                      const thumb = thumbnails[vid.id];
                      const res = formatResolutionLabel(vid.width, vid.height);
                      const pct = vid.durationSec > 0 ? Math.min(100, (vid.playbackPosSec / vid.durationSec) * 100) : 0;
                      return (
                        <div
                          key={vid.id}
                          className="rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 transition flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveVideoId(vid.id)}
                            className="relative aspect-video bg-gradient-to-br from-purple-900/50 via-zinc-900 to-pink-900/40 flex items-center justify-center w-full"
                          >
                            {thumb ? (
                              <img src={thumb} alt={vid.title} className="w-full h-full object-cover" />
                            ) : (
                              <Film className="w-9 h-9 text-white/30" />
                            )}
                            <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                              {formatDurationClock(vid.durationSec)}
                            </span>
                            {res && (
                              <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-purple-600/85 text-[9px] font-bold text-white">
                                {res}
                              </span>
                            )}
                            {pct > 1 && (
                              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                                <div
                                  className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </button>

                          <div className="p-3 flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveVideoId(vid.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="text-sm font-bold truncate leading-snug">{vid.title}</div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                {vid.codecLabel} · {formatFileSize(vid.size)}
                                {!vid.hasSessionFile ? ' · Re-link needed' : ''}
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(vid.id)}
                                className="p-1.5"
                                aria-label="Favorite video"
                              >
                                <Heart className={`w-4 h-4 ${vid.favorite ? 'fill-pink-500 text-pink-500' : 'text-[var(--text-muted)]'}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteItem(vid.id)}
                                className="p-1.5 text-[var(--text-muted)] hover:text-pink-400"
                                aria-label="Delete video"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {filteredVideos.length > visibleLimit && (
                    <button
                      type="button"
                      onClick={() => setVisibleLimit((l) => l + PAGE_SIZE)}
                      className="w-full py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold"
                    >
                      Show more ({filteredVideos.length - visibleLimit} remaining)
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Codec / Decoder Compatibility Sheet */}
      {showDecoderInfo && (
        <div
          className="fixed inset-0 z-[1100] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowDecoderInfo(false)}
        >
          <div
            className="w-full sm:max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-3xl bg-[#110D1B] border border-white/15 text-white flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Cpu className="w-4.5 h-4.5 text-purple-400" />
                  Decoder &amp; Codec Support
                </h3>
                <p className="text-[11px] text-white/55 mt-0.5">{platformLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDecoderInfo(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              <div className="rounded-2xl bg-purple-500/10 border border-purple-400/25 p-3 text-[11px] text-purple-100 leading-relaxed flex items-start gap-2">
                <HelpCircle className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                <span>
                  This report probes your active engine live via <code className="text-pink-300">canPlayType()</code>. Formats marked <strong>Native Needed</strong> require an Android build packaged with ExoPlayer/FFmpeg decoders. Browser DSP does not provide bit-perfect hardware bypass.
                </span>
              </div>

              {(['audio', 'video'] as const).map((kind) => (
                <div key={kind} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/55">
                    {kind === 'audio' ? 'Audio Formats' : 'Video Containers / Codecs'}
                  </h4>
                  <div className="space-y-1.5">
                    {codecMatrix
                      .filter((c) => c.kind === kind)
                      .map((entry) => (
                        <div
                          key={`${entry.kind}_${entry.format}`}
                          className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold">{entry.format}</div>
                            <div className="text-[10px] text-white/50 truncate">{entry.note}</div>
                          </div>
                          {entry.status === 'supported' && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Supported
                            </span>
                          )}
                          {entry.status === 'partial' && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> Partial
                            </span>
                          )}
                          {entry.status === 'unsupported' && (
                            <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-300 text-[10px] font-bold">
                              <XCircle className="w-3 h-3" /> Native Needed
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Immersive Video Player */}
      {activeVideoItem && (
        <ImmersiveVideoPlayer
          item={activeVideoItem}
          onClose={() => setActiveVideoId(null)}
          onProgress={handleProgress}
          onNext={openNextVideo}
          onAttachMissingFile={handleAttachMissingFile}
        />
      )}

      {/* Dedicated Pro Local Audio Player + 10-Band EQ Modal */}
      {audioQueueItems.length > 0 && audioQueueItems[audioQueueIndex] && (
        <LocalAudioPlayerModal
          queue={audioQueueItems}
          currentIndex={audioQueueIndex}
          onSelectIndex={setAudioQueueIndex}
          onClose={() => setAudioQueueIds([])}
          onToggleFavorite={handleToggleFavorite}
          onProgress={handleProgress}
          onUpdateMeta={handleUpdateMeta}
          onAttachMissingFile={handleAttachMissingFile}
        />
      )}
    </div>
  );
};
