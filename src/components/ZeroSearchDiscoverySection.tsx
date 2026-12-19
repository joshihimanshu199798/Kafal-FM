import React from 'react';
import {
  Flame,
  Heart,
  Moon,
  Pause,
  Play,
  Radio,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Zap,
} from 'lucide-react';
import { DiscoveryMood } from '../data/tracks';
import { AutoMixCard } from '../utils/autoMixGenerator';
import { EXPLORE_MOOD_PILLS } from '../utils/musicDnaEnricher';
import {
  DailyClusterMixCard,
  TimeOfDaySmartMix,
} from '../utils/zeroSearchDiscoveryEngine';
import { SafeCoverImage } from './SafeCoverImage';

export type ActiveExploreMood = 'All' | Exclude<DiscoveryMood, 'Focus'>;

interface MoodActivityPillsBarProps {
  activeMood: ActiveExploreMood;
  onSelectMood: (mood: ActiveExploreMood) => void;
  onPlayMoodStation: (mood: Exclude<DiscoveryMood, 'Focus'>) => void;
  matchedCount?: number;
}

function getMoodIcon(mood: ActiveExploreMood) {
  switch (mood) {
    case 'Trending':
      return <Flame className="w-3.5 h-3.5 shrink-0" />;
    case 'Night Drive':
      return <Moon className="w-3.5 h-3.5 shrink-0" />;
    case 'Chill & Soul':
      return <Sparkles className="w-3.5 h-3.5 shrink-0" />;
    case 'Workout & Hype':
      return <Zap className="w-3.5 h-3.5 shrink-0" />;
    case 'Romantic':
      return <Heart className="w-3.5 h-3.5 shrink-0" />;
    default:
      return null;
  }
}

