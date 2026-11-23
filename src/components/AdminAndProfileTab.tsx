import React, { useState, useRef } from 'react';
import {
  User,
  ShieldCheck,
  Music,
  Plus,
  Check,
  X,
  Download,
  Upload,
  Settings,
  BarChart3,
  Disc,
  FolderPlus,
  Sun,
  Moon,
  Lock,
  Unlock,
  Trash2,
  Edit3,
  Heart,
  HardDrive,
  RefreshCw,
  Sliders,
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
  audioQuality?: '96kbps' | '192kbps' | '320kbps';
  onChangeAudioQuality?: (quality: '96kbps' | '192kbps' | '320kbps') => void;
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
  onExportBackup: () => void;
  onImportBackupJson: (jsonText: string) => boolean;
}

const INITIAL_SUBMISSIONS: CommunitySubmission[] = [
  {
    id: 'sub-1',
    title: 'Buraansh Ki Daali',
    devanagariTitle: 'बुराँश की डाली',
    artist: 'Saurabh Maithani',
    region: 'Garhwali',
    youtubeId: 'cvLb-GmVWpw',
    submittedBy: 'dehradun_folk_archivist',
    status: 'pending',
  },
  {
    id: 'sub-2',
    title: 'Almora Bazar Ma',
    devanagariTitle: 'अल्मोड़ा बाज़ार मा',
    artist: 'Kamla Devi & Ensemble',
    region: 'Kumaoni',
    youtubeId: 'A4tzOVhGGpc',
    submittedBy: 'kumaon_heritage_society',
    status: 'pending',
  },
];

