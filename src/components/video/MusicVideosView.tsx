import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Play, Sparkles, Video } from 'lucide-react';
import { Track } from '../../data/tracks';
import { getInstantArtwork, prefetchTrackArtwork } from '../../utils/instantArtworkResolver';
import { formatDurationClock } from '../../utils/localMediaLibrary';
import { parseTrackEntities } from '../../utils/trackMetadataParser';

export interface MusicVideosRow {
  id: string;
  title: string;
  tracks: Track[];
}

const LANGUAGE_ROW_SPECS: Array<{
  id: string;
  label: string;
  match: (track: Track) => boolean;
}> = [
  {
    id: 'punjabi',
    label: 'Punjabi',
    match: (t) => (t.languageId || t.language || '').toLowerCase().includes('punjabi'),
  },
  {
    id: 'hindi',
    label: 'Hindi',
    match: (t) => (t.languageId || t.language || '').toLowerCase().includes('hindi'),
  },
  {
    id: 'haryanvi',
    label: 'Haryanvi',
    match: (t) => (t.languageId || t.language || '').toLowerCase().includes('haryanvi'),
  },
  {
    id: 'pahadi',
    label: 'Pahadi',
    match: (t) => {
      const lang = (t.languageId || t.language || '').toLowerCase();
      return (
        lang.includes('pahadi') ||
        lang.includes('pahari') ||
        lang.includes('garhwali') ||
        lang.includes('kumaoni')
      );
    },
  },
  {
    id: 'english',
    label: 'English',
    match: (t) => (t.languageId || t.language || '').toLowerCase().includes('english'),
  },
];

