import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Cpu,
  Disc3,
  Download,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Heart,
  HelpCircle,
  ListMusic,
  ListPlus,
  Music,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings2,
  Sliders,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { Track } from '../data/tracks';
import { CatalogAlbum } from '../utils/albumGroupingEngine';
import { SavedCustomPlaylist } from './VaultScreen';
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
import {
  NativeMediaPermissions,
  checkLocalMediaPermissions,
  getMediaPlatformLabel,
  isNativeAndroidMediaAvailable,
  requestLocalMediaPermissions,
} from '../utils/nativeMediaBridge';
import { ImmersiveVideoPlayer } from './ImmersiveVideoPlayer';
import { LocalAudioPlayerModal } from './LocalAudioPlayerModal';
import { TrackArtwork } from './TrackArtwork';

export interface MediaPlayerFocus {
  mode: 'music' | 'video';
  musicSource?: 'streaming' | 'local';
  nonce: number;
}

export interface StreamingMusicLibraryProps {
  recentTracks: Track[];
  likedTracks: Track[];
  recommendedTracks: Track[];
  downloadedTracks: Track[];
  savedAlbums: CatalogAlbum[];
  playlists: SavedCustomPlaylist[];
  allTracks: Track[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onPlayAlbum: (album: CatalogAlbum) => void;
  onOpenAlbum: (album: CatalogAlbum) => void;
  onPlayPlaylist: (playlist: SavedCustomPlaylist, tracks: Track[]) => void;
  onGoToExplore: () => void;
}

interface MediaPlayerScreenProps {
  preferredFocus?: MediaPlayerFocus | null;
  streamingLibrary?: StreamingMusicLibraryProps;
  onOpenGlobalEqualizer?: () => void;
}

type PrimaryMode = 'music' | 'video';
type MusicSource = 'local' | 'streaming';
type AudioSection =
  | 'all'
  | 'albums'
  | 'artists'
  | 'folders'
  | 'recent'
  | 'most'
  | 'favorites'
  | 'playlists';
type VideoSection =
  | 'all'
  | 'folders'
  | 'recent'
  | 'continue'
  | 'favorites'
  | 'downloads';

const PAGE_SIZE = 40;
const MODE_STORAGE_KEY = 'kafal_media_player_state_v2';

function readPersistedPlayerMode(): { mode: PrimaryMode; musicSource: MusicSource } {
  try {
    const raw = localStorage.getItem(MODE_STORAGE_KEY);
    if (!raw) return { mode: 'music', musicSource: 'local' };
    const parsed = JSON.parse(raw) as Partial<{ mode: PrimaryMode; musicSource: MusicSource }>;
    return {
      mode: parsed.mode === 'video' ? 'video' : 'music',
      musicSource: parsed.musicSource === 'streaming' ? 'streaming' : 'local',
    };
  } catch {
    return { mode: 'music', musicSource: 'local' };
  }
}

export const MediaPlayerScreen: React.FC<MediaPlayerScreenProps> = ({
  preferredFocus,
  streamingLibrary,
  onOpenGlobalEqualizer,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const scanCanceledRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const initialModeState = useMemo(() => readPersistedPlayerMode(), []);
  const [mode, setMode] = useState<PrimaryMode>(initialModeState.mode);
  const [musicSource, setMusicSource] = useState<MusicSource>(
    initialModeState.musicSource
  );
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
  const [permissions, setPermissions] = useState<NativeMediaPermissions | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  // Sheets & modals
  const [showMediaSettings, setShowMediaSettings] = useState(false);
  const [showDecoderInfo, setShowDecoderInfo] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [addingPlaylist, setAddingPlaylist] = useState(false);
  const [playlistPickerTrackId, setPlaylistPickerTrackId] = useState<string | null>(null);
  const [pickerNewPlaylistName, setPickerNewPlaylistName] = useState('');
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [audioQueueIds, setAudioQueueIds] = useState<string[]>([]);
  const [audioQueueIndex, setAudioQueueIndex] = useState<number>(0);

  const isNativeAndroid = useMemo(() => isNativeAndroidMediaAvailable(), []);
  const codecMatrix = useMemo<CodecSupportEntry[]>(() => probeMediaCodecSupport(), []);
  const platformLabel = useMemo(() => getMediaPlatformLabel(), []);

  // Persist mode & source selection
  useEffect(() => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, JSON.stringify({ mode, musicSource }));
    } catch {
      // ignore storage quota
    }
  }, [mode, musicSource]);

  // Honor external focus hints (e.g. from Profile shortcuts)
  useEffect(() => {
    if (!preferredFocus) return;
    setMode(preferredFocus.mode);
    if (preferredFocus.musicSource) setMusicSource(preferredFocus.musicSource);
  }, [preferredFocus?.nonce, preferredFocus]);

  // Load IndexedDB media metadata, cached thumbnails & permissions once on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const [loadedItems, loadedThumbs, loadedPlaylists, perms] = await Promise.all([
        loadAllLocalMediaItems(),
        loadAllThumbnailsMap(),
        loadLocalPlaylists(),
        checkLocalMediaPermissions(),
      ]);
      if (!active) return;
      setItems(loadedItems);
      setThumbnails(loadedThumbs);
      setPlaylists(loadedPlaylists);
      setPermissions(perms);
      setLoading(false);
    })();
    return () => {
      active = false;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Reset pagination when changing filters
  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [
    mode,
    musicSource,
    audioSection,
    videoSection,
    selectedFolder,
    selectedGroup,
    searchQuery,
    selectedPlaylistId,
  ]);

  const showToast = useCallback((msg: string) => {
    setStatusBanner(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusBanner((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  // Cancel active scan cleanly
  const handleCancelScan = useCallback(() => {
    scanCanceledRef.current = true;
    showToast('Stopping scan...');
  }, [showToast]);

  const handleImportFiles = useCallback(
    async (fileList: FileList | null, fallbackFolder?: string) => {
      if (!fileList || fileList.length === 0) return;
      scanCanceledRef.current = false;
      setImportProgress({
        done: 0,
        total: fileList.length,
        currentName: fileList[0]?.name || '',
      });
      try {
        const result = await importLocalMediaFiles(fileList, items, {
          fallbackFolder,
          onProgress: setImportProgress,
          shouldCancel: () => scanCanceledRef.current,
        });
        setItems(result.items);
        if (Object.keys(result.newThumbnails).length > 0) {
          setThumbnails((prev) => ({ ...prev, ...result.newThumbnails }));
        }
        const addedAudio = result.items.some(
          (i) => i.kind === 'audio' && i.hasSessionFile
        );
        const addedVideo = result.items.some(
          (i) => i.kind === 'video' && i.hasSessionFile
        );
        if (result.canceled) {
          showToast(
            `Scan canceled (${result.importedCount} added, ${result.relinkedCount} unchanged).`
          );
        } else if (result.importedCount > 0 || result.relinkedCount > 0) {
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
        scanCanceledRef.current = false;
      }
    },
    [items, mode, showToast]
  );

  // Trigger native Android MediaStore scan when available, otherwise open folder picker with clear feedback
  const handleScanLibrary = useCallback(async () => {
    if (isNativeAndroid) {
      const nextPerms = await requestLocalMediaPermissions();
      setPermissions(nextPerms);
      if (!nextPerms.audioGranted && !nextPerms.videoGranted) {
        showToast('Allow media access to scan your device.');
        return;
      }
      const plugin = (
        window as unknown as {
          Capacitor?: {
            Plugins?: {
              KafalLocalMedia?: {
                scanMediaStore?: () => Promise<{
                  files: Array<{
                    uri: string;
                    name: string;
                    mimeType: string;
                    size: number;
                    durationMs?: number;
                    width?: number;
                    height?: number;
                    artist?: string;
                    album?: string;
                    folder?: string;
                  }>;
                }>;
              };
            };
          };
        }
      ).Capacitor?.Plugins?.KafalLocalMedia;

      if (plugin?.scanMediaStore) {
        setImportProgress({ done: 0, total: 1, currentName: 'Device MediaStore...' });
        try {
          const res = await plugin.scanMediaStore();
          const existingMap = new Map(items.map((it) => [it.id, it]));
          let added = 0;
          for (const f of res.files || []) {
            const id = `ms_${f.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '_')}_${f.size}`;
            if (existingMap.has(id)) continue;
            const ext = (f.name.split('.').pop() || '').toLowerCase();
            const isVideo = f.mimeType?.startsWith('video/');
            const item: LocalMediaItem = {
              id,
              kind: isVideo ? 'video' : 'audio',
              title: f.name.replace(/\.[^.]+$/, ''),
              fileName: f.name,
              extension: ext,
              mimeType: f.mimeType || (isVideo ? 'video/mp4' : 'audio/mpeg'),
              codecLabel: ext.toUpperCase() || (isVideo ? 'VIDEO' : 'AUDIO'),
              artist: f.artist || 'Unknown Artist',
              album: f.album || f.folder || (isVideo ? 'Videos' : 'Music'),
              folder: f.folder || (isVideo ? 'Movies' : 'Music'),
              size: f.size || 0,
              lastModified: Date.now(),
              durationSec: f.durationMs ? f.durationMs / 1000 : 0,
              width: f.width,
              height: f.height,
              playbackPosSec: 0,
              lastPlayedAt: 0,
              addedAt: Date.now(),
              playCount: 0,
              favorite: false,
              nativeUri: f.uri,
              sourceLabel: 'MediaStore',
            };
            await saveLocalMediaItem(item);
            existingMap.set(id, item);
            added++;
          }
          setItems(Array.from(existingMap.values()).sort((a, b) => b.addedAt - a.addedAt));
          showToast(added > 0 ? `Indexed ${added} new media files` : 'Library is up to date');
        } catch {
          showToast('Could not complete device scan. Try Browse Folders.');
        } finally {
          setImportProgress(null);
        }
        return;
      }
    }

    // Browser / Web fallback: invoke folder picker directly
    folderInputRef.current?.click();
  }, [isNativeAndroid, items, showToast]);

  const handleRequestPermissions = useCallback(async () => {
    const next = await requestLocalMediaPermissions();
    setPermissions(next);
    if (next.audioGranted || next.videoGranted) {
      void handleScanLibrary();
    } else {
      showToast('Permission denied. You can still browse folders manually.');
    }
  }, [handleScanLibrary, showToast]);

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
        if (updatedItem) void saveLocalMediaItem(updatedItem);
        return next;
      });
    },
    []
  );

  const handleToggleFavorite = useCallback((itemId: string) => {
    setItems((prev) => {
      let updatedItem: LocalMediaItem | null = null;
      const next = prev.map((it) => {
        if (it.id !== itemId) return it;
        const patched = { ...it, favorite: !it.favorite };
        updatedItem = patched;
        return patched;
      });
      if (updatedItem) void saveLocalMediaItem(updatedItem);
      return next;
    });
  }, []);

  const handleUpdateMeta = useCallback(
    (
      itemId: string,
      patch: Partial<Pick<LocalMediaItem, 'title' | 'artist' | 'album' | 'lyrics'>>
    ) => {
      setItems((prev) => {
        let updatedItem: LocalMediaItem | null = null;
        const next = prev.map((it) => {
          if (it.id !== itemId) return it;
          const patched = { ...it, ...patch };
          updatedItem = patched;
          return patched;
        });
        if (updatedItem) void saveLocalMediaItem(updatedItem);
        return next;
      });
    },
    []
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
    setShowMediaSettings(false);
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

  const handleToggleTrackInPlaylist = async (plId: string, itemId: string) => {
    const target = playlists.find((p) => p.id === plId);
    if (!target) return;
    const exists = target.itemIds.includes(itemId);
    const updated: LocalMediaPlaylist = {
      ...target,
      itemIds: exists
        ? target.itemIds.filter((id) => id !== itemId)
        : [...target.itemIds, itemId],
      updatedAt: Date.now(),
    };
    await saveLocalPlaylist(updated);
    setPlaylists((prev) => prev.map((p) => (p.id === plId ? updated : p)));
    showToast(exists ? `Removed from ${target.name}` : `Added to ${target.name}`);
  };

  const handleCreatePlaylistAndAdd = async (itemId: string) => {
    const clean = pickerNewPlaylistName.trim();
    if (!clean) return;
    const pl: LocalMediaPlaylist = {
      id: `lpl_${Date.now()}`,
      name: clean,
      itemIds: [itemId],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveLocalPlaylist(pl);
    setPlaylists((prev) => [pl, ...prev]);
    setPickerNewPlaylistName('');
    showToast(`Created "${clean}" & added track`);
  };

  const handleDeletePlaylist = async (plId: string) => {
    await deleteLocalPlaylist(plId);
    setPlaylists((prev) => prev.filter((p) => p.id !== plId));
    if (selectedPlaylistId === plId) setSelectedPlaylistId(null);
  };

  // Partition audio & video
  const audioItems = useMemo(() => items.filter((i) => i.kind === 'audio'), [items]);
  const videoItems = useMemo(() => items.filter((i) => i.kind === 'video'), [items]);
  const needsPermission =
    isNativeAndroid &&
    permissions !== null &&
    !permissions.audioGranted &&
    !permissions.videoGranted;

  const query = searchQuery.trim().toLowerCase();

  const matchesQuery = useCallback(
    (it: LocalMediaItem) => {
      if (!query) return true;
      return (
        it.title.toLowerCase().includes(query) ||
        it.artist.toLowerCase().includes(query) ||
        it.album.toLowerCase().includes(query) ||
        it.folder.toLowerCase().includes(query) ||
        it.codecLabel.toLowerCase().includes(query) ||
        it.fileName.toLowerCase().includes(query)
      );
    },
    [query]
  );

  const filteredAudio = useMemo(() => {
    let list = audioItems.filter(matchesQuery);
    if (audioSection === 'recent') {
      list = list
        .filter((i) => i.lastPlayedAt > 0)
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (audioSection === 'most') {
      list = list
        .filter((i) => i.playCount > 0)
        .sort((a, b) => b.playCount - a.playCount);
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
  }, [
    audioItems,
    audioSection,
    matchesQuery,
    playlists,
    selectedFolder,
    selectedGroup,
    selectedPlaylistId,
  ]);

  const filteredVideos = useMemo(() => {
    let list = videoItems.filter(matchesQuery);
    if (videoSection === 'continue') {
      list = list
        .filter(
          (i) =>
            i.playbackPosSec > 3 &&
            (i.durationSec === 0 || i.playbackPosSec < i.durationSec * 0.94)
        )
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (videoSection === 'recent') {
      list = list
        .filter((i) => i.lastPlayedAt > 0)
        .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
    } else if (videoSection === 'favorites') {
      list = list.filter((i) => i.favorite);
    } else if (videoSection === 'folders' && selectedFolder) {
      list = list.filter((i) => i.folder === selectedFolder);
    } else if (videoSection === 'downloads') {
      list = list.filter((i) => {
        const label = `${i.sourceLabel || ''} ${i.folder}`.toLowerCase();
        return label.includes('download') || label.includes('imported') || label.includes('movie');
      });
    }
    return list;
  }, [videoItems, videoSection, matchesQuery, selectedFolder]);

  const continueWatching = useMemo(
    () =>
      videoItems
        .filter(
          (i) =>
            i.playbackPosSec > 3 &&
            (i.durationSec === 0 || i.playbackPosSec < i.durationSec * 0.94)
        )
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
    return audioQueueIds
      .map((id) => byId.get(id))
      .filter((x): x is LocalMediaItem => Boolean(x));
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

  // Filtered streaming lists when in Music -> Streaming mode
  const filteredStreaming = useMemo(() => {
    if (!streamingLibrary) return null;
    const matchTrack = (t: Track) => {
      if (!query) return true;
      return (
        t.title.toLowerCase().includes(query) ||
        t.artist.toLowerCase().includes(query) ||
        (t.albumTitle || '').toLowerCase().includes(query)
      );
    };
    const playlistList = streamingLibrary.playlists.filter(
      (p) => !query || p.name.toLowerCase().includes(query)
    );
    return {
      recent: streamingLibrary.recentTracks.filter(matchTrack).slice(0, 12),
      recommended: streamingLibrary.recommendedTracks.filter(matchTrack).slice(0, 12),
      downloaded: streamingLibrary.downloadedTracks.filter(matchTrack),
      liked: streamingLibrary.likedTracks.filter(matchTrack).slice(0, 16),
      albums: streamingLibrary.savedAlbums.filter(
        (a) =>
          !query ||
          a.title.toLowerCase().includes(query) ||
          a.artist.toLowerCase().includes(query)
      ),
      playlists: playlistList,
    };
  }, [streamingLibrary, query]);

  return (
    <div
      className="min-h-full pb-44 sm:pb-36 pt-2 text-[var(--text-primary)]"
      style={{ paddingBottom: 'max(10.5rem, calc(8rem + env(safe-area-inset-bottom, 0px)))' }}
    >
      {/* Hidden File & Folder Pickers */}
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

      {/* CLEAN RESPONSIVE HEADER (zero clipping) */}
      <header className="px-4 sm:px-6 pt-3 pb-4 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight text-[var(--text-primary)]">
              Media Player
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-snug">
              Your music. Your movies. One player.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 pt-0.5">
            <button
              type="button"
              onClick={() => setSearchOpen((s) => !s)}
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition cursor-pointer ${
                searchOpen
                  ? 'bg-purple-500/20 border-purple-400/60 text-purple-300'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-purple-400/50'
              }`}
              aria-label="Search media library"
              aria-pressed={searchOpen}
            >
              <Search className="w-4 h-4" />
            </button>
            {mode === 'music' && (
              <button
                type="button"
                onClick={() => {
                  if (musicSource === 'local' && audioItems.length > 0) {
                    openAudioQueue(audioItems, audioItems[0]);
                  } else {
                    onOpenGlobalEqualizer?.();
                  }
                }}
                className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-600/20 to-pink-500/20 border border-purple-400/40 flex items-center justify-center hover:border-pink-400/60 transition cursor-pointer"
                aria-label="Open equalizer"
              >
                <Sliders className="w-4 h-4 text-pink-400" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMediaSettings(true)}
              className="w-10 h-10 rounded-full bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center hover:border-purple-400/50 transition cursor-pointer"
              aria-label="Media settings"
            >
              <Settings2 className="w-4 h-4 text-purple-400" />
            </button>
          </div>
        </div>

        {/* Inline Search Input */}
        {searchOpen && (
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                mode === 'video'
                  ? 'Search videos, folders, or codecs...'
                  : musicSource === 'streaming'
                    ? 'Search streaming songs, albums, playlists...'
                    : 'Search songs, artists, albums, folders...'
              }
              aria-label="Search media"
              className="w-full min-h-[42px] pl-10 pr-10 py-2 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-purple-400/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="w-8 h-8 rounded-full flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Primary Mode Switch: MUSIC | VIDEO */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div
            role="tablist"
            aria-label="Media Player mode"
            className="inline-flex rounded-2xl p-1 bg-[var(--bg-card)] border border-[var(--border-hairline)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'music'}
              onClick={() => setMode('music')}
              className={`min-h-[38px] px-5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                mode === 'music'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
              <span>Music</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'video'}
              onClick={() => setMode('video')}
              className={`min-h-[38px] px-5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                mode === 'video'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>

          <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
            {audioItems.length} {audioItems.length === 1 ? 'song' : 'songs'} ·{' '}
            {videoItems.length} {videoItems.length === 1 ? 'video' : 'videos'}
          </span>
        </div>

        {/* Simplified Action Bar: Scan Library · Browse Folders */}
        {(mode === 'video' || musicSource === 'local') && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={Boolean(importProgress)}
              onClick={() => void handleScanLibrary()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${importProgress ? 'animate-spin' : ''}`}
              />
              <span>Scan Library</span>
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-pink-400" />
              <span>Browse Folders</span>
            </button>
          </div>
        )}

        {/* Native Android Permission Required Notice */}
        {needsPermission && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 flex items-center justify-between gap-3 flex-wrap">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Allow media access to scan your device.
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Grant audio and video permission so Kafal FM can index your folders automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRequestPermissions()}
              className="min-h-[36px] px-4 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer shrink-0"
            >
              Allow Access
            </button>
          </div>
        )}

        {/* Live Scan Progress Bar with Cancel */}
        {importProgress && (
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="truncate">
                Scanning your media library... ({importProgress.done}/{importProgress.total})
              </span>
              <button
                type="button"
                onClick={handleCancelScan}
                className="text-[11px] font-bold text-pink-400 hover:underline shrink-0 cursor-pointer"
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

        {/* Transient Status Banner */}
        {statusBanner && (
          <div className="rounded-xl bg-gradient-to-r from-purple-600/20 to-pink-500/20 border border-purple-400/35 px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2">
            <span className="truncate">{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              aria-label="Dismiss message"
              className="cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* ================================================================ */}
      {/* MUSIC MODE                                                       */}
      {/* ================================================================ */}
      {mode === 'music' && (
        <div className="px-4 sm:px-6 space-y-4">
          {/* Clean Source Switch: On Device | Streaming */}
          <div
            role="tablist"
            aria-label="Music source"
            className="flex items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={musicSource === 'local'}
              onClick={() => setMusicSource('local')}
              className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                musicSource === 'local'
                  ? 'bg-pink-500/15 border-pink-400/55 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 text-pink-400" />
              <span>On Device ({audioItems.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={musicSource === 'streaming'}
              onClick={() => setMusicSource('streaming')}
              className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                musicSource === 'streaming'
                  ? 'bg-purple-500/15 border-purple-400/55 text-[var(--text-primary)]'
                  : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-purple-400" />
              <span>Streaming</span>
            </button>
          </div>

          {/* ── STREAMING SOURCE (clean, non-Vault interface) ── */}
          {musicSource === 'streaming' && streamingLibrary && filteredStreaming && (
            <div className="space-y-6">
              {/* Recently Played Streaming */}
              {filteredStreaming.recent.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-purple-400" />
                    Recently Played
                  </h2>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {filteredStreaming.recent.map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          streamingLibrary.onPlayTrack(track, filteredStreaming.recent)
                        }
                        className="w-[140px] shrink-0 text-left space-y-1.5 group cursor-pointer"
                      >
                        <div className="aspect-square rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                          <TrackArtwork
                            trackId={track.id}
                            videoId={track.youtubeId}
                            thumbnailUrl={track.thumbnailUrl}
                            alt={track.title}
                            artist={track.artist}
                            loading="lazy"
                            className="w-full h-full"
                          />
                        </div>
                        <div className="text-xs font-bold truncate">{track.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {track.artist}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Downloaded Streaming Music */}
              {filteredStreaming.downloaded.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-pink-400" />
                    Downloaded Streaming ({filteredStreaming.downloaded.length})
                  </h2>
                  <div className="space-y-1.5">
                    {filteredStreaming.downloaded.slice(0, 12).map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          streamingLibrary.onPlayTrack(
                            track,
                            filteredStreaming.downloaded
                          )
                        }
                        className="w-full rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/40 px-3 py-2.5 flex items-center gap-3 text-left transition cursor-pointer"
                      >
                        <TrackArtwork
                          trackId={track.id}
                          videoId={track.youtubeId}
                          thumbnailUrl={track.thumbnailUrl}
                          alt={track.title}
                          artist={track.artist}
                          loading="lazy"
                          className="w-10 h-10 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold truncate">{track.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {track.artist}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-purple-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Playlists */}
              {filteredStreaming.playlists.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <ListMusic className="w-4 h-4 text-purple-400" />
                    Your Playlists
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {filteredStreaming.playlists.map((pl) => {
                      const plTracks = pl.trackIds
                        .map((id) =>
                          streamingLibrary.allTracks.find((t) => t.id === id)
                        )
                        .filter((t): t is Track => Boolean(t));
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() => streamingLibrary.onPlayPlaylist(pl, plTracks)}
                          className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">{pl.name}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {plTracks.length}{' '}
                              {plTracks.length === 1 ? 'song' : 'songs'}
                            </div>
                          </div>
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-600/25 to-pink-500/25 flex items-center justify-center shrink-0">
                            <Play className="w-4 h-4 text-pink-300 fill-pink-300 ml-0.5" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Online Albums */}
              {filteredStreaming.albums.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Disc3 className="w-4 h-4 text-pink-400" />
                    Saved Albums
                  </h2>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {filteredStreaming.albums.slice(0, 12).map((album) => (
                      <button
                        key={album.id}
                        type="button"
                        onClick={() => streamingLibrary.onOpenAlbum(album)}
                        className="w-[140px] shrink-0 text-left space-y-1.5 cursor-pointer group"
                      >
                        <div className="aspect-square rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center">
                          <TrackArtwork
                            trackId={`album-${album.id}`}
                            videoId={album.coverYoutubeId}
                            thumbnailUrl={album.coverUrl}
                            alt={album.title}
                            artist={album.artist}
                            artworkKind="album"
                            loading="lazy"
                            className="w-full h-full"
                          />
                        </div>
                        <div className="text-xs font-bold truncate">{album.title}</div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {album.artist}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Recommended Streaming Picks */}
              {filteredStreaming.recommended.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold">Recommended for You</h2>
                  <div className="space-y-1.5">
                    {filteredStreaming.recommended.slice(0, 10).map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() =>
                          streamingLibrary.onPlayTrack(
                            track,
                            filteredStreaming.recommended
                          )
                        }
                        className="w-full rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/40 px-3 py-2.5 flex items-center gap-3 text-left transition cursor-pointer"
                      >
                        <TrackArtwork
                          trackId={track.id}
                          videoId={track.youtubeId}
                          thumbnailUrl={track.thumbnailUrl}
                          alt={track.title}
                          artist={track.artist}
                          loading="lazy"
                          className="w-11 h-11 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold truncate">{track.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {track.artist}
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {filteredStreaming.recent.length === 0 &&
                filteredStreaming.downloaded.length === 0 &&
                filteredStreaming.playlists.length === 0 &&
                filteredStreaming.recommended.length === 0 && (
                  <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-7 text-center space-y-3">
                    <Radio className="w-8 h-8 mx-auto text-purple-400" />
                    <p className="text-sm font-bold">Ready to stream</p>
                    <button
                      type="button"
                      onClick={streamingLibrary.onGoToExplore}
                      className="min-h-[40px] px-5 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Open Explore
                    </button>
                  </div>
                )}
            </div>
          )}

          {/* ── ON DEVICE MUSIC SOURCE ── */}
          {musicSource === 'local' && (
            <div className="space-y-4">
              {/* Sub-section Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {([
                  { id: 'all', label: 'All Songs' },
                  { id: 'albums', label: 'Albums' },
                  { id: 'artists', label: 'Artists' },
                  { id: 'folders', label: 'Folders' },
                  { id: 'recent', label: 'Recent' },
                  { id: 'most', label: 'Most Played' },
                  { id: 'favorites', label: 'Favorites' },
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
                    className={`min-h-[34px] px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition border cursor-pointer ${
                      audioSection === sec.id
                        ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-purple-400/50 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>

              {loading ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Loading music library...
                </div>
              ) : audioItems.length === 0 ? (
                <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-7 sm:p-8 text-center space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-600/20 to-pink-500/20 border border-purple-400/30 flex items-center justify-center">
                    <Music className="w-7 h-7 text-purple-300" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base font-bold">Your music library is empty.</h3>
                    <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
                      Scan your device or select a music folder to get started.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handleScanLibrary()}
                      className="min-h-[42px] px-5 py-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Scan Library</span>
                    </button>
                  </div>
                </div>
              ) : audioSection === 'playlists' && !selectedPlaylistId ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">
                      Playlists ({playlists.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAddingPlaylist((v) => !v)}
                      className="px-3 py-1.5 rounded-full bg-purple-600/20 border border-purple-400/40 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> New Playlist
                    </button>
                  </div>
                  {addingPlaylist && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newPlaylistName}
                        onChange={(e) => setNewPlaylistName(e.target.value)}
                        placeholder="Playlist name..."
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs outline-none focus:border-purple-400"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreatePlaylist()}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold cursor-pointer"
                      >
                        Create
                      </button>
                    </div>
                  )}
                  {playlists.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                      No local playlists yet. Tap the playlist button on any song to create one.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {playlists.map((pl) => (
                        <div
                          key={pl.id}
                          className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-3.5 flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedPlaylistId(pl.id)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600/30 to-pink-500/30 flex items-center justify-center shrink-0">
                              <ListMusic className="w-5 h-5 text-pink-300" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold truncate">{pl.name}</div>
                              <div className="text-[11px] text-[var(--text-muted)]">
                                {pl.itemIds.length}{' '}
                                {pl.itemIds.length === 1 ? 'track' : 'tracks'}
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePlaylist(pl.id)}
                            className="p-2 text-[var(--text-muted)] hover:text-pink-400 cursor-pointer"
                            aria-label="Delete playlist"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (audioSection === 'albums' ||
                  audioSection === 'artists' ||
                  audioSection === 'folders') &&
                !selectedFolder &&
                !selectedGroup ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {audioGroups.map(([name, count]) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        if (audioSection === 'folders') setSelectedFolder(name);
                        else setSelectedGroup(name);
                      }}
                      className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3.5 flex items-center gap-3 text-left transition cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-500/20 flex items-center justify-center shrink-0">
                        {audioSection === 'folders' ? (
                          <Folder className="w-5 h-5 text-purple-300" />
                        ) : (
                          <Disc3 className="w-5 h-5 text-pink-300" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{name}</div>
                        <div className="text-xs text-[var(--text-muted)]">
                          {count} {count === 1 ? 'song' : 'songs'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {(selectedFolder || selectedGroup || selectedPlaylistId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFolder(null);
                        setSelectedGroup(null);
                        setSelectedPlaylistId(null);
                      }}
                      className="text-xs font-bold text-purple-400 hover:underline cursor-pointer"
                    >
                      ← Back to {audioSection}
                    </button>
                  )}

                  {filteredAudio.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                      No songs match this filter.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {filteredAudio.slice(0, visibleLimit).map((track) => (
                          <div
                            key={track.id}
                            className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/40 px-3 py-2.5 flex items-center gap-3 transition"
                          >
                            <button
                              type="button"
                              onClick={() => openAudioQueue(filteredAudio, track)}
                              className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-700/40 to-pink-600/30 flex items-center justify-center shrink-0 cursor-pointer"
                              aria-label={`Play ${track.title}`}
                            >
                              <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => openAudioQueue(filteredAudio, track)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="text-sm font-bold truncate">
                                {track.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                {track.artist} · {track.codecLabel} ·{' '}
                                {formatFileSize(track.size)}
                                {!track.hasSessionFile && !track.nativeUri
                                  ? ' · Re-link needed'
                                  : ''}
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <span className="text-[11px] font-mono text-[var(--text-muted)] mr-1 hidden sm:inline">
                                {formatDurationClock(track.durationSec)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(track.id)}
                                className="p-1.5 cursor-pointer"
                                aria-label="Favorite song"
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    track.favorite
                                      ? 'fill-pink-500 text-pink-500'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPlaylistPickerTrackId(track.id);
                                  setPickerNewPlaylistName('');
                                }}
                                className="p-1.5 text-[var(--text-muted)] hover:text-purple-400 cursor-pointer"
                                aria-label={`Add ${track.title} to playlist`}
                              >
                                <ListPlus className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteItem(track.id)}
                                className="p-1.5 text-[var(--text-muted)] hover:text-pink-400 cursor-pointer"
                                aria-label="Remove song"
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
                          className="w-full py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold hover:border-purple-400/50 cursor-pointer"
                        >
                          Show more ({filteredAudio.length - visibleLimit} remaining)
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* VIDEO MODE                                                       */}
      {/* ================================================================ */}
      {mode === 'video' && (
        <div className="px-4 sm:px-6 space-y-5">
          {/* Video Section Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {([
              { id: 'all', label: 'All Videos' },
              { id: 'folders', label: 'Folders' },
              { id: 'recent', label: 'Recently Played' },
              { id: 'continue', label: 'Continue Watching' },
              { id: 'favorites', label: 'Favorites' },
              { id: 'downloads', label: 'Downloads' },
            ] as const).map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setVideoSection(sec.id);
                  setSelectedFolder(null);
                }}
                className={`min-h-[34px] px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 border transition cursor-pointer ${
                  videoSection === sec.id
                    ? 'bg-gradient-to-r from-purple-600/30 to-pink-500/30 border-purple-400/50 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {/* Continue Watching Strip */}
          {continueWatching.length > 0 && videoSection === 'all' && !query && (
            <section className="space-y-2.5">
              <h2 className="text-sm font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-pink-400" /> Continue Watching
              </h2>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                {continueWatching.map((vid) => {
                  const pct =
                    vid.durationSec > 0
                      ? Math.min(100, (vid.playbackPosSec / vid.durationSec) * 100)
                      : 0;
                  const thumb = thumbnails[vid.id];
                  const res = formatResolutionLabel(vid.width, vid.height);
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setActiveVideoId(vid.id)}
                      className="w-[210px] shrink-0 rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-left transition cursor-pointer"
                    >
                      <div className="relative aspect-video bg-gradient-to-br from-purple-900/50 via-zinc-900 to-pink-900/40 flex items-center justify-center">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={vid.title}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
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
                          <div
                            className="h-full bg-gradient-to-r from-purple-500 to-pink-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-bold truncate">{vid.title}</div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate">
                          Resume {formatDurationClock(vid.playbackPosSec)} ·{' '}
                          {vid.codecLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Loading videos...
            </div>
          ) : videoItems.length === 0 ? (
            <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-7 sm:p-8 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-600/20 to-pink-500/20 border border-pink-400/30 flex items-center justify-center">
                <Film className="w-7 h-7 text-pink-300" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">No videos found.</h3>
                <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto leading-relaxed">
                  Browse a video folder or scan your device to load your movies and clips.
                </p>
              </div>
              <div className="flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>Browse Folders</span>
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
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/45 p-3.5 flex items-center gap-3 text-left transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-600/25 to-pink-500/20 flex items-center justify-center shrink-0">
                    <Folder className="w-5 h-5 text-pink-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{folder}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {count} {count === 1 ? 'video' : 'videos'}
                    </div>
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
                  className="text-xs font-bold text-purple-400 hover:underline cursor-pointer"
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
                      const pct =
                        vid.durationSec > 0
                          ? Math.min(100, (vid.playbackPosSec / vid.durationSec) * 100)
                          : 0;
                      return (
                        <div
                          key={vid.id}
                          className="rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 transition flex flex-col"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveVideoId(vid.id)}
                            className="relative aspect-video bg-gradient-to-br from-purple-900/50 via-zinc-900 to-pink-900/40 flex items-center justify-center w-full cursor-pointer"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={vid.title}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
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
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="text-sm font-bold truncate leading-snug">
                                {vid.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                                {vid.codecLabel} · {formatFileSize(vid.size)}
                                {!vid.hasSessionFile && !vid.nativeUri
                                  ? ' · Re-link needed'
                                  : ''}
                              </div>
                            </button>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleToggleFavorite(vid.id)}
                                className="p-1.5 cursor-pointer"
                                aria-label="Favorite video"
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    vid.favorite
                                      ? 'fill-pink-500 text-pink-500'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteItem(vid.id)}
                                className="p-1.5 text-[var(--text-muted)] hover:text-pink-400 cursor-pointer"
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
                      className="w-full py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs font-bold cursor-pointer"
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

      {/* MEDIA SETTINGS & OVERFLOW SHEET */}
      {showMediaSettings && (
        <div
          className="fixed inset-0 z-[1050] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShowMediaSettings(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#110D1B] border border-white/15 p-5 space-y-3 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <div>
                <h3 className="text-base font-extrabold">Media Settings</h3>
                <p className="text-[11px] text-white/55">{platformLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowMediaSettings(false)}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Close media settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowMediaSettings(false);
                  fileInputRef.current?.click();
                }}
                className="w-full px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 text-left text-sm font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4 text-purple-400 shrink-0" />
                <div className="min-w-0">
                  <div>Add Individual Files</div>
                  <div className="text-[11px] text-white/50">
                    Pick audio or video files directly
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMediaSettings(false);
                  folderInputRef.current?.click();
                }}
                className="w-full px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 text-left text-sm font-semibold cursor-pointer"
              >
                <FolderPlus className="w-4 h-4 text-pink-400 shrink-0" />
                <div className="min-w-0">
                  <div>Select Media Folder</div>
                  <div className="text-[11px] text-white/50">
                    Scan Music, Downloads, or Movies folders
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMediaSettings(false);
                  setShowDecoderInfo(true);
                }}
                className="w-full px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 text-left text-sm font-semibold cursor-pointer"
              >
                <Cpu className="w-4 h-4 text-purple-300 shrink-0" />
                <div className="min-w-0">
                  <div>Decoder &amp; Codec Support</div>
                  <div className="text-[11px] text-white/50">
                    Inspect real audio and video format compatibility
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMediaSettings(false);
                  if (audioItems.length > 0) {
                    openAudioQueue(audioItems, audioItems[0]);
                  } else {
                    onOpenGlobalEqualizer?.();
                  }
                }}
                className="w-full px-4 py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center gap-3 text-left text-sm font-semibold cursor-pointer"
              >
                <Sliders className="w-4 h-4 text-pink-300 shrink-0" />
                <div className="min-w-0">
                  <div>Equalizer &amp; Audio Effects</div>
                  <div className="text-[11px] text-white/50">
                    10-band EQ, bass boost, virtualizer, balance
                  </div>
                </div>
              </button>

              {items.length > 0 && (
                <div className="pt-2 border-t border-white/10">
                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-pink-500/10 hover:bg-pink-500/20 border border-pink-400/25 text-xs font-bold text-pink-300 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Local Media Index</span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2 px-2">
                      <span className="text-xs text-white/70">Remove indexed metadata?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleClearLibrary()}
                          className="px-3 py-1.5 rounded-full bg-pink-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-3 py-1.5 rounded-full bg-white/10 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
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
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Close decoder info"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              <div className="rounded-xl bg-white/5 border border-white/10 p-3 text-xs text-white/75 flex items-start gap-2.5">
                <HelpCircle className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                <span>
                  Statuses reflect real capabilities reported by this device engine. Formats marked Native Needed require an Android Media3/FFmpeg build.
                </span>
              </div>

              {(['audio', 'video'] as const).map((kind) => (
                <div key={kind} className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-white/60">
                    {kind === 'audio' ? 'Audio Formats' : 'Video Containers'}
                  </h4>
                  <div className="space-y-1.5">
                    {codecMatrix
                      .filter((entry) => entry.kind === kind)
                      .map((entry) => (
                        <div
                          key={`${entry.kind}_${entry.format}`}
                          className="rounded-xl bg-white/5 border border-white/8 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{entry.format}</div>
                            <div className="text-[10px] text-white/50 truncate">
                              {entry.note}
                            </div>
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

      {/* Dedicated Pro Local Audio Player + 10-Band EQ + Live Synced Lyrics */}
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

      {/* Local Track Playlist Picker Modal */}
      {playlistPickerTrackId &&
        (() => {
          const pickerTrack = items.find((it) => it.id === playlistPickerTrackId);
          if (!pickerTrack) return null;
          return (
            <div
              className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setPlaylistPickerTrackId(null)}
            >
              <div
                className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#111118] border border-white/15 p-5 space-y-4 text-white shadow-2xl max-h-[82vh] flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold">Save to Playlist</h3>
                    <p className="text-xs text-white/60 truncate">
                      {pickerTrack.title} · {pickerTrack.artist}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlaylistPickerTrackId(null)}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Close playlist picker"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleCreatePlaylistAndAdd(pickerTrack.id);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={pickerNewPlaylistName}
                    onChange={(e) => setPickerNewPlaylistName(e.target.value)}
                    placeholder="New playlist name..."
                    className="flex-1 min-h-[40px] px-3 rounded-xl bg-white/8 border border-white/15 text-xs text-white placeholder:text-white/40 outline-none focus:border-purple-400"
                  />
                  <button
                    type="submit"
                    disabled={!pickerNewPlaylistName.trim()}
                    className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-xs font-bold flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> Create
                  </button>
                </form>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                  {playlists.length === 0 ? (
                    <p className="text-xs text-white/50 text-center py-6">
                      No playlists yet. Create one above to organize your local songs.
                    </p>
                  ) : (
                    playlists.map((pl) => {
                      const included = pl.itemIds.includes(pickerTrack.id);
                      return (
                        <button
                          key={pl.id}
                          type="button"
                          onClick={() =>
                            void handleToggleTrackInPlaylist(pl.id, pickerTrack.id)
                          }
                          className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                            included
                              ? 'bg-purple-600/25 border border-purple-400/50'
                              : 'bg-white/5 hover:bg-white/10 border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold truncate">{pl.name}</div>
                            <div className="text-[11px] text-white/50">
                              {pl.itemIds.length}{' '}
                              {pl.itemIds.length === 1 ? 'track' : 'tracks'}
                            </div>
                          </div>
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                              included
                                ? 'bg-pink-500 text-white'
                                : 'border border-white/25 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
