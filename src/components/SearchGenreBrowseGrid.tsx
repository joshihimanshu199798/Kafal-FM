import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, Pause, Play, Shuffle, Disc3 } from 'lucide-react';
import { Track } from '../data/tracks';
import { SafeCoverImage } from './SafeCoverImage';

interface SearchGenreBrowseGridProps {
  tracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, queue: Track[]) => void;
  onPlayPause: () => void;
  onShuffleTracks: (tracks: Track[]) => void;
  onSelectTrackClose?: () => void;
}

interface GenreCategoryDef {
  id: string;
  title: string;
  subtitle: string;
  gradient: string;
  tintHex: string;
  accentFrom: string;
  layout?: 'collage' | 'portrait';
  match: (track: Track) => boolean;
}

function getTrackGenreText(track: Track): string {
  const extraGenre = (track as Track & { genre?: string }).genre;
  return [track.folkForm, track.subgenre, extraGenre]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

function getTrackReleaseYear(track: Track): number | null {
  if (
    typeof track.releaseYearNumber === 'number' &&
    Number.isFinite(track.releaseYearNumber)
  ) {
    return track.releaseYearNumber;
  }
  const raw = String(track.releaseYear || track.releaseDate || '');
  const match = raw.match(/\b(19\d{2}|20\d{2})\b/);
  if (match) return Number(match[1]);
  if (typeof track.publishedAt === 'number' && track.publishedAt > 0) {
    const yr = new Date(track.publishedAt).getFullYear();
    if (yr >= 1950 && yr <= 2035) return yr;
  }
  return null;
}

function hasMood(track: Track, mood: string): boolean {
  if (!Array.isArray(track.moods)) return false;
  const target = mood.toLowerCase();
  return track.moods.some((m) => String(m).toLowerCase() === target);
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getTrackGenreLabel(track: Track): string {
  const extraGenre = (track as Track & { genre?: string }).genre;
  const raw = (track.subgenre || track.folkForm || extraGenre || '').trim();
  if (!raw) return track.languageLabel || '';
  return raw;
}

function deduplicateTracks(list: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of list) {
    if (!t || t.isPodcast) continue;
    const key = (t.youtubeId && t.youtubeId.trim()) || t.id;
    const titleKey = `${(t.title || '').trim().toLowerCase()}__${(t.artist || '').trim().toLowerCase()}`;
    if (seen.has(key) || seen.has(titleKey)) continue;
    seen.add(key);
    seen.add(titleKey);
    out.push(t);
  }
  return out;
}

const GENRE_CATEGORY_DEFS: GenreCategoryDef[] = [
  {
    id: 'best-of-2026',
    title: 'Best of 2026',
    subtitle: '2026 releases only',
    gradient: 'linear-gradient(135deg, #D946EF 0%, #8B5CF6 48%, #18181B 100%)',
    tintHex: '#A855F7',
    accentFrom: 'rgba(139, 92, 246, 0.92)',
    layout: 'collage',
    match: (t) => {
      const yr = getTrackReleaseYear(t);
      return yr === 2026;
    },
  },
  {
    id: 'pop',
    title: 'Pop',
    subtitle: 'Verified pop tracks',
    gradient: 'linear-gradient(135deg, #EC4899 0%, #F472B6 100%)',
    tintHex: '#EC4899',
    accentFrom: 'rgba(236, 72, 153, 0.95)',
    match: (t) => /\bpop\b/i.test(getTrackGenreText(t)),
  },
  {
    id: 'hip-hop-rap',
    title: 'Hip-Hop',
    subtitle: 'Hip-hop, rap, trap & drill',
    gradient: 'linear-gradient(135deg, #2563EB 0%, #60A5FA 100%)',
    tintHex: '#3B82F6',
    accentFrom: 'rgba(37, 99, 235, 0.95)',
    match: (t) =>
      /\b(hip[\s-]?hop|rap|trap|drill|gangsta)\b/i.test(getTrackGenreText(t)),
  },
  {
    id: 'folk-traditional',
    title: 'Folk',
    subtitle: 'Lok Geet, Chanchari & traditional folk',
    gradient: 'linear-gradient(135deg, #D97706 0%, #F59E0B 100%)',
    tintHex: '#D97706',
    accentFrom: 'rgba(217, 119, 6, 0.95)',
    match: (t) =>
      /\b(folk|lok\s*geet|chanchari|jhora|thadya|chaunfla|mangal|basant|urban folk)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'rock-fusion',
    title: 'Rock & Fusion',
    subtitle: 'Rock, fusion & band sound',
    gradient: 'linear-gradient(135deg, #EA580C 0%, #FB923C 100%)',
    tintHex: '#EA580C',
    accentFrom: 'rgba(234, 88, 12, 0.95)',
    match: (t) =>
      /\b(rock|fusion|masakbeen|band|alternative)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'party-dance',
    title: 'Party & Dance',
    subtitle: 'Dance, groove, anthem & club hits',
    gradient: 'linear-gradient(135deg, #CA8A04 0%, #EAB308 100%)',
    tintHex: '#CA8A04',
    accentFrom: 'rgba(180, 120, 4, 0.95)',
    match: (t) =>
      /\b(dance|party|festive|club|dj|bhangra|groove|anthem)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'rnb-soul',
    title: 'R&B & Soul',
    subtitle: 'Alt-R&B, melodic R&B & soulful cuts',
    gradient: 'linear-gradient(135deg, #7C3AED 0%, #A78BFA 100%)',
    tintHex: '#7C3AED',
    accentFrom: 'rgba(124, 58, 237, 0.95)',
    match: (t) =>
      /\b(r&b|rnb|alt[\s-]?r&b|soul|soulful)\b/i.test(getTrackGenreText(t)),
  },
  {
    id: 'romantic-khuded',
    title: 'Romantic',
    subtitle: 'Love songs, ballads & khuded',
    gradient: 'linear-gradient(135deg, #059669 0%, #FB7185 100%)',
    tintHex: '#059669',
    accentFrom: 'rgba(225, 29, 72, 0.95)',
    match: (t) =>
      /\b(romantic|love|ballad|melodic|khuded|ritu)\b/i.test(
        getTrackGenreText(t)
      ) || hasMood(t, 'khuded'),
  },
  {
    id: 'indie-acoustic',
    title: 'Indie & Acoustic',
    subtitle: 'Indie, acoustic & unplugged',
    gradient: 'linear-gradient(135deg, #C2410C 0%, #F97316 100%)',
    tintHex: '#C2410C',
    accentFrom: 'rgba(194, 65, 12, 0.95)',
    match: (t) =>
      /\b(indie|acoustic|unplugged|singer[\s-]?songwriter)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'lofi-chill',
    title: 'Lo-Fi & Chill',
    subtitle: 'Lo-fi, synth & mellow grooves',
    gradient: 'linear-gradient(135deg, #4F46E5 0%, #818CF8 100%)',
    tintHex: '#4F46E5',
    accentFrom: 'rgba(79, 70, 229, 0.95)',
    match: (t) =>
      /\b(lo[\s-]?fi|chill|ambient|midnight|synth)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'wedding-festive',
    title: 'Wedding & Festive',
    subtitle: 'Shaadi, festive & celebration picks',
    gradient: 'linear-gradient(135deg, #9F1239 0%, #F43F5E 100%)',
    tintHex: '#BE123C',
    accentFrom: 'rgba(159, 18, 57, 0.95)',
    match: (t) =>
      hasMood(t, 'wedding') ||
      /\b(wedding|shaadi|mangal|festive|kautik|baisakhi)\b/i.test(
        getTrackGenreText(t)
      ),
  },
  {
    id: 'roadtrip',
    title: 'Roadtrip',
    subtitle: 'Open-road & highway playlists',
    gradient: 'linear-gradient(135deg, #0D9488 0%, #2DD4BF 100%)',
    tintHex: '#0D9488',
    accentFrom: 'rgba(13, 148, 136, 0.95)',
    match: (t) =>
      hasMood(t, 'roadtrip') ||
      /\b(roadtrip|highway|drive|travel)\b/i.test(getTrackGenreText(t)),
  },
  {
    id: 'classics-90s',
    title: '90s & Classics',
    subtitle: 'Golden cassettes & pre-2016 gems',
    gradient: 'linear-gradient(135deg, #6D28D9 0%, #C084FC 100%)',
    tintHex: '#6D28D9',
    accentFrom: 'rgba(109, 40, 217, 0.95)',
    match: (t) => {
      if (hasMood(t, 'cassette-90s') || t.era === 'Golden Classics') return true;
      const yr = getTrackReleaseYear(t);
      return yr !== null && yr <= 2015;
    },
  },
  {
    id: 'devotional-jagar',
    title: 'Devotional',
    subtitle: 'Jagar, bhajan & spiritual folk',
    gradient: 'linear-gradient(135deg, #B45309 0%, #FBBF24 100%)',
    tintHex: '#B45309',
    accentFrom: 'rgba(180, 83, 9, 0.95)',
    match: (t) =>
      hasMood(t, 'jagar') ||
      /\b(jagar|bhajan|devotional|aarti|sufi|mantra|spiritual)\b/i.test(
        getTrackGenreText(t)
      ),
  },
];

interface ResolvedCategory extends GenreCategoryDef {
  tracks: Track[];
  coverTrack?: Track;
  collageTracks: Track[];
}

function isNonYouTubeSquareThumb(track: Track): boolean {
  const url = (track.thumbnailUrl || '').trim();
  return Boolean(url) && !/ytimg\.com|img\.youtube\.com/i.test(url);
}

export const SearchGenreBrowseGrid: React.FC<SearchGenreBrowseGridProps> = ({
  tracks,
  currentTrack,
  isPlaying,
  onPlayTrack,
  onPlayPause,
  onShuffleTracks,
  onSelectTrackClose,
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);

  // Strict exact-match category resolution — zero random padding and unique artwork per card
  const categories = useMemo<ResolvedCategory[]>(() => {
    const cleanPool = deduplicateTracks(tracks);
    const usedCoverIds = new Set<string>();
    const markCover = (t: Track) => {
      usedCoverIds.add(t.id);
      if (t.youtubeId) usedCoverIds.add(`yt:${t.youtubeId}`);
    };
    const isCoverUsed = (t: Track) =>
      usedCoverIds.has(t.id) || (Boolean(t.youtubeId) && usedCoverIds.has(`yt:${t.youtubeId}`));

    return GENRE_CATEGORY_DEFS.map((def) => {
      const matched = cleanPool.filter((t) => def.match(t));
      return { def, matched };
    })
      .filter((entry) => entry.matched.length >= 2)
      .map(({ def, matched }) => {
        // Prefer clean non-YouTube square cover art first, never reusing another card's artwork
        const sortedForCover = [...matched].sort(
          (a, b) => Number(isNonYouTubeSquareThumb(b)) - Number(isNonYouTubeSquareThumb(a))
        );
        const collageTracks: Track[] = [];
        if (def.layout === 'collage') {
          for (const t of sortedForCover) {
            if (collageTracks.length >= 3) break;
            if (!isCoverUsed(t)) {
              collageTracks.push(t);
              markCover(t);
            }
          }
          if (collageTracks.length < 2) {
            for (const t of sortedForCover) {
              if (collageTracks.length >= 3) break;
              if (!collageTracks.some((c) => c.id === t.id)) {
                collageTracks.push(t);
              }
            }
          }
        }
        const coverTrack =
          collageTracks[0] ||
          sortedForCover.find((t) => !isCoverUsed(t)) ||
          sortedForCover[0];
        if (coverTrack && def.layout !== 'collage') {
          markCover(coverTrack);
        }
        return {
          ...def,
          tracks: matched,
          coverTrack,
          collageTracks,
        };
      });
  }, [tracks]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.id === activeCategoryId) || null,
    [categories, activeCategoryId]
  );

  if (categories.length === 0) {
    return null;
  }

  return (
    <div className="pt-1">
      <AnimatePresence mode="wait">
        {activeCategory ? (
          <motion.div
            key={`cat-detail-${activeCategory.id}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            {/* Color-matched Hero Header */}
            <div
              className="relative rounded-[24px] overflow-hidden p-5 sm:p-6 text-white shadow-lg"
              style={{ background: activeCategory.gradient }}
            >
              {/* Soft right-side cover art accent */}
              {activeCategory.coverTrack && (
                <div className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 w-36 h-36 sm:w-44 sm:h-44 rounded-2xl overflow-hidden shadow-2xl rotate-[10deg] opacity-45 sm:opacity-60">
                  <SafeCoverImage
                    src={activeCategory.coverTrack.thumbnailUrl}
                    videoId={activeCategory.coverTrack.youtubeId}
                    trackId={activeCategory.coverTrack.id}
                    alt={activeCategory.title}
                    title={activeCategory.coverTrack.title}
                    artist={activeCategory.coverTrack.artist}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover"
                  />
                </div>
              )}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `linear-gradient(95deg, ${activeCategory.accentFrom} 0%, rgba(0,0,0,0.28) 65%, rgba(0,0,0,0.45) 100%)`,
                }}
              />

              <div className="relative z-10 space-y-3">
                <button
                  type="button"
                  onClick={() => setActiveCategoryId(null)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-black/25 hover:bg-black/40 backdrop-blur-md px-3.5 py-1.5 text-xs font-bold text-white cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Categories</span>
                </button>

                <div>
                  <h4 className="font-display font-black text-3xl sm:text-4xl leading-tight tracking-tight text-white">
                    {activeCategory.title}
                  </h4>
                  <p className="text-xs font-semibold text-white/85 mt-1">
                    {activeCategory.subtitle} · {activeCategory.tracks.length}{' '}
                    tracks
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onPlayTrack(
                        activeCategory.tracks[0],
                        activeCategory.tracks
                      );
                      onSelectTrackClose?.();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#09090B] hover:bg-white/90 px-5 py-2.5 text-xs font-extrabold cursor-pointer active:scale-[0.97] transition-all shadow-md"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play All</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onShuffleTracks(activeCategory.tracks);
                      onSelectTrackClose?.();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-black/30 hover:bg-black/45 backdrop-blur-md text-white px-5 py-2.5 text-xs font-bold cursor-pointer active:scale-[0.97] transition-all"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Strictly Matched Track List — Full natural scroll inside full-screen Search */}
            <div className="divide-y divide-[var(--border-hairline)] pb-6">
              {activeCategory.tracks.map((track, idx) => {
                const isCurrent = currentTrack?.id === track.id;
                const genreTag = getTrackGenreLabel(track);
                return (
                  <button
                    key={`${activeCategory.id}-${track.id}`}
                    type="button"
                    onClick={() => {
                      if (isCurrent) {
                        onPlayPause();
                      } else {
                        onPlayTrack(track, activeCategory.tracks);
                        onSelectTrackClose?.();
                      }
                    }}
                    className={`w-full flex items-center gap-3 py-3 px-1.5 rounded-xl text-left transition-colors cursor-pointer group ${
                      isCurrent
                        ? 'bg-[#10B981]/10'
                        : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 bg-[var(--bg-elevated)] relative shadow-sm">
                      <SafeCoverImage
                        src={track.thumbnailUrl}
                        videoId={track.youtubeId}
                        trackId={track.id}
                        alt={track.title}
                        title={track.title}
                        artist={track.artist}
                        className="w-full h-full"
                        imgClassName="w-full h-full object-cover"
                      />
                      {isCurrent && (
                        <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                          {isPlaying ? (
                            <Pause className="w-4 h-4 text-white fill-current" />
                          ) : (
                            <Play className="w-4 h-4 text-white fill-current ml-0.5" />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`font-display font-bold text-[13.5px] truncate ${
                          isCurrent
                            ? 'text-[#10B981]'
                            : 'kafal-text-primary group-hover:text-[#10B981] transition-colors'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="text-[11.5px] kafal-text-secondary truncate mt-0.5">
                        {track.artist}
                        {genreTag ? ` · ${genreTag}` : ''}
                      </p>
                    </div>

                    <span className="text-[11px] font-medium tabular-nums kafal-text-muted shrink-0 pr-1">
                      {idx < 999 ? formatDuration(track.durationSeconds) : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="cat-grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between px-0.5">
              <h4 className="font-display font-bold text-[14px] tracking-tight kafal-text-primary">
                Browse Categories
              </h4>
              <span className="text-[11.5px] font-medium kafal-text-muted tabular-nums">
                {categories.length} genres
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-3.5">
              {categories.map((cat) => {
                const leadTrack = cat.coverTrack;
                const collageTracks = cat.collageTracks;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategoryId(cat.id)}
                    className="relative aspect-[1.5/1] w-full rounded-[20px] overflow-hidden text-left cursor-pointer group active:scale-[0.96] transition-transform duration-150 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
                    style={{ background: cat.gradient }}
                  >
                    {/* Right-side real artwork treatment with seamless feathered blend */}
                    {cat.layout === 'collage' && collageTracks.length >= 2 ? (
                      <div className="pointer-events-none absolute right-2.5 top-3.5 flex items-center">
                        {collageTracks.map((t, i) => (
                          <div
                            key={t.id}
                            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl overflow-hidden shadow-xl ring-1 ring-white/25 transition-transform duration-300 group-hover:scale-105"
                            style={{
                              marginLeft: i === 0 ? 0 : '-18px',
                              transform: `rotate(${i === 0 ? -8 : i === 1 ? 2 : 9}deg) translateY(${i === 1 ? -3 : 2}px)`,
                              zIndex: 3 - i,
                            }}
                          >
                            <SafeCoverImage
                              src={t.thumbnailUrl}
                              videoId={t.youtubeId}
                              trackId={t.id}
                              alt={t.title}
                              title={t.title}
                              artist={t.artist}
                              className="w-full h-full"
                              imgClassName="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    ) : leadTrack ? (
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0 w-[68%] overflow-hidden transition-transform duration-300 ease-out group-hover:scale-[1.06]"
                        style={{
                          WebkitMaskImage:
                            'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 36%, rgba(0,0,0,1) 76%)',
                          maskImage:
                            'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 36%, rgba(0,0,0,1) 76%)',
                        }}
                      >
                        <SafeCoverImage
                          src={leadTrack.thumbnailUrl}
                          videoId={leadTrack.youtubeId}
                          trackId={leadTrack.id}
                          alt={cat.title}
                          title={leadTrack.title}
                          artist={leadTrack.artist}
                          className="w-full h-full"
                          imgClassName="w-full h-full object-cover object-center scale-[1.12]"
                        />
                      </div>
                    ) : (
                      <Disc3 className="pointer-events-none absolute -right-3 -bottom-3 w-20 h-20 text-white/20" />
                    )}

                    {/* Bottom legibility scrim */}
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(180deg, rgba(0,0,0,0.02) 32%, rgba(0,0,0,0.46) 100%)',
                      }}
                    />

                    {/* Crisp bold white bottom-left title + count */}
                    <div className="relative z-10 h-full flex flex-col justify-end p-3.5 sm:p-4">
                      <span className="font-display font-black text-[17px] sm:text-[18px] leading-[1.06] tracking-[-0.02em] text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.35)]">
                        {cat.title}
                      </span>
                      <span className="text-[11px] font-semibold text-white/85 mt-0.5 tabular-nums">
                        {cat.tracks.length} tracks
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
