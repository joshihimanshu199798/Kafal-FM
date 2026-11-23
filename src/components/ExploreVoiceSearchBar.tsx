import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import {
  fetchYouTubeJsonpSuggestions,
  runSmartLocalSearch,
} from '../utils/smartSearch';
import { getDialectBadgeClasses } from '../utils/dialectBadge';
import { TrackArtwork } from './TrackArtwork';

interface ExploreVoiceSearchBarProps {
  allTracks: Track[];
  allArtists: ArtistProfile[];
  onSelectTrack: (track: Track, queue?: Track[]) => void;
  onSelectArtist: (artist: ArtistProfile) => void;
  onOpenFullSearch: (initialQuery: string) => void;
}

const UTTARAKHAND_PHONETIC_ALIASES: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(baidu|bedoo|bedu)\s*(pako|paako|pakko)?\b/i, canonical: 'Bedu Pako' },
  { pattern: /\b(chaita|chait|cheta)\s*(ki)?\s*(chaitwal|chaitwali)?\b/i, canonical: 'Chaita Ki Chaitwal' },
  { pattern: /\b(negi\s*da|narendra\s*negi|negi)\b/i, canonical: 'Narendra Singh Negi' },
  { pattern: /\b(pappu|papu)\s*(karki|karkee)?\b/i, canonical: 'Pappu Karki' },
  { pattern: /\b(pritam|preetam)\s*(bhartwan|bartwan)?\b/i, canonical: 'Pritam Bhartwan' },
  { pattern: /\b(darji|darzi)\s*(dida|deeda)?\b/i, canonical: 'Hey Darji Dida' },
  { pattern: /\b(gulabi|gulaabi)\s*(sharara|sarara)?\b/i, canonical: 'Gulabi Sharara' },
  { pattern: /\b(fwa|phwa|fuwa)\s*(baga|baaga)?\b/i, canonical: 'Fwa Baga Re' },
  { pattern: /\b(thando|thanda)\s*(re)?\s*(thando|thanda)?\b/i, canonical: 'Thando Re Thando' },
  { pattern: /\b(jaagar|jagar|jaag)\b/i, canonical: 'Jagar' },
  { pattern: /\b(khuder|khuded|khud)\b/i, canonical: 'Khuded' },
  { pattern: /\b(kaafal|kafal)\b/i, canonical: 'Kafal' },
  { pattern: /\b(gadhwali|garwali|garhwali)\b/i, canonical: 'Garhwali' },
  { pattern: /\b(kumauni|kumoni|kumaoni)\b/i, canonical: 'Kumaoni' },
  { pattern: /\b(jonsari|jaunsari)\b/i, canonical: 'Jaunsari' },
  { pattern: /\b(priyanka|prianka)\s*(meher|mehar)?\b/i, canonical: 'Priyanka Meher' },
  { pattern: /\b(pandavas|pandavaas)\b/i, canonical: 'Pandavaas' },
  { pattern: /\b(inder|indra)\s*(arya|aarya)?\b/i, canonical: 'Inder Arya' },
];

const QUICK_DIALECT_SUGGESTIONS = [
  { label: 'Bedu Pako', devanagari: 'बेडू पाको' },
  { label: 'Narendra Singh Negi', devanagari: 'नेगी दा' },
  { label: 'Chaita Ki Chaitwal', devanagari: 'चैता की चैत्वाल' },
  { label: 'Pritam Bhartwan Jagar', devanagari: 'जागर' },
  { label: 'Gulabi Sharara', devanagari: 'गुलाबी शरारा' },
  { label: 'Hey Darji Dida', devanagari: 'हे दर्जी दीदा' },
];

function applyUttarakhandPhoneticMatch(raw: string): {
  query: string;
  matchedAlias: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { query: '', matchedAlias: null };
  for (const entry of UTTARAKHAND_PHONETIC_ALIASES) {
    if (entry.pattern.test(trimmed)) {
      return {
        query: trimmed,
        matchedAlias:
          entry.canonical.toLowerCase() !== trimmed.toLowerCase()
            ? entry.canonical
            : null,
      };
    }
  }
  return { query: trimmed, matchedAlias: null };
}