export const MoodActivityPillsBar: React.FC<MoodActivityPillsBarProps> = ({
  activeMood,
  onSelectMood,
  onPlayMoodStation,
  matchedCount,
}) => {
  return (
    <section
      aria-label="Mood and activity discovery filters"
      className="space-y-2"
    >
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 scroll-px-4 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {EXPLORE_MOOD_PILLS.map((mood) => {
          const isSelected = activeMood === mood;
          return (
            <button
              key={mood}
              type="button"
              onClick={() => onSelectMood(mood)}
              aria-pressed={isSelected}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer kafal-press border ${
                isSelected
                  ? 'bg-[#FF3B5C] text-white border-[#FF3B5C] shadow-sm'
                  : 'bg-[#F7F7F8] dark:bg-[#141417] text-[#52525B] dark:text-[#A1A1AA] hover:text-[#09090B] dark:hover:text-white border-black/[0.08] dark:border-white/[0.06]'
              }`}
            >
              {getMoodIcon(mood)}
              <span>{mood}</span>
            </button>
          );
        })}
      </div>

      {activeMood !== 'All' && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F7F7F8] dark:bg-[#141417]/90 border border-black/[0.08] dark:border-white/[0.06]">
          <div className="min-w-0 flex items-center gap-2">
            <span className="w-7 h-7 rounded-full bg-[var(--accent-primary)]/14 text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Radio className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold kafal-text-primary truncate">
                {activeMood} Mode
              </p>
              <p className="text-[11px] kafal-text-muted truncate">
                {typeof matchedCount === 'number' && matchedCount > 0
                  ? `${matchedCount} matching tracks in your active languages`
                  : 'Reshaped to your active languages'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onPlayMoodStation(activeMood)}
            className="min-h-[36px] px-3.5 rounded-full kafal-btn-primary text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer kafal-press"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Station</span>
          </button>
        </div>
      )}
    </section>
  );
};

interface TimeOfDaySmartMixBannerProps {
  smartMix: TimeOfDaySmartMix | null;
  activeMixId: string | null;
  isPlaying: boolean;
  onPlayMix: (mix: AutoMixCard) => void;
}

function getTimeSlotIcon(slot: TimeOfDaySmartMix['slot']) {
  switch (slot) {
    case 'morning':
      return <Sunrise className="w-3.5 h-3.5 shrink-0" />;
    case 'afternoon':
      return <Sun className="w-3.5 h-3.5 shrink-0" />;
    case 'evening':
      return <Sunset className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <Moon className="w-3.5 h-3.5 shrink-0" />;
  }
}

export const TimeOfDaySmartMixBanner: React.FC<
  TimeOfDaySmartMixBannerProps
> = ({ smartMix, activeMixId, isPlaying, onPlayMix }) => {
  if (!smartMix) return null;
  const { mix } = smartMix;
  const isCurrentMix = activeMixId === mix.id;
  const isMixPlaying = isCurrentMix && isPlaying;

  return (
    <section aria-label="Time of Day Smart Mix">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPlayMix(mix)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlayMix(mix);
          }
        }}
        className={`w-full rounded-2xl p-3 sm:p-3.5 flex items-center gap-3.5 border transition-all cursor-pointer kafal-press ${
          isCurrentMix
            ? 'bg-[#FFF1F3] dark:bg-[#1C1C22] border-[#FF3B5C]/55'
            : 'bg-[#F7F7F8] dark:bg-[#141417] border-black/[0.08] dark:border-white/[0.06] hover:bg-[#EFEFF1] dark:hover:bg-[#1C1C22]'
        }`}
      >
        {/* Cover Artwork */}
        <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden shrink-0 shadow-sm">
          <SafeCoverImage
            trackId={mix.coverTrack.id}
            uniqueOwnerId={`mix:${mix.id}`}
            src={mix.coverTrack.thumbnailUrl}
            videoId={mix.coverTrack.youtubeId}
            title={mix.title}
            artist={mix.coverTrack.artist}
            fallbackQueryTitle={mix.coverTrack.title}
            fallbackCandidates={mix.tracks.slice(0, 6).map((t) => ({
              title: t.title,
              artist: t.artist,
            }))}
            artworkKind="mix"
            loading="eager"
            alt={mix.title}
            variant="tile"
            isActive={isCurrentMix}
            isPlaying={isMixPlaying}
            className="w-full h-full aspect-square rounded-xl"
            imgClassName="w-full h-full object-cover object-center"
          />
        </div>

        {/* Time-of-day Metadata */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider kafal-accent-text">
            {getTimeSlotIcon(smartMix.slot)}
            <span className="truncate">{mix.eyebrow}</span>
          </div>
          <h3 className="font-display font-extrabold text-sm sm:text-[15px] kafal-text-primary leading-snug truncate">
            {mix.title}
          </h3>
          <p className="text-[11.5px] kafal-text-secondary truncate">
            {mix.subtitle} · {mix.tracks.length} tracks
          </p>
        </div>

        {/* Crisp Play/Pause CTA */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayMix(mix);
          }}
          aria-label={isMixPlaying ? `Pause ${mix.title}` : `Play ${mix.title}`}
          className="w-11 h-11 rounded-full kafal-btn-primary flex items-center justify-center shrink-0 shadow-md cursor-pointer kafal-press"
        >
          {isMixPlaying ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ml-0.5" />
          )}
        </button>
      </div>
    </section>
  );
};

interface DailyArtistClusterShelfProps {
  mixes: DailyClusterMixCard[];
  activeMixId: string | null;
  isPlaying: boolean;
  onPlayMix: (mix: AutoMixCard) => void;
}

export const DailyArtistClusterShelf: React.FC<
  DailyArtistClusterShelfProps
> = ({ mixes, activeMixId, isPlaying, onPlayMix }) => {
  if (mixes.length === 0) return null;

  return (
    <section
      aria-label="Daily Artist-Cluster Mixes"
      className="space-y-2.5"
    >
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] kafal-accent-text">
            Made For Your Taste
          </p>
          <h2 className="font-display font-extrabold text-base sm:text-lg kafal-text-primary tracking-tight">
            Daily Artist Mixes
          </h2>
        </div>
        <span className="text-[11px] font-semibold kafal-text-muted whitespace-nowrap">
          70% Favorites · 30% Fresh
        </span>
      </div>

      <div className="-mx-4 px-4 pr-4 sm:-mx-6 sm:px-6 sm:pr-6 scroll-px-4 sm:scroll-px-6 flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
        {mixes.map((mix) => {
          const isCurrentMix = activeMixId === mix.id;
          const isMixPlaying = isCurrentMix && isPlaying;

          // Pick up to 4 distinct tracks for a crisp 2x2 square cover collage so Daily Artist Mixes
          // look unmistakably distinct and never duplicate single-cover shelves like Top Tracks of 2026
          const collageTracks = (() => {
            const seen = new Set<string>();
            const picked: typeof mix.tracks = [];
            const candidates = [mix.coverTrack, ...mix.tracks];
            for (const candidate of candidates) {
              if (!candidate) continue;
              const dedupeKey = `${(candidate.title || '').trim().toLowerCase()}|${(candidate.artist || '').trim().toLowerCase()}`;
              if (seen.has(dedupeKey)) continue;
              seen.add(dedupeKey);
              picked.push(candidate);
              if (picked.length >= 4) break;
            }
            return picked;
          })();
          const hasFourTileCollage = collageTracks.length >= 4;

          return (
            <div
              key={mix.id}
              role="button"
              tabIndex={0}
              onClick={() => onPlayMix(mix)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPlayMix(mix);
                }
              }}
              className="group w-[152px] sm:w-[168px] shrink-0 text-left transition-all cursor-pointer kafal-press flex flex-col gap-2.5"
            >
              <div
                className={`relative aspect-square w-full rounded-xl overflow-hidden bg-[#F7F7F8] dark:bg-[#141417] shadow-sm transition-shadow duration-200 ${
                  isCurrentMix
                    ? 'ring-2 ring-[#FF3B5C] ring-offset-2 ring-offset-white dark:ring-offset-[#09090B]'
                    : 'group-hover:shadow-md'
                }`}
              >
                {hasFourTileCollage ? (
                  <div className="grid grid-cols-2 grid-rows-2 w-full h-full gap-[1.5px] bg-black/15 dark:bg-white/10">
                    {collageTracks.map((tileTrack) => (
                      <SafeCoverImage
                        key={tileTrack.id}
                        trackId={tileTrack.id}
                        uniqueOwnerId={`daily-mix-shelf:${tileTrack.id}`}
                        videoId={tileTrack.youtubeId}
                        src={tileTrack.thumbnailUrl}
                        title={tileTrack.title}
                        artist={tileTrack.artist}
                        fallbackQueryTitle={tileTrack.title}
                        artworkKind="track"
                        loading="eager"
                        alt={tileTrack.title}
                        variant="tile"
                        className="w-full h-full aspect-square"
                        imgClassName="w-full h-full object-cover object-center"
                      />
                    ))}
                  </div>
                ) : (
                  <SafeCoverImage
                    trackId={mix.coverTrack.id}
                    uniqueOwnerId={`daily-mix-shelf:${mix.id}:${mix.coverTrack.id}`}
                    videoId={mix.coverTrack.youtubeId}
                    src={mix.coverTrack.thumbnailUrl}
                    title={mix.coverTrack.title}
                    artist={mix.anchorArtistName || mix.coverTrack.artist}
                    fallbackQueryTitle={mix.coverTrack.title}
                    artworkKind="mix"
                    loading="eager"
                    alt={mix.title}
                    variant="tile"
                    isActive={isCurrentMix}
                    isPlaying={isMixPlaying}
                    className="w-full h-full aspect-square rounded-xl"
                    imgClassName="w-full h-full object-cover object-center"
                  />
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                <span
                  className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-extrabold text-white tracking-wide shadow-sm kafal-tabular"
                  style={{ backgroundColor: mix.accentHex }}
                >
                  0{mix.clusterNumber}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayMix(mix);
                  }}
                  aria-label={isMixPlaying ? `Pause ${mix.title}` : `Play ${mix.title}`}
                  className="absolute bottom-2 right-2 w-9 h-9 rounded-full kafal-btn-primary flex items-center justify-center shadow-lg cursor-pointer"
                >
                  {isMixPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
              </div>

              <div className="min-w-0 space-y-0.5">
                <p className="font-display font-bold text-xs sm:text-[13px] kafal-text-primary truncate leading-snug">
                  {mix.title}
                </p>
                <p className="text-[11px] kafal-text-secondary line-clamp-2 leading-snug">
                  {mix.subtitle}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
