import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Disc3,
  Download,
  Edit3,
  Film,
  HardDrive,
  Headphones,
  Heart,
  History,
  RefreshCw,
  Settings,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  Album,
  ArtistProfile,
  EraType,
  RegionType,
  Track,
} from '../data/tracks';
import { OfflineCachedTrackEntry } from '../utils/offlineCache';
import { extractYouTubeId } from './AddSongModal';

export interface CommunitySubmission {
  id: string;
  title: string;
  devanagariTitle: string;
  artist: string;
  region: RegionType;
  youtubeId: string;
  submittedBy: string;
  status: 'pending' | 'approved' | 'rejected';
}

export type KafalTheme = 'nanda-devi-light' | 'nanda-devi-dark';

interface AdminAndProfileTabProps {
  /**
   * Must ONLY be true when verified by a trusted server-side authorization
   * mechanism. Frontend-only flags or localStorage switches never unlock CMS.
   */
  isAuthorizedAdmin?: boolean;
  theme: KafalTheme;
  activeThemeName?: string;
  onToggleTheme: () => void;
  allTracks: Track[];
  allArtists: ArtistProfile[];
  allAlbums: Album[];
  favoritesCount: number;
  followedArtistsCount: number;
  recentlyPlayedCount: number;
  offlineCachedCount: number;
  cachedEntriesList?: OfflineCachedTrackEntry[];
  totalThumbnailBlobBytes?: number;
  autoCacheEnabled: boolean;
  onToggleAutoCache: () => void;
  autoDownloadFavPlaylists?: boolean;
  onToggleAutoDownloadFavPlaylists?: () => void;
  onSyncFavoritePlaylistsOffline?: () => Promise<void> | void;
  onClearOfflineCache?: () => void;
  isSyncingOfflineBlobs?: boolean;
  onAddOrUpdateArtist: (artist: ArtistProfile) => void;
  onAddTrack: (track: Track) => void;
  onAddAlbum: (album: Album) => void;
  // Real Media Player & Settings navigation shortcuts
  onOpenLocalMusic?: () => void;
  onOpenLocalVideo?: () => void;
  onOpenDownloads?: () => void;
  onOpenSettings?: () => void;
  onOpenEqualizer?: () => void;
  // One-tap local backup & restore
  onExportBackup?: () => void;
  onParseBackupJson?: (jsonText: string) => {
    ok: boolean;
    error?: string;
    data?: Record<string, unknown>;
  };
  onApplyBackupPayload?: (
    parsed: Record<string, unknown>,
    mode: 'merge' | 'replace'
  ) => { ok: boolean; message: string };
  backupFeedback?: { ok: boolean; message: string } | null;
  onDismissBackupFeedback?: () => void;
}

const INITIAL_SUBMISSIONS: CommunitySubmission[] = [
  {
    id: 'sub-1',
    title: 'Buraansh Ki Daali',
    devanagariTitle: 'बुराँश की डाली',
    artist: 'Saurabh Maithani',
    region: 'Garhwali',
    youtubeId: 'A4tzOVhGGpc',
    submittedBy: 'community_contributor',
    status: 'pending',
  },
  {
    id: 'sub-2',
    title: 'Almora Bazar Ma',
    devanagariTitle: 'अल्मोड़ा बाज़ार मा',
    artist: 'Kamla Devi',
    region: 'Kumaoni',
    youtubeId: 'A4tzOVhGGpc',
    submittedBy: 'heritage_archive',
    status: 'pending',
  },
];

