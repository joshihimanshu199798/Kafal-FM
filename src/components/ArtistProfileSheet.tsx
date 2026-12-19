import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  Play,
  Pause,
  Shuffle,
  Search,
  RefreshCw,
  Heart,
  Share2,
  ShieldCheck,
  Bookmark,
  X,
  ArrowUpDown,
  Music,
  CheckCircle2,
  Disc,
  ExternalLink,
  Tag,
  ChevronRight,
} from 'lucide-react';
import { Album, ArtistProfile, Track } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  MULTI_LANGUAGE_ARTIST_META,
  getArtistLanguage,
  getArtistLanguageGroup,
  getArtistLanguageLabel,
  getLanguageOrDialectBadgeClasses,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import { parseTrackEntities } from '../utils/trackMetadataParser';
import {
  ArtistSyncProgress,
  buildOwnArtistAliases,
  fetchArtistFullDiscography,
  getCachedArtistDiscography,
} from '../services/artistSongsService';
import { getDialectBadgeClasses } from '../utils/dialectBadge';
import { resolveArtistProfileChannelUrl } from '../utils/trackLicensing';
import { TrackArtwork } from './TrackArtwork';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { SafeCoverImage } from './SafeCoverImage';
import {
  CatalogAlbum,
  buildGroupedAlbumsFromTracks,
  formatAlbumDuration,
} from '../utils/albumGroupingEngine';

type SortMode = 'popular' | 'latest' | 'az';
type ArtistSection = 'all' | 'popular' | 'albums';

interface ArtistProfileSheetProps {
  artist: ArtistProfile;
  allTracks: Track[];
  allAlbums?: Album[];
  allArtists: ArtistProfile[];
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  followedArtists: string[];
  onBack: () => void;
  onSelectArtist: (artist: ArtistProfile) => void;
  onToggleFollowArtist: (artistId: string, e?: React.MouseEvent) => void;
  onShareEntity: (title: string, text: string) => void;
  onSelectTrack: (track: Track, customQueue?: Track[]) => void;
  onShuffleQueue: (tracks: Track[]) => void;
  onSaveToVault: (track: Track, e?: React.MouseEvent) => void;
  onOpenVaultAlbum: (album: Album) => void;
  onSongCountResolved: (artistId: string, count: number) => void;
  onSelectGenre?: (genre: string) => void;
  artistGroupedAlbums?: CatalogAlbum[];
  onOpenCatalogAlbum?: (album: CatalogAlbum) => void;
  onPlayCatalogAlbum?: (album: CatalogAlbum) => void;
}

