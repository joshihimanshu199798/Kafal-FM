import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  X,
  Play,
  Shuffle,
  RefreshCw,
  Check,
  ArrowLeft,
  Sparkles,
  Loader2,
  Share2,
  Copy,
  Download,
  ExternalLink,
  Music,
  ShieldCheck,
} from 'lucide-react';
import { ArtistProfile, Track } from '../data/tracks';
import {
  GlobalFreeTrackMatch,
  LiveYouTubeMatch,
  fetchAllSongsByArtist,
  runSmartLocalSearch,
  transliterateDevanagariToLatin,
} from '../utils/smartSearch';
import { generateAndShareArtistInstagramStory } from '../utils/dossierClient';
import { TrackArtwork } from './TrackArtwork';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';
import { PulsingHeartIcon } from './PulsingHeartIcon';

interface CircularArtistAvatarProps {
  artist: ArtistProfile;
  sizeClass?: string;
}

export const CircularArtistAvatar: React.FC<CircularArtistAvatarProps> = ({
  artist,
  sizeClass = 'w-16 h-16',
}) => {
  return (
    <ArtistPortraitAvatar
      artist={artist}
      name={artist.name}
      photoVideoId={artist.photoVideoId}
      sizeClass={sizeClass}
      roundedClass="rounded-full"
      ringClass="ring-0"
    />
  );
};

/**
 * Builds the pre-formatted share URL and social copy for WhatsApp and Instagram Stories
 * including artist metadata and their most popular track.
 */
function buildArtistSocialSharePayload(
  artist: ArtistProfile,
  popularTrack: Track | undefined,
  totalSongsCount: number
) {
  const baseUrl =
    typeof window !== 'undefined' &&
    /^https?:\/\//i.test(window.location.href) &&
    window.location.hostname !== 'localhost'
      ? window.location.href.split('#')[0].split('?')[0]
      : 'https://kafalfm.app/';
  const shareUrl = `${baseUrl}#artist=${encodeURIComponent(artist.id)}${
    popularTrack ? `&track=${encodeURIComponent(popularTrack.id)}` : ''
  }`;

  const topSongLine = popularTrack
    ? `🔥 Most Popular Track: "${popularTrack.title}" (${popularTrack.devanagariTitle}) — ${popularTrack.releaseYear}`
    : `🎶 Featured ${artist.region} Discography (${totalSongsCount} Songs)`;

  const sampleLyric =
    popularTrack?.lyrics?.devanagari?.[0]
      ? `\n"${popularTrack.lyrics.devanagari[0]}"`
      : '';

  const whatsappText = `🏔️ *${artist.name} (${artist.devanagariName})* — ${artist.roleTitle}\n📍 ${artist.region} Tradition · ${totalSongsCount} Songs on Kafal FM\n\n${topSongLine}${sampleLyric}\n\n${artist.bio}\n\n🎧 Stream & explore on Kafal FM:\n${shareUrl}`;

  const instagramStoryText = `🏔️ ${artist.name} (${artist.devanagariName}) · ${artist.roleTitle}\n${topSongLine}${sampleLyric}\n🎧 Listen on Kafal FM (काफल): ${shareUrl}\n#UttarakhandMusic #${artist.region} #PahadiSong #KafalFM`;

  return {
    shareUrl,
    whatsappText,
    instagramStoryText,
  };
}

interface HomeArtistStripProps {
  artists: ArtistProfile[];
  allTracks: Track[];
  selectedArtistId: string | null;
  onSelectArtist: (artistId: string) => void;
  onViewAllArtists: () => void;
}