export const ExploreVoiceSearchBar: React.FC<ExploreVoiceSearchBarProps> = ({
  allTracks,
  allArtists,
  onSelectTrack,
  onSelectArtist,
  onOpenFullSearch,
}) => {
  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [liveSuggestions, setLiveSuggestions] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const phoneticInfo = useMemo(
    () => applyUttarakhandPhoneticMatch(query),
    [query]
  );

  const effectiveSearchTerm = phoneticInfo.matchedAlias || phoneticInfo.query;

  const matchedTracks = useMemo(() => {
    if (!effectiveSearchTerm) return [];
    const primary = runSmartLocalSearch(allTracks, effectiveSearchTerm);
    if (primary.length > 0 || !phoneticInfo.matchedAlias) {
      return primary.slice(0, 5);
    }
    return runSmartLocalSearch(allTracks, query).slice(0, 5);
  }, [allTracks, effectiveSearchTerm, phoneticInfo.matchedAlias, query]);

  const matchedArtists = useMemo(() => {
    const q = effectiveSearchTerm.toLowerCase();
    if (!q) return [];
    return allArtists
      .filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.devanagariName.includes(effectiveSearchTerm) ||
          a.region.toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [allArtists, effectiveSearchTerm]);

  useEffect(() => {
    const trimmed = effectiveSearchTerm.trim();
    if (trimmed.length < 2) {
      setLiveSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchYouTubeJsonpSuggestions(`${trimmed} Uttarakhand song`)
        .then((list) => {
          if (!cancelled) setLiveSuggestions(list.slice(0, 4));
        })
        .catch(() => {
          if (!cancelled) setLiveSuggestions([]);
        });
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveSearchTerm]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleVoiceSearch = () => {
    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            start: () => void;
            stop: () => void;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            start: () => void;
            stop: () => void;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            start: () => void;
            stop: () => void;
            onresult: (e: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFeedback(
        'Voice mic is unavailable in this preview browser — type any Garhwali/Kumaoni phonetic spelling below!'
      );
      setIsFocused(true);
      window.setTimeout(() => setVoiceFeedback(null), 4500);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = voiceLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 3;
      setIsListening(true);
      setIsFocused(true);
      setVoiceFeedback(
        `Listening (${voiceLang === 'hi-IN' ? 'हिन्दी / पहाड़ी' : 'Uttarakhand English'})... Speak a song or singer name`
      );

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          const normalized = applyUttarakhandPhoneticMatch(transcript);
          setQuery(normalized.matchedAlias || transcript);
          setVoiceFeedback(`Heard "${transcript}"`);
          window.setTimeout(() => setVoiceFeedback(null), 3000);
        }
      };
      recognition.onerror = () => {
        setIsListening(false);
        setVoiceFeedback('Could not capture voice audio. Try speaking again or typing.');
        window.setTimeout(() => setVoiceFeedback(null), 3500);
      };
      recognition.onend = () => {
        setIsListening(false);
      };
      recognition.start();
    } catch {
      setIsListening(false);
    }
  };

  const showDropdown =
    isFocused &&
    (query.trim().length > 0 ||
      isListening ||
      Boolean(voiceFeedback) ||
      QUICK_DIALECT_SUGGESTIONS.length > 0);

  return (
    <div ref={containerRef} className="relative z-30">
      <div
        className={`flex items-center gap-2 p-1.5 pl-3 rounded-2xl kafal-elevated border-[1.5px] border-[var(--border-ink)] shadow-[var(--pill-shadow)] transition-all ${
          isFocused || isListening ? 'ring-2 ring-[var(--accent-primary)]' : ''
        }`}
      >
        <Search className="w-4 h-4 kafal-accent-text shrink-0" />

        <input
          type="text"
          value={query}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsFocused(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && query.trim()) {
              onOpenFullSearch(effectiveSearchTerm);
              setIsFocused(false);
            }
          }}
          placeholder="Search Garhwali, Kumaoni, Jaunsari songs, artists or speak देवनागरी..."
          className="flex-1 bg-transparent text-xs sm:text-sm kafal-text-primary placeholder:kafal-text-muted focus:outline-none min-w-0 py-1.5"
        />

        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="w-7 h-7 rounded-lg bg-[var(--bg-card)] border border-[var(--border-ink)] flex items-center justify-center kafal-text-primary hover:kafal-highlight-text shrink-0 cursor-pointer"
            title="Clear search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() =>
            setVoiceLang((prev) => (prev === 'hi-IN' ? 'en-IN' : 'hi-IN'))
          }
          className="hidden sm:inline-flex px-2 py-1 rounded-lg bg-[var(--bg-card)] border-[1.5px] border-[var(--border-ink)] text-[10px] font-bold kafal-text-primary shrink-0 cursor-pointer"
          title="Switch voice recognition language"
        >
          {voiceLang === 'hi-IN' ? 'हिं/पहाड़ी' : 'EN-IN'}
        </button>

        <button
          type="button"
          onClick={handleVoiceSearch}
          className={`h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold shrink-0 kafal-tactile cursor-pointer ${
            isListening
              ? 'kafal-highlight-bg animate-pulse'
              : 'kafal-btn-primary'
          }`}
          title="Localized Uttarakhandi Voice Search"
        >
          {isListening ? (
            <>
              <MicOff className="w-4 h-4" />
              <span className="hidden xs:inline">Listening</span>
            </>
          ) : (
            <>
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Voice</span>
            </>
          )}
        </button>
      </div>

      {/* Live Voice Status & Phonetic Correction Notice */}
      {(voiceFeedback || phoneticInfo.matchedAlias) && (
        <div className="flex flex-wrap items-center gap-2 mt-1.5 px-1 text-[11px]">
          {voiceFeedback && (
            <span className="font-bold kafal-highlight-text flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>{voiceFeedback}</span>
            </span>
          )}
          {phoneticInfo.matchedAlias && (
            <button
              type="button"
              onClick={() => setQuery(phoneticInfo.matchedAlias!)}
              className="kafal-accent-text font-bold hover:underline cursor-pointer"
            >
              Phonetic match: “{phoneticInfo.matchedAlias}”
            </button>
          )}
        </div>
      )}

      {/* Live Instant Suggestions Dropdown */}
      {showDropdown && (
        <div className="absolute left-0 right-0 mt-1.5 rounded-2xl kafal-card p-3 space-y-2.5 max-h-[380px] overflow-y-auto animate-fade-in-up">
          {!query.trim() ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                  Uttarakhand Dialect &amp; Voice Suggestions
                </span>
                <button
                  type="button"
                  onClick={() => setIsFocused(false)}
                  className="text-[10px] font-bold kafal-accent-text hover:underline cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_DIALECT_SUGGESTIONS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setQuery(item.label)}
                    className="px-2.5 py-1 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] shadow-[var(--pill-shadow)] text-xs font-bold kafal-text-primary flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{item.label}</span>
                    <span className="font-devanagari text-[10px] kafal-accent-text">
                      {item.devanagari}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {matchedArtists.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                    Matching Singers
                  </span>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {matchedArtists.map((artist) => (
                      <button
                        key={artist.id}
                        type="button"
                        onClick={() => {
                          onSelectArtist(artist);
                          setIsFocused(false);
                        }}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl kafal-elevated border-[1.5px] border-[var(--border-ink)] shadow-[var(--pill-shadow)] shrink-0 cursor-pointer"
                      >
                        <TrackArtwork
                          videoId={artist.photoVideoId}
                          alt={artist.name}
                          className="w-7 h-7 rounded-full border border-[var(--border-ink)] shrink-0"
                        />
                        <div className="text-left">
                          <p className="font-display font-bold text-xs kafal-text-primary flex items-center gap-1">
                            <span>{artist.name}</span>
                            <ShieldCheck className="w-3 h-3 kafal-accent-text" />
                          </p>
                          <p className="font-devanagari text-[10px] kafal-accent-text">
                            {artist.devanagariName}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {matchedTracks.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                    Instant Song Matches ({matchedTracks.length})
                  </span>
                  <div className="space-y-1">
                    {matchedTracks.map((m) => (
                      <button
                        key={m.track.id}
                        type="button"
                        onClick={() => {
                          onSelectTrack(
                            m.track,
                            matchedTracks.map((x) => x.track)
                          );
                          setIsFocused(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-[var(--bg-elevated)] border border-transparent hover:border-[var(--border-ink)] text-left cursor-pointer transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TrackArtwork
                            trackId={m.track.id}
                            videoId={m.track.youtubeId}
                            thumbnailUrl={m.track.thumbnailUrl}
                            alt={m.track.title}
                            artist={m.track.artist}
                            className="w-9 h-9 rounded-lg border border-[var(--border-ink)] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs kafal-text-primary truncate">
                              {m.track.title}
                            </p>
                            <div className="flex items-center gap-1.5 text-[10px] kafal-text-muted truncate">
                              <span className="truncate">{m.track.artist}</span>
                              <span
                                className={`px-1.5 py-0 rounded text-[9px] font-bold ${getDialectBadgeClasses(
                                  m.track.region
                                )}`}
                              >
                                {m.track.region}
                              </span>
                            </div>
                          </div>
                        </div>
                        <Play className="w-3.5 h-3.5 kafal-accent-text shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {liveSuggestions.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-[var(--border-ink)]/15">
                  <span className="text-[10px] font-bold uppercase tracking-wider kafal-text-muted">
                    Live Search Suggestions
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {liveSuggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          onOpenFullSearch(sug);
                          setIsFocused(false);
                        }}
                        className="px-2.5 py-1 rounded-lg kafal-elevated border border-[var(--border-ink)] text-[11px] font-bold kafal-text-primary cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-1.5 border-t border-[var(--border-ink)]/15 flex items-center justify-between">
                <span className="text-[10px] kafal-text-muted">
                  Press Enter for lyrics &amp; full search
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenFullSearch(effectiveSearchTerm);
                    setIsFocused(false);
                  }}
                  className="text-xs font-bold kafal-accent-text hover:underline cursor-pointer"
                >
                  Search All for “{effectiveSearchTerm}” →
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
