import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Music2,
  Sparkles,
} from 'lucide-react';
import { Album, Track } from '../data/tracks';

interface FolkStoryCardProps {
  track?: Track;
  album?: Album;
  albumTracks?: Track[];
  defaultExpanded?: boolean;
  compact?: boolean;
}

const DEFAULT_INSTRUMENT_ROLES: Record<string, { devanagari: string; role: string }> = {
  'Dhol-Damau': {
    devanagari: 'ढोल-दमाऊं',
    role: 'Sacred twin percussion drums governing rituals, weddings, and Chholiya rhythms.',
  },
  Dhol: {
    devanagari: 'ढोल',
    role: 'Deep-toned double-headed brass/copper folk drum of Garhwal and Kumaon.',
  },
  Damau: {
    devanagari: 'दमाऊं',
    role: 'High-pitched bowl-shaped kettle drum paired with the Dhol.',
  },
  Hurka: {
    devanagari: 'हुड़का',
    role: 'Hourglass tension drum essential to Kumaoni & Garhwali Jagar ballads and Chanchari.',
  },
  Bansuri: {
    devanagari: 'बांसुरी',
    role: 'Mountain bamboo flute carrying pastoral melodies and Raag Pahadi phrases.',
  },
  Mashakbeen: {
    devanagari: 'मशकबीन',
    role: 'Uttarakhand folk bagpipe celebrated in processions and Garhwali wedding bands.',
  },
  Ransingha: {
    devanagari: 'रणसिंघा',
    role: 'Curved S-shaped copper ceremonial horn blown at auspicious valley gatherings.',
  },
  Thali: {
    devanagari: 'थाली',
    role: 'Resonant bronze plate struck with sticks to set the hypnotic pulse of Jagar.',
  },
  Manjira: {
    devanagari: 'मंजीरा',
    role: 'Small brass hand cymbals accenting devotional Maangal and folk dances.',
  },
  'Acoustic Guitar': {
    devanagari: 'अकॉस्टिक गिटार',
    role: 'Contemporary unplugged accompaniment blending indie folk with traditional melodies.',
  },
};

function resolveInstrumentInfo(
  name: string,
  trackRoles?: Array<{ instrument: string; role: string }>
): { name: string; devanagari?: string; role: string } {
  const fromTrack = trackRoles?.find(
    (r) => r.instrument.toLowerCase() === name.toLowerCase()
  );
  const fallbackKey = Object.keys(DEFAULT_INSTRUMENT_ROLES).find(
    (k) =>
      k.toLowerCase() === name.toLowerCase() ||
      name.toLowerCase().includes(k.toLowerCase())
  );
  const fallback = fallbackKey ? DEFAULT_INSTRUMENT_ROLES[fallbackKey] : undefined;

  return {
    name,
    devanagari: fallback?.devanagari,
    role:
      fromTrack?.role ||
      fallback?.role ||
      'Traditional regional folk accompaniment from Uttarakhand.',
  };
}

