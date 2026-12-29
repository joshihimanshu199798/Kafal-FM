import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Sparkles,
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
  LARGE_VIDEO_BYTES,
  LocalMediaItem,
  LocalMediaPlaylist,
  RECENT_VIDEO_WINDOW_MS,
  VideoMetadataFilter,
  VideoSortOption,
  clearLocalMediaLibrary,
  deleteLocalMediaItem,
  deleteLocalPlaylist,
  enqueueVideoThumbnail,
  filterLocalVideos,
  findStaleNativeItemIds,
  formatDurationClock,
  formatFileSize,
  importLocalMediaFiles,
  loadAllLocalMediaItems,
  loadAllThumbnailsMap,
  loadLocalPlaylists,
  matchesLocalMediaQuery,
  probeMediaCodecSupport,
  readPinnedVideoFolders,
  registerSessionFile,
  saveLocalMediaItem,
  saveLocalPlaylist,
  sortLocalVideos,
  togglePinnedVideoFolder,
} from '../utils/localMediaLibrary';
import {
  NativeMediaPermissions,
  NativeMediaStoreFile,
  checkLocalMediaPermissions,
  getMediaPlatformLabel,
  isNativeAndroidMediaAvailable,
  openNativeAppSettings,
  requestLocalMediaPermissions,
} from '../utils/nativeMediaBridge';
import { LocalAudioPlayerModal } from './LocalAudioPlayerModal';
import { TrackArtwork } from './TrackArtwork';
import { VideoLibraryView } from './video/VideoLibraryView';
import { VideoSection, VideoViewMode } from './video/VideoFiltersBar';
import { MusicVideosView } from './video/MusicVideosView';
import { MusicVideoPlayerModal } from './video/MusicVideoPlayerModal';
import { FreeMoviesHub } from './video/movies/FreeMoviesHub';
import type {
  MovieCatalogItem,
  MovieDownloadTask,
  MovieFormatStream,
  MovieProviderSource,
} from '../types/movie';
import { saveWatchProgress } from '../utils/movieCatalogService';
import { getOfflinePlaybackUrl } from '../utils/movieDownloadManager';

const LazyImmersiveVideoPlayer = React.lazy(() =>
  import('./ImmersiveVideoPlayer').then((m) => ({ default: m.ImmersiveVideoPlayer }))
);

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
  onPauseStreamingMusic?: () => void;
}

type PrimaryMode = 'music' | 'video';
type MusicSource = 'local' | 'streaming';
type VideoSubSource = 'movies' | 'online' | 'local';
type AudioSection =
  | 'all'
  | 'albums'
  | 'artists'
  | 'folders'
  | 'recent'
  | 'most'
  | 'favorites'
  | 'playlists';

const PAGE_SIZE = 40;
const MODE_STORAGE_KEY = 'kafal_media_player_state_v2';

function readPersistedPlayerMode(): {
  mode: PrimaryMode;
  musicSource: MusicSource;
  videoSourceTab?: VideoSubSource;
} {
  try {
    const raw = localStorage.getItem(MODE_STORAGE_KEY);
    if (!raw) return { mode: 'music', musicSource: 'local' };
    const parsed = JSON.parse(raw) as Partial<{
      mode: PrimaryMode;
      musicSource: MusicSource;
      videoSourceTab: VideoSubSource;
    }>;
    const vst =
      parsed.videoSourceTab === 'movies' ||
      parsed.videoSourceTab === 'online' ||
      parsed.videoSourceTab === 'local'
        ? parsed.videoSourceTab
        : undefined;
    return {
      mode: parsed.mode === 'video' ? 'video' : 'music',
      musicSource: parsed.musicSource === 'streaming' ? 'streaming' : 'local',
      videoSourceTab: vst,
    };
  } catch {
    return { mode: 'music', musicSource: 'local' };
  }
}

