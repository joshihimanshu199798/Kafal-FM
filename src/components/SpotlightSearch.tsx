import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  X,
  Mic,
  MicOff,
  Play,
  BookmarkPlus,
  Check,
  Sparkles,
  ExternalLink,
  Loader2,
  Star,
  Globe,
  Music,
  ShieldCheck,
} from 'lucide-react';
import { LanguageId, QUICK_PHONETIC_CHIPS, Track } from '../data/tracks';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  SmartSearchMatch,
  fetchYouTubeJsonpSuggestions,
  searchGlobalCopyrightFreeMusic,
  searchLiveYouTubeMatches,
} from '../utils/smartSearch';
import { TrackArtwork } from './TrackArtwork';
import { SafeCoverImage } from './SafeCoverImage';

type SearchSourceFilter = 'all' | 'copyright-free' | 'youtube';

interface SpotlightSearchProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  localMatches: SmartSearchMatch[];
  selectedLanguages?: LanguageId[];
  onPlayLiveMatch: (item: LiveYouTubeMatch) => void;
  onSaveLiveMatch: (item: LiveYouTubeMatch) => void;
  onPlayGlobalFreeMatch: (item: GlobalFreeTrackMatch) => void;
  onSaveGlobalFreeMatch: (item: GlobalFreeTrackMatch) => void;
  savedVideoIds: Set<string>;
  savedAudioUrls: Set<string>;
  isDiscoveringInternet: boolean;
  onDiscoverInternetSong: (query: string) => void;
  internetDiscoveredTrack: Track | null;
  onSaveDiscoveredToLibrary: (track: Track) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const SpotlightSearch: React.FC<SpotlightSearchProps> = ({
  searchQuery,
  onSearchChange,
  localMatches,
  selectedLanguages = [],
  onPlayLiveMatch,
  onSaveLiveMatch,
  onPlayGlobalFreeMatch,
  onSaveGlobalFreeMatch,
  savedVideoIds,
  savedAudioUrls,
  isDiscoveringInternet,
  onDiscoverInternetSong,
  internetDiscoveredTrack,
  onSaveDiscoveredToLibrary,
  inputRef,
}) => {
  const [liveMatches, setLiveMatches] = useState<LiveYouTubeMatch[]>([]);
  const [globalFreeMatches, setGlobalFreeMatches] = useState<GlobalFreeTrackMatch[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [loadingGlobalFree, setLoadingGlobalFree] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SearchSourceFilter>('all');
  const [jsonpSuggestions, setJsonpSuggestions] = useState<string[]>([]);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');

  const trimmedQuery = searchQuery.trim();
  const localMatchesRef = useRef<SmartSearchMatch[]>(localMatches);
  localMatchesRef.current = localMatches;
  const requestSeqRef = useRef(0);

  // Trigger 250ms debounced 4-Tier Live YouTube + Global Copyright-Free + JSONP search
  // while cancelling any stale in-flight network queries immediately on fast typing.
  useEffect(() => {
    const seq = ++requestSeqRef.current;

    if (!trimmedQuery || trimmedQuery.length < 2) {
      setLiveMatches([]);
      setGlobalFreeMatches([]);
      setJsonpSuggestions([]);
      setLoadingLive(false);
      setLoadingGlobalFree(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    // Clear outdated network results immediately so fast typing never flashes stale hits
    setLiveMatches([]);
    setGlobalFreeMatches([]);
    setJsonpSuggestions([]);
    setLoadingLive(true);
    setLoadingGlobalFree(true);

    const debounceTimer = window.setTimeout(() => {
      if (cancelled || controller.signal.aborted || requestSeqRef.current !== seq) {
        return;
      }

      searchLiveYouTubeMatches(
        trimmedQuery,
        localMatchesRef.current,
        selectedLanguages,
        controller.signal
      )
        .then((items) => {
          if (!cancelled && !controller.signal.aborted && requestSeqRef.current === seq) {
            setLiveMatches(items);
            setLoadingLive(false);
          }
        })
        .catch(() => {
          if (!cancelled && !controller.signal.aborted && requestSeqRef.current === seq) {
            setLoadingLive(false);
          }
        });

      searchGlobalCopyrightFreeMusic(trimmedQuery, controller.signal)
        .then((items) => {
          if (!cancelled && !controller.signal.aborted && requestSeqRef.current === seq) {
            setGlobalFreeMatches(items);
            setLoadingGlobalFree(false);
          }
        })
        .catch(() => {
          if (!cancelled && !controller.signal.aborted && requestSeqRef.current === seq) {
            setLoadingGlobalFree(false);
          }
        });

      fetchYouTubeJsonpSuggestions(trimmedQuery, controller.signal).then((suggs) => {
        if (!cancelled && !controller.signal.aborted && requestSeqRef.current === seq) {
          setJsonpSuggestions(suggs);
        }
      });
    }, 250);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(debounceTimer);
    };
  }, [trimmedQuery, selectedLanguages]);

  // Web Speech API Voice Search (en-IN / hi-IN)
  const handleStartVoiceSearch = () => {
    const SpeechRecognitionCtor =
      (
        window as unknown as {
          SpeechRecognition?: unknown;
          webkitSpeechRecognition?: unknown;
        }
      ).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: unknown })
        .webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) return;

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const recognition = new (SpeechRecognitionCtor as any)();
      recognition.lang = voiceLang;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      setIsListeningVoice(true);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          onSearchChange(transcript);
        }
        setIsListeningVoice(false);
      };

      recognition.onerror = () => setIsListeningVoice(false);
      recognition.onend = () => setIsListeningVoice(false);
      recognition.start();
    } catch {
      setIsListeningVoice(false);
    }
  };

  const showCopyrightFree =
    sourceFilter === 'all' || sourceFilter === 'copyright-free';
  const showYouTube = sourceFilter === 'all' || sourceFilter === 'youtube';

  return (
    <div className="space-y-2.5">
      {/* Floating Pill Search Input with Voice Search (hi-IN / en-IN) & Clear (×) */}
      <div className="relative flex items-center">
        <Search className="w-4 h-4 kafal-accent-text absolute left-4 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search songs, artists, or copyright-free audio..."
          className="w-full pl-11 pr-28 py-3 rounded-full kafal-card text-sm kafal-text-primary placeholder:kafal-text-muted focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/60 transition-all"
        />

        <div className="absolute right-2 flex items-center gap-1.5">
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="w-7 h-7 rounded-full kafal-elevated flex items-center justify-center kafal-text-secondary hover:kafal-text-primary cursor-pointer transition-transform duration-150 active:scale-95"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              setVoiceLang((prev) => (prev === 'hi-IN' ? 'en-IN' : 'hi-IN'))
            }
            title="Toggle Voice Search Dialect (Hindi/Devanagari vs English-India)"
            className="px-2 py-1 rounded-full kafal-elevated text-[10px] font-bold kafal-text-secondary hover:kafal-accent-text cursor-pointer transition-transform duration-150 active:scale-95"
          >
            {voiceLang === 'hi-IN' ? 'हिं' : 'EN'}
          </button>

          <button
            type="button"
            onClick={handleStartVoiceSearch}
            title={`Voice Search (${voiceLang})`}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-95 ${
              isListeningVoice
                ? 'kafal-accent-bg animate-pulse'
                : 'kafal-elevated kafal-accent-text'
            }`}
          >
            {isListeningVoice ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Quick Phonetic & Global Free Audio Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        <span className="text-[11px] font-semibold kafal-text-muted shrink-0">
          Quick Hits:
        </span>
        {[...QUICK_PHONETIC_CHIPS, 'Uttarakhand Flute', 'Indian Folk'].map(
          (chip) => {
            const active = searchQuery.toLowerCase() === chip.toLowerCase();
            return (
              <button
                key={chip}
                type="button"
                onClick={() => onSearchChange(active ? '' : chip)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all duration-150 cursor-pointer shrink-0 active:scale-95 ${
                  active
                    ? 'kafal-accent-bg font-bold shadow-sm'
                    : 'kafal-card kafal-text-secondary hover:kafal-text-primary'
                }`}
              >
                {chip}
              </button>
            );
          }
        )}
      </div>

      {/* Tier 4: Live CORS-Free YouTube JSONP Autocomplete Suggestion Pills */}
      {trimmedQuery.length >= 2 && jsonpSuggestions.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <span className="text-[11px] font-semibold kafal-accent-text shrink-0">
            Suggestions:
          </span>
          {jsonpSuggestions.map((sugg) => (
            <button
              key={sugg}
              type="button"
              onClick={() => onSearchChange(sugg)}
              className="px-2.5 py-0.5 rounded-full kafal-elevated text-xs kafal-text-primary whitespace-nowrap hover:ring-1 hover:ring-[#FF3B5C]/50 transition-all duration-150 active:scale-95 cursor-pointer shrink-0"
            >
              {sugg}
            </button>
          ))}
        </div>
      )}

      {/* =================================================================== */}
      {/* TOP-MOST BLOCK: GLOBAL COPYRIGHT-FREE + LIVE YOUTUBE DISCOVERY      */}
      {/* =================================================================== */}
      {trimmedQuery.length >= 2 && (
        <div className="rounded-2xl kafal-card p-3.5 sm:p-4 space-y-4 animate-fade-slide-up">
          {/* Header & Source Filter Segmented Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-xl kafal-elevated">
              {[
                {
                  id: 'all',
                  label: `All Sources (${globalFreeMatches.length + liveMatches.length})`,
                },
                {
                  id: 'copyright-free',
                  label: `Copyright-Free (${globalFreeMatches.length})`,
                },
                {
                  id: 'youtube',
                  label: `YouTube (${liveMatches.length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id as SearchSourceFilter)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    sourceFilter === tab.id
                      ? 'kafal-accent-bg shadow-sm'
                      : 'kafal-text-secondary hover:kafal-text-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDiscoverInternetSong(trimmedQuery)}
                disabled={isDiscoveringInternet}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg kafal-elevated text-xs font-semibold kafal-text-primary cursor-pointer active:scale-[0.97] disabled:opacity-50"
              >
                {isDiscoveringInternet ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                ) : (
                  <Globe className="w-3.5 h-3.5 kafal-accent-text" />
                )}
                <span>360° AI Dossier</span>
              </button>

              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                  `${trimmedQuery} song`
                )}`}
                target="_blank"
                rel="noopener"
                referrerPolicy="strict-origin-when-cross-origin"
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg kafal-elevated text-xs font-semibold kafal-text-primary"
              >
                <span>YouTube App ↗</span>
                <ExternalLink className="w-3 h-3 kafal-accent-text" />
              </a>
            </div>
          </div>

          {/* SECTION A: GLOBAL COPYRIGHT-FREE OPEN AUDIO (Openverse, Internet Archive, Wikimedia Commons) */}
          {showCopyrightFree && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <h3 className="font-display text-xs sm:text-sm font-bold kafal-text-primary">
                    Global Copyright-Free & Open-License Audio
                  </h3>
                  <span className="text-[11px] kafal-text-muted hidden sm:inline">
                    Openverse · Internet Archive · Wikimedia Commons
                  </span>
                </div>
                {loadingGlobalFree && (
                  <span className="inline-flex items-center gap-1 text-xs kafal-text-secondary">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                    Searching open archives...
                  </span>
                )}
              </div>

              {globalFreeMatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {globalFreeMatches.map((item) => {
                    const isSaved = savedAudioUrls.has(item.audioUrl);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 p-2.5 rounded-xl kafal-elevated border border-emerald-500/20"
                      >
                        <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-zinc-900 shrink-0 flex items-center justify-center">
                          {item.thumbnail ? (
                            <SafeCoverImage
                              trackId={item.id}
                              src={item.thumbnail}
                              title={item.title}
                              artist={item.artist}
                              alt={item.title}
                              variant="tile"
                              className="w-full h-full rounded-lg"
                              imgClassName="w-full h-full object-cover object-center"
                            />
                          ) : (
                            <Music className="w-6 h-6 text-emerald-400" />
                          )}
                          <span className="absolute bottom-1 right-1 px-1 rounded bg-black/80 text-[9px] font-mono text-white">
                            {item.durationText}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold truncate">
                            <span className="text-emerald-500 font-bold">
                              {item.sourceName}
                            </span>
                            <span className="kafal-text-muted">·</span>
                            <span className="kafal-text-secondary truncate">
                              {item.license}
                            </span>
                          </div>
                          <h4 className="text-xs sm:text-sm font-bold kafal-text-primary truncate mt-0.5">
                            {item.title}
                          </h4>
                          <p className="text-[11px] kafal-text-secondary truncate">
                            {item.artist}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayGlobalFreeMatch(item)}
                            className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 shadow-sm cursor-pointer active:scale-[0.97]"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Stream</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSaveGlobalFreeMatch(item)}
                            disabled={isSaved}
                            className="px-2 py-2 rounded-xl kafal-card text-xs font-semibold kafal-text-primary flex items-center gap-1 cursor-pointer active:scale-[0.97]"
                          >
                            {isSaved ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-500" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : !loadingGlobalFree ? (
                <p className="text-xs kafal-text-secondary px-1">
                  No direct copyright-free tracks matched "{trimmedQuery}" — try keywords like "flute", "folk", "bansuri", "acoustic", or "classical".
                </p>
              ) : null}
            </div>
          )}

          {/* SECTION B: LIVE YOUTUBE DISCOVERY RESULTS */}
          {showYouTube && (
            <div className="space-y-2.5 pt-1 border-t border-[var(--border-hairline)]">
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 kafal-accent-text" />
                  <h3 className="font-display text-xs sm:text-sm font-bold kafal-text-primary">
                    Live YouTube Discovery Results
                  </h3>
                </div>
                {loadingLive && (
                  <span className="inline-flex items-center gap-1 text-xs kafal-text-secondary">
                    <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                    Searching mirrors...
                  </span>
                )}
              </div>

              {liveMatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {liveMatches.map((item, idx) => {
                    const isTopMatch = idx === 0;
                    const isSaved = savedVideoIds.has(item.videoId);
                    return (
                      <div
                        key={item.videoId}
                        className={`flex items-center gap-3 p-2.5 rounded-xl transition-all animate-fade-in-up ${
                          isTopMatch
                            ? 'kafal-elevated ring-1 ring-[#FF3B5C]/60 md:col-span-2'
                            : 'kafal-elevated'
                        }`}
                      >
                        <div className="relative w-16 h-14 sm:w-20 sm:h-14 rounded-xl overflow-hidden shrink-0">
                          <TrackArtwork
                            videoId={item.videoId}
                            thumbnailUrl={item.thumbnail}
                            alt={item.title}
                            className="w-full h-full"
                          />
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                            {item.durationText}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            {isTopMatch && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md kafal-accent-bg text-[10px] font-extrabold uppercase tracking-wide">
                                <Star className="w-2.5 h-2.5 fill-current" />
                                #1 Top Match
                              </span>
                            )}
                            <span className="text-[10px] kafal-text-muted">
                              {item.sourceTier}
                            </span>
                          </div>

                          <h4 className="text-xs sm:text-sm font-bold kafal-text-primary truncate">
                            {item.title}
                          </h4>
                          <p className="text-[11px] kafal-text-secondary truncate">
                            {item.channel}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlayLiveMatch(item)}
                            className="px-3 py-2 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-transform duration-150"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSaveLiveMatch(item)}
                            disabled={isSaved}
                            className="px-2.5 py-2 rounded-full kafal-card text-xs font-semibold kafal-text-primary flex items-center gap-1 cursor-pointer active:scale-95 transition-transform duration-150"
                          >
                            {isSaved ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                                <span className="hidden sm:inline">Saved</span>
                              </>
                            ) : (
                              <>
                                <BookmarkPlus className="w-3.5 h-3.5 kafal-accent-text" />
                                <span className="hidden sm:inline">Save</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : !loadingLive ? (
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl kafal-elevated">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold kafal-text-primary">
                      Stream "{trimmedQuery}" or generate its 360° Pahadi Dossier
                    </p>
                    <p className="text-[11px] kafal-text-secondary">
                      Tap "360° AI Dossier" or launch directly in the YouTube App.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDiscoverInternetSong(trimmedQuery)}
                    className="px-3 py-1.5 rounded-xl kafal-accent-bg text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Play & Enrich
                  </button>
                </div>
              ) : null}
            </div>
          )}

          {internetDiscoveredTrack && (
            <div className="p-3 rounded-xl kafal-elevated flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider kafal-accent-text">
                  360° Gemini Grounded Dossier Ready
                </span>
                <p className="text-sm font-bold kafal-text-primary truncate">
                  {internetDiscoveredTrack.title} (
                  {internetDiscoveredTrack.devanagariTitle}) —{' '}
                  {internetDiscoveredTrack.artist}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSaveDiscoveredToLibrary(internetDiscoveredTrack)}
                className="px-3 py-1.5 rounded-xl kafal-accent-bg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save to Library</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