export const FolkStoryCard: React.FC<FolkStoryCardProps> = ({
  track,
  album,
  albumTracks = [],
  defaultExpanded = false,
  compact = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [selectedInstrument, setSelectedInstrument] = useState<string | null>(null);

  const instrumentsList = useMemo(() => {
    if (track) {
      const names = Array.from(
        new Set([
          ...(track.instruments || []),
          ...(track.musicology?.instrumentRoles?.map((r) => r.instrument) || []),
        ])
      ).filter(Boolean);
      return names.map((n) =>
        resolveInstrumentInfo(n, track.musicology?.instrumentRoles)
      );
    }

    if (album) {
      const names = Array.from(
        new Set(albumTracks.flatMap((t) => t.instruments || []))
      ).filter(Boolean);
      const effective =
        names.length > 0 ? names : ['Dhol-Damau', 'Bansuri', 'Hurka'];
      return effective.slice(0, 8).map((n) => resolveInstrumentInfo(n));
    }
    return [];
  }, [track, album, albumTracks]);

  const activeInstrumentInfo = useMemo(() => {
    if (instrumentsList.length === 0) return null;
    if (!selectedInstrument) return instrumentsList[0];
    return (
      instrumentsList.find((i) => i.name === selectedInstrument) ||
      instrumentsList[0]
    );
  }, [instrumentsList, selectedInstrument]);

  if (!track && !album) return null;

  const regionLabel = track ? track.region : album!.region;
  const originLine = track
    ? `${track.valley} · ${track.region} · ${track.folkForm}`
    : `${album!.region} Heritage · ${album!.releaseYear} · ${album!.label}`;

  const storyText = track ? track.culturalNote : album!.linerNotes;

  const historicalOrigin = track
    ? track.behindTheScenes?.originAndInspiration
    : album!.culturalLegacy;

  const anecdote = track ? track.behindTheScenes?.makingAndAnecdotes : undefined;

  return (
    <div
      className={`kafal-card rounded-2xl overflow-hidden transition-all ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      }`}
    >
      {/* Expandable Header Trigger */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2.5 text-left cursor-pointer group"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl kafal-feature-pill flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-display font-bold text-xs sm:text-sm kafal-text-primary transition-colors">
                Song Story &amp; Instrumentation
              </span>
              <span className="font-devanagari text-[11px] font-bold kafal-accent-text">
                लोक गाथा
              </span>
            </div>
            <p className="text-[11px] kafal-text-muted truncate">
              {originLine} · {instrumentsList.length} instruments
            </p>
          </div>
        </div>

        <span className="w-7 h-7 rounded-lg kafal-elevated border-[1.5px] border-[var(--border-ink)] flex items-center justify-center kafal-text-primary shrink-0">
          {isExpanded ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </span>
      </button>

      {/* Expandable Body */}
      {isExpanded && (
        <div className="mt-3 pt-3 border-t border-[var(--border-ink)]/15 space-y-3 animate-fade-in-up">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="p-2 rounded-xl kafal-elevated border border-[var(--border-ink)]">
              <span className="text-[10px] font-bold kafal-text-muted flex items-center gap-1">
                <Compass className="w-3 h-3 kafal-accent-text" />
                <span>Origin</span>
              </span>
              <p className="font-display font-bold text-xs kafal-text-primary truncate mt-0.5">
                {track ? track.valley : `${regionLabel}, Uttarakhand`}
              </p>
            </div>
            <div className="p-2 rounded-xl kafal-elevated border border-[var(--border-ink)]">
              <span className="text-[10px] font-bold kafal-text-muted">
                Tradition / Era
              </span>
              <p className="font-display font-bold text-xs kafal-text-primary truncate mt-0.5">
                {track
                  ? `${track.folkForm} · ${track.releaseYear}`
                  : `${album!.era} · ${album!.releaseYear}`}
              </p>
            </div>
            {track?.musicology && (
              <div className="p-2 rounded-xl kafal-elevated border border-[var(--border-ink)] col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold kafal-text-muted">
                  Rhythm &amp; Raag
                </span>
                <p className="font-display font-bold text-xs kafal-text-primary truncate mt-0.5 font-mono tabular-nums">
                  {track.musicology.bpm} BPM · {track.musicology.taal}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider kafal-accent-text flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Cultural Story ({regionLabel})</span>
            </p>
            <p className="text-xs kafal-text-primary leading-relaxed">
              {storyText}
            </p>
            {historicalOrigin && historicalOrigin !== storyText && (
              <p className="text-[11px] kafal-text-secondary leading-relaxed">
                <strong className="kafal-text-primary">Behind the Song:</strong>{' '}
                {historicalOrigin}
              </p>
            )}
            {anecdote && (
              <p className="text-[11px] kafal-text-muted leading-relaxed">
                {anecdote}
              </p>
            )}
          </div>

          {instrumentsList.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider kafal-text-muted flex items-center gap-1">
                <Music2 className="w-3 h-3 kafal-accent-text" />
                <span>Traditional Instruments</span>
              </p>

              <div className="flex flex-wrap gap-1.5">
                {instrumentsList.map((inst) => {
                  const isActive = activeInstrumentInfo?.name === inst.name;
                  return (
                    <button
                      key={inst.name}
                      type="button"
                      onClick={() => setSelectedInstrument(inst.name)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold kafal-tactile cursor-pointer flex items-center gap-1 ${
                        isActive
                          ? 'kafal-btn-primary'
                          : 'kafal-elevated kafal-text-primary'
                      }`}
                    >
                      <span>{inst.name}</span>
                      {inst.devanagari && (
                        <span
                          className={`font-devanagari text-[10px] ${
                            isActive ? 'opacity-85' : 'kafal-accent-text'
                          }`}
                        >
                          {inst.devanagari}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeInstrumentInfo && (
                <div className="p-2.5 rounded-xl kafal-elevated border border-[var(--border-ink)] text-[11px] kafal-text-secondary leading-relaxed">
                  <strong className="kafal-text-primary">
                    {activeInstrumentInfo.name}
                    {activeInstrumentInfo.devanagari
                      ? ` (${activeInstrumentInfo.devanagari})`
                      : ''}
                    :
                  </strong>{' '}
                  {activeInstrumentInfo.role}
                </div>
              )}
            </div>
          )}

          {track && track.glossary && track.glossary.length > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-[var(--border-ink)]/10">
              <p className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                Pahadi Dialect Glossary
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {track.glossary.slice(0, 4).map((g) => (
                  <div
                    key={g.word}
                    className="px-2.5 py-1.5 rounded-lg kafal-elevated border border-[var(--border-ink)] text-[11px]"
                  >
                    <span className="font-bold kafal-text-primary">{g.word}</span>{' '}
                    <span className="font-devanagari kafal-accent-text font-semibold">
                      ({g.devanagari})
                    </span>
                    <span className="kafal-text-muted"> — {g.literal}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
