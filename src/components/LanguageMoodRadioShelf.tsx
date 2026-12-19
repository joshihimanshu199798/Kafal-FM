import React, { memo, useMemo } from 'react';
import { Pause, Play, Radio } from 'lucide-react';
import { LanguageId, Track } from '../data/tracks';
import {
  CustomLanguageEntry,
  getLanguageAccentHex,
  getLanguageEntry,
  trackMatchesLanguageId,
} from '../data/multiLanguageCatalog';
import { SafeCoverImage } from './SafeCoverImage';

export interface CuratedRadioChannel {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accentHex: string;
  coverTrack: Track;
  tracks: Track[];
}

interface LanguageMoodRadioShelfProps {
  selectedLanguages: LanguageId[];
  customLanguages: CustomLanguageEntry[];
  rankedTracks: Track[];
  activeRadioId: string | null;
  isPlaying: boolean;
  excludeCoverKeys?: Set<string>;
  onPlayRadioChannel: (channel: CuratedRadioChannel) => void;
}

const MOOD_PRESETS: Array<{
  id: string;
  label: string;
  subtitle: string;
  test: (t: Track) => boolean;
}> = [
  {
    id: 'focus-chill',
    label: 'Chill & Acoustic Radio',
    subtitle: 'Mellow vocals & smooth ballads',
    test: (t) =>
      t.moods?.includes('khuded') ||
      t.moods?.includes('jagar') ||
      /acoustic|romantic|sufi|indie|chill|ballad|melody|lofi/i.test(
        `${t.folkForm || ''} ${t.albumTitle || ''}`
      ),
  },
  {
    id: 'drive-energy',
    label: 'Drive & Upbeat Radio',
    subtitle: 'High-energy anthems & roadtrip grooves',
    test: (t) =>
      t.moods?.includes('roadtrip') ||
      t.moods?.includes('wedding') ||
      /pop|hip|rap|bhangra|party|dance|folk|fusion|rock|upbeat/i.test(
        `${t.folkForm || ''} ${t.albumTitle || ''}`
      ),
  },
];

function getTrackCoverKeys(t: Track): string[] {
  const keys: string[] = [];
  if (t.youtubeId) keys.push(`yt:${t.youtubeId.trim().toLowerCase()}`);
  if (t.thumbnailUrl) keys.push(`thumb:${t.thumbnailUrl.trim().toLowerCase()}`);
  if (t.id) keys.push(`id:${t.id.trim().toLowerCase()}`);
  return keys;
}