export const HomeArtistStrip: React.FC<HomeArtistStripProps> = ({
  artists,
  allTracks,
  selectedArtistId,
  onSelectArtist,
  onViewAllArtists,
}) => {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight kafal-text-primary">
            Artists
          </h2>
          <p className="text-xs kafal-text-muted mt-0.5">
            Tap a portrait to explore their discography
          </p>
        </div>
        <button
          type="button"
          onClick={onViewAllArtists}
          className="text-xs font-semibold kafal-accent-text hover:underline cursor-pointer active:scale-[0.97] transition-transform shrink-0 pb-0.5"
        >
          See All
        </button>
      </div>

      <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pt-1 pb-2 -mx-1 px-1">
        {artists.map((artist, idx) => {
          const count = allTracks.filter(
            (t) =>
              t.artistId === artist.id ||
              artist.searchKeywords.some((kw) =>
                t.artist.toLowerCase().includes(kw.toLowerCase())
              )
          ).length;
          const isSelected = selectedArtistId === artist.id;

          return (
            <button
              key={artist.id}
              type="button"
              onClick={() => onSelectArtist(artist.id)}
              style={{ animationDelay: `${idx * 30}ms` }}
              className="group flex flex-col items-center text-center w-[112px] sm:w-[126px] shrink-0 p-2.5 rounded-[22px] kafal-glass-artist cursor-pointer active:scale-95 animate-fade-in-up"
            >
              <div
                className={`p-[3px] rounded-full transition-all duration-200 ${
                  isSelected
                    ? 'ring-2 ring-[#FF3B5C] shadow-[0_6px_24px_rgba(255,59,92,0.38)]'
                    : 'ring-1 ring-white/60 dark:ring-white/20 group-hover:ring-2 group-hover:ring-[#FF3B5C]/75'
                }`}
              >
                <CircularArtistAvatar
                  artist={artist}
                  sizeClass="w-[78px] h-[78px] sm:w-[90px] sm:h-[90px]"
                />
              </div>
              <p className="font-display text-xs font-bold leading-snug kafal-text-primary w-full mt-2.5 truncate group-hover:text-[#FF3B5C] transition-colors">
                {artist.name}
              </p>
              <span className="text-[11px] leading-snug kafal-text-muted mt-0.5 truncate w-full">
                {count} tracks
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

interface ArtistHubProps {
  artists: ArtistProfile[];
  allTracks: Track[];
  selectedArtistId: string | null;
  onSelectArtistId: (artistId: string | null) => void;
  currentTrack: Track;
  isPlaying: boolean;
  favorites: string[];
  savedVideoIds: Set<string>;
  savedAudioUrls?: Set<string>;
  onSelectTrack: (track: Track) => void;
  onPlayAllArtist: (tracks: Track[], shuffle: boolean) => void;
  onToggleFavorite: (trackId: string, e: React.MouseEvent) => void;
  onOpenDossier360: (track: Track) => void;
  onPlayLiveMatch: (item: LiveYouTubeMatch, artistId?: string) => void;
  onSaveLiveMatchToArtist: (item: LiveYouTubeMatch, artist: ArtistProfile) => void;
  onPlayGlobalFreeMatch?: (item: GlobalFreeTrackMatch) => void;
  onSaveGlobalFreeMatch?: (item: GlobalFreeTrackMatch) => void;
}

export const ArtistHub: React.FC<ArtistHubProps> = ({
  artists,
  allTracks,
  selectedArtistId,
  onSelectArtistId,
  currentTrack,
  isPlaying,
  favorites,
  savedVideoIds,
  savedAudioUrls,
  onSelectTrack,
  onPlayAllArtist,
  onToggleFavorite,
  onOpenDossier360,
  onPlayLiveMatch,
  onSaveLiveMatchToArtist,
  onPlayGlobalFreeMatch,
  onSaveGlobalFreeMatch,
}) => {
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [inArtistQuery, setInArtistQuery] = useState('');
  const [fetchedArtistVideos, setFetchedArtistVideos] = useState<
    Record<string, LiveYouTubeMatch[]>
  >({});
  const [fetchedArtistOpenAudio, setFetchedArtistOpenAudio] = useState<
    Record<string, GlobalFreeTrackMatch[]>
  >({});
  const [loadingMoreForArtist, setLoadingMoreForArtist] = useState(false);
  const [searchingInArtist, setSearchingInArtist] = useState(false);

  // Directory-level live search across all artists & songs
  const [directoryLiveSongs, setDirectoryLiveSongs] = useState<LiveYouTubeMatch[]>([]);
  const [directoryOpenSongs, setDirectoryOpenSongs] = useState<GlobalFreeTrackMatch[]>([]);
  const [loadingDirectorySongs, setLoadingDirectorySongs] = useState(false);

  const fetchedArtistsRef = useRef<Set<string>>(new Set());

  // Social Share Studio State
  const [shareStudioArtist, setShareStudioArtist] =
    useState<ArtistProfile | null>(null);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [storyStatus, setStoryStatus] = useState<string | null>(null);

  const selectedArtist = useMemo(
    () => artists.find((a) => a.id === selectedArtistId) || null,
    [artists, selectedArtistId]
  );

  const getArtistTracks = (artist: ArtistProfile) =>
    allTracks.filter((t) => {
      if (t.artistId === artist.id) return true;
      const haystack = `${t.artist} ${t.credits?.leadSingers || ''} ${t.credits?.coSingers || ''} ${t.credits?.composer || ''} ${t.credits?.lyricist || ''}`.toLowerCase();
      return artist.searchKeywords.some((kw) =>
        haystack.includes(kw.toLowerCase())
      );
    });

  // Filter Artists in Directory by name, Devanagari, region, or song title
  const filteredArtists = useMemo(() => {
    const q = directoryQuery.trim().toLowerCase();
    if (!q) return artists;
    return artists.filter((artist) => {
      const nameHit =
        artist.name.toLowerCase().includes(q) ||
        artist.devanagariName.includes(q) ||
        artist.region.toLowerCase().includes(q) ||
        artist.roleTitle.toLowerCase().includes(q);
      if (nameHit) return true;

      const artistSongs = getArtistTracks(artist);
      return artistSongs.some(
        (s) =>
          s.title.toLowerCase().includes(q) || s.devanagariTitle.includes(q)
      );
    });
  }, [artists, allTracks, directoryQuery]);

  // All songs belonging to the currently selected artist in the encyclopedia
  const artistAllTracks = useMemo(() => {
    if (!selectedArtist) return [];
    return getArtistTracks(selectedArtist);
  }, [selectedArtist, allTracks]);

  // Most popular track for the currently selected artist
  const selectedArtistPopularTrack = artistAllTracks[0];

  // Filtered local tracks inside the selected artist using 0ms phonetic & Devanagari matcher
  const filteredInArtistMatches = useMemo(() => {
    if (!inArtistQuery.trim()) {
      return artistAllTracks.map((track) => ({
        track,
        score: 1,
        matchedLyric: undefined as string | undefined,
      }));
    }
    return runSmartLocalSearch(artistAllTracks, inArtistQuery);
  }, [artistAllTracks, inArtistQuery]);

  // Helper to merge deduplicated live songs for an artist
  const mergeArtistVideos = (
    artistId: string,
    incoming: LiveYouTubeMatch[],
    prepend = false
  ) => {
    setFetchedArtistVideos((prev) => {
      const existing = prev[artistId] || [];
      const map = new Map<string, LiveYouTubeMatch>();
      const ordered = prepend ? [...incoming, ...existing] : [...existing, ...incoming];
      for (const item of ordered) {
        if (item.videoId && !map.has(item.videoId)) {
          map.set(item.videoId, item);
        }
      }
      return {
        ...prev,
        [artistId]: Array.from(map.values()),
      };
    });
  };

  // Auto-fetch all possible songs by the selected artist on profile open
  useEffect(() => {
    if (!selectedArtist) return;
    if (fetchedArtistsRef.current.has(selectedArtist.id)) return;
    fetchedArtistsRef.current.add(selectedArtist.id);

    let cancelled = false;
    setLoadingMoreForArtist(true);
    fetchAllSongsByArtist({
      artistName: selectedArtist.name,
      region: selectedArtist.region,
      keywords: selectedArtist.searchKeywords,
      deep: false,
    })
      .then(({ youtubeResults, openAudioResults }) => {
        if (cancelled) return;
        const localIds = new Set(getArtistTracks(selectedArtist).map((t) => t.youtubeId));
        const freshYt = youtubeResults.filter((r) => !localIds.has(r.videoId));
        mergeArtistVideos(selectedArtist.id, freshYt);
        if (openAudioResults.length > 0) {
          setFetchedArtistOpenAudio((prev) => ({
            ...prev,
            [selectedArtist.id]: openAudioResults,
          }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMoreForArtist(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedArtist?.id]);

  // Debounced real-time In-Artist Search against /api/artist-songs when typing in the artist search bar
  useEffect(() => {
    if (!selectedArtist) return;
    const trimmed = inArtistQuery.trim();
    if (trimmed.length < 2) {
      setSearchingInArtist(false);
      return;
    }

    let cancelled = false;
    setSearchingInArtist(true);
    const timer = window.setTimeout(() => {
      fetchAllSongsByArtist({
        artistName: selectedArtist.name,
        region: selectedArtist.region,
        searchQuery: trimmed,
        keywords: selectedArtist.searchKeywords,
      })
        .then(({ youtubeResults, openAudioResults }) => {
          if (cancelled) return;
          const localIds = new Set(artistAllTracks.map((t) => t.youtubeId));
          const freshYt = youtubeResults.filter((r) => !localIds.has(r.videoId));
          mergeArtistVideos(selectedArtist.id, freshYt, true);
          if (openAudioResults.length > 0) {
            setFetchedArtistOpenAudio((prev) => {
              const existing = prev[selectedArtist.id] || [];
              const seen = new Set(existing.map((e) => e.audioUrl));
              const added = openAudioResults.filter((o) => !seen.has(o.audioUrl));
              return {
                ...prev,
                [selectedArtist.id]: [...added, ...existing],
              };
            });
          }
        })
        .finally(() => {
          if (!cancelled) setSearchingInArtist(false);
        });
    }, 420);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [inArtistQuery, selectedArtist?.id]);

  // Directory-level live search across all Uttarakhandi songs when typing in the main Artists tab search bar
  useEffect(() => {
    if (selectedArtist) return;
    const trimmed = directoryQuery.trim();
    if (trimmed.length < 2) {
      setDirectoryLiveSongs([]);
      setDirectoryOpenSongs([]);
      setLoadingDirectorySongs(false);
      return;
    }

    let cancelled = false;
    setLoadingDirectorySongs(true);
    const timer = window.setTimeout(() => {
      fetchAllSongsByArtist({
        artistName: '',
        searchQuery: trimmed,
      })
        .then(({ youtubeResults, openAudioResults }) => {
          if (cancelled) return;
          setDirectoryLiveSongs(youtubeResults);
          setDirectoryOpenSongs(openAudioResults);
        })
        .finally(() => {
          if (!cancelled) setLoadingDirectorySongs(false);
        });
    }, 380);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [directoryQuery, selectedArtist]);

  // Filter already-fetched live videos for this artist when inArtistQuery is typed
  const filteredLiveVideosForArtist = useMemo(() => {
    if (!selectedArtist) return [];
    const list = fetchedArtistVideos[selectedArtist.id] || [];
    const q = transliterateDevanagariToLatin(inArtistQuery.trim()).toLowerCase();
    if (!q) return list;
    const tokens = q.split(/\s+/).filter(Boolean);
    const matching = list.filter((vid) => {
      const hay = transliterateDevanagariToLatin(
        `${vid.title} ${vid.channel}`
      ).toLowerCase();
      return tokens.every((tk) => hay.includes(tk));
    });
    return matching;
  }, [selectedArtist, fetchedArtistVideos, inArtistQuery]);

  // Fetch More Songs (Deep Discography Sweep) by [Artist]
  const handleFetchMoreByArtist = async (
    artist: ArtistProfile,
    deepSweep = true
  ) => {
    setLoadingMoreForArtist(true);
    try {
      const { youtubeResults, openAudioResults } = await fetchAllSongsByArtist({
        artistName: artist.name,
        region: artist.region,
        searchQuery: inArtistQuery.trim() || undefined,
        keywords: artist.searchKeywords,
        deep: deepSweep,
      });
      const existingIds = new Set(artistAllTracks.map((t) => t.youtubeId));
      const fresh = youtubeResults.filter((r) => !existingIds.has(r.videoId));
      mergeArtistVideos(artist.id, fresh.length > 0 ? fresh : youtubeResults);
      if (openAudioResults.length > 0) {
        setFetchedArtistOpenAudio((prev) => {
          const existing = prev[artist.id] || [];
          const seen = new Set(existing.map((e) => e.audioUrl));
          const added = openAudioResults.filter((o) => !seen.has(o.audioUrl));
          return {
            ...prev,
            [artist.id]: [...existing, ...added],
          };
        });
      }
    } finally {
      setLoadingMoreForArtist(false);
    }
  };

  const handleCopyArtistShare = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2200);
    });
  };

  const handleShareArtistWhatsApp = async (
    artist: ArtistProfile,
    popularTrack: Track | undefined,
    totalCount: number
  ) => {
    const { shareUrl, whatsappText } = buildArtistSocialSharePayload(
      artist,
      popularTrack,
      totalCount
    );
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${artist.name} — Kafal FM`,
          text: whatsappText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to clipboard copy
      }
    }
    handleCopyArtistShare(whatsappText);
  };

  const handleShareArtistInstagramStory = async (
    artist: ArtistProfile,
    popularTrack: Track | undefined,
    totalCount: number
  ) => {
    const { shareUrl, instagramStoryText } = buildArtistSocialSharePayload(
      artist,
      popularTrack,
      totalCount
    );
    setStoryStatus('Generating 9:16 Story Card...');
    const outcome = await generateAndShareArtistInstagramStory(
      artist,
      popularTrack,
      shareUrl,
      instagramStoryText
    );
    setStoryStatus(
      outcome === 'shared'
        ? 'Shared to Instagram Story!'
        : '9:16 Story PNG Downloaded + Link Copied!'
    );
    setTimeout(() => setStoryStatus(null), 3200);
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
  };

  // Render Artist Social Share Modal when shareStudioArtist is active
  const renderArtistShareModal = () => {
    if (!shareStudioArtist) return null;
    const tracksForShare = getArtistTracks(shareStudioArtist);
    const topTrack = tracksForShare[0];
    const { shareUrl, whatsappText, instagramStoryText } =
      buildArtistSocialSharePayload(
        shareStudioArtist,
        topTrack,
        tracksForShare.length
      );

    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        onClick={() => setShareStudioArtist(null)}
      >
        <div
          className="w-full max-w-lg rounded-2xl kafal-card p-5 shadow-2xl space-y-4 animate-fade-slide-up"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <CircularArtistAvatar
                artist={shareStudioArtist}
                sizeClass="w-11 h-11"
              />
              <div className="min-w-0">
                <h3 className="font-display text-base font-extrabold kafal-text-primary truncate">
                  Share {shareStudioArtist.name} ({shareStudioArtist.devanagariName})
                </h3>
                <p className="text-xs kafal-text-secondary truncate">
                  Pre-formatted Artist Profile & Most Popular Track Link
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShareStudioArtist(null)}
              className="p-1.5 rounded-xl kafal-elevated kafal-text-secondary hover:kafal-text-primary cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Most Popular Track Spotlight inside Share Modal */}
          {topTrack && (
            <div className="p-3 rounded-xl kafal-elevated flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <TrackArtwork
                  videoId={topTrack.youtubeId}
                  thumbnailUrl={topTrack.thumbnailUrl}
                  alt={topTrack.title}
                  className="w-12 h-12 rounded-xl shrink-0"
                />
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider kafal-accent-text">
                    Most Popular Track Included
                  </span>
                  <p className="text-xs font-bold kafal-text-primary truncate">
                    {topTrack.title} ({topTrack.devanagariTitle})
                  </p>
                  <p className="text-[11px] kafal-text-secondary truncate">
                    {topTrack.albumTitle} · {topTrack.releaseYear}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectTrack(topTrack);
                  setShareStudioArtist(null);
                }}
                className="px-2.5 py-1.5 rounded-lg kafal-accent-bg text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer active:scale-[0.97]"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Play</span>
              </button>
            </div>
          )}

          {/* Pre-Formatted Link & Message Preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold kafal-text-secondary">
                Pre-Formatted Share Card & Link
              </span>
              <span className="text-[11px] font-mono kafal-accent-text truncate max-w-[240px]">
                {shareUrl}
              </span>
            </div>
            <pre className="p-3 rounded-xl kafal-elevated text-[11px] kafal-text-primary font-sans whitespace-pre-wrap leading-relaxed max-h-36 overflow-y-auto">
              {whatsappText}
            </pre>
          </div>

          {/* Primary Social Share Actions: WhatsApp & Instagram Story */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                handleShareArtistWhatsApp(
                  shareStudioArtist,
                  topTrack,
                  tracksForShare.length
                )
              }
              className="py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.97] transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Share to WhatsApp Status / Chat</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleShareArtistInstagramStory(
                  shareStudioArtist,
                  topTrack,
                  tracksForShare.length
                )
              }
              className="py-2.5 px-4 rounded-xl kafal-accent-bg text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-[0.97] transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {storyStatus || 'Instagram Story (9:16 Card + Link)'}
              </span>
            </button>
          </div>

          {/* Copy Pre-Formatted Link & Caption */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleCopyArtistShare(whatsappText)}
              className="flex-1 py-2 px-3 rounded-xl kafal-elevated text-xs font-semibold kafal-text-primary flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.97]"
            >
              {copiedShareLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-500">
                    Copied Pre-Formatted Link & Bio!
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 kafal-accent-text" />
                  <span>Copy WhatsApp Text & Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopyArtistShare(instagramStoryText)}
              className="py-2 px-3 rounded-xl kafal-elevated text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer active:scale-[0.97]"
            >
              Copy IG Caption
            </button>
          </div>
        </div>
      </div>
    );
  };

  // =====================================================================
  // VIEW A: SELECTED ARTIST PROFILE & UNIFIED DISCOGRAPHY VIEW
  // =====================================================================
  if (selectedArtist) {
    const liveVideos = filteredLiveVideosForArtist;
    const openAudioMatches = fetchedArtistOpenAudio[selectedArtist.id] || [];

    type UnifiedRow =
      | {
          kind: 'encyclopedia';
          key: string;
          track: Track;
          matchedLyric?: string;
        }
      | {
          kind: 'live-yt';
          key: string;
          video: LiveYouTubeMatch;
        }
      | {
          kind: 'open-audio';
          key: string;
          openItem: GlobalFreeTrackMatch;
        };

    const normalizeTitleKey = (title: string) =>
      transliterateDevanagariToLatin(title)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 18);

    const seenVideoIds = new Set<string>();
    const seenTitleKeys = new Set<string>();
    const unifiedDiscography: UnifiedRow[] = [];

    for (const m of filteredInArtistMatches) {
      if (m.track.youtubeId) seenVideoIds.add(m.track.youtubeId);
      seenTitleKeys.add(normalizeTitleKey(m.track.title));
      unifiedDiscography.push({
        kind: 'encyclopedia',
        key: `enc-${m.track.id}`,
        track: m.track,
        matchedLyric: m.matchedLyric,
      });
    }

    for (const vid of liveVideos) {
      if (seenVideoIds.has(vid.videoId)) continue;
      const tKey = normalizeTitleKey(vid.title);
      if (tKey && seenTitleKeys.has(tKey)) continue;
      seenVideoIds.add(vid.videoId);
      if (tKey) seenTitleKeys.add(tKey);
      unifiedDiscography.push({
        kind: 'live-yt',
        key: `yt-${vid.videoId}`,
        video: vid,
      });
    }

    const qNorm = transliterateDevanagariToLatin(inArtistQuery.trim()).toLowerCase();
    for (const openItem of openAudioMatches) {
      if (
        qNorm &&
        !transliterateDevanagariToLatin(`${openItem.title} ${openItem.artist}`)
          .toLowerCase()
          .includes(qNorm)
      ) {
        continue;
      }
      unifiedDiscography.push({
        kind: 'open-audio',
        key: `oa-${openItem.id}`,
        openItem,
      });
    }

    return (
      <div className="space-y-6 pb-4 animate-fade-in-up">
        {renderArtistShareModal()}

        {/* Back to Artists Directory Button */}
        <button
          type="button"
          onClick={() => {
            onSelectArtistId(null);
            setInArtistQuery('');
          }}
          className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-semibold kafal-text-secondary hover:kafal-text-primary cursor-pointer transition-transform duration-150 active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All Artists</span>
        </button>

        {/* Borderless Editorial Artist Hero */}
        <div className="relative pt-1 pb-2 flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6 border-b border-[var(--border-hairline)]">
          <div className="p-1 rounded-full ring-2 ring-[#FF3B5C]/30 shadow-[0_14px_38px_rgba(0,0,0,0.22)] shrink-0">
            <CircularArtistAvatar
              artist={selectedArtist}
              sizeClass="w-28 h-28 sm:w-32 sm:h-32"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0 pb-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-0.5 text-xs">
              <span className="font-bold kafal-accent-text uppercase tracking-wider text-[10.5px]">
                {selectedArtist.region}
              </span>
              <span className="kafal-text-muted">·</span>
              <span className="kafal-text-muted kafal-tabular">
                {unifiedDiscography.length} songs
              </span>
              {selectedArtistPopularTrack && (
                <>
                  <span className="kafal-text-muted hidden sm:inline">·</span>
                  <span className="kafal-text-secondary font-medium truncate max-w-[220px] hidden sm:inline">
                    Popular: {selectedArtistPopularTrack.title}
                  </span>
                </>
              )}
            </div>

            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight kafal-text-primary leading-tight">
                {selectedArtist.name}
              </h1>
              <p className="font-devanagari text-sm kafal-text-secondary mt-0.5">
                {selectedArtist.devanagariName} · {selectedArtist.roleTitle}
              </p>
            </div>

            <p className="text-xs sm:text-[13px] kafal-text-secondary leading-relaxed max-w-2xl line-clamp-3">
              {selectedArtist.bio}
            </p>

            {/* Primary Actions */}
            <div className="pt-1.5 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => onPlayAllArtist(artistAllTracks, false)}
                className="min-h-[40px] px-5 rounded-full bg-[#FF3B5C] hover:bg-[#ff2b4f] text-white text-xs font-bold flex items-center gap-1.5 shadow-[0_6px_18px_rgba(255,59,92,0.3)] cursor-pointer transition-transform duration-150 active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play All</span>
              </button>

              <button
                type="button"
                onClick={() => onPlayAllArtist(artistAllTracks, true)}
                className="min-h-[40px] px-4 rounded-full kafal-elevated kafal-text-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-transform duration-150 active:scale-95"
              >
                <Shuffle className="w-3.5 h-3.5 kafal-accent-text" />
                <span>Shuffle</span>
              </button>

              <button
                type="button"
                onClick={() => setShareStudioArtist(selectedArtist)}
                className="min-h-[40px] w-10 rounded-full kafal-elevated kafal-text-primary flex items-center justify-center cursor-pointer transition-transform duration-150 active:scale-95"
                title="Share Artist Profile"
                aria-label="Share Artist Profile"
              >
                <Share2 className="w-4 h-4 kafal-accent-text" />
              </button>

              <button
                type="button"
                onClick={() => handleFetchMoreByArtist(selectedArtist, true)}
                disabled={loadingMoreForArtist}
                className="min-h-[40px] px-3.5 rounded-full kafal-elevated kafal-text-secondary hover:kafal-text-primary text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-transform duration-150 active:scale-95 disabled:opacity-50"
              >
                {loadingMoreForArtist ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin kafal-accent-text" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 kafal-accent-text" />
                )}
                <span>{loadingMoreForArtist ? 'Syncing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Dedicated In-Artist Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleFetchMoreByArtist(selectedArtist, true);
          }}
          className="relative flex items-center"
        >
          <Search className="w-4 h-4 kafal-text-muted absolute left-4 pointer-events-none" />
          <input
            type="text"
            value={inArtistQuery}
            onChange={(e) => setInArtistQuery(e.target.value)}
            placeholder={`Search all ${selectedArtist.name} songs, Devanagari titles, or albums...`}
            className="w-full pl-11 pr-20 py-3 rounded-full kafal-card text-xs sm:text-sm kafal-text-primary placeholder:kafal-text-muted focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]/60"
          />
          <div className="absolute right-3.5 flex items-center gap-1.5">
            {(searchingInArtist || loadingMoreForArtist) && (
              <Loader2 className="w-4 h-4 animate-spin kafal-accent-text" />
            )}
            {inArtistQuery && (
              <button
                type="button"
                onClick={() => setInArtistQuery('')}
                className="p-1 rounded-full kafal-elevated kafal-text-secondary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* ONE UNIFIED, DEDUPLICATED ARTIST DISCOGRAPHY LIST */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm sm:text-base font-extrabold kafal-text-primary">
              {inArtistQuery.trim()
                ? `${selectedArtist.name} Matches for "${inArtistQuery.trim()}" (${unifiedDiscography.length})`
                : `${selectedArtist.name} Complete Discography (${unifiedDiscography.length})`}
            </h2>
            {(loadingMoreForArtist || searchingInArtist) && (
              <span className="text-[11px] kafal-accent-text font-medium flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Updating catalog...
              </span>
            )}
          </div>

          <div className="kafal-card rounded-2xl overflow-hidden divide-y divide-[var(--border-hairline)]">
            {unifiedDiscography.length > 0 ? (
              unifiedDiscography.map((row, idx) => {
                if (row.kind === 'encyclopedia') {
                  const { track } = row;
                  const isCurrent = currentTrack.id === track.id;
                  const isFav = favorites.includes(track.id);
                  const isTopHit = idx === 0 && !inArtistQuery.trim();

                  return (
                    <div
                      key={row.key}
                      onClick={() => onSelectTrack(track)}
                      style={{ animationDelay: `${Math.min(idx, 12) * 20}ms` }}
                      className={`group flex items-center gap-3 sm:gap-3.5 px-4 py-3 transition-colors cursor-pointer animate-fade-in-up ${
                        isCurrent
                          ? 'bg-[#FF3B5C]/10'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="w-5 text-xs font-mono kafal-text-muted text-center shrink-0">
                        {idx + 1}
                      </span>

                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                        <TrackArtwork
                          videoId={track.youtubeId}
                          thumbnailUrl={track.thumbnailUrl}
                          alt={track.title}
                          artist={track.artist}
                          className="w-full h-full"
                          isActive={isCurrent}
                          isPlaying={isPlaying}
                          showEqualizer={true}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p
                            className={`font-display text-sm font-bold leading-relaxed truncate ${
                              isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                            }`}
                          >
                            {track.title}
                          </p>
                          <span className="font-devanagari text-xs leading-relaxed kafal-text-secondary truncate">
                            {track.devanagariTitle}
                          </span>
                        </div>
                        <p className="text-xs kafal-text-secondary truncate mt-0.5">
                          {track.releaseYear} · {track.folkForm}
                          {isTopHit ? ' · Most Popular' : ''} ·{' '}
                          {formatDuration(track.durationSeconds)}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTrack(track)}
                          className="px-3 py-1.5 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1 cursor-pointer transition-transform duration-150 active:scale-95"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenDossier360(track)}
                          className="px-3 py-1.5 rounded-full kafal-elevated text-xs font-semibold kafal-text-primary cursor-pointer transition-transform duration-150 active:scale-95"
                        >
                          Details
                        </button>

                        <button
                          type="button"
                          onClick={(e) => onToggleFavorite(track.id, e)}
                          aria-label={isFav ? 'Unsave song' : 'Save song'}
                          className={`p-2 rounded-full cursor-pointer transition-transform duration-150 active:scale-95 ${
                            isFav ? 'kafal-accent-text' : 'kafal-text-muted hover:kafal-text-primary'
                          }`}
                        >
                          <PulsingHeartIcon isLiked={isFav} className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                }

                if (row.kind === 'live-yt') {
                  const vid = row.video;
                  const isCurrent = currentTrack.youtubeId === vid.videoId;
                  const isSaved = savedVideoIds.has(vid.videoId);

                  return (
                    <div
                      key={row.key}
                      onClick={() => onPlayLiveMatch(vid, selectedArtist.id)}
                      style={{ animationDelay: `${Math.min(idx, 12) * 20}ms` }}
                      className={`group flex items-center gap-3 sm:gap-3.5 px-4 py-3 transition-colors cursor-pointer animate-fade-in-up ${
                        isCurrent
                          ? 'bg-[#FF3B5C]/10'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <span className="w-5 text-xs font-mono kafal-text-muted text-center shrink-0">
                        {idx + 1}
                      </span>

                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0">
                        <TrackArtwork
                          videoId={vid.videoId}
                          thumbnailUrl={vid.thumbnail}
                          alt={vid.title}
                          artist={selectedArtist.name}
                          className="w-full h-full"
                          isActive={isCurrent}
                          isPlaying={isPlaying}
                          showEqualizer={true}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <p
                            className={`font-display text-sm font-bold leading-relaxed truncate ${
                              isCurrent ? 'kafal-accent-text' : 'kafal-text-primary'
                            }`}
                          >
                            {vid.title}
                          </p>
                          <span className="font-devanagari text-xs leading-relaxed kafal-text-secondary truncate">
                            {selectedArtist.devanagariName}
                          </span>
                        </div>
                        <p className="text-xs kafal-text-secondary truncate mt-0.5">
                          2026 · {selectedArtist.region} Folk · {vid.channel} · {vid.durationText}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onPlayLiveMatch(vid, selectedArtist.id)}
                          className="px-3 py-1.5 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1 cursor-pointer transition-transform duration-150 active:scale-95"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSaveLiveMatchToArtist(vid, selectedArtist)}
                          disabled={isSaved}
                          aria-label={isSaved ? 'Saved' : 'Save to library'}
                          className={`p-2 rounded-full cursor-pointer transition-transform duration-150 active:scale-95 ${
                            isSaved
                              ? 'kafal-accent-text'
                              : 'kafal-text-muted hover:kafal-text-primary'
                          }`}
                        >
                          <PulsingHeartIcon isLiked={isSaved} className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                }

                const openItem = row.openItem;
                const isSaved = savedAudioUrls?.has(openItem.audioUrl) || false;
                const isCurrent = currentTrack.audioUrl === openItem.audioUrl;

                return (
                  <div
                    key={row.key}
                    onClick={() => onPlayGlobalFreeMatch?.(openItem)}
                    className={`flex items-center gap-3 sm:gap-3.5 px-4 py-3 transition-colors cursor-pointer animate-fade-in-up ${
                      isCurrent
                        ? 'bg-[#FF3B5C]/10'
                        : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="w-5 text-xs font-mono kafal-text-muted text-center shrink-0">
                      {idx + 1}
                    </span>

                    <div className="w-12 h-12 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
                      <Music className="w-5 h-5 text-emerald-500" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-bold leading-relaxed kafal-text-primary truncate">
                        {openItem.title}
                      </p>
                      <p className="text-xs kafal-text-secondary truncate mt-0.5">
                        Open Audio · {openItem.sourceName} · {openItem.license}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayGlobalFreeMatch?.(openItem)}
                        className="px-3 py-1.5 rounded-full kafal-accent-bg text-xs font-bold flex items-center gap-1 cursor-pointer transition-transform duration-150 active:scale-95"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play</span>
                      </button>

                      {onSaveGlobalFreeMatch && (
                        <button
                          type="button"
                          onClick={() => onSaveGlobalFreeMatch(openItem)}
                          disabled={isSaved}
                          className={`p-2 rounded-full cursor-pointer transition-transform duration-150 active:scale-95 ${
                            isSaved ? 'kafal-accent-text' : 'kafal-text-muted'
                          }`}
                        >
                          <PulsingHeartIcon isLiked={isSaved} className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center space-y-2.5">
                <p className="text-xs font-semibold kafal-text-primary">
                  {loadingMoreForArtist || searchingInArtist
                    ? `Fetching ${selectedArtist.name}'s complete catalog...`
                    : `No songs by ${selectedArtist.name} matched "${inArtistQuery}"`}
                </p>
                {!loadingMoreForArtist && !searchingInArtist && (
                  <button
                    type="button"
                    onClick={() => handleFetchMoreByArtist(selectedArtist, true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full kafal-accent-bg text-xs font-bold cursor-pointer transition-transform duration-150 active:scale-95"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Search All {selectedArtist.name} Songs</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* =====================================================================
            RECOMMENDED ARTISTS (SIMILAR STYLE, ERA & REGIONAL STYLE)
           ===================================================================== */}
        <section className="space-y-3 pt-6 border-t border-[var(--border-hairline)]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold kafal-text-primary">
                Recommended Artists (Similar Style & Region)
              </h3>
              <p className="text-xs kafal-text-secondary">
                Suggested based on {selectedArtist.name}'s musicology, era, and regional style ({selectedArtist.region})
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {artists
              .filter((a) => a.id !== selectedArtist.id)
              .map((a) => {
                let score = 0;
                if (a.region === selectedArtist.region) score += 3;
                for (const kw of selectedArtist.searchKeywords) {
                  if (
                    a.searchKeywords.some(
                      (akw) =>
                        akw.toLowerCase().includes(kw.toLowerCase()) ||
                        kw.toLowerCase().includes(akw.toLowerCase())
                    )
                  ) {
                    score += 2;
                  }
                }
                if (
                  a.roleTitle.toLowerCase().includes('folk') &&
                  selectedArtist.roleTitle.toLowerCase().includes('folk')
                ) {
                  score += 1;
                }
                return { artist: a, score };
              })
              .sort((a, b) => b.score - a.score)
              .slice(0, 4)
              .map(({ artist: rec }) => {
                const recTracks = allTracks.filter(
                  (t) =>
                    t.artistId === rec.id ||
                    rec.searchKeywords.some((kw) =>
                      t.artist.toLowerCase().includes(kw.toLowerCase())
                    )
                );

                return (
                  <div
                    key={rec.id}
                    onClick={() => {
                      onSelectArtistId(rec.id);
                      setInArtistQuery('');
                    }}
                    className="kafal-card rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer hover:ring-1 hover:ring-[#FF3B5C]/40 transition-all duration-150 active:scale-95 group"
                  >
                    <CircularArtistAvatar artist={rec} sizeClass="w-12 h-12" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider kafal-accent-text">
                          {rec.region}
                        </span>
                        <span className="text-[10px] kafal-text-muted">
                          · {recTracks.length} Songs
                        </span>
                      </div>
                      <h4 className="font-display text-xs font-bold kafal-text-primary truncate group-hover:kafal-accent-text transition-colors mt-0.5">
                        {rec.name}
                      </h4>
                      <p className="font-devanagari text-[11px] kafal-text-secondary truncate">
                        {rec.devanagariName}
                      </p>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      </div>
    );
  }

  // =====================================================================
  // VIEW B: FULL ARTISTS DIRECTORY SCREEN
  // =====================================================================
  return (
    <div className="space-y-6 pb-4 animate-fade-slide-up">
      {renderArtistShareModal()}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest kafal-accent-text">
            Directory
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight kafal-text-primary mt-0.5">
            Artists
          </h1>
          <p className="text-xs kafal-text-muted mt-0.5">
            Explore profiles, discographies, and top tracks
          </p>
        </div>

        {/* Directory Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 kafal-text-muted absolute left-3.5 top-3 pointer-events-none" />
          <input
            type="text"
            value={directoryQuery}
            onChange={(e) => setDirectoryQuery(e.target.value)}
            placeholder="Filter artists or region..."
            className="w-full pl-9 pr-8 py-2.5 rounded-full kafal-elevated border border-[var(--border-hairline)] text-xs kafal-text-primary placeholder:kafal-text-muted focus:outline-none focus:ring-2 focus:ring-[#FF3B5C]/50"
          />
          {directoryQuery && (
            <button
              type="button"
              onClick={() => setDirectoryQuery('')}
              className="absolute right-2.5 top-2.5 p-0.5 rounded-full kafal-text-muted hover:kafal-text-primary cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Frosted Glass Artist Portrait Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {filteredArtists.map((artist, idx) => {
          const artistTracks = getArtistTracks(artist);

          return (
            <div
              key={artist.id}
              onClick={() => onSelectArtistId(artist.id)}
              style={{ animationDelay: `${Math.min(idx, 12) * 28}ms` }}
              className="group relative flex flex-col items-center text-center p-4 rounded-[26px] kafal-glass-artist cursor-pointer active:scale-[0.97] animate-fade-in-up"
            >
              <div className="relative">
                <div className="p-[3px] rounded-full ring-1 ring-white/70 dark:ring-white/22 group-hover:ring-2 group-hover:ring-[#FF3B5C] transition-all duration-200 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.28)]">
                  <CircularArtistAvatar
                    artist={artist}
                    sizeClass="w-24 h-24 sm:w-28 sm:h-28"
                  />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShareStudioArtist(artist);
                  }}
                  aria-label={`Share ${artist.name}`}
                  title={`Share ${artist.name}`}
                  className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-white/68 dark:bg-[#14141C]/62 backdrop-blur-xl border border-white/75 dark:border-white/20 flex items-center justify-center kafal-text-primary hover:text-[#FF3B5C] shadow-md cursor-pointer opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                >
                  <Share2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <h3 className="font-display text-sm font-bold kafal-text-primary truncate w-full mt-3 group-hover:text-[#FF3B5C] transition-colors">
                {artist.name}
              </h3>
              <p className="text-[11px] kafal-text-muted truncate w-full mt-0.5">
                {artist.region} · {artistTracks.length} tracks
              </p>
            </div>
          );
        })}
      </div>

      {/* Live Songs Search Results directly inside the Artists Directory Tab */}
      {directoryQuery.trim().length >= 2 && (
        <div className="kafal-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold kafal-accent-text flex items-center gap-1.5">
              {loadingDirectorySongs ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              All Fetched Songs Matching "{directoryQuery.trim()}" ({directoryLiveSongs.length + directoryOpenSongs.length})
            </span>
            <span className="text-[11px] kafal-text-muted">
              Stream directly with full audio &amp; video
            </span>
          </div>

          {directoryLiveSongs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
              {directoryLiveSongs.map((vid) => (
                <div
                  key={vid.videoId}
                  onClick={() => onPlayLiveMatch(vid)}
                  className="flex items-center gap-3 p-2.5 rounded-xl kafal-elevated hover:ring-1 hover:ring-[#FF3B5C]/45 transition-all duration-150 active:scale-95 cursor-pointer"
                >
                  <TrackArtwork
                    videoId={vid.videoId}
                    thumbnailUrl={vid.thumbnail}
                    alt={vid.title}
                    className="w-12 h-12 rounded-lg shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold kafal-text-primary truncate">
                      {vid.title}
                    </p>
                    <p className="text-[11px] kafal-text-secondary truncate">
                      {vid.channel} · {vid.durationText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayLiveMatch(vid);
                    }}
                    className="px-2.5 py-1.5 rounded-lg kafal-accent-bg text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs kafal-text-secondary">
              {loadingDirectorySongs
                ? `Searching all songs matching "${directoryQuery.trim()}"...`
                : 'No YouTube songs matched that search.'}
            </p>
          )}

          {directoryOpenSongs.length > 0 && onPlayGlobalFreeMatch && (
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
              <span className="text-[11px] font-bold text-emerald-500 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Open-License Global Matches ({directoryOpenSongs.length})
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {directoryOpenSongs.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2.5 p-2 rounded-xl kafal-elevated"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/15 flex items-center justify-center shrink-0">
                      <Music className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold kafal-text-primary truncate">
                        {item.title}
                      </p>
                      <p className="text-[10px] kafal-text-secondary truncate">
                        {item.artist} · {item.sourceName} · {item.license}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlayGlobalFreeMatch(item)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Play
                    </button>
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
