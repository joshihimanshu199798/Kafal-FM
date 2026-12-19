import React, { useMemo } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Disc,
  Download,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import {
  DECADE_BUCKETS,
  DecadeBucketId,
  filterTracksByDecadeAndYear,
  parseTrackReleaseYear,
} from '../utils/yearDiscovery';
import { TrackArtwork } from './TrackArtwork';
import { PulsingHeartIcon } from './PulsingHeartIcon';
import { getDialectBadgeClasses } from '../utils/dialectBadge';
import { canSaveTrackOffline } from '../utils/trackLicensing';
import {
  getArtistLanguageLabel,
  getLanguageOrDialectBadgeClasses,
  getTrackLanguageLabel,
} from '../data/multiLanguageCatalog';
import heroMountainImg from '../assets/images/kafal_himalayan_hero_1795044266585.jpg';
import cassette90sImg from '../assets/images/kafal_cassette_90s_1795044267306.jpg';

interface LandingPageProps {
  allTracks: Track[];
  allArtists: ArtistProfile[];
  currentTrack: Track | null;
  isPlaying: boolean;
  favorites: string[];
  cachedTrackIds?: Set<string>;
  offlineCount: number;
  onStartListening: () => void;
  onOpenDecade: (decadeId: DecadeBucketId, autoPlay?: boolean) => void;
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onSelectArtist: (artist: ArtistProfile) => void;
  onToggleFavorite: (trackId: string, e?: React.MouseEvent) => void;
  onToggleCacheTrack?: (track: Track, e?: React.MouseEvent) => void;
  onNavigateTab: (tab: 'explore' | 'artists' | 'media-player' | 'profile') => void;
}