export const LanguageMoodRadioShelf: React.FC<LanguageMoodRadioShelfProps> = memo(
  ({
    selectedLanguages,
    customLanguages,
    rankedTracks,
    activeRadioId,
    isPlaying,
    excludeCoverKeys,
    onPlayRadioChannel,
  }) => {
    const channels = useMemo<CuratedRadioChannel[]>(() => {
      if (rankedTracks.length === 0) return [];
      const built: CuratedRadioChannel[] = [];
      const usedCoverIds = new Set<string>(excludeCoverKeys || []);

      const pickDistinctCover = (list: Track[]): Track | null => {
        for (const t of list) {
          const keys = getTrackCoverKeys(t);
          if (!keys.some((k) => usedCoverIds.has(k))) {
            for (const k of keys) usedCoverIds.add(k);
            return t;
          }
        }
        return list[0] || null;
      };

      // 1. One curated radio per active selected language (strictly matching selectedLanguages)
      for (const langId of selectedLanguages) {
        const langTracks = rankedTracks.filter((t) =>
          trackMatchesLanguageId(t, langId)
        );
        if (langTracks.length === 0) continue;
        const entry = getLanguageEntry(langId, customLanguages);
        const label = entry?.shortLabel || entry?.name || langId;
        const coverTrack = pickDistinctCover(langTracks);
        if (!coverTrack) continue;

        const artistPreview = Array.from(
          new Set(langTracks.slice(0, 6).map((t) => t.artist).filter(Boolean))
        )
          .slice(0, 3)
          .join(', ');

        built.push({
          id: `lang-radio-${langId}`,
          title: `${label} Essentials Radio`,
          subtitle: artistPreview || `${langTracks.length} curated tracks`,
          badge: label,
          accentHex: getLanguageAccentHex(langId, customLanguages),
          coverTrack,
          tracks: langTracks.slice(0, 20),
        });
      }

      // 2. Mood radios strictly filtered inside the already-scoped rankedTracks
      for (const mood of MOOD_PRESETS) {
        const matching = rankedTracks.filter(mood.test);
        const pool = matching.length >= 3 ? matching : rankedTracks;
        if (pool.length === 0) continue;
        const coverTrack = pickDistinctCover(pool);
        if (!coverTrack) continue;

        built.push({
          id: `mood-radio-${mood.id}`,
          title: mood.label,
          subtitle: mood.subtitle,
          badge: 'Mood Radio',
          accentHex: '#FF3B5C',
          coverTrack,
          tracks: pool.slice(0, 20),
        });
      }

      return built.slice(0, 6);
    }, [selectedLanguages, customLanguages, rankedTracks, excludeCoverKeys]);

    if (channels.length === 0) return null;

    return (
      <section
        aria-label="Curated Language and Mood Radio"
        className="space-y-3"
      >
        <div>
          <h2 className="font-display font-extrabold text-[17px] sm:text-lg kafal-text-primary leading-tight flex items-center gap-2">
            <Radio className="w-4 h-4 kafal-accent-text shrink-0" />
            <span>Curated Language &amp; Mood Radio</span>
          </h2>
          <p className="text-[11.5px] kafal-text-secondary mt-0.5">
            Taste-scored stations strictly tuned to your selected languages
          </p>
        </div>

        <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4 sm:mx-0 sm:px-0">
          {channels.map((channel) => {
            const isActive = activeRadioId === channel.id;
            const isActivePlaying = isActive && isPlaying;
            return (
              <button
                key={channel.id}
                type="button"
                onClick={() => onPlayRadioChannel(channel)}
                className={`group w-[228px] sm:w-[244px] shrink-0 rounded-2xl p-3 border text-left flex items-center gap-3 transition-colors cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] ${
                  isActive
                    ? 'bg-[#FFF1F3] dark:bg-[#1C1C22] border-[#FF3B5C]/60'
                    : 'bg-[#F7F7F8] dark:bg-[#141417] border-black/[0.08] dark:border-white/[0.06] hover:bg-[#EFEFF1] dark:hover:bg-[#1C1C22]'
                }`}
              >
                <div className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0 border border-[var(--border-hairline)]">
                  <SafeCoverImage
                    trackId={channel.coverTrack.id}
                    uniqueOwnerId={`radio:${channel.id}`}
                    videoId={channel.coverTrack.youtubeId}
                    src={channel.coverTrack.thumbnailUrl}
                    title={channel.coverTrack.title}
                    artist={channel.coverTrack.artist}
                    fallbackQueryTitle={channel.coverTrack.title}
                    fallbackCandidates={channel.tracks.slice(0, 6).map((t) => ({
                      title: t.title,
                      artist: t.artist,
                    }))}
                    artworkKind="mix"
                    alt={channel.title}
                    variant="tile"
                    loading="lazy"
                    isActive={isActive}
                    isPlaying={isActivePlaying}
                    showEqualizer={isActive}
                    className="w-full h-full"
                    imgClassName="w-full h-full object-cover object-center"
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-1 right-1 w-6 h-6 rounded-full flex items-center justify-center shadow-sm ${
                      isActive ? 'kafal-btn-primary' : 'bg-[#09090B]/80 backdrop-blur-md text-white'
                    }`}
                  >
                    {isActivePlaying ? (
                      <Pause className="w-3 h-3 fill-current" />
                    ) : (
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    )}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <span
                    className="inline-block text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md mb-1"
                    style={{
                      backgroundColor: `${channel.accentHex}1F`,
                      color: channel.accentHex,
                    }}
                  >
                    {channel.badge}
                  </span>
                  <p className="font-display text-[13px] font-bold kafal-text-primary truncate leading-tight">
                    {channel.title}
                  </p>
                  <p className="text-[11px] kafal-text-secondary truncate leading-snug mt-0.5">
                    {channel.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }
);

LanguageMoodRadioShelf.displayName = 'LanguageMoodRadioShelf';