export const ProfileHeaderCard: React.FC<{
  favoritesCount: number;
  followedArtistsCount: number;
  recentlyPlayedCount: number;
  offlineCachedCount: number;
  onOpenSettings?: () => void;
}> = ({
  favoritesCount,
  followedArtistsCount,
  recentlyPlayedCount,
  offlineCachedCount,
  onOpenSettings,
}) => (
  <section
    aria-label="Profile overview"
    className="kafal-card rounded-3xl p-4 sm:p-5 space-y-4 overflow-hidden"
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-purple-600 via-fuchsia-500 to-pink-500 p-[2px] shadow-md shrink-0">
          <div className="w-full h-full rounded-full bg-[var(--bg-card)] flex items-center justify-center">
            <Headphones className="w-6 h-6 sm:w-7 sm:h-7 text-purple-400" />
          </div>
        </div>
        <div className="min-w-0">
          <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary truncate leading-tight">
            Music Listener
          </h2>
          <p className="text-xs sm:text-[13px] kafal-text-secondary truncate mt-0.5">
            Welcome to Kafal FM
          </p>
        </div>
      </div>

      {onOpenSettings && (
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open preferences"
          className="min-h-[38px] px-3 sm:px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-purple-400/60 text-xs font-bold kafal-text-primary inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
        >
          <Settings className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden xs:inline sm:inline">Preferences</span>
        </button>
      )}
    </div>

    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-[var(--border-hairline)]">
      <div className="p-3 rounded-2xl kafal-elevated min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold kafal-text-muted">
          <Heart className="w-3.5 h-3.5 text-pink-400 shrink-0" />
          <span className="truncate">Liked Songs</span>
        </div>
        <p className="font-display font-extrabold text-lg sm:text-xl kafal-tabular kafal-text-primary mt-1">
          {favoritesCount}
        </p>
      </div>
      <div className="p-3 rounded-2xl kafal-elevated min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold kafal-text-muted">
          <Users className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          <span className="truncate">Followed Artists</span>
        </div>
        <p className="font-display font-extrabold text-lg sm:text-xl kafal-tabular kafal-text-primary mt-1">
          {followedArtistsCount}
        </p>
      </div>
      <div className="p-3 rounded-2xl kafal-elevated min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold kafal-text-muted">
          <History className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
          <span className="truncate">Listening History</span>
        </div>
        <p className="font-display font-extrabold text-lg sm:text-xl kafal-tabular kafal-text-primary mt-1">
          {recentlyPlayedCount}
        </p>
      </div>
      <div className="p-3 rounded-2xl kafal-elevated min-w-0">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold kafal-text-muted">
          <Download className="w-3.5 h-3.5 text-pink-400 shrink-0" />
          <span className="truncate">Downloads</span>
        </div>
        <p className="font-display font-extrabold text-lg sm:text-xl kafal-tabular text-purple-400 mt-1">
          {offlineCachedCount}
        </p>
      </div>
    </div>
  </section>
);