export const AdminAndProfileTab: React.FC<AdminAndProfileTabProps> = ({
  theme,
  activeThemeName,
  onToggleTheme,
  allTracks,
  allArtists,
  allAlbums,
  favoritesCount,
  followedArtistsCount,
  recentlyPlayedCount,
  offlineCachedCount,
  cachedEntriesList = [],
  totalThumbnailBlobBytes = 0,
  audioQuality = '192kbps',
  onChangeAudioQuality,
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
  onExportBackup,
  onImportBackupJson,
}) => {
  // User Auth & Role-Based Access Control (persisted in localStorage)
  const [userProfile, setUserProfile] = useState<{
    name: string;
    email: string;
    role: 'Listener' | 'Admin Archivist';
    homeValley: string;
  }>(() => {
    try {
      const saved = localStorage.getItem('kafal_fm_user_profile_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      name: 'Himanshu Joshi',
      email: 'Joshihimanshu199798@gmail.com',
      role: 'Admin Archivist',
      homeValley: 'Almora & Dehradun, Uttarakhand',
    };
  });

  const [adminSubTab, setAdminSubTab] = useState<
    'overview' | 'artists' | 'upload' | 'albums' | 'moderation'
  >('overview');

  // Artist Form State
  const [editingArtistId, setEditingArtistId] = useState<string | null>(null);
  const [artistName, setArtistName] = useState('');
  const [artistDeva, setArtistDeva] = useState('');
  const [artistRegion, setArtistRegion] = useState<RegionType>('Garhwali');
  const [artistRoleTitle, setArtistRoleTitle] = useState('');
  const [artistBio, setArtistBio] = useState('');
  const [artistVideoId, setArtistVideoId] = useState('JnLqkI-88Qo');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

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

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const toggleRole = () => {
    const nextRole =
      userProfile.role === 'Admin Archivist' ? 'Listener' : 'Admin Archivist';
    const updated = { ...userProfile, role: nextRole as 'Listener' | 'Admin Archivist' };
    setUserProfile(updated);
    try {
      localStorage.setItem('kafal_fm_user_profile_v1', JSON.stringify(updated));
    } catch {
      // ignore
    }
    showToast(`Switched role to ${nextRole}`);
  };

  const handleSaveArtist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!artistName.trim()) return;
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
        `Celebrated ${artistRegion} vocalist preserving Uttarakhand folk melodies on Kafal FM.`,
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
    if (!trackTitle.trim() || !trackArtist.trim()) return;
    const isDirectAudio =
      trackYoutubeOrUrl.startsWith('http') &&
      /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(trackYoutubeOrUrl);
    const ytId = isDirectAudio
      ? ''
      : extractYouTubeId(trackYoutubeOrUrl) || 'cvLb-GmVWpw';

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
      valley: `${trackRegion} Valley, Uttarakhand`,
      era: trackEra,
      region: trackRegion,
      folkForm: 'Lok Geet',
      instruments: ['Bansuri', 'Dhol-Damau', 'Hurka'],
      youtubeId: ytId,
      audioUrl: isDirectAudio ? trackYoutubeOrUrl.trim() : undefined,
      license: trackLicense,
      durationSeconds: 240,
      moods: ['roadtrip', 'wedding'],
      culturalNote: `Uploaded via Kafal FM Admin CMS under ${trackLicense}.`,
      lyrics: {
        devanagari: [trackDeva.trim() || trackTitle.trim(), 'देवभूमि उत्तराखंड लोक संगीत'],
        romanized: [trackTitle.trim(), 'Devbhoomi Uttarakhand Lok Sangeet'],
        meaning: [`${trackTitle.trim()} by ${trackArtist.trim()}`, 'Authentic Uttarakhand folk recording'],
      },
      credits: {
        leadSingers: trackArtist.trim(),
        coSingers: 'Ensemble',
        lyricist: 'Traditional / Original',
        composer: trackArtist.trim(),
        arranger: 'Kafal FM Studio',
        studio: 'Dehradun',
        label: trackLicense,
        director: 'Official',
        cast: trackArtist.trim(),
      },
      behindTheScenes: {
        originAndInspiration: 'Curated and verified by Kafal FM Archival Board.',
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
    if (!albumTitle.trim() || !albumArtist.trim()) return;
    const newAlbum: Album = {
      id: `album-${Date.now()}`,
      title: albumTitle.trim(),
      devanagariTitle: albumDeva.trim() || albumTitle.trim(),
      artist: albumArtist.trim(),
      releaseYear: albumYear.trim() || '2026',
      era: 'Modern Indie',
      region: albumRegion,
      label: 'Kafal FM Archival Label',
      coverYoutubeId: 'cvLb-GmVWpw',
      linerNotes:
        albumNotes.trim() ||
        `Curated ${albumRegion} album celebrating the heritage of Uttarakhand.`,
      culturalLegacy: 'Preserved in the Kafal FM Uttarakhand Vault.',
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
        albumTitle: 'Community Verified Archive',
        releaseYear: '2026',
        isLatestRelease: true,
        valley: `${sub.region}, Uttarakhand`,
        era: 'Modern Indie',
        region: sub.region,
        folkForm: 'Lok Geet',
        instruments: ['Bansuri', 'Dhol-Damau'],
        youtubeId: sub.youtubeId,
        durationSeconds: 235,
        moods: ['roadtrip'],
        culturalNote: `Submitted by @${sub.submittedBy} and approved by Admin Archivist.`,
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
          arranger: 'Uttarakhand Studio',
          studio: 'Dehradun',
          label: 'Community Verified',
          director: 'Official',
          cast: sub.artist,
        },
        behindTheScenes: {
          originAndInspiration: 'Approved via Kafal FM Artist Moderation.',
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
      showToast(`Approved & published "${sub.title}" to catalog!`);
    } else {
      showToast(`Rejected submission "${sub.title}".`);
    }
  };

  const garhwaliCount = allTracks.filter((t) => t.region === 'Garhwali').length;
  const kumaoniCount = allTracks.filter((t) => t.region === 'Kumaoni').length;
  const jaunsariCount = allTracks.filter((t) => t.region === 'Jaunsari').length;

  return (
    <div className="space-y-6 animate-fade-in-up">
      {statusMessage && (
        <div className="p-3.5 rounded-2xl kafal-sync-pill text-xs font-bold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="hover:opacity-75 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Authenticated Listener & Role Card */}
      <div className="kafal-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl kafal-btn-primary kafal-ink-border kafal-shadow-pill flex items-center justify-center font-display font-black text-2xl">
              {userProfile.name
                .split(' ')
                .map((n) => n[0])
                .join('')}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
                  {userProfile.name}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md kafal-sync-pill shadow-none text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{userProfile.role}</span>
                </span>
              </div>
              <p className="text-xs kafal-text-secondary mt-0.5">{userProfile.email}</p>
              <p className="text-[11px] kafal-text-muted">
                {userProfile.homeValley}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleRole}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-1.5 cursor-pointer"
            >
              {userProfile.role === 'Admin Archivist' ? (
                <>
                  <Unlock className="w-3.5 h-3.5 kafal-accent-text" />
                  <span>Admin CMS: Unlocked</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Switch to Admin CMS</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-2 cursor-pointer"
              title="Toggle between Light and Dark mode"
            >
              {theme === 'nanda-devi-light' ? (
                <>
                  <Sun className="w-3.5 h-3.5 kafal-accent-text" />
                  <span
                    className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Theme: {activeThemeName || 'Vesper Slate (Light)'}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 kafal-accent-text" />
                  <span
                    className="w-2 h-2 rounded-full bg-[var(--accent-primary)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>Theme: {activeThemeName ? `${activeThemeName} (Dark)` : 'Vesper Slate (Dark)'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Listener Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t-[1.5px] border-[var(--border-ink)]/15">
          <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
            <span className="text-[11px] font-bold kafal-text-muted">Saved Favorites</span>
            <p className="font-display font-extrabold text-xl font-mono tabular-nums kafal-text-primary mt-0.5">
              {favoritesCount}
            </p>
          </div>
          <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
            <span className="text-[11px] font-bold kafal-text-muted">Followed Artists</span>
            <p className="font-display font-extrabold text-xl font-mono tabular-nums kafal-text-primary mt-0.5">
              {followedArtistsCount}
            </p>
          </div>
          <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
            <span className="text-[11px] font-bold kafal-text-muted">Listening History</span>
            <p className="font-display font-extrabold text-xl font-mono tabular-nums kafal-text-primary mt-0.5">
              {recentlyPlayedCount}
            </p>
          </div>
          <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
            <span className="text-[11px] font-bold kafal-text-muted">Offline Downloads</span>
            <p className="font-display font-extrabold text-xl font-mono tabular-nums kafal-accent-text mt-0.5">
              {offlineCachedCount}
            </p>
          </div>
        </div>

        {/* Offline Vault & Smart Storage Management Widget */}
        {(() => {
          const gCount = cachedEntriesList.filter(
            (e) => e.track.region === 'Garhwali'
          ).length;
          const kCount = cachedEntriesList.filter(
            (e) => e.track.region === 'Kumaoni'
          ).length;
          const jCount = cachedEntriesList.filter(
            (e) => e.track.region === 'Jaunsari'
          ).length;
          const totalCached = Math.max(1, cachedEntriesList.length);
          const totalAudioBytes = cachedEntriesList.reduce(
            (acc, item) => acc + (item.sizeBytes || 0),
            0
          );
          const totalAudioKb = Math.round(totalAudioBytes / 1024);
          const totalArtKb = Math.round(totalThumbnailBlobBytes / 1024);

          return (
            <div className="pt-3 border-t-[1.5px] border-[var(--border-ink)]/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl kafal-feature-pill flex items-center justify-center shrink-0">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-display font-bold text-xs sm:text-sm kafal-text-primary">
                      Offline Vault &amp; Smart Storage Manager
                    </h4>
                    <p className="text-[11px] kafal-text-muted font-mono tabular-nums">
                      {cachedEntriesList.length} Cached · {totalAudioKb} KB Audio · {totalArtKb} KB Cover Blobs
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {onSyncFavoritePlaylistsOffline && (
                    <button
                      type="button"
                      disabled={isSyncingOfflineBlobs}
                      onClick={() => {
                        void onSyncFavoritePlaylistsOffline();
                        showToast('Syncing favorite playlists & cover art to Offline Vault...');
                      }}
                      className="px-3 py-1.5 rounded-xl kafal-btn-primary text-[11px] font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${isSyncingOfflineBlobs ? 'animate-spin' : ''}`}
                      />
                      <span>Sync Fav Playlists</span>
                    </button>
                  )}
                  {onClearOfflineCache && cachedEntriesList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClearOfflineCache();
                        showToast('Cleared all offline cached audio & cover art.');
                      }}
                      className="px-2.5 py-1.5 rounded-xl kafal-highlight-bg text-[11px] font-bold flex items-center gap-1 kafal-tactile cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Cached Garhwali / Kumaoni / Jaunsari Breakdown & Segmented Bar */}
              <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold kafal-text-primary">
                    Cached Dialect Breakdown
                  </span>
                  <div className="flex items-center gap-3 font-mono tabular-nums font-bold">
                    <span className="flex items-center gap-1 kafal-text-primary">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-highlight)] border border-[var(--border-ink)]" />
                      Garhwali: {gCount}
                    </span>
                    <span className="flex items-center gap-1 kafal-text-primary">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-primary)] border border-[var(--border-ink)]" />
                      Kumaoni: {kCount}
                    </span>
                    <span className="flex items-center gap-1 kafal-text-primary">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-sync-fg)] border border-[var(--border-ink)]" />
                      Jaunsari: {jCount}
                    </span>
                  </div>
                </div>

                <div className="w-full h-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-ink)] overflow-hidden flex">
                  {cachedEntriesList.length > 0 ? (
                    <>
                      <div
                        className="h-full bg-[var(--accent-highlight)] transition-all duration-300"
                        style={{ width: `${(gCount / totalCached) * 100}%` }}
                      />
                      <div
                        className="h-full bg-[var(--accent-primary)] transition-all duration-300"
                        style={{ width: `${(kCount / totalCached) * 100}%` }}
                      />
                      <div
                        className="h-full bg-[var(--accent-sync-fg)] transition-all duration-300"
                        style={{ width: `${(jCount / totalCached) * 100}%` }}
                      />
                    </>
                  ) : (
                    <div className="h-full w-full bg-transparent" />
                  )}
                </div>
              </div>

              {/* Audio Quality Selector + Auto-Download Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold kafal-text-primary flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 kafal-accent-text" />
                      <span>Offline &amp; Stream Audio Quality</span>
                    </span>
                    <span className="text-[10px] font-mono font-bold kafal-accent-text">
                      {audioQuality}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: '96kbps', label: 'Data Saver', sub: '96 kbps' },
                        { id: '192kbps', label: 'Balanced', sub: '192 kbps' },
                        { id: '320kbps', label: 'Studio HD', sub: '320 kbps' },
                      ] as const
                    ).map((opt) => {
                      const active = audioQuality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onChangeAudioQuality?.(opt.id);
                            showToast(`Audio quality set to ${opt.label} (${opt.sub})`);
                          }}
                          className={`px-2 py-1.5 rounded-xl text-left kafal-tactile cursor-pointer ${
                            active
                              ? 'kafal-btn-primary'
                              : 'bg-[var(--bg-card)] kafal-text-primary'
                          }`}
                        >
                          <span className="block text-[11px] font-bold leading-tight">
                            {opt.label}
                          </span>
                          <span
                            className={`block text-[10px] font-mono tabular-nums ${
                              active ? 'opacity-85' : 'kafal-text-muted'
                            }`}
                          >
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] space-y-2 flex flex-col justify-between">
                  <span className="text-[11px] font-bold kafal-text-primary">
                    Smart Auto-Download Rules
                  </span>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={onToggleAutoCache}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border-[1.5px] border-[var(--border-ink)] text-left cursor-pointer"
                    >
                      <span className="text-[11px] font-semibold kafal-text-primary">
                        Auto-Cache Played Songs
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border border-[var(--border-ink)] text-[10px] font-extrabold ${
                          autoCacheEnabled
                            ? 'kafal-sync-pill shadow-none'
                            : 'kafal-elevated kafal-text-muted'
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
                            : 'Auto-download for favorite playlists enabled!'
                        );
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border-[1.5px] border-[var(--border-ink)] text-left cursor-pointer"
                    >
                      <span className="text-[11px] font-semibold kafal-text-primary">
                        Auto-Download Favorite Playlists
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border border-[var(--border-ink)] text-[10px] font-extrabold ${
                          autoDownloadFavPlaylists
                            ? 'kafal-feature-pill'
                            : 'kafal-elevated kafal-text-muted'
                        }`}
                      >
                        {autoDownloadFavPlaylists ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Data Persistence & Backup/Restore */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-[1.5px] border-[var(--border-ink)]/15">
          <span className="text-[11px] kafal-text-muted">
            Export or restore your local favorites, playlists &amp; catalog backup
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 kafal-accent-text" />
              <span>Export Vault Backup (JSON)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  const ok = onImportBackupJson(String(reader.result || ''));
                  showToast(
                    ok
                      ? 'Vault & Library backup restored successfully!'
                      : 'Invalid backup JSON file.'
                  );
                };
                reader.readAsText(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 kafal-accent-text" />
              <span>Restore Backup</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Admin & Artist Management CMS */}
      {userProfile.role === 'Admin Archivist' && (
        <div className="kafal-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-[1.5px] border-[var(--border-ink)]/15 pb-4">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-wider kafal-accent-text">
                Authorized Content Management System
              </span>
              <h3 className="font-display font-extrabold text-lg sm:text-xl kafal-text-primary">
                Admin &amp; Artist Studio
              </h3>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'overview', label: 'Analytics' },
                  { id: 'artists', label: 'Artists' },
                  { id: 'upload', label: 'Upload Track' },
                  { id: 'albums', label: 'Albums' },
                  { id: 'moderation', label: `Moderation (${submissions.filter((s) => s.status === 'pending').length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAdminSubTab(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap kafal-tactile cursor-pointer ${
                    adminSubTab === t.id
                      ? 'kafal-btn-primary'
                      : 'bg-[var(--bg-card)] kafal-text-primary'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-tab 1: Content Statistics & Overview */}
          {adminSubTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
                  <span className="text-xs kafal-text-muted">Total Catalog Songs</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allTracks.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
                  <span className="text-xs kafal-text-muted">Verified Artists</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allArtists.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
                  <span className="text-xs kafal-text-muted">Archival Albums</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-text-primary mt-1">
                    {allAlbums.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)]">
                  <span className="text-xs kafal-text-muted">Pending Submissions</span>
                  <p className="font-display font-extrabold text-2xl font-mono tabular-nums kafal-highlight-text mt-1">
                    {submissions.filter((s) => s.status === 'pending').length}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] space-y-2.5">
                <h4 className="font-display font-bold text-xs uppercase tracking-wider kafal-text-muted">
                  Regional Catalog Distribution
                </h4>
                <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <span className="kafal-text-secondary">Garhwali:</span>{' '}
                    <strong className="kafal-text-primary">{garhwaliCount} tracks</strong>
                  </div>
                  <div>
                    <span className="kafal-text-secondary">Kumaoni:</span>{' '}
                    <strong className="kafal-text-primary">{kumaoniCount} tracks</strong>
                  </div>
                  <div>
                    <span className="kafal-text-secondary">Jaunsari:</span>{' '}
                    <strong className="kafal-text-primary">{jaunsariCount} tracks</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Sub-tab 2: Add / Edit Artists */}
          {adminSubTab === 'artists' && (
            <div className="space-y-5">
              <form onSubmit={handleSaveArtist} className="space-y-3">
                <h4 className="font-display font-bold text-sm kafal-text-primary">
                  {editingArtistId ? 'Edit Artist Profile' : 'Add New Uttarakhand Artist'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={artistName}
                    onChange={(e) => setArtistName(e.target.value)}
                    placeholder="Artist Name (e.g. Heera Singh Rana)"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={artistDeva}
                    onChange={(e) => setArtistDeva(e.target.value)}
                    placeholder="देवनागरी नाम (e.g. हीरा सिंह राणा)"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                  />
                  <select
                    value={artistRegion}
                    onChange={(e) => setArtistRegion(e.target.value as RegionType)}
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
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
                    placeholder="Role / Title (e.g. Padma Shri • Folk Poet)"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                  />
                  <input
                    type="text"
                    value={artistVideoId}
                    onChange={(e) => setArtistVideoId(e.target.value)}
                    placeholder="YouTube Video ID for Portrait (e.g. JnLqkI-88Qo)"
                    className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                  />
                </div>

                <textarea
                  rows={2}
                  value={artistBio}
                  onChange={(e) => setArtistBio(e.target.value)}
                  placeholder="Artist biography, musical lineage, and regional awards..."
                  className="w-full px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl kafal-btn-primary kafal-tactile text-xs font-bold cursor-pointer"
                  >
                    {editingArtistId ? 'Update Artist' : 'Save Verified Artist'}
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
                      className="px-4 py-2.5 rounded-xl kafal-elevated kafal-tactile text-xs font-bold kafal-text-secondary cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-2 pt-3 border-t-[1.5px] border-[var(--border-ink)]/15 max-h-60 overflow-y-auto">
                {allArtists.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between p-2.5 rounded-xl kafal-elevated border border-[var(--border-ink)] text-xs"
                  >
                    <div>
                      <span className="font-bold kafal-text-primary">{a.name}</span>{' '}
                      <span className="font-devanagari kafal-accent-text">
                        ({a.devanagariName})
                      </span>{' '}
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
                      className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] kafal-tactile text-[11px] font-bold kafal-text-primary flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sub-tab 3: Upload Licensed Music */}
          {adminSubTab === 'upload' && (
            <form onSubmit={handleUploadTrack} className="space-y-3">
              <h4 className="font-display font-bold text-sm kafal-text-primary">
                Upload Licensed Song (YouTube ID or Direct Audio URL)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={trackTitle}
                  onChange={(e) => setTrackTitle(e.target.value)}
                  placeholder="Song Title (English) *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={trackDeva}
                  onChange={(e) => setTrackDeva(e.target.value)}
                  placeholder="देवनागरी शीर्षक"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={trackArtist}
                  onChange={(e) => setTrackArtist(e.target.value)}
                  placeholder="Lead Singer / Artist *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
                <select
                  value={trackRegion}
                  onChange={(e) => setTrackRegion(e.target.value as RegionType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
                >
                  <option value="Garhwali">Garhwali</option>
                  <option value="Kumaoni">Kumaoni</option>
                  <option value="Jaunsari">Jaunsari</option>
                </select>
                <select
                  value={trackEra}
                  onChange={(e) => setTrackEra(e.target.value as EraType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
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
                  placeholder="YouTube URL / 11-char ID or Direct .mp3/.wav URL *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={trackLicense}
                  onChange={(e) => setTrackLicense(e.target.value)}
                  placeholder="License (e.g. CC-BY-4.0 / Archival License)"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl kafal-btn-primary kafal-tactile text-xs font-bold cursor-pointer"
              >
                Publish Track to Catalog
              </button>
            </form>
          )}

          {/* Sub-tab 4: Manage Albums */}
          {adminSubTab === 'albums' && (
            <form onSubmit={handleCreateAlbum} className="space-y-3">
              <h4 className="font-display font-bold text-sm kafal-text-primary">
                Create New Archival Album or Cassette Collection
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={albumTitle}
                  onChange={(e) => setAlbumTitle(e.target.value)}
                  placeholder="Album Title *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
                <input
                  type="text"
                  value={albumDeva}
                  onChange={(e) => setAlbumDeva(e.target.value)}
                  placeholder="देवनागरी एल्बम नाम"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs font-devanagari kafal-text-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={albumArtist}
                  onChange={(e) => setAlbumArtist(e.target.value)}
                  placeholder="Primary Artist *"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
                <select
                  value={albumRegion}
                  onChange={(e) => setAlbumRegion(e.target.value as RegionType)}
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary"
                >
                  <option value="Garhwali">Garhwali</option>
                  <option value="Kumaoni">Kumaoni</option>
                  <option value="Jaunsari">Jaunsari</option>
                </select>
                <input
                  type="text"
                  value={albumYear}
                  onChange={(e) => setAlbumYear(e.target.value)}
                  placeholder="Release Year (e.g. 1995 or 2026)"
                  className="px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
                />
              </div>
              <textarea
                rows={2}
                value={albumNotes}
                onChange={(e) => setAlbumNotes(e.target.value)}
                placeholder="Liner notes & cultural significance..."
                className="w-full px-3.5 py-2.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs kafal-text-primary focus:outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl kafal-btn-primary kafal-tactile text-xs font-bold cursor-pointer"
              >
                Save Album Collection
              </button>
            </form>
          )}

          {/* Sub-tab 5: Moderate Artist Submissions */}
          {adminSubTab === 'moderation' && (
            <div className="space-y-3">
              <h4 className="font-display font-bold text-sm kafal-text-primary">
                Community &amp; Artist Song Submissions Queue
              </h4>
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-3.5 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm kafal-text-primary">
                        {sub.title}
                      </span>
                      <span className="font-devanagari text-xs font-bold kafal-accent-text">
                        ({sub.devanagariTitle})
                      </span>
                    </div>
                    <p className="text-xs kafal-text-secondary">
                      Artist: {sub.artist} · Region: {sub.region} · Submitted by @{sub.submittedBy}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {sub.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleModerateSubmission(sub, 'approved')}
                          className="px-3.5 py-1.5 rounded-xl kafal-sync-pill kafal-tactile text-xs font-bold cursor-pointer"
                        >
                          Approve &amp; Publish
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerateSubmission(sub, 'rejected')}
                          className="px-3.5 py-1.5 rounded-xl kafal-highlight-bg kafal-tactile text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-bold uppercase kafal-text-muted">
                        Status: {sub.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