export const MediaPlayerScreen: React.FC<MediaPlayerScreenProps> = ({
  preferredFocus,
  streamingLibrary,
  onOpenGlobalEqualizer,
  onPauseStreamingMusic,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const scanCanceledRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const userToggledVideoSourceRef = useRef(
    Boolean(readPersistedPlayerMode().videoSourceTab)
  );

  const initialModeState = useMemo(() => readPersistedPlayerMode(), []);
  const [mode, setMode] = useState<PrimaryMode>(initialModeState.mode);
  const [musicSource, setMusicSource] = useState<MusicSource>(
    initialModeState.musicSource
  );
  const [videoSourceTab, setVideoSourceTab] = useState<VideoSubSource>(
    initialModeState.videoSourceTab || 'movies'
  );
  const [audioSection, setAudioSection] = useState<AudioSection>('all');
  const [videoSection, setVideoSection] = useState<VideoSection>('all');
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedVideoQuery, setDebouncedVideoQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [videoSort, setVideoSort] = useState<VideoSortOption>('recently-added');
  const [videoMetaFilter, setVideoMetaFilter] = useState<VideoMetadataFilter>('all');
  const [videoViewMode, setVideoViewMode] = useState<VideoViewMode>('grid');
  const [pinnedFolders, setPinnedFolders] = useState<string[]>(() =>
    readPinnedVideoFolders()
  );
  const [streamingSort, setStreamingSort] = useState<'recent' | 'artist' | 'language'>('recent');
  const [streamingLangFilter, setStreamingLangFilter] = useState<string>('all');
  const [streamingArtistFilter, setStreamingArtistFilter] = useState<string>('all');

  // Online music video modal state
  const [activeMusicVideo, setActiveMusicVideo] = useState<{
    track: Track;
    queue: Track[];
  } | null>(null);

  // Free movie streaming / offline playback state (uses existing ImmersiveVideoPlayer)
  const [freeMovieCount, setFreeMovieCount] = useState(0);
  const [movieProgressRefreshNonce, setMovieProgressRefreshNonce] = useState(0);
  const [activeMoviePlayback, setActiveMoviePlayback] = useState<{
    item: LocalMediaItem;
    streamUrl: string;
    posterUrl?: string;
    externalSubtitles: Array<{
      id: string;
      label: string;
      language?: string;
      format?: 'vtt' | 'srt';
      url: string;
    }>;
    attributionNotice: string;
    movieId: string;
    providerId?: string;
    streamId?: string;
    isOffline: boolean;
    downloadTaskId?: string;
    movieSnapshot?: MovieCatalogItem;
    title: string;
    year?: number;
    language: string;
  } | null>(null);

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

  // Debounce video search by 200ms
  useEffect(() => {
    if (!searchQuery.trim()) {
      setDebouncedVideoQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedVideoQuery(searchQuery);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  // Persist mode, music source & selected video category tab
  useEffect(() => {
    try {
      localStorage.setItem(
        MODE_STORAGE_KEY,
        JSON.stringify({ mode, musicSource, videoSourceTab })
      );
    } catch {
      // ignore storage quota
    }
  }, [mode, musicSource, videoSourceTab]);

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
      // Preserve user-selected video tab; otherwise default to Movies
      if (!userToggledVideoSourceRef.current) {
        setVideoSourceTab('movies');
      }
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
          onBatchItems: (batch) => {
            setItems(batch);
          },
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
          else if (mode === 'video' && addedVideo) setVideoSourceTab('local');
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
                scanMediaStore?: (options?: {
                  sinceTimestamp?: number;
                }) => Promise<{ files: NativeMediaStoreFile[] }>;
              };
            };
          };
        }
      ).Capacitor?.Plugins?.KafalLocalMedia;

      if (plugin?.scanMediaStore) {
        scanCanceledRef.current = false;
        setImportProgress({ done: 0, total: 1, currentName: 'Discovering your videos & audio...' });
        try {
          const res = await plugin.scanMediaStore();
          const reportedFiles = res.files || [];
          const existingMap = new Map(items.map((it) => [it.id, it]));
          const reportedUris = new Set(reportedFiles.map((f) => f.uri).filter(Boolean));
          let added = 0;
          let removed = 0;

          for (let idx = 0; idx < reportedFiles.length; idx++) {
            if (scanCanceledRef.current) break;
            const f = reportedFiles[idx];
            setImportProgress({
              done: idx,
              total: Math.max(1, reportedFiles.length),
              currentName: f.name,
            });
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
              lastModified: f.dateAddedMs || Date.now(),
              durationSec: f.durationMs ? f.durationMs / 1000 : 0,
              width: f.width,
              height: f.height,
              playbackPosSec: 0,
              lastPlayedAt: 0,
              addedAt: f.dateAddedMs || Date.now(),
              playCount: 0,
              favorite: false,
              nativeUri: f.uri,
              sourceLabel: 'MediaStore',
            };
            await saveLocalMediaItem(item);
            existingMap.set(id, item);
            added++;
          }

          // Reconcile stale/deleted native entries when full scan finished cleanly
          if (!scanCanceledRef.current && reportedUris.size > 0) {
            const staleIds = findStaleNativeItemIds(Array.from(existingMap.values()), reportedUris);
            for (const staleId of staleIds) {
              await deleteLocalMediaItem(staleId);
              existingMap.delete(staleId);
              removed++;
            }
          }

          setItems(Array.from(existingMap.values()).sort((a, b) => b.addedAt - a.addedAt));
          const summary: string[] = [];
          if (added > 0) summary.push(`${added} new`);
          if (removed > 0) summary.push(`${removed} removed`);
          showToast(
            scanCanceledRef.current
              ? `Scan canceled (${added} added)`
              : summary.length > 0
                ? `Library updated: ${summary.join(' · ')}`
                : 'Library is up to date'
          );
        } catch {
          showToast('Could not complete device scan. Try Browse Folders.');
        } finally {
          setImportProgress(null);
          scanCanceledRef.current = false;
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
    (it: LocalMediaItem) => matchesLocalMediaQuery(it, searchQuery),
    [searchQuery]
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

  const handleRequestVideoThumbnail = useCallback((video: LocalMediaItem) => {
    void enqueueVideoThumbnail(video).then((dataUrl) => {
      if (dataUrl) {
        setThumbnails((prev) =>
          prev[video.id] ? prev : { ...prev, [video.id]: dataUrl }
        );
      }
    });
  }, []);

  const matchesVideoQuery = useCallback(
    (it: LocalMediaItem) => matchesLocalMediaQuery(it, debouncedVideoQuery),
    [debouncedVideoQuery]
  );

  const filteredVideos = useMemo(() => {
    let list = videoItems.filter(matchesVideoQuery);
    const now = Date.now();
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
    } else if (videoSection === 'large') {
      list = list.filter((i) => i.size >= LARGE_VIDEO_BYTES);
    } else if (videoSection === 'new') {
      list = list.filter((i) => now - Math.max(i.addedAt || 0, i.lastModified || 0) <= RECENT_VIDEO_WINDOW_MS);
    }

    list = filterLocalVideos(list, videoMetaFilter, now);
    // Preserve recency order for Continue Watching / Recently Played unless user explicitly picks another sort
    if (
      videoSort !== 'recently-added' ||
      (videoSection !== 'continue' && videoSection !== 'recent')
    ) {
      list = sortLocalVideos(list, videoSort);
    }
    return list;
  }, [videoItems, videoSection, matchesVideoQuery, selectedFolder, videoMetaFilter, videoSort]);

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
    const map = new Map<string, { count: number; totalBytes: number }>();
    for (const it of videoItems) {
      const cur = map.get(it.folder) || { count: 0, totalBytes: 0 };
      cur.count += 1;
      cur.totalBytes += it.size || 0;
      map.set(it.folder, cur);
    }
    const pinnedSet = new Set(pinnedFolders);
    return Array.from(map.entries())
      .map(([folder, info]) => ({
        folder,
        count: info.count,
        totalBytes: info.totalBytes,
      }))
      .sort((a, b) => {
        const aPinned = pinnedSet.has(a.folder) ? 1 : 0;
        const bPinned = pinnedSet.has(b.folder) ? 1 : 0;
        if (aPinned !== bPinned) return bPinned - aPinned;
        return b.count - a.count;
      });
  }, [videoItems, pinnedFolders]);

  const handleTogglePinFolder = useCallback(
    (folder: string) => {
      const next = togglePinnedVideoFolder(folder);
      setPinnedFolders(next);
      showToast(next.includes(folder) ? `Pinned "${folder}"` : `Unpinned "${folder}"`);
    },
    [showToast]
  );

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

  // Autoplay next video inside the same folder (falling back to filteredVideos if folder has 1 item)
  const activeFolderQueue = useMemo(() => {
    if (!activeVideoItem) return [];
    const sameFolder = filteredVideos.filter((v) => v.folder === activeVideoItem.folder);
    return sameFolder.length > 1 ? sameFolder : filteredVideos;
  }, [activeVideoItem, filteredVideos]);

  const activeFolderIndex = useMemo(
    () => (activeVideoItem ? activeFolderQueue.findIndex((v) => v.id === activeVideoItem.id) : -1),
    [activeVideoItem, activeFolderQueue]
  );

  const nextFolderVideoItem = useMemo(
    () =>
      activeFolderIndex >= 0 && activeFolderIndex < activeFolderQueue.length - 1
        ? activeFolderQueue[activeFolderIndex + 1]
        : null,
    [activeFolderIndex, activeFolderQueue]
  );

  const prevFolderVideoItem = useMemo(
    () => (activeFolderIndex > 0 ? activeFolderQueue[activeFolderIndex - 1] : null),
    [activeFolderIndex, activeFolderQueue]
  );

  const openNextVideo = useCallback(() => {
    if (nextFolderVideoItem) setActiveVideoId(nextFolderVideoItem.id);
  }, [nextFolderVideoItem]);

  const openPrevVideo = useCallback(() => {
    if (prevFolderVideoItem) setActiveVideoId(prevFolderVideoItem.id);
  }, [prevFolderVideoItem]);

  const onlineMusicVideoCount = useMemo(() => {
    if (!streamingLibrary?.allTracks) return 0;
    const seen = new Set<string>();
    for (const t of streamingLibrary.allTracks) {
      const yt = (t.youtubeId || '').trim();
      if (yt.length >= 6) seen.add(yt);
    }
    return seen.size;
  }, [streamingLibrary]);

  const handleOpenLocalVideo = useCallback(
    (videoId: string) => {
      onPauseStreamingMusic?.();
      setActiveVideoId(videoId);
    },
    [onPauseStreamingMusic]
  );

  const streamingFilterOptions = useMemo(() => {
    if (!streamingLibrary) return { languages: [] as string[], artists: [] as string[] };
    const langSet = new Set<string>();
    const artistSet = new Set<string>();
    const pool = [
      ...streamingLibrary.recentTracks,
      ...streamingLibrary.likedTracks,
      ...streamingLibrary.downloadedTracks,
      ...streamingLibrary.recommendedTracks,
    ];
    for (const t of pool) {
      const lang = (t.languageLabel || '').trim();
      if (lang) langSet.add(lang);
      const art = (t.artist || '').split(/[,&]/)[0]?.trim();
      if (art) artistSet.add(art);
    }
    return {
      languages: Array.from(langSet).sort((a, b) => a.localeCompare(b)),
      artists: Array.from(artistSet).sort((a, b) => a.localeCompare(b)),
    };
  }, [streamingLibrary]);

  // Filtered & sorted streaming lists when in Music -> Streaming mode
  const filteredStreaming = useMemo(() => {
    if (!streamingLibrary) return null;
    const matchTrack = (t: Track) => {
      if (query) {
        const qOk =
          t.title.toLowerCase().includes(query) ||
          t.artist.toLowerCase().includes(query) ||
          (t.albumTitle || '').toLowerCase().includes(query) ||
          (t.languageLabel || '').toLowerCase().includes(query);
        if (!qOk) return false;
      }
      if (streamingLangFilter !== 'all') {
        if ((t.languageLabel || '').trim().toLowerCase() !== streamingLangFilter.toLowerCase()) {
          return false;
        }
      }
      if (streamingArtistFilter !== 'all') {
        const target = streamingArtistFilter.toLowerCase();
        if (!t.artist.toLowerCase().includes(target)) return false;
      }
      return true;
    };
    const sortTracks = (list: Track[]) => {
      if (streamingSort === 'recent') return list;
      const copy = [...list];
      if (streamingSort === 'artist') {
        copy.sort((a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title));
      } else if (streamingSort === 'language') {
        copy.sort(
          (a, b) =>
            (a.languageLabel || 'zzz').localeCompare(b.languageLabel || 'zzz') ||
            a.title.localeCompare(b.title)
        );
      }
      return copy;
    };
    const playlistList = streamingLibrary.playlists.filter((p) => {
      if (query && !p.name.toLowerCase().includes(query)) return false;
      if (streamingLangFilter !== 'all' || streamingArtistFilter !== 'all') {
        const anyMatch = p.trackIds.some((id) => {
          const found = streamingLibrary.allTracks.find((t) => t.id === id);
          return found ? matchTrack(found) : false;
        });
        return anyMatch;
      }
      return true;
    });
    const albumList = streamingLibrary.savedAlbums.filter((a) => {
      if (
        query &&
        !a.title.toLowerCase().includes(query) &&
        !a.artist.toLowerCase().includes(query)
      ) {
        return false;
      }
      if (streamingArtistFilter !== 'all') {
        if (!a.artist.toLowerCase().includes(streamingArtistFilter.toLowerCase())) {
          return false;
        }
      }
      if (streamingLangFilter !== 'all') {
        const matchLang = a.tracks.some(
          (t) => (t.languageLabel || '').trim().toLowerCase() === streamingLangFilter.toLowerCase()
        );
        if (!matchLang) return false;
      }
      return true;
    });
    const sortedAlbums =
      streamingSort === 'artist'
        ? [...albumList].sort((a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title))
        : albumList;
    return {
      recent: sortTracks(streamingLibrary.recentTracks.filter(matchTrack)).slice(0, 12),
      recommended: sortTracks(streamingLibrary.recommendedTracks.filter(matchTrack)).slice(0, 12),
      downloaded: sortTracks(streamingLibrary.downloadedTracks.filter(matchTrack)),
      liked: sortTracks(streamingLibrary.likedTracks.filter(matchTrack)).slice(0, 16),
      albums: sortedAlbums,
      playlists: playlistList,
    };
  }, [streamingLibrary, query, streamingSort, streamingLangFilter, streamingArtistFilter]);

  return (
    <div
      className="min-h-full pb-48 sm:pb-44 pt-2 text-[var(--text-primary)]"
      style={{ paddingBottom: 'max(11.5rem, calc(11.5rem + env(safe-area-inset-bottom, 0px)))' }}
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

      {/* CLEAN RESPONSIVE HEADER (Android safe-area aware, zero clipping) */}
      <header className="px-4 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-4 space-y-3.5">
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
                  ? videoSourceTab === 'movies'
                    ? 'Search movies, actors, genres or languages...'
                    : videoSourceTab === 'online'
                      ? 'Search music videos by title, artist or language...'
                      : 'Search local videos or folders...'
                  : musicSource === 'streaming'
                    ? 'Search streaming songs, albums, playlists...'
                    : 'Search songs, artists, albums, folders...'
              }
              aria-label="Search media"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-purple-400/60"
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
              className={`min-h-[44px] px-5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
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
              className={`min-h-[44px] px-5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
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
            {mode === 'video'
              ? videoSourceTab === 'movies'
                ? `${freeMovieCount} ${freeMovieCount === 1 ? 'title' : 'titles'}`
                : videoSourceTab === 'online'
                  ? `${onlineMusicVideoCount} ${onlineMusicVideoCount === 1 ? 'video' : 'videos'}`
                  : `${videoItems.length} ${videoItems.length === 1 ? 'video' : 'videos'}`
              : musicSource === 'streaming'
                ? `${streamingLibrary?.allTracks.length || 0} ${(streamingLibrary?.allTracks.length || 0) === 1 ? 'song' : 'songs'}`
                : `${audioItems.length} ${audioItems.length === 1 ? 'song' : 'songs'}`}
          </span>
        </div>

        {/* Local Music Action Bar (Video mode manages its own sub-view actions) */}
        {mode === 'music' && musicSource === 'local' && (
          <div className="flex items-center gap-2 flex-wrap">
            {isNativeAndroid && (
              <button
                type="button"
                disabled={Boolean(importProgress)}
                onClick={() => void handleScanLibrary()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${importProgress ? 'animate-spin' : ''}`}
                />
                <span>Scan Library</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-pink-400" />
              <span>Add Audio Files</span>
            </button>
          </div>
        )}

        {/* Native Android Permission Required Notice */}
        {needsPermission && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 flex items-center justify-between gap-3 flex-wrap">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {permissions?.permanentlyDenied
                  ? 'Media permission is turned off in Settings.'
                  : 'Allow media access to scan your device.'}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                {permissions?.permanentlyDenied
                  ? 'Open app settings to enable video and audio access, or select files manually.'
                  : 'Grant audio and video permission so Kafal FM can index your folders automatically.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (permissions?.permanentlyDenied) {
                  void openNativeAppSettings();
                } else {
                  void handleRequestPermissions();
                }
              }}
              className="min-h-[44px] px-4 rounded-xl bg-amber-500 text-black text-xs font-extrabold cursor-pointer shrink-0"
            >
              {permissions?.permanentlyDenied ? 'Open Settings' : 'Grant Permission'}
            </button>
          </div>
        )}

        {/* Live Scan Progress Bar in Music mode (Video mode renders its own non-blocking banner inside VideoLibraryView) */}
        {importProgress && mode === 'music' && (
          <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="truncate">
                Scanning your media library... ({importProgress.done}/{importProgress.total})
              </span>
              <button
                type="button"
                onClick={handleCancelScan}
                className="min-h-[44px] px-2 text-xs font-bold text-pink-400 hover:underline shrink-0 cursor-pointer"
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
              {/* Filter & Sort Controls (Language, Artist, Recent) */}
              <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { id: 'recent', label: 'Recent' },
                        { id: 'artist', label: 'Artist' },
                        { id: 'language', label: 'Language' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStreamingSort(opt.id)}
                        className={`h-7 px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                          streamingSort === opt.id
                            ? 'bg-[var(--accent)] text-[#080A09] border border-[var(--accent)]'
                            : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {streamingFilterOptions.artists.length > 0 && (
                    <select
                      aria-label="Filter library by artist"
                      value={streamingArtistFilter}
                      onChange={(e) => setStreamingArtistFilter(e.target.value)}
                      className="h-7 max-w-[170px] px-2.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                    >
                      <option value="all">All artists</option>
                      {streamingFilterOptions.artists.map((artistName) => (
                        <option key={artistName} value={artistName}>
                          {artistName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {streamingFilterOptions.languages.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setStreamingLangFilter('all')}
                      className={`h-6.5 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        streamingLangFilter === 'all'
                          ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                          : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      All languages
                    </button>
                    {streamingFilterOptions.languages.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setStreamingLangFilter(lang)}
                        className={`h-6.5 px-2.5 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          streamingLangFilter === lang
                            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                            : 'bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                )}

                {(streamingLangFilter !== 'all' || streamingArtistFilter !== 'all') && (
                  <div className="flex items-center justify-between pt-0.5 text-[11px] text-[var(--text-secondary)]">
                    <span>
                      Showing filtered library
                      {streamingLangFilter !== 'all' ? ` · ${streamingLangFilter}` : ''}
                      {streamingArtistFilter !== 'all' ? ` · ${streamingArtistFilter}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStreamingLangFilter('all');
                        setStreamingArtistFilter('all');
                      }}
                      className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>

              {/* Empty state when filters return no matches */}
              {filteredStreaming.recent.length === 0 &&
                filteredStreaming.downloaded.length === 0 &&
                filteredStreaming.playlists.length === 0 &&
                filteredStreaming.albums.length === 0 &&
                filteredStreaming.recommended.length === 0 && (
                  <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      No matches for these filters
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Try clearing your language or artist filter to see all saved music.
                    </p>
                  </div>
                )}

              {/* Recently Played Streaming */}
              {filteredStreaming.recent.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-bold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[var(--accent)]" />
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
        <div className="px-4 sm:px-6 space-y-4 pb-6 overflow-x-hidden">
          {/* Equal-Width Responsive 3-Tab Segmented Switch: Movies | Music Videos | My Videos */}
          <div
            role="tablist"
            aria-label="Video category switch"
            className="grid grid-cols-3 gap-1 w-full rounded-2xl p-1 bg-[var(--bg-card)] border border-[var(--border-hairline)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={videoSourceTab === 'movies'}
              onClick={() => {
                userToggledVideoSourceRef.current = true;
                if (videoSourceTab !== 'movies') {
                  setSearchQuery('');
                  setDebouncedVideoQuery('');
                }
                setVideoSourceTab('movies');
              }}
              className={`min-h-[44px] px-1.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition cursor-pointer min-w-0 ${
                videoSourceTab === 'movies'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Film className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Movies</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={videoSourceTab === 'online'}
              onClick={() => {
                userToggledVideoSourceRef.current = true;
                if (videoSourceTab !== 'online') {
                  setSearchQuery('');
                  setDebouncedVideoQuery('');
                }
                setVideoSourceTab('online');
              }}
              className={`min-h-[44px] px-1.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition cursor-pointer min-w-0 ${
                videoSourceTab === 'online'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                <span className="sm:hidden">Videos</span>
                <span className="hidden sm:inline">Music Videos</span>
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={videoSourceTab === 'local'}
              onClick={() => {
                userToggledVideoSourceRef.current = true;
                if (videoSourceTab !== 'local') {
                  setSearchQuery('');
                  setDebouncedVideoQuery('');
                }
                setVideoSourceTab('local');
              }}
              className={`min-h-[44px] px-1.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-center gap-1 sm:gap-1.5 transition cursor-pointer min-w-0 ${
                videoSourceTab === 'local'
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">My Videos</span>
            </button>
          </div>

          {videoSourceTab === 'movies' ? (
            <FreeMoviesHub
              externalSearchQuery={searchQuery}
              onExternalSearchQueryChange={setSearchQuery}
              progressRefreshNonce={movieProgressRefreshNonce}
              onMovieCountChange={setFreeMovieCount}
              onPlayMovieStream={({
                movie,
                provider,
                stream,
                resumePosSec,
              }: {
                movie: MovieCatalogItem;
                provider: MovieProviderSource;
                stream: MovieFormatStream;
                resumePosSec?: number;
              }) => {
                onPauseStreamingMusic?.();
                const ext = (stream.format || 'mp4').toLowerCase();
                const adapted: LocalMediaItem = {
                  id: `movie:${movie.id}`,
                  kind: 'video',
                  title: movie.title,
                  fileName: `${movie.title}.${ext}`,
                  extension: ext,
                  mimeType: stream.mimeType || 'video/mp4',
                  codecLabel: `${stream.quality} ${stream.format}`,
                  artist: movie.director || provider.providerName,
                  album: movie.year ? String(movie.year) : provider.providerName,
                  folder: provider.providerName,
                  size: stream.sizeBytes || 0,
                  lastModified: movie.fetchedAt || Date.now(),
                  durationSec: movie.runtimeSeconds || 0,
                  width: stream.width,
                  height: stream.height,
                  playbackPosSec: resumePosSec || 0,
                  lastPlayedAt: Date.now(),
                  addedAt: Date.now(),
                  playCount: 1,
                  favorite: false,
                  hasSessionFile: true,
                  sourceLabel: provider.providerName,
                };
                setActiveMoviePlayback({
                  item: adapted,
                  streamUrl: stream.proxyUrl,
                  posterUrl: movie.posterUrl,
                  externalSubtitles: (provider.subtitleTracks || []).map((s) => ({
                    id: s.id,
                    label: s.label,
                    language: s.language,
                    format: s.format,
                    url: s.proxyUrl || s.url,
                  })),
                  attributionNotice: `${provider.license.label} · ${provider.license.attributionText}`,
                  movieId: movie.id,
                  providerId: provider.providerId,
                  streamId: stream.id,
                  isOffline: false,
                  movieSnapshot: movie,
                  title: movie.title,
                  year: movie.year,
                  language: movie.language,
                });
              }}
              onPlayOfflineDownload={async (task: MovieDownloadTask, movie?: MovieCatalogItem) => {
                onPauseStreamingMusic?.();
                const blobUrl = await getOfflinePlaybackUrl(task.id);
                if (!blobUrl) {
                  setStatusBanner('Offline video file could not be read from browser storage.');
                  return;
                }
                const ext = (task.format || 'mp4').toLowerCase();
                const adapted: LocalMediaItem = {
                  id: `movie:${task.movieId}`,
                  kind: 'video',
                  title: task.title,
                  fileName: `${task.title}.${ext}`,
                  extension: ext,
                  mimeType: task.mimeType || 'video/mp4',
                  codecLabel: `${task.quality} ${task.format} · Offline`,
                  artist: movie?.director || task.providerName,
                  album: task.year ? String(task.year) : 'Offline Download',
                  folder: 'Offline Movies',
                  size: task.totalBytes || task.downloadedBytes || 0,
                  lastModified: task.completedAt || task.updatedAt,
                  durationSec: task.durationSec || movie?.runtimeSeconds || 0,
                  playbackPosSec: 0,
                  lastPlayedAt: Date.now(),
                  addedAt: task.createdAt,
                  playCount: 1,
                  favorite: false,
                  hasSessionFile: true,
                  sourceLabel: 'Offline Download',
                };
                setActiveMoviePlayback({
                  item: adapted,
                  streamUrl: blobUrl,
                  posterUrl: task.posterUrl || movie?.posterUrl,
                  externalSubtitles: (task.subtitleTracks || []).map((s) => ({
                    id: s.id,
                    label: s.label,
                    language: s.language,
                    format: s.format,
                    url: s.proxyUrl || s.url,
                  })),
                  attributionNotice: `${task.license.label} · ${task.license.attributionText}`,
                  movieId: task.movieId,
                  providerId: task.providerId,
                  streamId: task.streamId,
                  isOffline: true,
                  downloadTaskId: task.id,
                  movieSnapshot: movie,
                  title: task.title,
                  year: task.year,
                  language: task.language,
                });
              }}
            />
          ) : videoSourceTab === 'online' ? (
            <div className="space-y-4">
              {/* Instant debounced search bar shared with header search */}
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search music videos by title, artist or language..."
                  aria-label="Search music videos"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-purple-400/60"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Clear music video search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <MusicVideosView
                allTracks={streamingLibrary?.allTracks || []}
                recentTracks={streamingLibrary?.recentTracks || []}
                likedTracks={streamingLibrary?.likedTracks || []}
                searchQuery={debouncedVideoQuery}
                onPlayVideo={(track, rowQueue) => {
                  onPauseStreamingMusic?.();
                  setActiveMusicVideo({ track, queue: rowQueue });
                }}
              />
            </div>
          ) : (
            <VideoLibraryView
              loading={loading}
              isNativeAndroid={isNativeAndroid}
              videoItems={videoItems}
              filteredVideos={filteredVideos}
              continueWatching={continueWatching}
              thumbnails={thumbnails}
              videoFolders={videoFolders}
              pinnedFolders={pinnedFolders}
              videoSection={videoSection}
              onSelectVideoSection={setVideoSection}
              selectedFolder={selectedFolder}
              onSelectFolder={setSelectedFolder}
              onTogglePinFolder={handleTogglePinFolder}
              searchQuery={searchQuery}
              debouncedQuery={debouncedVideoQuery}
              onChangeSearchQuery={setSearchQuery}
              videoMetaFilter={videoMetaFilter}
              onChangeVideoMetaFilter={setVideoMetaFilter}
              videoSort={videoSort}
              onChangeVideoSort={setVideoSort}
              videoViewMode={videoViewMode}
              onChangeVideoViewMode={setVideoViewMode}
              importProgress={importProgress}
              onCancelScan={handleCancelScan}
              onScanLibrary={() => void handleScanLibrary()}
              onAddVideos={() => fileInputRef.current?.click()}
              onPlayVideo={handleOpenLocalVideo}
              onToggleFavorite={handleToggleFavorite}
              onDeleteItem={(id) => void handleDeleteItem(id)}
              onRequestThumbnail={handleRequestVideoThumbnail}
              onResetFilters={() => {
                setSearchQuery('');
                setDebouncedVideoQuery('');
                setVideoMetaFilter('all');
                setVideoSection('all');
                setSelectedFolder(null);
              }}
              activeVideoId={activeVideoId}
            />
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

      {/* Full-Screen Immersive Video Player (Lazy-Loaded) */}
      {(activeVideoItem || activeMoviePlayback) && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[1200] bg-black flex items-center justify-center">
              <div className="w-10 h-10 rounded-full border-2 border-white/20 border-t-pink-400 animate-spin" />
            </div>
          }
        >
          {activeMoviePlayback ? (
            <LazyImmersiveVideoPlayer
              item={activeMoviePlayback.item}
              thumbnailUrl={activeMoviePlayback.posterUrl}
              streamUrlOverride={activeMoviePlayback.streamUrl}
              externalSubtitleUrls={activeMoviePlayback.externalSubtitles}
              attributionNotice={activeMoviePlayback.attributionNotice}
              onClose={() => {
                setActiveMoviePlayback(null);
                setMovieProgressRefreshNonce((n) => n + 1);
              }}
              onProgress={(_itemId, posSec, durationSec) => {
                if (durationSec <= 0) return;
                const percent = Math.min(100, (posSec / durationSec) * 100);
                void saveWatchProgress({
                  movieId: activeMoviePlayback.movieId,
                  providerId: activeMoviePlayback.providerId,
                  streamId: activeMoviePlayback.streamId,
                  title: activeMoviePlayback.title,
                  posterUrl: activeMoviePlayback.posterUrl,
                  year: activeMoviePlayback.year,
                  language: activeMoviePlayback.language,
                  positionSec: posSec,
                  durationSec,
                  percent,
                  updatedAt: Date.now(),
                  isOfflinePlayback: activeMoviePlayback.isOffline,
                  downloadTaskId: activeMoviePlayback.downloadTaskId,
                  movieSnapshot: activeMoviePlayback.movieSnapshot,
                });
              }}
            />
          ) : activeVideoItem ? (
            <LazyImmersiveVideoPlayer
              item={activeVideoItem}
              thumbnailUrl={thumbnails[activeVideoItem.id]}
              nextVideoTitle={nextFolderVideoItem?.title}
              nextVideoFolder={nextFolderVideoItem?.folder}
              nextVideoThumbnail={
                nextFolderVideoItem ? thumbnails[nextFolderVideoItem.id] : undefined
              }
              onClose={() => setActiveVideoId(null)}
              onProgress={handleProgress}
              onNext={nextFolderVideoItem ? openNextVideo : undefined}
              onPrev={prevFolderVideoItem ? openPrevVideo : undefined}
              onAttachMissingFile={handleAttachMissingFile}
            />
          ) : null}
        </Suspense>
      )}

      {/* Embedded Official YouTube IFrame Music Video Player */}
      {activeMusicVideo && (
        <MusicVideoPlayerModal
          track={activeMusicVideo.track}
          queue={activeMusicVideo.queue}
          onSelectTrack={(nextTrack) =>
            setActiveMusicVideo((prev) =>
              prev ? { track: nextTrack, queue: prev.queue } : { track: nextTrack, queue: [nextTrack] }
            )
          }
          onClose={() => setActiveMusicVideo(null)}
          onPauseBackgroundMusic={onPauseStreamingMusic}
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