const formatDuration = (secs: number): string => {
  if (!Number.isFinite(secs) || secs <= 0) return '3:30';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export const LandingPage: React.FC<LandingPageProps> = ({
  allTracks,
  allArtists,
  currentTrack,
  isPlaying,
  favorites,
  cachedTrackIds,
  offlineCount,
  onStartListening,
  onOpenDecade,
  onSelectTrack,
  onSelectArtist,
  onToggleFavorite,
  onToggleCacheTrack,
  onNavigateTab,
}) => {
  const tracks90s = useMemo(
    () => filterTracksByDecadeAndYear(allTracks, '1990s', null),
    [allTracks]
  );

  const showcaseDecades = useMemo(
    () =>
      DECADE_BUCKETS.filter((b) => b.id !== 'all' && b.id !== '1990s').map(
        (bucket) => {
          const list = filterTracksByDecadeAndYear(allTracks, bucket.id, null);
          return {
            bucket,
            count: list.length,
            topTrack: list[0] || null,
          };
        }
      ),
    [allTracks]
  );

  const quickPlayTracks = useMemo(() => {
    const picks: Track[] = [];
    const seen = new Set<string>();
    const order: DecadeBucketId[] = ['2025-2026', '1990s', '2020-2024', '2010s', '2000s', 'pre-90s'];
    for (const d of order) {
      const list = filterTracksByDecadeAndYear(allTracks, d, null);
      for (const item of list.slice(0, 2)) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          picks.push(item);
        }
        if (picks.length >= 9) break;
      }
      if (picks.length >= 9) break;
    }
    return picks;
  }, [allTracks]);

  const featuredTrack = quickPlayTracks[0] || allTracks[0];

  return (
    <div className="space-y-6 pb-40 animate-fade-in-up">
      {/* 1. HERO SPLIT SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left Editorial Column */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-4 py-1">
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 flex-wrap text-xs font-bold">
              <span className={`px-2 py-0.5 rounded-md ${getDialectBadgeClasses('Garhwali')}`}>
                Garhwali
              </span>
              <span className={`px-2 py-0.5 rounded-md ${getDialectBadgeClasses('Kumaoni')}`}>
                Kumaoni
              </span>
              <span className={`px-2 py-0.5 rounded-md ${getDialectBadgeClasses('Jaunsari')}`}>
                Jaunsari
              </span>
            </div>

            <h1
              className="font-display font-black tracking-tight kafal-text-primary leading-[1.08]"
              style={{
                fontSize: 'clamp(2.05rem, 3.8vw, 3.25rem)',
                textWrap: 'balance',
              }}
            >
              The living sound of Uttarakhand, across every decade.
            </h1>

            <p className="text-sm sm:text-[15px] kafal-text-secondary leading-relaxed max-w-xl">
              Stream 90s cassette classics, sacred Jagars, Bansuri folk melodies, and modern Uttarakhandi releases with full artist discographies, live song discovery, and offline vault playback.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onStartListening}
                className="px-5 py-2.5 rounded-xl kafal-btn-primary text-sm font-bold flex items-center gap-2 kafal-tactile whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Listening</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenDecade('1990s', true)}
                className="px-4 py-2.5 rounded-xl kafal-feature-pill text-sm font-bold flex items-center gap-2 kafal-tactile whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calendar className="w-4 h-4" />
                <span>Play 90s Classics</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold kafal-text-muted">
              <span>Live Artist &amp; Genre Fetch</span>
              <span aria-hidden="true">·</span>
              <span>Browse 1952–2026 by Year</span>
              <span aria-hidden="true">·</span>
              <span>Background Play &amp; Downloads</span>
            </div>
          </div>
        </div>

        {/* Right Editorial Media Frame */}
        <div className="lg:col-span-6 relative rounded-2xl overflow-hidden kafal-ink-border kafal-shadow-card min-h-[245px] lg:min-h-[320px] bg-slate-900">
          <img
            src={heroMountainImg}
            alt="Uttarakhand mountain dawn ridges with traditional bamboo Bansuri flute and Damau drum"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

          {featuredTrack && (
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <span className="inline-block px-2 py-0.5 rounded-md kafal-feature-pill text-[10px] font-black font-mono tabular-nums uppercase">
                  Featured Premiere · {getTrackLanguageLabel(featuredTrack)} · {featuredTrack.releaseYear}
                </span>
                <h2 className="font-display font-extrabold text-white text-lg sm:text-xl truncate">
                  {featuredTrack.title}
                </h2>
                <p className="text-xs text-zinc-200 truncate">
                  {featuredTrack.artist} · {featuredTrack.valley}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTrack(featuredTrack, quickPlayTracks)}
                className="w-11 h-11 rounded-xl kafal-btn-primary flex items-center justify-center kafal-tactile shrink-0 cursor-pointer"
                title={`Play ${featuredTrack.title}`}
              >
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. 4-COLUMN ARCHIVE METRICS STRIP */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="p-3.5 rounded-2xl kafal-card">
          <p className="text-[11px] font-bold kafal-text-muted">Catalog Archive</p>
          <p className="font-display font-black text-xl sm:text-2xl kafal-text-primary font-mono tabular-nums mt-0.5">
            {allTracks.length} Tracks
          </p>
          <p className="text-[11px] kafal-text-muted">Garhwali, Kumaoni &amp; Jaunsari</p>
        </div>
        <div className="p-3.5 rounded-2xl kafal-card">
          <p className="text-[11px] font-bold kafal-text-muted">Verified Voices</p>
          <p className="font-display font-black text-xl sm:text-2xl kafal-text-primary font-mono tabular-nums mt-0.5">
            {allArtists.length} Artists
          </p>
          <p className="text-[11px] kafal-text-muted">Auto-synced full discographies</p>
        </div>
        <div className="p-3.5 rounded-2xl kafal-card">
          <p className="text-[11px] font-bold kafal-text-muted">Release Timeline</p>
          <p className="font-display font-black text-xl sm:text-2xl kafal-accent-text font-mono tabular-nums mt-0.5">
            1952–2026
          </p>
          <p className="text-[11px] kafal-text-muted">7 decades of Pahadi folk</p>
        </div>
        <div className="p-3.5 rounded-2xl kafal-card">
          <p className="text-[11px] font-bold kafal-text-muted">Media Player</p>
          <p className="font-display font-black text-xl sm:text-2xl kafal-highlight-text font-mono tabular-nums mt-0.5">
            {offlineCount} Cached
          </p>
          <p className="text-[11px] kafal-text-muted">Local audio &amp; Blob cover art</p>
        </div>
      </section>

      {/* 3. TIME-TRAVEL BY RELEASE DECADE */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold kafal-accent-text">01. Listen by Release Era</p>
            <h2 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight kafal-text-primary">
              Travel through Uttarakhandi music by decade
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenDecade('all', false)}
            className="text-xs font-bold kafal-accent-text hover:underline flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <span>Open Full Year Timeline</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden kafal-ink-border kafal-shadow-card min-h-[240px] flex flex-col justify-end p-5 bg-slate-900 group">
            <img
              src={cassette90sImg}
              alt="1990s regional Uttarakhand cassette tapes and analog tape deck"
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/15" />

            <div className="relative z-10 space-y-2.5">
              <span className="inline-block px-2 py-0.5 rounded kafal-feature-pill text-[10px] font-mono tabular-nums font-black">
                1990–1999 · {tracks90s.length} Golden Cassette Songs
              </span>
              <div>
                <h3 className="font-display font-extrabold text-xl text-white">
                  90s Golden Cassette Era
                </h3>
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">
                Relive iconic Rama &amp; T-Series regional cassettes from Narendra Singh Negi, Meena Rana, and Pritam Bhartwan.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenDecade('1990s', true)}
                  className="px-3.5 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 kafal-tactile whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play 90s Mix</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDecade('1990s', false)}
                  className="px-3 py-2 rounded-xl bg-[var(--bg-card)] kafal-text-primary text-xs font-bold kafal-tactile whitespace-nowrap cursor-pointer"
                >
                  Browse 90s
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {showcaseDecades.map(({ bucket, count, topTrack }) => (
              <div
                key={bucket.id}
                onClick={() => onOpenDecade(bucket.id, false)}
                className="kafal-card rounded-2xl p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer hover:translate-x-[-1px] hover:translate-y-[-1px] transition-transform group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono tabular-nums font-bold kafal-accent-text">
                      {bucket.yearSpan} · {count} tracks
                    </p>
                    <h3 className="font-display font-bold text-sm kafal-text-primary group-hover:kafal-accent-text transition-colors truncate">
                      {bucket.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenDecade(bucket.id, true);
                    }}
                    className="w-8 h-8 rounded-xl kafal-btn-primary flex items-center justify-center kafal-tactile shrink-0 cursor-pointer"
                    title={`Play ${bucket.title}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  </button>
                </div>

                {topTrack && (
                  <p className="text-[11px] kafal-text-secondary truncate border-t-[1.5px] border-[var(--border-ink)]/15 pt-2">
                    Highlight: <span className="font-semibold kafal-text-primary">{topTrack.title}</span> — {topTrack.artist}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. COMPACT INSTANT-PLAY TRACK SAMPLE */}
      <section className="space-y-3">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold kafal-accent-text">02. Instant Playback</p>
            <h2 className="font-display font-extrabold text-xl tracking-tight kafal-text-primary">
              Listen across eras right now
            </h2>
          </div>
          <button
            type="button"
            onClick={onStartListening}
            className="text-xs font-bold kafal-accent-text hover:underline whitespace-nowrap cursor-pointer"
          >
            View All {allTracks.length} Songs →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {quickPlayTracks.map((track) => {
            const isCurrent = currentTrack?.id === track.id;
            const isFav = favorites.includes(track.id);
            const yr = parseTrackReleaseYear(track.releaseYear);

            return (
              <div
                key={track.id}
                onClick={() => onSelectTrack(track, quickPlayTracks)}
                className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition-all group ${
                  isCurrent ? 'kafal-card-active' : 'kafal-card'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <TrackArtwork
                    trackId={track.id}
                    videoId={track.youtubeId}
                    thumbnailUrl={track.thumbnailUrl}
                    alt={track.title}
                    artist={track.artist}
                    isActive={isCurrent}
                    isPlaying={isCurrent && isPlaying}
                    showEqualizer={true}
                    className="w-10 h-10 rounded-lg border border-[var(--border-ink)] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span
                        className={`px-1.5 py-0 rounded text-[9px] font-extrabold ${getLanguageOrDialectBadgeClasses(
                          getTrackLanguageLabel(track)
                        )}`}
                      >
                        {getTrackLanguageLabel(track)}
                      </span>
                      <span className="text-[10px] font-mono kafal-text-muted">
                        {yr ?? track.releaseYear}
                      </span>
                    </div>
                    <h4
                      className={`font-display font-bold text-xs truncate mt-0.5 ${
                        isCurrent ? 'kafal-highlight-text' : 'kafal-text-primary group-hover:kafal-accent-text'
                      }`}
                    >
                      {track.title}
                    </h4>
                    <p className="text-[11px] kafal-text-muted truncate font-mono tabular-nums">
                      <span className="font-sans">{track.artist}</span> ·{' '}
                      {formatDuration(track.durationSeconds)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onToggleCacheTrack && canSaveTrackOffline(track) && (
                    <button
                      type="button"
                      onClick={(e) => onToggleCacheTrack(track, e)}
                      className={`w-7 h-7 rounded-lg border border-[var(--border-ink)] flex items-center justify-center shrink-0 cursor-pointer ${
                        cachedTrackIds?.has(track.id)
                          ? 'kafal-feature-pill'
                          : 'kafal-elevated kafal-text-muted'
                      }`}
                      title={
                        cachedTrackIds?.has(track.id)
                          ? 'Saved in Media Player Downloads'
                          : 'Save song for offline playback'
                      }
                    >
                      {cachedTrackIds?.has(track.id) ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => onToggleFavorite(track.id, e)}
                    className={`w-7 h-7 rounded-lg border border-[var(--border-ink)] flex items-center justify-center shrink-0 cursor-pointer ${
                      isFav
                        ? 'kafal-highlight-bg'
                        : 'kafal-elevated kafal-text-muted'
                    }`}
                    title={isFav ? 'Remove from favorites' : 'Save to favorites'}
                  >
                    <PulsingHeartIcon isLiked={isFav} className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. FEATURED VERIFIED ARTISTS & VAULT QUICK ENTRY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-8 kafal-card rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold kafal-accent-text">03. Verified Custodians</p>
              <h3 className="font-display font-bold text-base kafal-text-primary">
                Full discographies of Uttarakhand legends &amp; indie voices
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('artists')}
              className="text-xs font-bold kafal-accent-text hover:underline whitespace-nowrap cursor-pointer"
            >
              All {allArtists.length} Artists →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {allArtists.slice(0, 8).map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => onSelectArtist(artist)}
                className="flex items-center gap-2 p-2 rounded-xl kafal-elevated kafal-tactile text-left cursor-pointer min-w-0"
              >
                <TrackArtwork
                  videoId={artist.photoVideoId}
                  alt={artist.name}
                  className="w-9 h-9 rounded-full border border-[var(--border-ink)] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="font-display font-bold text-xs kafal-text-primary truncate">
                      {artist.name}
                    </span>
                    <ShieldCheck className="w-3 h-3 kafal-accent-text shrink-0" />
                  </div>
                  <p className="text-[10px] kafal-text-muted truncate">
                    {getArtistLanguageLabel(artist)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 kafal-card rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold kafal-accent-text">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Media Player &amp; Background Play</span>
            </div>
            <h3 className="font-display font-bold text-base kafal-text-primary">
              Build mood playlists &amp; save songs offline
            </h3>
            <p className="text-xs kafal-text-secondary leading-relaxed">
              Generate custom playlists for Jagar, Bansuri, or Upbeat moods, enjoy uninterrupted background playback, and store offline tracks with local cover art.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigateTab('media-player')}
              className="px-3.5 py-2 rounded-xl kafal-btn-primary text-xs font-bold flex items-center gap-1.5 kafal-tactile whitespace-nowrap cursor-pointer"
            >
              <Disc className="w-3.5 h-3.5" />
              <span>Open Media Player</span>
            </button>
          </div>
        </div>
      </section>

      {/* 6. QUIET EDITORIAL FOOTER */}
      <footer className="pt-4 pb-2 border-t-[1.5px] border-[var(--border-ink)]/15 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs kafal-text-muted">
        <div className="flex items-center gap-2">
          <span className="font-display font-bold kafal-text-primary">Kafal FM काफल</span>
          <span aria-hidden="true">·</span>
          <span>Uttarakhandi Folk &amp; Contemporary Sound Archive</span>
        </div>
        <div className="flex items-center gap-4 font-bold">
          <button
            type="button"
            onClick={onStartListening}
            className="hover:kafal-accent-text cursor-pointer"
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => onOpenDecade('1990s', false)}
            className="hover:kafal-accent-text cursor-pointer"
          >
            90s Archive
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('artists')}
            className="hover:kafal-accent-text cursor-pointer"
          >
            Artists
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('media-player')}
            className="hover:kafal-accent-text cursor-pointer"
          >
            Media Player
          </button>
        </div>
      </footer>
    </div>
  );
};