const formatTime = (sec: number): string => {
  if (!sec || !Number.isFinite(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const ArtistProfileSheet: React.FC<ArtistProfileSheetProps> = ({
  artist,
  allTracks,
  allAlbums = [],
  allArtists,
  currentTrack,
  isPlaying,
  favorites,
  followedArtists,
  onBack,
  onSelectArtist,
  onToggleFollowArtist,
  onShareEntity,
  onSelectTrack,
  onShuffleQueue,
  onSaveToVault,
  onOpenVaultAlbum,
  onSongCountResolved,
  onSelectGenre,
  artistGroupedAlbums = [],
  onOpenCatalogAlbum,
  onPlayCatalogAlbum,
}) => {
  const heroCardRef = useRef<HTMLDivElement | null>(null);
  const rawScrollProgress = useMotionValue(0);
  const smoothScrollProgress = useSpring(rawScrollProgress, {
    stiffness: 320,
    damping: 34,
    mass: 0.45,
  });
  const heroAvatarScale = useTransform(smoothScrollProgress, [0, 1], [1, 0.7]);
  const heroAvatarOpacity = useTransform(smoothScrollProgress, [0, 1], [1, 0.72]);
  const navNameOpacity = useTransform(smoothScrollProgress, [0.28, 0.82], [0, 1]);
  const navNameY = useTransform(smoothScrollProgress, [0.28, 0.82], [8, 0]);
  const navNameScale = useTransform(smoothScrollProgress, [0.28, 0.82], [0.94, 1]);

  useEffect(() => {
    rawScrollProgress.set(0);
    const heroEl = heroCardRef.current;
    if (!heroEl) return;

    // Find closest scrollable ancestor (desktop main column) in addition to window (mobile)
    let scrollParent: HTMLElement | null = heroEl.parentElement;
    while (scrollParent) {
      const style = window.getComputedStyle(scrollParent);
      if (
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        scrollParent.scrollHeight > scrollParent.clientHeight
      ) {
        break;
      }
      scrollParent = scrollParent.parentElement;
    }

    const updateProgress = () => {
      const el = heroCardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const boundaryTop = scrollParent
        ? scrollParent.getBoundingClientRect().top + 116
        : 116;
      const scrolledPast = Math.max(0, boundaryTop - rect.top);
      rawScrollProgress.set(Math.min(1, scrolledPast / 115));
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    scrollParent?.addEventListener('scroll', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      scrollParent?.removeEventListener('scroll', updateProgress);
    };
  }, [artist.id, rawScrollProgress]);
  const [discography, setDiscography] = useState<Track[]>(() => {
    const cached = getCachedArtistDiscography(artist);
    return cached ? cached.songs : [];
  });
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return !getCachedArtistDiscography(artist);
  });
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<ArtistSyncProgress | null>(
    null
  );
  const [fetchedAt, setFetchedAt] = useState<number | null>(() => {
    const cached = getCachedArtistDiscography(artist);
    return cached ? cached.fetchedAt : null;
  });
  const [filterQuery, setFilterQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('popular');
  const [activeSection, setActiveSection] = useState<ArtistSection>('all');

  const loadDiscography = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setIsSyncing(true);
        setSyncProgress({
          percent: 6,
          stage: `Starting sync for ${artist.name}...`,
          foundCount: 0,
        });
      } else {
        const cached = getCachedArtistDiscography(artist);
        if (cached && cached.songs.length > 0) {
          setDiscography(cached.songs);
          setFetchedAt(cached.fetchedAt);
          setIsLoading(false);
          onSongCountResolved(artist.id, cached.songs.length);
        } else {
          setIsLoading(true);
          setSyncProgress({
            percent: 8,
            stage: `Fetching ${artist.name} catalog...`,
            foundCount: 0,
          });
        }
      }

      try {
        const res = await fetchArtistFullDiscography(artist, allTracks, {
          forceRefresh,
          onProgress: (prog) => {
            if (forceRefresh || !getCachedArtistDiscography(artist)) {
              setSyncProgress(prog);
            }
          },
        });
        setDiscography(res.songs);
        setFetchedAt(res.fetchedAt);
        onSongCountResolved(artist.id, res.songs.length);
        if (forceRefresh) {
          setSyncProgress({
            percent: 100,
            stage: `Synced ${res.songs.length} verified songs`,
            foundCount: res.songs.length,
          });
        }
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
        window.setTimeout(() => {
          setSyncProgress((prev) => (prev && prev.percent >= 100 ? null : prev));
        }, 1400);
      }
    },
    [artist, allTracks, onSongCountResolved]
  );

  useEffect(() => {
    setFilterQuery('');
    setSyncProgress(null);
    setActiveSection('all');
    const cached = getCachedArtistDiscography(artist);
    if (cached && cached.songs.length > 0) {
      setDiscography(cached.songs);
      setFetchedAt(cached.fetchedAt);
      setIsLoading(false);
      onSongCountResolved(artist.id, cached.songs.length);
    } else {
      setDiscography([]);
      setFetchedAt(null);
      setIsLoading(true);
    }
    loadDiscography(false);
  }, [artist.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const ext = ARTIST_EXTENDED_META[artist.id] || MULTI_LANGUAGE_ARTIST_META[artist.id];
  const artistLanguage = getArtistLanguage(artist);
  const artistLanguageGroup = getArtistLanguageGroup(artist);
  const artistLanguageLabel = getArtistLanguageLabel(artist);
  const isFollowed = followedArtists.includes(artist.id);
  const followersCount = (ext?.followersCount || 185000) + (isFollowed ? 1 : 0);

  const artistAlbums = useMemo(() => {
    const ownAliases = buildOwnArtistAliases(artist);
    return allAlbums.filter((al) =>
      ownAliases.some((alias) => al.artist.toLowerCase().includes(alias))
    );
  }, [allAlbums, artist]);

  // Cohesive auto-grouped Albums, EPs & Singles for this artist
  const derivedArtistAlbums = useMemo<CatalogAlbum[]>(() => {
    const byNormTitle = new Map<string, CatalogAlbum>();

    for (const alb of artistGroupedAlbums) {
      const key = alb.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (key && !byNormTitle.has(key)) {
        byNormTitle.set(key, alb);
      }
    }

    if (discography.length > 0) {
      const autoBuilt = buildGroupedAlbumsFromTracks({
        tracks: discography,
        selectedLanguages: [artistLanguage],
        customUserAlbums: [],
      });
      for (const alb of autoBuilt.allScopedAlbums) {
        if (alb.isConceptAlbum) continue;
        const key = alb.title.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (key && !byNormTitle.has(key)) {
          byNormTitle.set(key, alb);
        }
      }
    }

    return Array.from(byNormTitle.values()).sort((a, b) => {
      if (b.tracks.length !== a.tracks.length) return b.tracks.length - a.tracks.length;
      return b.releaseYear - a.releaseYear;
    });
  }, [artistGroupedAlbums, discography, artistLanguage]);

  // Unique genres derived from all tracks performed by this artist
  const artistGenres = useMemo(() => {
    const ownAliases = buildOwnArtistAliases(artist);
    const localArtistTracks = allTracks.filter(
      (t) =>
        t.artistId === artist.id ||
        ownAliases.some((alias) => t.artist.toLowerCase().includes(alias))
    );

    const mergedById = new Map<string, Track>();
    for (const t of localArtistTracks) mergedById.set(t.id, t);
    for (const t of discography) mergedById.set(t.id, t);

    const counts = new Map<string, number>();
    for (const t of mergedById.values()) {
      const form = (t.folkForm || '').trim();
      if (
        form &&
        !/^(live\s*\/\s*interview|live stream|unknown|other)$/i.test(form)
      ) {
        counts.set(form, (counts.get(form) || 0) + 1);
      }
    }

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([genre, count]) => ({ genre, count }));
  }, [artist, allTracks, discography]);

  const relatedArtists = useMemo(
    () =>
      allArtists
        .filter((a) => {
          if (a.id === artist.id) return false;
          if (ext?.relatedArtistIds?.includes(a.id)) return true;
          const otherLang = getArtistLanguage(a);
          if (artistLanguage !== 'Uttarakhandi') {
            return otherLang === artistLanguage;
          }
          return otherLang === 'Uttarakhandi' && a.region === artist.region;
        })
        .slice(0, 6),
    [allArtists, artist, artistLanguage, ext]
  );

  const displayedSongs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const basePool =
      activeSection === 'popular'
        ? discography.slice(0, Math.min(12, discography.length))
        : discography;

    const filtered = q
      ? basePool.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.devanagariTitle.toLowerCase().includes(q) ||
            t.albumTitle.toLowerCase().includes(q) ||
            t.releaseYear.includes(q)
        )
      : [...basePool];

    if (sortMode === 'latest') {
      return [...filtered].sort((a, b) => {
        const yearA = parseInt(a.releaseYear, 10) || 0;
        const yearB = parseInt(b.releaseYear, 10) || 0;
        if (yearB !== yearA) return yearB - yearA;
        return a.title.localeCompare(b.title);
      });
    }
    if (sortMode === 'az') {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    return filtered;
  }, [discography, activeSection, filterQuery, sortMode]);

  const handlePlayAll = () => {
    const pool = displayedSongs.length > 0 ? displayedSongs : discography;
    if (pool.length > 0) {
      onSelectTrack(pool[0], pool);
    }
  };

  const handleShuffleAll = () => {
    const pool = displayedSongs.length > 0 ? displayedSongs : discography;
    if (pool.length > 0) {
      onShuffleQueue(pool);
    }
  };

  const syncLabel = useMemo(() => {
    if (!fetchedAt) return 'Live Catalog';
    const diffMin = Math.floor((Date.now() - fetchedAt) / 60000);
    if (diffMin < 1) return 'Synced just now';
    if (diffMin < 60) return `Synced ${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    return `Cached ${diffHr}h ago`;
  }, [fetchedAt]);

  return (
    <div className="space-y-5 pb-44 animate-fade-in-up">
      {/* Scroll-Triggered Sticky Top Navigation Bar (Fades in Artist Name & Mini Avatar) */}
      <div className="sticky top-[64px] sm:top-[68px] z-20 -mx-1 px-2.5 py-2 rounded-2xl kafal-glass border border-[var(--border-hairline)] flex items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-1.5 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile cursor-pointer shrink-0"
          >
            ← Back
          </button>

          <motion.div
            style={{
              opacity: navNameOpacity,
              y: navNameY,
              scale: navNameScale,
            }}
            className="flex items-center gap-2 min-w-0"
          >
            <div className="w-7 h-7 rounded-full overflow-hidden border border-[var(--border-ink)] shrink-0">
              <ArtistPortraitAvatar
                artist={artist}
                name={artist.name}
                sizeClass="w-full h-full"
                roundedClass="rounded-full"
                textClass="text-[10px]"
                ringClass=""
              />
            </div>
            <div className="min-w-0">
              <p className="font-display font-extrabold text-xs sm:text-sm kafal-text-primary truncate leading-tight">
                {artist.name}
              </p>
              <p className="text-[10px] font-semibold kafal-text-muted truncate leading-tight">
                {discography.length} {discography.length === 1 ? 'track' : 'tracks'}
              </p>
            </div>
          </motion.div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => loadDiscography(true)}
            disabled={isSyncing}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            title="Refresh full discography"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 kafal-accent-text ${
                isSyncing ? 'animate-spin' : ''
              }`}
            />
            <span className="hidden sm:inline">
              {isSyncing ? 'Syncing...' : 'Sync Songs'}
            </span>
          </button>

          <button
            type="button"
            onClick={(e) => onToggleFollowArtist(artist.id, e)}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer ${
              isFollowed
                ? 'kafal-highlight-bg'
                : 'bg-[var(--bg-card)] kafal-text-primary'
            }`}
          >
            <Heart
              className={`w-3.5 h-3.5 ${isFollowed ? 'fill-current' : ''}`}
            />
            <span>{isFollowed ? 'Following' : 'Follow'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onShareEntity(artist.name, artist.roleTitle)
            }
            aria-label={`Share ${artist.name}`}
            className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[var(--bg-card)] text-xs font-bold kafal-text-primary kafal-tactile flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 kafal-accent-text" />
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </div>

      {/* Tactile Ink-Bordered Artist Profile Card */}
      <div ref={heroCardRef} className="rounded-3xl overflow-hidden kafal-card">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-ink)]/15">
          <div className="flex items-center gap-4 min-w-0">
            <motion.div
              style={{
                scale: heroAvatarScale,
                opacity: heroAvatarOpacity,
              }}
              className="origin-center w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-[1.5px] border-[var(--border-ink)] shadow-[var(--pill-shadow)] shrink-0 will-change-transform"
            >
              <ArtistPortraitAvatar
                artist={artist}
                name={artist.name}
                sizeClass="w-full h-full"
                roundedClass="rounded-2xl"
                textClass="text-2xl"
                ringClass=""
              />
            </motion.div>

            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide ${getLanguageOrDialectBadgeClasses(
                    artistLanguageLabel
                  )}`}
                >
                  {artistLanguageLabel}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md kafal-sync-pill text-[10px] font-extrabold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>{discography.length} Tracks</span>
                </span>
              </div>

              <h2 className="font-display font-black text-xl sm:text-2xl tracking-tight kafal-text-primary leading-tight">
                {artist.name}
              </h2>
              <p className="text-xs font-medium kafal-text-secondary truncate">
                {artist.roleTitle}
              </p>
              <p className="text-[11px] kafal-text-muted truncate">
                {ext?.originDistrict ||
                  (artistLanguageGroup === 'pahadi'
                    ? `${artistLanguageLabel}, Uttarakhand`
                    : `${artistLanguageLabel} Music`)}{' '}
                · {followersCount.toLocaleString()} fans
              </p>
              {(() => {
                const channel = resolveArtistProfileChannelUrl(artist);
                return (
                  <a
                    href={channel.url}
                    target="_blank"
                    rel="noopener"
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold kafal-accent-text hover:underline pt-0.5"
                  >
                    <span>Visit {channel.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                );
              })()}
            </div>
          </div>

          {/* Primary Play & Shuffle Buttons */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handlePlayAll}
              disabled={discography.length === 0}
              className="px-4 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play All</span>
            </button>

            <button
              type="button"
              onClick={handleShuffleAll}
              disabled={discography.length === 0}
              className="px-4 py-2 rounded-xl kafal-amber-pill text-xs font-bold flex items-center gap-1.5 kafal-tactile cursor-pointer disabled:opacity-50"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Shuffle</span>
            </button>
          </div>
        </div>

        {/* Biography, Honours & Clickable Genres Pill Section */}
        <div className="p-4 sm:px-5 sm:py-4 space-y-3 kafal-elevated">
          <p className="text-xs sm:text-sm kafal-text-secondary leading-relaxed">
            {artist.bio}
          </p>
          {ext?.awards && ext.awards.length > 0 && (
            <div className="text-[11px] kafal-text-muted">
              <strong className="kafal-text-primary">Honours:</strong>{' '}
              {ext.awards.join(' · ')}
            </div>
          )}

          {/* Clickable Genres Pill Section (Filters Explore Tab on Click) */}
          {artistGenres.length > 0 && (
            <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
                  <Tag className="w-3 h-3 shrink-0" />
                  <span>Genres</span>
                </span>
                <span className="text-[10px] font-medium kafal-text-muted">
                  Tap a genre to explore matching songs
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {artistGenres.map(({ genre, count }) => (
                  <motion.button
                    key={genre}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => onSelectGenre?.(genre)}
                    className="group px-3 py-1 rounded-full kafal-card border border-[var(--border-hairline)] hover:border-[var(--accent-primary)]/50 text-[11px] font-bold kafal-text-primary hover:kafal-accent-text inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    title={`Filter Explore by ${genre}`}
                  >
                    <span>{genre}</span>
                    <span className="text-[9.5px] font-semibold kafal-text-muted kafal-tabular">
                      {count}
                    </span>
                    <ChevronRight className="w-3 h-3 opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                  </motion.button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section Filter Pills: All Songs | Popular | Albums | Live/Interviews */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { id: 'all', label: `All Songs (${discography.length})` },
              { id: 'popular', label: 'Popular' },
              {
                id: 'albums',
                label: `Albums & Singles (${derivedArtistAlbums.length || artistAlbums.length})`,
              },
            ] as const
          ).map((sec) => {
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 kafal-tactile cursor-pointer ${
                  isActive
                    ? 'kafal-btn-primary'
                    : 'kafal-elevated kafal-text-primary'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-mono kafal-text-muted">
          {syncLabel}
        </span>
      </div>

      {/* Sync Progress Bar */}
      {(isSyncing || isLoading || syncProgress) && (
        <div className="p-3.5 rounded-2xl kafal-card space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              {syncProgress && syncProgress.percent >= 100 && !isSyncing ? (
                <CheckCircle2 className="w-4 h-4 kafal-accent-text shrink-0" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 kafal-accent-text animate-spin shrink-0" />
              )}
              <span className="font-semibold kafal-text-primary truncate">
                {syncProgress?.stage ||
                  `Fetching ${artist.name} discography...`}
              </span>
            </div>
            <span className="font-mono tabular-nums font-bold kafal-accent-text shrink-0">
              {syncProgress?.percent ?? 15}%
            </span>
          </div>

          <div className="relative h-2 w-full rounded-full kafal-elevated border border-[var(--border-ink)] overflow-hidden">
            <div
              className="h-full transition-all duration-500 bg-[var(--accent-primary)]"
              style={{ width: `${Math.max(8, syncProgress?.percent ?? 15)}%` }}
            />
          </div>
        </div>
      )}

      {/* SECTION 1 & 2: Top Songs + Cleanly Separated Albums & Singles */}
      {(activeSection === 'all' || activeSection === 'popular') && (
        <div className="space-y-5">
          {/* Top Songs Heading */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
              {activeSection === 'popular' ? 'Popular Tracks' : 'Top Songs'}
            </h3>
            <span className="text-[11px] font-semibold kafal-text-muted">
              {displayedSongs.length} {displayedSongs.length === 1 ? 'track' : 'tracks'}
            </span>
          </div>

          {/* In-Artist Search & Sort Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 kafal-text-muted" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder={`Filter songs by ${artist.name}...`}
                className="w-full pl-10 pr-9 py-2 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] text-xs sm:text-sm kafal-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
                  title="Clear filter"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 kafal-text-muted mr-1 shrink-0" />
              {(
                [
                  { id: 'latest', label: 'Latest' },
                  { id: 'popular', label: 'Popular' },
                  { id: 'az', label: 'A–Z' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap kafal-tactile cursor-pointer ${
                    sortMode === opt.id
                      ? 'kafal-btn-primary'
                      : 'kafal-elevated kafal-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Songs List */}
          {isLoading && discography.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl kafal-card animate-pulse"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-10 h-10 rounded-lg kafal-elevated shrink-0" />
                    <div className="space-y-2 flex-1 max-w-xs">
                      <div className="h-3.5 rounded kafal-elevated w-3/4" />
                      <div className="h-3 rounded kafal-elevated w-1/2" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : displayedSongs.length === 0 ? (
            <div className="p-8 rounded-2xl kafal-card text-center space-y-2">
              <Music className="w-8 h-8 kafal-accent-text mx-auto" />
              <p className="font-display font-bold text-sm kafal-text-primary">
                {filterQuery
                  ? `No songs matched "${filterQuery}"`
                  : `No tracks found yet for ${artist.name}`}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {displayedSongs.map((track, index) => {
                const isCurrent = currentTrack?.id === track.id;
                const isPlayingThis = isCurrent && isPlaying;
                const isSavedToVault = favorites.includes(track.id);
                const queueContext = displayedSongs;
                const parsedMeta = parseTrackEntities(track);
                const subtitleLine =
                  parsedMeta.featuredArtists.length > 0
                    ? `feat. ${parsedMeta.featuredArtists.join(', ')}`
                    : parsedMeta.versionOrMovieTag || track.albumTitle;

                return (
                  <div
                    key={track.id}
                    onClick={() => onSelectTrack(track, queueContext)}
                    className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl transition-all cursor-pointer group ${
                      isCurrent ? 'kafal-card-active' : 'kafal-card hover:translate-x-[-1px] hover:translate-y-[-1px]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-5 text-center text-[11px] font-mono tabular-nums font-bold shrink-0 ${
                          isCurrent ? 'kafal-highlight-text' : 'kafal-text-muted'
                        }`}
                      >
                        {index + 1}
                      </span>

                      <TrackArtwork
                        trackId={track.id}
                        videoId={track.youtubeId}
                        thumbnailUrl={track.thumbnailUrl}
                        alt={parsedMeta.cleanTitle}
                        artist={parsedMeta.primaryArtist}
                        isActive={isCurrent}
                        isPlaying={isPlayingThis}
                        showEqualizer={true}
                        className="w-10 h-10 rounded-lg border border-[var(--border-ink)] shrink-0"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4
                            className={`font-display font-bold text-xs sm:text-[13px] truncate transition-colors ${
                              isCurrent
                                ? 'kafal-highlight-text'
                                : 'kafal-text-primary'
                            }`}
                          >
                            {parsedMeta.cleanTitle}
                          </h4>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${getLanguageOrDialectBadgeClasses(
                              getTrackLanguageLabel(track)
                            )}`}
                          >
                            {getTrackLanguageLabel(track)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] kafal-text-muted min-w-0">
                          <span className="font-sans truncate min-w-0">
                            {subtitleLine}
                          </span>
                          <span className="shrink-0 opacity-60">·</span>
                          <span className="font-semibold kafal-text-primary font-mono tabular-nums shrink-0">
                            {track.releaseYear}
                          </span>
                          <span className="shrink-0 opacity-60">·</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {formatTime(track.durationSeconds)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectTrack(track, queueContext);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 kafal-tactile cursor-pointer ${
                          isPlayingThis
                            ? 'kafal-highlight-bg'
                            : 'kafal-btn-primary'
                        }`}
                        title={`Play ${parsedMeta.cleanTitle}`}
                      >
                        {isPlayingThis ? (
                          <>
                            <Pause className="w-3 h-3 fill-current" />
                            <span className="hidden sm:inline">Playing</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => onSaveToVault(track, e)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center kafal-tactile cursor-pointer ${
                          isSavedToVault
                            ? 'kafal-feature-pill'
                            : 'kafal-elevated kafal-text-muted'
                        }`}
                        title={
                          isSavedToVault ? 'Saved in Vault' : 'Save to Vault'
                        }
                      >
                        <Bookmark
                          className={`w-4 h-4 ${
                            isSavedToVault ? 'fill-current' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cleanly Separated Albums & Singles Shelf inside Artist View */}
          {activeSection === 'all' && derivedArtistAlbums.length > 0 && (
            <div className="pt-4 border-t border-[var(--border-ink)]/50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary">
                    Albums &amp; Singles
                  </h3>
                  <p className="text-xs kafal-text-secondary">
                    Complete releases by {artist.name}
                  </p>
                </div>
                {derivedArtistAlbums.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setActiveSection('albums')}
                    className="text-xs font-bold kafal-accent-text hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>See All</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
                {derivedArtistAlbums.map((alb) => {
                  const isAlbActive = Boolean(
                    currentTrack &&
                      alb.tracks.some((t) => t.id === currentTrack.id)
                  );
                  const isAlbPlaying = isPlaying && isAlbActive;
                  return (
                    <div
                      key={alb.id}
                      onClick={() => {
                        if (onOpenCatalogAlbum) {
                          onOpenCatalogAlbum(alb);
                        } else if (alb.tracks[0]) {
                          onSelectTrack(alb.tracks[0], alb.tracks);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (onOpenCatalogAlbum) onOpenCatalogAlbum(alb);
                        }
                      }}
                      className={`group w-[148px] sm:w-[162px] shrink-0 rounded-2xl p-2.5 kafal-card border transition-all cursor-pointer flex flex-col ${
                        isAlbActive
                          ? 'border-[#FF3B5C] ring-1 ring-[#FF3B5C]/25'
                          : 'border-[var(--border-ink)] hover:border-[var(--accent-primary)]/50'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-[var(--border-ink)]/60 bg-[var(--bg-elevated)] mb-2">
                        <SafeCoverImage
                          trackId={alb.id}
                          uniqueOwnerId={`artist-album:${alb.id}`}
                          src={alb.coverUrl}
                          videoId={alb.coverYoutubeId}
                          alt={alb.title}
                          title={alb.title}
                          artist={alb.artist}
                          fallbackQueryTitle={alb.tracks[0]?.title || ''}
                          fallbackCandidates={alb.tracks.slice(0, 6).map((t) => ({
                            title: t.title,
                            artist: t.artist,
                          }))}
                          artworkKind="album"
                          loading="lazy"
                          isActive={isAlbActive}
                          isPlaying={isAlbPlaying}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onPlayCatalogAlbum) {
                              onPlayCatalogAlbum(alb);
                            } else if (alb.tracks[0]) {
                              onSelectTrack(alb.tracks[0], alb.tracks);
                            }
                          }}
                          aria-label={isAlbPlaying ? `Playing ${alb.title}` : `Play ${alb.title}`}
                          className="absolute bottom-2 right-2 w-9 h-9 rounded-full bg-[#FF3B5C] text-white  flex items-center justify-center shadow-md hover:scale-105 transition-transform cursor-pointer"
                        >
                          {isAlbPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current translate-x-[1px]" />
                          )}
                        </button>
                      </div>
                      <p
                        className={`font-display font-bold text-xs sm:text-sm truncate ${
                          isAlbActive
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-primary'
                        }`}
                      >
                        {alb.title}
                      </p>
                      <p className="text-[11px] font-semibold kafal-text-muted truncate mt-0.5">
                        {alb.albumType} · {alb.tracks.length}{' '}
                        {alb.tracks.length === 1 ? 'track' : 'tracks'} · {alb.releaseYear}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 3: Albums & Singles */}
      {activeSection === 'albums' && (
        <div className="space-y-3">
          {derivedArtistAlbums.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {derivedArtistAlbums.map((alb) => {
                const isAlbActive = Boolean(
                  currentTrack &&
                    alb.tracks.some((t) => t.id === currentTrack.id)
                );
                const isAlbPlaying = isPlaying && isAlbActive;
                return (
                  <div
                    key={alb.id}
                    onClick={() => {
                      if (onOpenCatalogAlbum) {
                        onOpenCatalogAlbum(alb);
                      } else if (alb.tracks[0]) {
                        onSelectTrack(alb.tracks[0], alb.tracks);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (onOpenCatalogAlbum) onOpenCatalogAlbum(alb);
                      }
                    }}
                    className={`p-3 rounded-2xl kafal-card border flex items-center gap-3.5 cursor-pointer transition-all ${
                      isAlbActive
                        ? 'border-[#FF3B5C] ring-1 ring-[#FF3B5C]/25'
                        : 'border-[var(--border-ink)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="w-16 h-16 aspect-square rounded-xl overflow-hidden border border-[var(--border-ink)] shrink-0 bg-[var(--bg-elevated)]">
                      <SafeCoverImage
                        trackId={alb.id}
                        uniqueOwnerId={`artist-album:${alb.id}`}
                        src={alb.coverUrl}
                        videoId={alb.coverYoutubeId}
                        alt={alb.title}
                        title={alb.title}
                        artist={alb.artist}
                        fallbackQueryTitle={alb.tracks[0]?.title || ''}
                        fallbackCandidates={alb.tracks.slice(0, 6).map((t) => ({
                          title: t.title,
                          artist: t.artist,
                        }))}
                        artworkKind="album"
                        loading="lazy"
                        isActive={isAlbActive}
                        isPlaying={isAlbPlaying}
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-[0.12em] kafal-accent-text">
                        {alb.albumType} · {alb.releaseYear}
                      </span>
                      <h4
                        className={`font-display font-bold text-sm truncate mt-0.5 ${
                          isAlbActive
                            ? 'text-[#FF3B5C]'
                            : 'kafal-text-primary'
                        }`}
                      >
                        {alb.title}
                      </h4>
                      <p className="text-[11px] kafal-text-secondary truncate">
                        {alb.tracks.length} {alb.tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                        {formatAlbumDuration(alb.totalDurationSeconds)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onPlayCatalogAlbum) {
                          onPlayCatalogAlbum(alb);
                        } else if (alb.tracks[0]) {
                          onSelectTrack(alb.tracks[0], alb.tracks);
                        }
                      }}
                      aria-label={isAlbPlaying ? `Playing ${alb.title}` : `Play ${alb.title}`}
                      className="w-10 h-10 rounded-full bg-[#FF3B5C] text-white  flex items-center justify-center shrink-0 shadow-sm hover:brightness-110 cursor-pointer"
                    >
                      {isAlbPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current translate-x-[1px]" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : artistAlbums.length === 0 ? (
            <div className="p-8 rounded-2xl kafal-card text-center space-y-2">
              <Disc className="w-8 h-8 kafal-accent-text mx-auto" />
              <p className="font-display font-bold text-sm kafal-text-primary">
                All singles &amp; albums are grouped in the All Songs view.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {artistAlbums.map((al) => (
                <div
                  key={al.id}
                  onClick={() => onOpenVaultAlbum(al)}
                  className="p-3.5 rounded-2xl kafal-card flex items-center gap-3.5 cursor-pointer hover:translate-x-[-1px] hover:translate-y-[-1px] transition-transform"
                >
                  <TrackArtwork
                    videoId={al.coverYoutubeId}
                    alt={al.title}
                    className="w-16 h-16 rounded-xl border-[1.5px] border-[var(--border-ink)] shrink-0"
                  />
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[9px] font-extrabold uppercase ${getDialectBadgeClasses(
                        al.region
                      )}`}
                    >
                      {al.region} · {al.releaseYear}
                    </span>
                    <h4 className="font-display font-bold text-sm kafal-text-primary truncate mt-1">
                      {al.title}
                    </h4>
                    <p className="text-[11px] kafal-text-muted truncate">
                      {al.label}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Related Artists */}
      {relatedArtists.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <h3 className="font-display font-bold text-base kafal-text-primary">
            {artistLanguageGroup === 'pahadi'
              ? 'Related Uttarakhand Artists'
              : 'Related Artists'}
          </h3>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {relatedArtists.map((rel) => {
              const relLabel = getArtistLanguageLabel(rel);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectArtist(rel)}
                  className="flex flex-col items-center w-28 shrink-0 text-center cursor-pointer group p-2 rounded-2xl kafal-card"
                >
                  <div className="w-16 h-16 rounded-full overflow-hidden border-[1.5px] border-[var(--border-ink)]">
                    <ArtistPortraitAvatar
                      artist={rel}
                      name={rel.name}
                      sizeClass="w-full h-full"
                      roundedClass="rounded-full"
                      textClass="text-base"
                      ringClass=""
                    />
                  </div>
                  <span className="font-display font-bold text-xs kafal-text-primary mt-2 truncate w-full">
                    {rel.name}
                  </span>
                  <span
                    className={`mt-1 px-2 py-0.5 rounded text-[9px] font-extrabold ${getLanguageOrDialectBadgeClasses(
                      relLabel
                    )}`}
                  >
                    {relLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