function normalizedTrackKey(track: Track): string {
  const parsed = parseTrackEntities(track);
  const title = (parsed.cleanTitle || track.title || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const artist = (parsed.primaryArtist || track.artist || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return `${title}::${artist}`;
}

export function buildMusicVideoRows(params: {
  allTracks: Track[];
  recentTracks: Track[];
  likedTracks: Track[];
  searchQuery?: string;
  languageFilter?: string;
}): MusicVideosRow[] {
  const {
    allTracks,
    recentTracks,
    likedTracks,
    searchQuery = '',
    languageFilter = 'all',
  } = params;
  const q = searchQuery.trim().toLowerCase();
  const activeLangSpec =
    languageFilter !== 'all'
      ? LANGUAGE_ROW_SPECS.find((s) => s.id === languageFilter)
      : undefined;

  // Keep only catalog items with a valid YouTube ID, deduped by youtubeId & normalized title+artist
  const seenYt = new Set<string>();
  const seenKey = new Set<string>();
  const playable: Track[] = [];
  for (const t of allTracks) {
    const yt = (t.youtubeId || '').trim();
    if (yt.length < 6) continue;
    if (seenYt.has(yt)) continue;
    const key = normalizedTrackKey(t);
    if (seenKey.has(key)) continue;
    if (activeLangSpec && !activeLangSpec.match(t)) continue;
    if (
      q &&
      !t.title.toLowerCase().includes(q) &&
      !t.artist.toLowerCase().includes(q) &&
      !(t.language || '').toLowerCase().includes(q)
    ) {
      continue;
    }
    seenYt.add(yt);
    seenKey.add(key);
    playable.push(t);
  }

  if (playable.length === 0) return [];

  // Shared across-shelf deduplication so a song (e.g. "Wavy") never repeats across Trending, New Releases, etc.
  const usedYt = new Set<string>();
  const usedKeys = new Set<string>();

  const claimTracks = (candidates: Track[], limit = 16): Track[] => {
    const picked: Track[] = [];
    for (const t of candidates) {
      const yt = (t.youtubeId || '').trim();
      const key = normalizedTrackKey(t);
      if (usedYt.has(yt) || usedKeys.has(key)) continue;
      usedYt.add(yt);
      usedKeys.add(key);
      picked.push(t);
      if (picked.length >= limit) break;
    }
    return picked;
  };

  const rows: MusicVideosRow[] = [];

  // 1. Trending
  const trendingExplicit = playable.filter((t) => t.isTrending);
  const trending = claimTracks(
    trendingExplicit.length > 0 ? trendingExplicit : playable,
    14
  );
  if (trending.length > 0) {
    rows.push({ id: 'trending', title: 'Trending', tracks: trending });
  }

  // 2. New Releases (strictly sorted by real releaseYear descending, deduped against Trending)
  const newCandidates = playable
    .filter((t) => t.isLatestRelease || Number(t.releaseYear || 0) >= 2024)
    .sort((a, b) => Number(b.releaseYear || 0) - Number(a.releaseYear || 0));
  const newReleases = claimTracks(newCandidates, 14);
  if (newReleases.length > 0) {
    rows.push({ id: 'new-releases', title: 'New Releases', tracks: newReleases });
  }

  // 3. Recommended / Because you listened to {artist}
  const seedTrack =
    recentTracks.find((t) => (t.youtubeId || '').trim().length >= 6) ||
    likedTracks.find((t) => (t.youtubeId || '').trim().length >= 6) ||
    trending[0] ||
    playable[0];
  if (seedTrack) {
    const parsedSeed = parseTrackEntities(seedTrack);
    const seedArtist = parsedSeed.primaryArtist || seedTrack.artist || 'Featured Artists';
    const seedLower = seedArtist.toLowerCase();
    const seedLang = (seedTrack.languageId || seedTrack.language || '').toLowerCase();

    const byArtist = playable.filter((t) => t.artist.toLowerCase().includes(seedLower));
    const sameLang = playable.filter(
      (t) =>
        !t.artist.toLowerCase().includes(seedLower) &&
        seedLang &&
        (t.languageId || t.language || '').toLowerCase() === seedLang
    );
    const combined = claimTracks([...byArtist, ...sameLang], 14);
    if (combined.length > 0) {
      rows.push({
        id: 'because-listened',
        title: `Recommended · ${seedArtist}`,
        tracks: combined,
      });
    }
  }

  // 4. Language rows (deduped against earlier shelves)
  const specsToBuild = activeLangSpec ? [activeLangSpec] : LANGUAGE_ROW_SPECS;
  for (const spec of specsToBuild) {
    const matched = claimTracks(playable.filter(spec.match), 14);
    if (matched.length > 0) {
      rows.push({
        id: `lang-${spec.id}`,
        title: spec.label,
        tracks: matched,
      });
    }
  }

  return rows;
}

interface MusicVideoCardProps {
  track: Track;
  onPlay: () => void;
}

const MusicVideoCard: React.FC<MusicVideoCardProps> = React.memo(({ track, onPlay }) => {
  const parsed = useMemo(() => parseTrackEntities(track), [track]);
  const artworkUrl = getInstantArtwork(track);
  const durationLabel = formatDurationClock(track.durationSeconds || 210);

  return (
    <button
      type="button"
      onClick={onPlay}
      className="w-[214px] sm:w-[238px] min-h-[44px] shrink-0 snap-start rounded-2xl overflow-hidden bg-[var(--bg-card)] border border-white/[0.08] hover:border-purple-400/55 active:scale-[0.98] text-left transition cursor-pointer group"
    >
      <div className="relative aspect-video bg-gradient-to-br from-purple-900/50 via-zinc-900 to-pink-900/40 overflow-hidden">
        <img
          src={artworkUrl}
          alt={parsed.cleanTitle || track.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-70 group-hover:opacity-90 transition-opacity" />
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <span className="w-11 h-11 rounded-full bg-gradient-to-br from-purple-600 to-pink-500 flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 fill-white text-white ml-0.5" />
          </span>
        </div>
        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white tabular-nums">
          {durationLabel}
        </span>
      </div>

      <div className="p-2.5 space-y-0.5">
        <div className="text-xs font-bold text-[var(--text-primary)] truncate">
          {parsed.cleanTitle || track.title}
        </div>
        <div className="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1.5">
          <span className="truncate">{parsed.displayArtistLine || track.artist}</span>
          {track.releaseYear && (
            <span className="text-[10px] text-[var(--text-muted)]/75 shrink-0 tabular-nums">
              · {track.releaseYear}
            </span>
          )}
        </div>
      </div>
    </button>
  );
});

MusicVideoCard.displayName = 'MusicVideoCard';

interface MusicVideosViewProps {
  allTracks: Track[];
  recentTracks: Track[];
  likedTracks: Track[];
  searchQuery: string;
  onPlayVideo: (track: Track, rowTracks: Track[]) => void;
}

export const MusicVideosView: React.FC<MusicVideosViewProps> = ({
  allTracks,
  recentTracks,
  likedTracks,
  searchQuery,
  onPlayVideo,
}) => {
  const [languageFilter, setLanguageFilter] = useState<string>('all');

  const rows = useMemo(
    () =>
      buildMusicVideoRows({
        allTracks,
        recentTracks,
        likedTracks,
        searchQuery,
        languageFilter,
      }),
    [allTracks, recentTracks, likedTracks, searchQuery, languageFilter]
  );

  // Warm artwork cache for the top visible music videos immediately
  useEffect(() => {
    const firstTracks = rows.slice(0, 3).flatMap((r) => r.tracks.slice(0, 6));
    if (firstTracks.length > 0) {
      prefetchTrackArtwork(firstTracks, 18);
    }
  }, [rows]);

  return (
    <div className="space-y-5">
      {/* Interactive Language Filters */}
      <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[{ id: 'all', label: 'All' }, ...LANGUAGE_ROW_SPECS].map((lang) => (
          <button
            key={lang.id}
            type="button"
            onClick={() => setLanguageFilter(lang.id)}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 border transition cursor-pointer ${
              languageFilter === lang.id
                ? 'bg-gradient-to-r from-purple-600/90 to-pink-500/90 text-white border-transparent'
                : 'bg-[var(--bg-card)] border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            {lang.label}
          </button>
        ))}
        <div className="w-1 shrink-0" aria-hidden="true" />
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-hairline)] p-8 text-center space-y-2">
          <Video className="w-8 h-8 text-pink-400 mx-auto" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {searchQuery
              ? `No music videos match "${searchQuery}"`
              : 'No music videos in this language yet'}
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Try switching languages, clearing your search, or open My Videos for local files.
          </p>
        </div>
      ) : (
        rows.map((row) => (
          <section key={row.id} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)] flex items-center gap-1.5 truncate">
                {row.id === 'trending' && <Flame className="w-4 h-4 text-pink-400 shrink-0" />}
                {row.id === 'new-releases' && (
                  <Sparkles className="w-4 h-4 text-purple-400 shrink-0" />
                )}
                <span className="truncate">{row.title}</span>
              </h2>
              <span className="text-[11px] text-[var(--text-muted)] font-semibold shrink-0 tabular-nums">
                {row.tracks.length}
              </span>
            </div>

            <div className="-mx-4 sm:-mx-6 px-4 sm:px-6 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-pl-4 sm:scroll-pl-6 no-scrollbar pb-1.5">
              {row.tracks.map((track) => (
                <MusicVideoCard
                  key={`${row.id}_${track.id}`}
                  track={track}
                  onPlay={() => onPlayVideo(track, row.tracks)}
                />
              ))}
              <div className="w-2 shrink-0" aria-hidden="true" />
            </div>
          </section>
        ))
      )}
    </div>
  );
};