export const AdminAndProfileTab: React.FC<AdminAndProfileTabProps> = ({
  isAuthorizedAdmin = false,
  allTracks,
  allArtists,
  allAlbums,
  cachedEntriesList = [],
  totalThumbnailBlobBytes = 0,
  autoCacheEnabled,
  onToggleAutoCache,
  autoDownloadFavPlaylists = false,
  onToggleAutoDownloadFavPlaylists,
  onSyncFavoritePlaylistsOffline,
  onClearOfflineCache,
  isSyncingOfflineBlobs = false,
  onAddOrUpdateArtist,
  onAddTrack,
  onAddAlbum,
  onOpenLocalMusic,
  onOpenLocalVideo,
  onOpenDownloads,
  onOpenSettings,
  onOpenEqualizer,
  onExportBackup,
  onParseBackupJson,
  onApplyBackupPayload,
  backupFeedback,
  onDismissBackupFeedback,
}) => {
  const backupFileInputRef = useRef<HTMLInputElement>(null);
  const [adminSubTab, setAdminSubTab] = useState<
    'overview' | 'artists' | 'upload' | 'albums' | 'moderation'
  >('overview');

  // Artist Form State (only rendered for server-authorized administrators)
  const [editingArtistId, setEditingArtistId] = useState<string | null>(null);
  const [artistName, setArtistName] = useState('');
  const [artistDeva, setArtistDeva] = useState('');
  const [artistRegion, setArtistRegion] = useState<RegionType>('Garhwali');
  const [artistRoleTitle, setArtistRoleTitle] = useState('');
  const [artistBio, setArtistBio] = useState('');
  const [artistVideoId, setArtistVideoId] = useState('JnLqkI-88Qo');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClearDownloads, setConfirmClearDownloads] = useState(false);

  // Track Upload State
  const [trackTitle, setTrackTitle] = useState('');
  const [trackDeva, setTrackDeva] = useState('');
  const [trackArtist, setTrackArtist] = useState('');
  const [trackRegion, setTrackRegion] = useState<RegionType>('Garhwali');
  const [trackEra, setTrackEra] = useState<EraType>('Modern Indie');
  const [trackYoutubeOrUrl, setTrackYoutubeOrUrl] = useState('');
  const [trackLicense, setTrackLicense] = useState('CC-BY-4.0 / Official Licensed');

  // Album Form State
  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDeva, setAlbumDeva] = useState('');
  const [albumArtist, setAlbumArtist] = useState('');
  const [albumRegion, setAlbumRegion] = useState<RegionType>('Garhwali');
  const [albumYear, setAlbumYear] = useState('2026');
  const [albumNotes, setAlbumNotes] = useState('');

  // Moderation State
  const [submissions, setSubmissions] =
    useState<CommunitySubmission[]>(INITIAL_SUBMISSIONS);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleSaveArtist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin || !artistName.trim()) return;
    const id =
      editingArtistId ||
      artistName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
    const ytId = extractYouTubeId(artistVideoId) || 'JnLqkI-88Qo';
    const newArtist: ArtistProfile = {
      id,
      name: artistName.trim(),
      devanagariName: artistDeva.trim() || artistName.trim(),
      region: artistRegion,
      roleTitle: artistRoleTitle.trim() || `${artistRegion} Folk Vocalist`,
      bio:
        artistBio.trim() ||
        `Celebrated ${artistRegion} vocalist preserving folk melodies on Kafal FM.`,
      photoVideoId: ytId,
      monogram: artistName
        .trim()
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      searchKeywords: [artistName.trim()],
    };
    onAddOrUpdateArtist(newArtist);
    setEditingArtistId(null);
    setArtistName('');
    setArtistDeva('');
    setArtistRoleTitle('');
    setArtistBio('');
    showToast(`Saved artist profile: ${newArtist.name}`);
  };

  const handleUploadTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin || !trackTitle.trim() || !trackArtist.trim()) return;
    const isDirectAudio =
      trackYoutubeOrUrl.startsWith('http') &&
      /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(trackYoutubeOrUrl);
    const ytId = isDirectAudio
      ? ''
      : extractYouTubeId(trackYoutubeOrUrl) || 'A4tzOVhGGpc';

    const created: Track = {
      id: `admin-track-${Date.now()}`,
      title: trackTitle.trim(),
      devanagariTitle: trackDeva.trim() || trackTitle.trim(),
      artist: trackArtist.trim(),
      artistId: 'new-wave-2026',
      albumId: 'album-2026-drops',
      albumTitle: 'Kafal FM Licensed Archive',
      releaseYear: '2026',
      releaseDateTag: 'Licensed Upload',
      isLatestRelease: true,
      valley: `${trackRegion} Valley`,
      era: trackEra,
      region: trackRegion,
      folkForm: 'Lok Geet',
      instruments: ['Bansuri', 'Dhol-Damau', 'Hurka'],
      youtubeId: ytId,
      audioUrl: isDirectAudio ? trackYoutubeOrUrl.trim() : undefined,
      license: trackLicense,
      durationSeconds: 240,
      moods: ['roadtrip', 'wedding'],
      culturalNote: `Published under ${trackLicense}.`,
      lyrics: {
        devanagari: [trackDeva.trim() || trackTitle.trim()],
        romanized: [trackTitle.trim()],
        meaning: [`${trackTitle.trim()} by ${trackArtist.trim()}`],
      },
      credits: {
        leadSingers: trackArtist.trim(),
        coSingers: '',
        lyricist: 'Traditional / Original',
        composer: trackArtist.trim(),
        arranger: 'Kafal FM Studio',
        studio: 'Official Studio',
        label: trackLicense,
        director: 'Official',
        cast: trackArtist.trim(),
      },
      behindTheScenes: {
        originAndInspiration: 'Curated for the Kafal FM catalog.',
        makingAndAnecdotes: `Licensed under ${trackLicense}.`,
      },
      glossary: [],
      musicology: {
        folkFormDescription: `${trackRegion} folk composition.`,
        bpm: 112,
        taal: 'Pahadi Dadra',
        raagInfluence: 'Raag Pahadi',
        instrumentRoles: [],
      },
      mediaAppearances: [],
      isCustom: true,
    };

    onAddTrack(created);
    setTrackTitle('');
    setTrackDeva('');
    setTrackArtist('');
    setTrackYoutubeOrUrl('');
    showToast(`Published licensed track: ${created.title}`);
  };

  const handleCreateAlbum = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthorizedAdmin || !albumTitle.trim() || !albumArtist.trim()) return;
    const newAlbum: Album = {
      id: `album-${Date.now()}`,
      title: albumTitle.trim(),
      devanagariTitle: albumDeva.trim() || albumTitle.trim(),
      artist: albumArtist.trim(),
      releaseYear: albumYear.trim() || '2026',
      era: 'Modern Indie',
      region: albumRegion,
      label: 'Kafal FM Label',
      coverYoutubeId: 'A4tzOVhGGpc',
      linerNotes:
        albumNotes.trim() ||
        `Curated ${albumRegion} album celebrating folk heritage.`,
      culturalLegacy: 'Preserved in the Kafal FM catalog.',
    };
    onAddAlbum(newAlbum);
    setAlbumTitle('');
    setAlbumDeva('');
    setAlbumArtist('');
    setAlbumNotes('');
    showToast(`Created album: ${newAlbum.title}`);
  };

  const handleModerateSubmission = (
    sub: CommunitySubmission,
    action: 'approved' | 'rejected'
  ) => {
    if (!isAuthorizedAdmin) return;
    setSubmissions((prev) =>
      prev.map((item) =>
        item.id === sub.id ? { ...item, status: action } : item
      )
    );
    if (action === 'approved') {
      const approvedTrack: Track = {
        id: `mod-${sub.id}-${Date.now()}`,
        title: sub.title,
        devanagariTitle: sub.devanagariTitle,
        artist: sub.artist,
        artistId: 'new-wave-2026',
        albumId: 'album-2026-drops',
        albumTitle: 'Community Verified Collection',
        releaseYear: '2026',
        isLatestRelease: true,
        valley: sub.region,
        era: 'Modern Indie',
        region: sub.region,
        folkForm: 'Lok Geet',
        instruments: ['Bansuri', 'Dhol-Damau'],
        youtubeId: sub.youtubeId,
        durationSeconds: 235,
        moods: ['roadtrip'],
        culturalNote: 'Approved community submission.',
        lyrics: {
          devanagari: [sub.devanagariTitle],
          romanized: [sub.title],
          meaning: [`${sub.title} by ${sub.artist}`],
        },
        credits: {
          leadSingers: sub.artist,
          coSingers: '',
          lyricist: 'Traditional',
          composer: sub.artist,
          arranger: 'Studio',
          studio: 'Official',
          label: 'Community Verified',
          director: 'Official',
          cast: sub.artist,
        },
        behindTheScenes: {
          originAndInspiration: 'Approved via catalog moderation.',
          makingAndAnecdotes: 'Community contribution.',
        },
        glossary: [],
        musicology: {
          folkFormDescription: `${sub.region} folk song.`,
          bpm: 110,
          taal: 'Dadra',
          raagInfluence: 'Raag Pahadi',
          instrumentRoles: [],
        },
        mediaAppearances: [],
        isCustom: true,
      };
      onAddTrack(approvedTrack);
      showToast(`Approved & published "${sub.title}"`);
    } else {
      showToast(`Rejected submission "${sub.title}".`);
    }
  };

  const totalAudioBytes = cachedEntriesList.reduce(
    (acc, item) => acc + (item.sizeBytes || 0),
    0
  );
  const totalAudioKb = Math.round(totalAudioBytes / 1024);
  const totalArtKb = Math.round(totalThumbnailBlobBytes / 1024);

  const mediaShortcuts = [
    onOpenLocalMusic && {
      id: 'local-music',
      label: 'Local Music Library',
      sub: 'On-device audio & playlists',
      icon: Disc3,
      tint: 'text-purple-400',
      onClick: onOpenLocalMusic,
    },
    onOpenLocalVideo && {
      id: 'local-video',
      label: 'Local Video Library',
      sub: 'Full-screen player & subtitles',
      icon: Film,
      tint: 'text-pink-400',
      onClick: onOpenLocalVideo,
    },
    onOpenDownloads && {
      id: 'downloads',
      label: 'Downloaded Media',
      sub: `${cachedEntriesList.length} cached tracks`,
      icon: Download,
      tint: 'text-fuchsia-400',
      onClick: onOpenDownloads,
    },
    onOpenSettings && {
      id: 'media-storage',
      label: 'Media Storage',
      sub: 'Cache, quality & privacy',
      icon: HardDrive,
      tint: 'text-purple-400',
      onClick: onOpenSettings,
    },
    onOpenSettings && {
      id: 'playback-settings',
      label: 'Playback Settings',
      sub: 'Crossfade, sleep timer & audio',
      icon: Settings,
      tint: 'text-pink-400',
      onClick: onOpenSettings,
    },
    onOpenEqualizer && {
      id: 'equalizer',
      label: 'Equalizer',
      sub: 'Tune bass, treble & presets',
      icon: Sliders,
      tint: 'text-fuchsia-400',
      onClick: onOpenEqualizer,
    },
  ].filter(Boolean) as Array<{
    id: string;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    tint: string;
    onClick: () => void;
  }>;

  const garhwaliCount = allTracks.filter((t) => t.region === 'Garhwali').length;
  const kumaoniCount = allTracks.filter((t) => t.region === 'Kumaoni').length;
  const jaunsariCount = allTracks.filter((t) => t.region === 'Jaunsari').length;

  return (
    <div className="space-y-4 sm:space-y-5 overflow-x-hidden">
      {statusMessage && (
        <div className="p-3 rounded-2xl kafal-sync-pill text-xs font-bold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 shrink-0" />
            <span className="truncate">{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Media Player Quick Shortcuts */}
      {mediaShortcuts.length > 0 && (
        <section
          aria-label="Media Player shortcuts"
          className="kafal-card rounded-3xl p-4 sm:p-5 space-y-3.5"
        >
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-purple-400">
              Media Player
            </p>
            <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
              Libraries &amp; Audio Tools
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {mediaShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  className="p-3 rounded-2xl kafal-elevated border border-[var(--border-hairline)] hover:border-purple-400/50 flex items-center gap-3 text-left transition-colors cursor-pointer min-w-0"
                >
                  <div className="w-10 h-10 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0">
                    <Icon className={`w-4.5 h-4.5 ${item.tint}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-[13px] font-bold kafal-text-primary truncate">
                      {item.label}
                    </p>
                    <p className="text-[11px] kafal-text-muted truncate">
                      {item.sub}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 kafal-text-muted shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Media Player Downloads & Media Storage Controls */}
      <section
        aria-label="Media Player Downloads and Storage"
        className="kafal-card rounded-3xl p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-600/20 to-pink-500/20 border border-purple-400/30 flex items-center justify-center shrink-0">
              <HardDrive className="w-4 h-4 text-purple-400" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-sm sm:text-base kafal-text-primary truncate">
                Media Player Downloads
              </h3>
              <p className="text-[11px] kafal-text-muted font-mono tabular-nums truncate">
                {cachedEntriesList.length} cached · {totalAudioKb} KB audio · {totalArtKb} KB artwork
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onSyncFavoritePlaylistsOffline && (
              <button
                type="button"
                disabled={isSyncingOfflineBlobs}
                onClick={() => {
                  void onSyncFavoritePlaylistsOffline();
                  showToast('Syncing eligible tracks to Media Player Downloads...');
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingOfflineBlobs ? 'animate-spin' : ''}`}
                />
                <span>Sync Playlists</span>
              </button>
            )}
            {onClearOfflineCache && cachedEntriesList.length > 0 && (
              confirmClearDownloads ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearOfflineCache();
                      setConfirmClearDownloads(false);
                      showToast('Cleared Media Player downloads.');
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-pink-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearDownloads(false)}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[var(--bg-elevated)] text-[11px] font-semibold kafal-text-secondary cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearDownloads(true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] font-bold kafal-text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-pink-400" />
                  <span>Clear</span>
                </button>
              )
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onToggleAutoCache}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl kafal-elevated border border-[var(--border-hairline)] text-left cursor-pointer"
          >
            <span className="text-xs font-semibold kafal-text-primary truncate">
              Auto-Cache Played Songs
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                autoCacheEnabled
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                  : 'bg-[var(--bg-card)] kafal-text-muted'
              }`}
            >
              {autoCacheEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleAutoDownloadFavPlaylists?.();
              showToast(
                autoDownloadFavPlaylists
                  ? 'Auto-download for favorite playlists turned OFF.'
                  : 'Auto-download for favorite playlists enabled.'
              );
            }}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl kafal-elevated border border-[var(--border-hairline)] text-left cursor-pointer"
          >
            <span className="text-xs font-semibold kafal-text-primary truncate">
              Auto-Download Liked Playlists
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                autoDownloadFavPlaylists
                  ? 'bg-gradient-to-r from-purple-600 to-pink-500 text-white'
                  : 'bg-[var(--bg-card)] kafal-text-muted'
              }`}
            >
              {autoDownloadFavPlaylists ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </section>

      {/* One-Tap Library Backup & Restore */}
      {(onExportBackup || (onParseBackupJson && onApplyBackupPayload)) && (
        <section className="kafal-card rounded-3xl p-4 sm:p-5 space-y-3">
          <input
            ref={backupFileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file || !onParseBackupJson || !onApplyBackupPayload) return;
              const reader = new FileReader();
              reader.onload = () => {
                const text = String(reader.result || '');
                const parsed = onParseBackupJson(text);
                if (!parsed.ok || !parsed.data) {
                  showToast(parsed.error || 'Invalid backup JSON file.');
                  return;
                }
                const applied = onApplyBackupPayload(parsed.data, 'merge');
                showToast(applied.message);
              };
              reader.readAsText(file);
            }}
          />

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <h3 className="font-display font-extrabold text-sm sm:text-base kafal-text-primary">
                Library Backup &amp; Restore
              </h3>
              <p className="text-[11px] kafal-text-muted">
                Saved locally on this device. Export a copy or restore anytime in one tap.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onExportBackup && (
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-pink-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Backup (.json)</span>
                </button>
              )}
              {onParseBackupJson && onApplyBackupPayload && (
                <button
                  type="button"
                  onClick={() => backupFileInputRef.current?.click()}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] hover:border-purple-400/50 text-xs font-bold kafal-text-primary flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-purple-400" />
                  <span>Restore</span>
                </button>
              )}
            </div>
          </div>

          {backupFeedback && (
            <div className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3 py-2 text-xs flex items-center justify-between gap-2">
              <span className={backupFeedback.ok ? 'kafal-text-primary' : 'text-pink-400'}>
                {backupFeedback.message}
              </span>
              {onDismissBackupFeedback && (
                <button
                  type="button"
                  onClick={onDismissBackupFeedback}
                  className="kafal-text-muted hover:kafal-text-primary cursor-pointer"
                  aria-label="Dismiss backup notice"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Catalog Management Studio — ONLY visible to server-verified administrators */}
      {isAuthorizedAdmin && (
        <section className="kafal-card rounded-3xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-purple-400">
                Authorized Content Management
              </span>
              <h3 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
                Catalog Studio
              </h3>
            </div>

            <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {(
                [
                  { id: 'overview', label: 'Analytics' },
                  { id: 'artists', label: 'Artists' },
                  { id: 'upload', label: 'Upload Track' },
                  { id: 'albums', label: 'Albums' },
                  {
                    id: 'moderation',
                    label: `Moderation (${submissions.filter((s) => s.status === 'pending').length})`,
                  },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdminSubTab(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                    adminSubTab === t.id
                      ? 'kafal-btn-primary'
                      : 'bg-[var(--bg-elevated)] kafal-text-primary'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {adminSubTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl kafal-elevated">
                  <span className="text-xs kafal-text-muted">Total Catalog Songs</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allTracks.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated">
                  <span className="text-xs kafal-text-muted">Verified Artists</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allArtists.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated">
                  <span className="text-xs kafal-text-muted">Albums</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allAlbums.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated">
                  <span className="text-xs kafal-text-muted">Pending Review</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums text-pink-400 mt-1">
                    {submissions.filter((s) => s.status === 'pending').length}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl kafal-elevated space-y-2">
                <h4 className="font-display font-bold text-xs uppercase tracking-wider kafal-text-muted">
                  Regional Distribution
                </h4>
                <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <span className="kafal-text-secondary">Garhwali:</span>{' '}
                    <strong className="kafal-text-primary">{garhwaliCount}</strong>
                  </div>
                  <div>
                    <span className="kafal-text-secondary">Kumaoni:</span>{' '}
                    <strong className="kafal-text-primary">{kumaoniCount}</strong>
                  </div>
                  <div>
                    <span className="kafal-text-secondary">Jaunsari:</span>{' '}
                    <strong className="kafal-text-primary">{jaunsariCount}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {adminSubTab === 'artists' && (
            <div className="space-y-4">
              <form onSubmit={handleSaveArtist} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="Artist Name"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={artistDeva}
                    onChange={(e) => setArtistDeva(e.target.value)}
                    placeholder="देवनागरी नाम"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                  />
                  <select
                    value={artistRegion}
                    onChange={(e) => setArtistRegion(e.target.value as RegionType)}
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary"
                  >
                    <option value="Garhwali">Garhwali</option>
                    <option value="Kumaoni">Kumaoni</option>
                    <option value="Jaunsari">Jaunsari</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={artistRoleTitle}
                    onChange={(e) => setArtistRoleTitle(e.target.value)}
                    placeholder="Role / Title"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={artistVideoId}
                    onChange={(e) => setArtistVideoId(e.target.value)}
                    placeholder="Portrait YouTube ID"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={artistBio}
                  onChange={(e) => setArtistBio(e.target.value)}
                  placeholder="Artist biography..."
                  className="w-full px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
                  >
                    {editingArtistId ? 'Update Artist' : 'Save Artist'}
                  </button>
                  {editingArtistId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArtistId(null);
                        setArtistName('');
                        setArtistDeva('');
                        setArtistRoleTitle('');
                        setArtistBio('');
                      }}
                      className="px-4 py-2.5 rounded-xl kafal-elevated text-xs font-bold kafal-text-secondary cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-2 pt-3 border-t border-[var(--border-hairline)] max-h-60 overflow-y-auto">
                {allArtists.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between p-2.5 rounded-xl kafal-elevated text-xs gap-2"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold kafal-text-primary">{a.name}</span>{' '}
                      <span className="kafal-text-muted">· {a.region}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArtistId(a.id);
                        setArtistName(a.name);
                        setArtistDeva(a.devanagariName);
                        setArtistRegion(
                          a.region === 'Garhwali' ||
                            a.region === 'Kumaoni' ||
                            a.region === 'Jaunsari'
                            ? a.region
                            : 'Garhwali'
                        );
                        setArtistRoleTitle(a.roleTitle);
                        setArtistBio(a.bio);
                        setArtistVideoId(a.photoVideoId);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] text-[11px] font-bold kafal-text-primary flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {adminSubTab === 'upload' && (
            <form onSubmit={handleUploadTrack} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="Song Title *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={trackDeva}
                  onChange={(e) => setTrackDeva(e.target.value)}
                  placeholder="देवनागरी शीर्षक"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={trackArtist}
                  onChange={(e) => setTrackArtist(e.target.value)}
                  placeholder="Lead Artist *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <select
                  value={trackRegion}
                  onChange={(e) => setTrackRegion(e.target.value as RegionType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary"
                >
                  <option value="Garhwali">Garhwali</option>
                  <option value="Kumaoni">Kumaoni</option>
                  <option value="Jaunsari">Jaunsari</option>
                </select>
                <select
                  value={trackEra}
                  onChange={(e) => setTrackEra(e.target.value as EraType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary"
                >
                  <option value="Modern Indie">Modern Indie</option>
                  <option value="Golden Classics">Golden Classics</option>
                  <option value="2000s Revival">2000s Revival</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={trackYoutubeOrUrl}
                  onChange={(e) => setTrackYoutubeOrUrl(e.target.value)}
                  placeholder="YouTube URL / ID or Direct Audio URL *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={trackLicense}
                  onChange={(e) => setTrackLicense(e.target.value)}
                  placeholder="License"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
              >
                Publish Track
              </button>
            </form>
          )}

          {adminSubTab === 'albums' && (
            <form onSubmit={handleCreateAlbum} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={albumTitle}
                  onChange={(e) => setAlbumTitle(e.target.value)}
                  placeholder="Album Title *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={albumDeva}
                  onChange={(e) => setAlbumDeva(e.target.value)}
                  placeholder="देवनागरी एल्बम नाम"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={albumArtist}
                  onChange={(e) => setAlbumArtist(e.target.value)}
                  placeholder="Primary Artist *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
                <select
                  value={albumRegion}
                  onChange={(e) => setAlbumRegion(e.target.value as RegionType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary"
                >
                  <option value="Garhwali">Garhwali</option>
                  <option value="Kumaoni">Kumaoni</option>
                  <option value="Jaunsari">Jaunsari</option>
                </select>
                <input
                  type="text"
                  value={albumYear}
                  onChange={(e) => setAlbumYear(e.target.value)}
                  placeholder="Release Year"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
                />
              </div>
              <textarea
                rows={2}
                value={albumNotes}
                onChange={(e) => setAlbumNotes(e.target.value)}
                placeholder="Liner notes..."
                className="w-full px-3.5 py-2.5 rounded-xl kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary focus:outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl kafal-btn-primary text-xs font-bold cursor-pointer"
              >
                Save Album
              </button>
            </form>
          )}

          {adminSubTab === 'moderation' && (
            <div className="space-y-3">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-2xl kafal-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="font-display font-bold text-sm kafal-text-primary">
                      {sub.title}
                    </span>
                    <p className="text-xs kafal-text-secondary truncate">
                      {sub.artist} · {sub.region}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {sub.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleModerateSubmission(sub, 'approved')}
                          className="px-3.5 py-1.5 rounded-xl kafal-sync-pill text-xs font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerateSubmission(sub, 'rejected')}
                          className="px-3.5 py-1.5 rounded-xl bg-pink-500/15 text-pink-400 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-bold uppercase kafal-text-muted">
                        {sub.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
