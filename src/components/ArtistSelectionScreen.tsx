import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Music2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { ArtistProfile } from '../data/tracks';
import { ARTIST_EXTENDED_META } from '../data/cultureAndMediaData';
import {
  ARTIST_PICKER_GROUPS,
  CustomLanguageEntry,
  LanguageId,
  MULTI_LANGUAGE_ARTIST_META,
  artistMatchesLanguageId,
  artistMatchesSelectedLanguages,
  getArtistLanguageId,
  getArtistLanguageLabel,
  getLanguageEntry,
  normalizeLanguageId,
} from '../data/multiLanguageCatalog';
import { extractCleanYouTubeId } from '../utils/artworkFallback';
import { ArtistPortraitAvatar } from './ArtistPortraitAvatar';

interface ArtistSelectionScreenProps {
  variant?: 'onboarding' | 'modal';
  selectedLanguages: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  allArtists: ArtistProfile[];
  initialSelectedArtists?: string[];
  onConfirm: (
    selectedArtistIds: string[],
    addedCustomArtists?: ArtistProfile[]
  ) => void;
  onBack?: () => void;
  onClose?: () => void;
}

const EXCLUDED_SYNTHETIC_ARTIST_RE =
  /^(?:new-wave-2026|regional-collective-)/i;

const EXCLUDED_LIVE_ARTIST_RE =
  /^(?:various artists|unknown artist|soundtrack|original motion picture|ost|karaoke|instrumental|tribute|dj mix|nonstop|lo-fi|lofi)$/i;

interface ItunesArtistResult {
  wrapperType?: string;
  artistId?: number;
  artistName?: string;
  primaryGenreName?: string;
}

interface ItunesSongResult {
  wrapperType?: string;
  artistId?: number;
  artistName?: string;
  collectionArtistName?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
}

function normalizeSearchText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.'’`´"(),&+/\\|_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactSearchText(value: string): string {
  return normalizeSearchText(value).replace(/\s+/g, '');
}

function buildAcronym(value: string): string {
  const parts = normalizeSearchText(value).split(' ').filter(Boolean);
  if (parts.length < 2) return '';
  return parts.map((p) => p[0]).join('');
}

function slugifyArtistId(name: string): string {
  const norm = normalizeSearchText(name);
  const fullAscii = norm
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .replace(/\s+/g, '-');
  const base = fullAscii.slice(0, 48);
  const hasNonAscii = /[^\x00-\x7f]/.test(norm);
  const wasTruncated = fullAscii.length > 48;
  if (base && !hasNonAscii && !wasTruncated) {
    return `custom-artist-${base}`;
  }
  // Unicode-safe hash suffix prevents collisions between e.g. "Tal" and "Tal ताल" or long names
  let hash = 0;
  for (let i = 0; i < norm.length; i += 1) {
    hash = (hash * 31 + norm.charCodeAt(i)) >>> 0;
  }
  if (base) return `custom-artist-${base}-${hash.toString(36)}`;
  return `custom-artist-${hash.toString(36)}`;
}

function buildMonogram(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'KF';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

function upgradeItunesArtwork(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url.replace(/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, '600x600bb.$1');
}

function inferLanguageIdFromGenre(
  genre: string | undefined,
  fallbackLang: LanguageId,
  selectedLangs: LanguageId[]
): LanguageId {
  const g = (genre || '').toLowerCase();
  const candidates: LanguageId[] = [];
  if (/punjabi/.test(g)) candidates.push('punjabi');
  else if (/haryanvi/.test(g)) candidates.push('haryanvi');
  else if (/garhwali|kumaoni|uttarakhand|pahadi|pahari/.test(g))
    candidates.push('pahadi', 'garhwali', 'kumaoni');
  else if (/tamil/.test(g)) candidates.push('tamil');
  else if (/telugu/.test(g)) candidates.push('telugu');
  else if (/malayalam/.test(g)) candidates.push('malayalam');
  else if (/kannada/.test(g)) candidates.push('kannada');
  else if (/bengali|bangla/.test(g)) candidates.push('bengali');
  else if (/marathi/.test(g)) candidates.push('marathi');
  else if (/gujarati/.test(g)) candidates.push('gujarati');
  else if (/bhojpuri/.test(g)) candidates.push('bhojpuri');
  else if (/rajasthani/.test(g)) candidates.push('rajasthani');
  else if (/urdu|ghazal|qawwali/.test(g)) candidates.push('urdu');
  else if (/k-pop|korean/.test(g)) candidates.push('korean');
  else if (/j-pop|japanese|anime/.test(g)) candidates.push('japanese');
  else if (/latin|spanish/.test(g)) candidates.push('spanish');
  else if (/arabic/.test(g)) candidates.push('arabic');
  else if (/french/.test(g)) candidates.push('french');
  else if (/bollywood|hindi|indian pop|desi|sufi|filmi/.test(g))
    candidates.push('hindi');
  else if (/pop|hip-hop|rap|rock|r&b|electronic|indie|country|jazz/.test(g))
    candidates.push('english');

  const matchingSelected = candidates.find((c) => selectedLangs.includes(c));
  if (matchingSelected) return matchingSelected;
  if (candidates.length > 0) return candidates[0];
  return fallbackLang;
}

function splitArtistCredits(raw: string): string[] {
  return (raw || '')
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\bx\b|\band\b)\s*/i)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length >= 2 &&
        part.length <= 60 &&
        !EXCLUDED_LIVE_ARTIST_RE.test(part)
    );
}

/**
 * Computes a relevance score for matching an artist against a search query.
 * Returns 0 if there is no match, higher score = stronger match.
 */
function scoreArtistSearchMatch(artist: ArtistProfile, rawQuery: string): number {
  const qNorm = normalizeSearchText(rawQuery);
  const qCompact = qNorm.replace(/\s+/g, '');
  const qLower = rawQuery.trim().toLowerCase();
  if (!qNorm && !qLower) return 1;

  const qTokens = qNorm.split(' ').filter(Boolean);

  const nameNorm = normalizeSearchText(artist.name);
  const nameCompact = nameNorm.replace(/\s+/g, '');
  const nameLower = artist.name.trim().toLowerCase();
  const acronym = buildAcronym(artist.name);

  if (nameLower === qLower || (qNorm && nameNorm === qNorm) || (qCompact && nameCompact === qCompact)) {
    return 100;
  }
  if (nameLower.startsWith(qLower) || (qNorm && nameNorm.startsWith(qNorm)) || (qCompact && nameCompact.startsWith(qCompact))) {
    return 85;
  }
  if (acronym && qCompact && acronym === qCompact) {
    return 80;
  }
  if (qNorm && nameNorm.includes(qNorm)) {
    return 70;
  }
  if (qCompact && qCompact.length >= 2 && nameCompact.includes(qCompact)) {
    return 65;
  }

  const fieldsRaw = [
    artist.name,
    artist.devanagariName || '',
    getArtistLanguageLabel(artist),
    artist.region || '',
    artist.dialect || '',
    ...(artist.searchKeywords || []),
  ];
  const combinedRaw = fieldsRaw.join(' ').toLowerCase();
  const combinedNorm = normalizeSearchText(fieldsRaw.join(' '));
  const combinedCompact = combinedNorm.replace(/\s+/g, '');

  // Raw Unicode substring check (essential for Devanagari / Hindi script queries)
  if (qLower && combinedRaw.includes(qLower)) {
    return 55;
  }

  // Order-independent multi-token check
  if (
    qTokens.length > 0 &&
    qTokens.every(
      (token) =>
        combinedNorm.includes(token) ||
        combinedCompact.includes(token) ||
        combinedRaw.includes(token)
    )
  ) {
    const allInName = qTokens.every(
      (token) => nameNorm.includes(token) || nameCompact.includes(token)
    );
    return allInName ? 60 : 40;
  }

  // Short-prefix initials check (e.g., "ns" for Narendra Singh Negi)
  if (acronym && qCompact.length >= 2 && acronym.startsWith(qCompact)) {
    return 50;
  }

  return 0;
}

export const ArtistSelectionScreen: React.FC<ArtistSelectionScreenProps> = ({
  variant = 'onboarding',
  selectedLanguages,
  customLanguages = [],
  allArtists,
  initialSelectedArtists = [],
  onConfirm,
  onBack,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLangFilter, setActiveLangFilter] = useState<'all' | LanguageId>(
    'all'
  );
  const [liveResults, setLiveResults] = useState<ArtistProfile[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [liveSearchCompletedFor, setLiveSearchCompletedFor] = useState('');

  // Stores custom / live-searched artists the user has tapped so they remain visible & are persisted on confirm
  const [customArtistMap, setCustomArtistMap] = useState<
    Record<string, ArtistProfile>
  >({});

  const liveCacheRef = useRef<Map<string, ArtistProfile[]>>(new Map());
  const abortControllerRef = useRef<AbortController | null>(null);

  // Normalized active language IDs
  const normalizedLanguages = useMemo(
    () =>
      Array.from(
        new Set(
          (selectedLanguages || [])
            .map((id) => normalizeLanguageId(id))
            .filter(Boolean)
        )
      ),
    [selectedLanguages]
  );

  // Build language filter pills strictly from selectedLanguages
  const languageFilterPills = useMemo(() => {
    return normalizedLanguages.map((langId) => {
      const entry = getLanguageEntry(langId, customLanguages);
      return {
        id: langId,
        label: entry?.shortLabel || entry?.name || langId,
      };
    });
  }, [normalizedLanguages, customLanguages]);

  // Unified map of every known artist (catalog + live-added custom artists)
  const validCatalogArtists = useMemo(() => {
    const ordered: ArtistProfile[] = [];
    const seen = new Set<string>();
    for (const artist of allArtists) {
      if (!artist?.id || EXCLUDED_SYNTHETIC_ARTIST_RE.test(artist.id)) continue;
      if (seen.has(artist.id)) continue;
      seen.add(artist.id);
      ordered.push(artist);
    }
    return ordered;
  }, [allArtists]);

  const allKnownArtistById = useMemo(() => {
    const map = new Map<string, ArtistProfile>();
    for (const a of validCatalogArtists) map.set(a.id, a);
    for (const a of liveResults) {
      if (!map.has(a.id)) map.set(a.id, a);
    }
    for (const a of Object.values(customArtistMap)) {
      map.set(a.id, a);
    }
    return map;
  }, [validCatalogArtists, liveResults, customArtistMap]);

  // Build ordered verified artist pool strictly scoped to selectedLanguages
  const scopedArtists = useMemo(() => {
    const artistById = new Map<string, ArtistProfile>();
    for (const artist of validCatalogArtists) {
      artistById.set(artist.id, artist);
    }

    const ordered: ArtistProfile[] = [];
    const seen = new Set<string>();

    const pushIfValid = (artist?: ArtistProfile | null) => {
      if (!artist || !artist.id || seen.has(artist.id)) return;
      if (EXCLUDED_SYNTHETIC_ARTIST_RE.test(artist.id)) return;
      seen.add(artist.id);
      ordered.push(artist);
    };

    // 1. Prioritized chart grid order from ARTIST_PICKER_GROUPS for every selected language
    for (const langId of normalizedLanguages) {
      const groupIds = ARTIST_PICKER_GROUPS[langId] || [];
      for (const id of groupIds) {
        pushIfValid(artistById.get(id));
      }
    }

    // 2. Append any remaining catalog artists matching selectedLanguages
    for (const artist of validCatalogArtists) {
      if (
        artistMatchesSelectedLanguages(artist, normalizedLanguages) &&
        !seen.has(artist.id)
      ) {
        pushIfValid(artist);
      }
    }

    return ordered;
  }, [validCatalogArtists, normalizedLanguages]);

  const scopedIdSet = useMemo(
    () => new Set(scopedArtists.map((a) => a.id)),
    [scopedArtists]
  );

  // Selected IDs initialized from all known catalog artists (do NOT silently drop cross-language or custom picks!)
  const [draftSelectedIds, setDraftSelectedIds] = useState<string[]>(() => {
    const catalogIds = new Set(validCatalogArtists.map((a) => a.id));
    return Array.from(
      new Set((initialSelectedArtists || []).filter((id) => catalogIds.has(id)))
    );
  });

  const [lastTappedArtistId, setLastTappedArtistId] = useState<string | null>(
    () => {
      const catalogIds = new Set(validCatalogArtists.map((a) => a.id));
      const validInitial = (initialSelectedArtists || []).filter((id) =>
        catalogIds.has(id)
      );
      return validInitial[validInitial.length - 1] || null;
    }
  );

  const initialKey = useMemo(
    () => (initialSelectedArtists || []).join('|'),
    [initialSelectedArtists]
  );
  const prevInitialKeyRef = useRef<string>(initialKey);

  // Only re-seed from prop if initialSelectedArtists itself changed
  useEffect(() => {
    const initialChanged = prevInitialKeyRef.current !== initialKey;
    prevInitialKeyRef.current = initialKey;
    if (!initialChanged) return;
    setDraftSelectedIds(
      Array.from(
        new Set(
          (initialSelectedArtists || []).filter((id) =>
            allKnownArtistById.has(id)
          )
        )
      )
    );
  }, [initialKey, initialSelectedArtists, allKnownArtistById]);

  // Helper to construct a clean ArtistProfile for live-searched / custom artists
  const buildCustomArtistProfile = useCallback(
    (params: {
      name: string;
      genre?: string;
      photoUrl?: string;
      itunesArtistId?: number;
    }): ArtistProfile => {
      const cleanName = params.name.trim();
      const fallbackLang: LanguageId =
        activeLangFilter !== 'all'
          ? activeLangFilter
          : normalizedLanguages[0] || 'hindi';
      const inferredLang = inferLanguageIdFromGenre(
        params.genre,
        fallbackLang,
        normalizedLanguages
      );
      const langEntry = getLanguageEntry(inferredLang, customLanguages);
      const langLabel = langEntry?.name || inferredLang;
      const slugId = slugifyArtistId(cleanName);
      return {
        id: slugId,
        name: cleanName,
        devanagariName: '',
        region: inferredLang,
        languageId: inferredLang,
        languageLabel: langLabel,
        roleTitle: params.genre ? `${params.genre} Artist` : 'Music Artist',
        bio: `Selected artist on Kafal FM (${langLabel}).`,
        photoVideoId: '',
        photoUrl: params.photoUrl || undefined,
        monogram: buildMonogram(cleanName),
        searchKeywords: Array.from(
          new Set(
            [cleanName, normalizeSearchText(cleanName), langLabel].filter(
              Boolean
            )
          )
        ),
      };
    },
    [activeLangFilter, normalizedLanguages, customLanguages]
  );

  // Debounced live artist search via existing /api/itunes-songs proxy (returns real artists + artwork)
  const trimmedQuery = searchQuery.trim();
  useEffect(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    if (trimmedQuery.length < 2) {
      setLiveResults([]);
      setIsSearchingLive(false);
      setLiveSearchCompletedFor('');
      return;
    }

    const cacheKey = `${trimmedQuery.toLowerCase()}::${activeLangFilter}`;
    const cached = liveCacheRef.current.get(cacheKey);
    if (cached) {
      setLiveResults(cached);
      setIsSearchingLive(false);
      setLiveSearchCompletedFor(trimmedQuery);
      return;
    }

    setIsSearchingLive(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timer = window.setTimeout(async () => {
      try {
        const enc = encodeURIComponent(trimmedQuery);
        const [artistRes, songRes] = await Promise.allSettled([
          fetch(
            `/api/itunes-songs?entity=musicArtist&limit=15&term=${enc}`,
            { signal: controller.signal }
          ).then((r) => (r.ok ? r.json() : { results: [] })),
          fetch(
            `/api/itunes-songs?entity=song&limit=25&term=${enc}`,
            { signal: controller.signal }
          ).then((r) => (r.ok ? r.json() : { results: [] })),
        ]);

        if (controller.signal.aborted) return;

        const artistRows: ItunesArtistResult[] =
          artistRes.status === 'fulfilled' && Array.isArray(artistRes.value?.results)
            ? artistRes.value.results
            : [];
        const songRows: ItunesSongResult[] =
          songRes.status === 'fulfilled' && Array.isArray(songRes.value?.results)
            ? songRes.value.results
            : [];

        // Build lookup of best artwork & genre by artistId and normalized artist name
        const artworkByArtistId = new Map<number, string>();
        const artworkByName = new Map<string, string>();
        const genreByName = new Map<string, string>();

        for (const song of songRows) {
          const art = upgradeItunesArtwork(song.artworkUrl100);
          if (song.artistId && art && !artworkByArtistId.has(song.artistId)) {
            artworkByArtistId.set(song.artistId, art);
          }
          const rawArtists = [
            ...(song.collectionArtistName
              ? splitArtistCredits(song.collectionArtistName)
              : []),
            ...splitArtistCredits(song.artistName || ''),
          ];
          for (const credit of rawArtists) {
            const key = compactSearchText(credit);
            if (!key) continue;
            if (art && !artworkByName.has(key)) artworkByName.set(key, art);
            if (song.primaryGenreName && !genreByName.has(key)) {
              genreByName.set(key, song.primaryGenreName);
            }
          }
        }

        // Known catalog names & IDs to avoid duplicates
        const catalogCompactNames = new Set(
          validCatalogArtists.map((a) => compactSearchText(a.name))
        );
        const catalogIds = new Set(validCatalogArtists.map((a) => a.id));

        const candidateMap = new Map<
          string,
          {
            name: string;
            genre?: string;
            photoUrl?: string;
            itunesArtistId?: number;
            score: number;
          }
        >();

        const addCandidate = (
          rawName: string | undefined,
          genre?: string,
          artistId?: number
        ) => {
          if (!rawName) return;
          const clean = rawName.trim();
          if (clean.length < 2 || clean.length > 60) return;
          if (EXCLUDED_LIVE_ARTIST_RE.test(clean)) return;
          // Skip comma-joined mashup strings returned by iTunes (e.g. "Sonu Nigam,Kaviraj")
          if (clean.includes(',') || clean.includes(' & ')) {
            splitArtistCredits(clean).forEach((part) =>
              addCandidate(part, genre)
            );
            return;
          }

          const compact = compactSearchText(clean);
          if (!compact || catalogCompactNames.has(compact)) return;
          const slugId = slugifyArtistId(clean);
          if (catalogIds.has(slugId)) return;

          const tempProfile: ArtistProfile = {
            id: slugId,
            name: clean,
            devanagariName: '',
            region: 'hindi',
            roleTitle: '',
            bio: '',
            photoVideoId: '',
            monogram: '',
            searchKeywords: [],
          };
          const score = scoreArtistSearchMatch(tempProfile, trimmedQuery);
          if (score <= 0) return;

          const photoUrl =
            (artistId ? artworkByArtistId.get(artistId) : '') ||
            artworkByName.get(compact) ||
            '';
          const resolvedGenre = genre || genreByName.get(compact) || undefined;

          const existing = candidateMap.get(compact);
          if (!existing) {
            candidateMap.set(compact, {
              name: clean,
              genre: resolvedGenre,
              photoUrl,
              itunesArtistId: artistId,
              score: score + (photoUrl ? 6 : 0),
            });
          } else {
            if (!existing.photoUrl && photoUrl) {
              existing.photoUrl = photoUrl;
              existing.score += 6;
            }
            if (!existing.genre && resolvedGenre) existing.genre = resolvedGenre;
            if (score > existing.score) existing.score = score;
          }
        };

        for (const a of artistRows) {
          addCandidate(a.artistName, a.primaryGenreName, a.artistId);
        }
        for (const s of songRows) {
          if (s.collectionArtistName) {
            addCandidate(s.collectionArtistName, s.primaryGenreName);
          }
          addCandidate(s.artistName, s.primaryGenreName, s.artistId);
        }

        const seenBuiltIds = new Set<string>();
        const built: ArtistProfile[] = [];
        for (const c of Array.from(candidateMap.values()).sort(
          (a, b) => b.score - a.score
        )) {
          const profile = buildCustomArtistProfile({
            name: c.name,
            genre: c.genre,
            photoUrl: c.photoUrl,
            itunesArtistId: c.itunesArtistId,
          });
          if (seenBuiltIds.has(profile.id)) continue;
          seenBuiltIds.add(profile.id);
          built.push(profile);
          if (built.length >= 12) break;
        }

        liveCacheRef.current.set(cacheKey, built);
        if (liveCacheRef.current.size > 60) {
          const oldest = liveCacheRef.current.keys().next().value;
          if (oldest) liveCacheRef.current.delete(oldest);
        }

        setLiveResults(built);
        setLiveSearchCompletedFor(trimmedQuery);
      } catch {
        if (!controller.signal.aborted) {
          setLiveResults([]);
          setLiveSearchCompletedFor(trimmedQuery);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingLive(false);
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, activeLangFilter, validCatalogArtists, buildCustomArtistProfile]);

  // Guarantee unique non-duplicated cover/videoId per artist tile
  const uniqueAvatarByArtistId = useMemo(() => {
    const usedVideoIds = new Set<string>();
    const usedCoverUrls = new Set<string>();
    const map = new Map<
      string,
      { photoVideoId?: string; coverImageUrl?: string; blockCollision: boolean }
    >();

    const allForAvatars = [
      ...scopedArtists,
      ...validCatalogArtists.filter((a) => !scopedIdSet.has(a.id)),
      ...Object.values(customArtistMap),
      ...liveResults,
    ];

    const seenIds = new Set<string>();
    for (const artist of allForAvatars) {
      if (!artist?.id || seenIds.has(artist.id)) continue;
      seenIds.add(artist.id);

      const ext =
        ARTIST_EXTENDED_META[artist.id] || MULTI_LANGUAGE_ARTIST_META[artist.id];
      const rawCover = (ext?.coverImageUrl || artist.photoUrl || '').trim();
      const rawVid =
        extractCleanYouTubeId(artist.photoVideoId) ||
        extractCleanYouTubeId(rawCover) ||
        '';

      // Always keep explicit external photoUrl for live-searched / custom artists
      if (artist.photoUrl && !rawVid) {
        map.set(artist.id, {
          photoVideoId: undefined,
          coverImageUrl: artist.photoUrl,
          blockCollision: false,
        });
        continue;
      }

      const vidCollision = rawVid ? usedVideoIds.has(rawVid) : false;
      const coverCollision = rawCover ? usedCoverUrls.has(rawCover) : false;

      if (vidCollision || coverCollision) {
        map.set(artist.id, {
          photoVideoId: '',
          coverImageUrl: '',
          blockCollision: true,
        });
      } else {
        if (rawVid) usedVideoIds.add(rawVid);
        if (rawCover) usedCoverUrls.add(rawCover);
        map.set(artist.id, {
          photoVideoId: rawVid || undefined,
          coverImageUrl: rawCover || undefined,
          blockCollision: false,
        });
      }
    }
    return map;
  }, [scopedArtists, validCatalogArtists, scopedIdSet, customArtistMap, liveResults]);

  useEffect(() => {
    if (
      activeLangFilter !== 'all' &&
      !normalizedLanguages.includes(normalizeLanguageId(activeLangFilter))
    ) {
      setActiveLangFilter('all');
    }
  }, [activeLangFilter, normalizedLanguages]);

  const selectedSet = useMemo(
    () => new Set(draftSelectedIds),
    [draftSelectedIds]
  );

  const handleToggleArtist = useCallback(
    (artist: ArtistProfile) => {
      const artistId = artist.id;
      const isCatalogArtist = validCatalogArtists.some((a) => a.id === artistId);

      // Remember any non-catalog (live-searched or custom) artist so it persists cleanly
      if (!isCatalogArtist) {
        setCustomArtistMap((prev) => ({
          ...prev,
          [artistId]: artist,
        }));
      }

      setDraftSelectedIds((prev) => {
        if (prev.includes(artistId)) {
          return prev.filter((id) => id !== artistId);
        }
        setLastTappedArtistId(artistId);
        return [...prev, artistId];
      });
    },
    [validCatalogArtists]
  );

  const handleAddCustomTypedArtist = useCallback(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;
    const customArtist = buildCustomArtistProfile({ name: clean });
    setCustomArtistMap((prev) => ({
      ...prev,
      [customArtist.id]: customArtist,
    }));
    setDraftSelectedIds((prev) =>
      prev.includes(customArtist.id) ? prev : [...prev, customArtist.id]
    );
    setLastTappedArtistId(customArtist.id);
    setSearchQuery('');
  }, [searchQuery, buildCustomArtistProfile]);

  // Primary grid artists: selected artists (including cross-language & custom picks) + scoped artists filtered by pill & query
  const { primaryArtists, otherCatalogMatches, filteredLiveResults } =
    useMemo(() => {
      const q = trimmedQuery;
      const hasQuery = q.length > 0;

      // Extra selected artists that live outside scopedArtists (e.g., cross-language catalog picks or live-searched picks)
      const extraSelected: ArtistProfile[] = [];
      for (const selId of draftSelectedIds) {
        if (scopedIdSet.has(selId)) continue;
        const found = allKnownArtistById.get(selId);
        if (found) extraSelected.push(found);
      }

      // 1. Scoped primary artists (respecting language filter pill)
      const scopedFiltered = scopedArtists
        .filter((artist) => {
          if (
            activeLangFilter !== 'all' &&
            !hasQuery &&
            !artistMatchesLanguageId(artist, activeLangFilter)
          ) {
            return false;
          }
          if (
            activeLangFilter !== 'all' &&
            hasQuery &&
            !artistMatchesLanguageId(artist, activeLangFilter)
          ) {
            return false;
          }
          return true;
        })
        .map((artist) => ({
          artist,
          score: hasQuery ? scoreArtistSearchMatch(artist, q) : 1,
        }))
        .filter((entry) => entry.score > 0);

      // Include selected custom/cross-language artists in primary view when not filtered out by search
      for (const artist of extraSelected) {
        const matchScore = hasQuery ? scoreArtistSearchMatch(artist, q) : 1;
        if (matchScore > 0) {
          scopedFiltered.push({ artist, score: matchScore });
        }
      }

      // When searching, rank matches by score; otherwise apply same-language similarity bubbling
      let primary: ArtistProfile[];
      if (hasQuery) {
        primary = scopedFiltered
          .sort((a, b) => {
            const aSel = selectedSet.has(a.artist.id) ? 1 : 0;
            const bSel = selectedSet.has(b.artist.id) ? 1 : 0;
            if (b.score !== a.score) return b.score - a.score;
            return bSel - aSel;
          })
          .map((e) => e.artist);
      } else {
        const baseList = scopedFiltered.map((e) => e.artist);
        if (draftSelectedIds.length === 0) {
          primary = baseList;
        } else {
          const artistById = new Map<string, ArtistProfile>();
          for (const a of baseList) artistById.set(a.id, a);

          const similarityScoreMap = new Map<string, number>();
          const selectedLangSet = new Set<LanguageId>();

          draftSelectedIds.forEach((selId, orderIdx) => {
            const selProfile = artistById.get(selId);
            if (selProfile) {
              selectedLangSet.add(getArtistLanguageId(selProfile));
            }
            const meta =
              MULTI_LANGUAGE_ARTIST_META[selId] || ARTIST_EXTENDED_META[selId];
            const recencyBoost =
              selId === lastTappedArtistId ? 8 : 3 + orderIdx * 0.25;

            for (const relId of meta?.relatedArtistIds || []) {
              const relArtist = artistById.get(relId);
              if (!relArtist || selectedSet.has(relId)) continue;
              const selLang = selProfile ? getArtistLanguageId(selProfile) : null;
              const sameLang =
                selLang &&
                (artistMatchesLanguageId(relArtist, selLang) ||
                  getArtistLanguageId(relArtist) === selLang);
              if (sameLang) {
                similarityScoreMap.set(
                  relId,
                  (similarityScoreMap.get(relId) || 0) + recencyBoost
                );
              }
            }
          });

          const lastTappedProfile = lastTappedArtistId
            ? artistById.get(lastTappedArtistId)
            : null;
          const lastTappedLang = lastTappedProfile
            ? getArtistLanguageId(lastTappedProfile)
            : null;

          const selectedItems: ArtistProfile[] = [];
          const unselectedItems: ArtistProfile[] = [];

          for (const artist of baseList) {
            if (selectedSet.has(artist.id)) selectedItems.push(artist);
            else unselectedItems.push(artist);
          }

          const pickIndex = new Map<string, number>();
          draftSelectedIds.forEach((id, idx) => pickIndex.set(id, idx));
          selectedItems.sort(
            (a, b) => (pickIndex.get(a.id) ?? 0) - (pickIndex.get(b.id) ?? 0)
          );

          const baseIndex = new Map<string, number>();
          baseList.forEach((a, idx) => baseIndex.set(a.id, idx));

          unselectedItems.sort((a, b) => {
            const aSim = similarityScoreMap.get(a.id) || 0;
            const bSim = similarityScoreMap.get(b.id) || 0;
            const aSameLastLang =
              lastTappedLang && artistMatchesLanguageId(a, lastTappedLang)
                ? 1.5
                : 0;
            const bSameLastLang =
              lastTappedLang && artistMatchesLanguageId(b, lastTappedLang)
                ? 1.5
                : 0;
            const aLangMatch = selectedLangSet.has(getArtistLanguageId(a))
              ? 0.5
              : 0;
            const bLangMatch = selectedLangSet.has(getArtistLanguageId(b))
              ? 0.5
              : 0;

            const aTotal = aSim + aSameLastLang + aLangMatch;
            const bTotal = bSim + bSameLastLang + bLangMatch;
            if (Math.abs(bTotal - aTotal) > 0.01) {
              return bTotal - aTotal;
            }
            return (baseIndex.get(a.id) ?? 0) - (baseIndex.get(b.id) ?? 0);
          });

          primary = [...selectedItems, ...unselectedItems];
        }
      }

      const primaryIdSet = new Set(primary.map((a) => a.id));

      // 2. When searching, also surface matching catalog artists from OTHER languages (or excluded by active pill)
      const others = hasQuery
        ? validCatalogArtists
            .filter((artist) => !primaryIdSet.has(artist.id))
            .map((artist) => ({
              artist,
              score: scoreArtistSearchMatch(artist, q),
            }))
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, 18)
            .map((entry) => entry.artist)
        : [];

      const existingCompactNames = new Set([
        ...primary.map((a) => compactSearchText(a.name)),
        ...others.map((a) => compactSearchText(a.name)),
      ]);
      const existingIds = new Set([
        ...primary.map((a) => a.id),
        ...others.map((a) => a.id),
      ]);

      // 3. Deduplicated live search results (strictly unique React keys)
      const dedupeById = (list: ArtistProfile[]) => {
        const seen = new Set<string>();
        const out: ArtistProfile[] = [];
        for (const item of list) {
          if (!item?.id || seen.has(item.id)) continue;
          seen.add(item.id);
          out.push(item);
        }
        return out;
      };

      const uniquePrimary = dedupeById(primary);
      const uniqueOthers = dedupeById(others);
      const live = hasQuery
        ? dedupeById(
            liveResults.filter(
              (a) =>
                !existingIds.has(a.id) &&
                !existingCompactNames.has(compactSearchText(a.name))
            )
          )
        : [];

      return {
        primaryArtists: uniquePrimary,
        otherCatalogMatches: uniqueOthers,
        filteredLiveResults: live,
      };
    }, [
      trimmedQuery,
      scopedArtists,
      scopedIdSet,
      validCatalogArtists,
      activeLangFilter,
      draftSelectedIds,
      allKnownArtistById,
      lastTappedArtistId,
      selectedSet,
      liveResults,
    ]);

  // Show one-tap "Add & select '<query>'" option when no exact match exists yet
  const showAddCustomOption = useMemo(() => {
    if (trimmedQuery.length < 2) return false;
    const qCompact = compactSearchText(trimmedQuery);
    if (!qCompact) return false;
    const allShown = [
      ...primaryArtists,
      ...otherCatalogMatches,
      ...filteredLiveResults,
    ];
    return !allShown.some(
      (a) => compactSearchText(a.name) === qCompact
    );
  }, [trimmedQuery, primaryArtists, otherCatalogMatches, filteredLiveResults]);

  const totalVisibleMatches =
    primaryArtists.length +
    otherCatalogMatches.length +
    filteredLiveResults.length;

  const minRequired = Math.min(3, Math.max(0, scopedArtists.length));
  const selectedCount = draftSelectedIds.length;
  const canConfirm =
    scopedArtists.length === 0 || selectedCount >= minRequired;
  const remainingNeeded = Math.max(0, minRequired - selectedCount);

  const handleConfirmClick = () => {
    const catalogIds = new Set(validCatalogArtists.map((a) => a.id));
    const addedCustomArtists = draftSelectedIds
      .filter((id) => !catalogIds.has(id))
      .map((id) => customArtistMap[id] || allKnownArtistById.get(id))
      .filter((a): a is ArtistProfile => Boolean(a));
    onConfirm(draftSelectedIds, addedCustomArtists);
  };

  const renderArtistTile = (artist: ArtistProfile, showLangBadge: boolean) => {
    const isSelected = selectedSet.has(artist.id);
    const langLabel = getArtistLanguageLabel(artist);
    const avatarInfo = uniqueAvatarByArtistId.get(artist.id);

    return (
      <button
        key={artist.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => handleToggleArtist(artist)}
        className="group flex flex-col items-center text-center gap-2 py-1 px-1 rounded-2xl cursor-pointer kafal-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
      >
        <div className="relative">
          <div
            className={`rounded-full p-[3px] transition-all duration-200 ${
              isSelected
                ? 'ring-[3px] ring-[#FF3B5C] bg-[#FF3B5C]/12 shadow-md'
                : 'ring-1 ring-[var(--border-hairline)] group-hover:ring-[#FF3B5C]/60'
            }`}
          >
            <ArtistPortraitAvatar
              artist={
                avatarInfo?.blockCollision
                  ? { ...artist, photoVideoId: '' }
                  : artist
              }
              name={artist.name}
              photoVideoId={avatarInfo?.photoVideoId}
              coverImageUrl={avatarInfo?.coverImageUrl || artist.photoUrl}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24"
              ringClass="ring-0"
              loading="lazy"
            />
          </div>

          {isSelected && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-[#FF3B5C] text-white border-2 border-[var(--bg-canvas)] flex items-center justify-center shadow-sm"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </span>
          )}
        </div>

        <div className="w-full min-w-0 space-y-0.5">
          <p
            className={`text-xs sm:text-[13px] font-bold leading-snug line-clamp-2 ${
              isSelected
                ? 'text-[#E11D48] dark:text-[#FF3B5C]'
                : 'kafal-text-primary'
            }`}
          >
            {artist.name}
          </p>
          {showLangBadge && langLabel && (
            <p className="text-[10.5px] font-medium kafal-text-muted truncate">
              {langLabel}
            </p>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      data-artist-picker="true"
      className={
        variant === 'modal'
          ? 'fixed inset-0 z-[75] kafal-canvas kafal-text-primary flex flex-col overflow-y-auto'
          : 'min-h-dvh kafal-canvas kafal-text-primary flex flex-col'
      }
      role={variant === 'modal' ? 'dialog' : undefined}
      aria-modal={variant === 'modal' ? 'true' : undefined}
      aria-labelledby="artist-picker-heading"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 kafal-glass border-b kafal-hairline">
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top,0px))] pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            {variant === 'onboarding' && onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to language selection"
                className="min-w-[44px] min-h-[44px] -ml-2 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-bold kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Languages</span>
              </button>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48] dark:text-[#FF3B5C]">
                Preferred Artists
              </span>
            )}

            <span className="text-xs font-bold kafal-text-secondary kafal-tabular">
              {selectedCount} selected
            </span>

            {variant === 'modal' && onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close artist selection"
                className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center kafal-text-secondary hover:kafal-text-primary hover:bg-[var(--bg-elevated)] cursor-pointer kafal-press"
              >
                <X className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-11 shrink-0" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1">
            <h1
              id="artist-picker-heading"
              className="font-display font-extrabold text-2xl sm:text-[28px] tracking-tight kafal-text-primary leading-tight text-balance"
            >
              Choose 3 or more artists you like
            </h1>
            <p className="text-xs sm:text-sm kafal-text-secondary leading-relaxed">
              Search any singer or tap an artist to personalize your feed.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative">
            {isSearchingLive ? (
              <Loader2 className="w-4 h-4 text-[#FF3B5C] animate-spin absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 kafal-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  totalVisibleMatches === 0 &&
                  showAddCustomOption
                ) {
                  e.preventDefault();
                  handleAddCustomTypedArtist();
                }
              }}
              placeholder="Search any artist (e.g. A.R. Rahman, Sonu Nigam)..."
              aria-label="Search artists"
              autoComplete="off"
              className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm kafal-text-primary placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear artist search"
                className="w-8 h-8 rounded-full flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 kafal-text-muted hover:kafal-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Language Filter Pills */}
          {languageFilterPills.length > 0 && (
            <div
              role="tablist"
              aria-label="Filter artists by selected language"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeLangFilter === 'all'}
                onClick={() => setActiveLangFilter('all')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                  activeLangFilter === 'all'
                    ? 'bg-[#FF3B5C] text-white shadow-xs'
                    : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                }`}
              >
                All
              </button>
              {languageFilterPills.map((pill) => {
                const isActive = activeLangFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() =>
                      setActiveLangFilter((prev) =>
                        prev === pill.id ? 'all' : pill.id
                      )
                    }
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors kafal-press ${
                      isActive
                        ? 'bg-[#FF3B5C] text-white shadow-xs'
                        : 'bg-[var(--bg-elevated)] kafal-text-secondary hover:kafal-text-primary border border-[var(--border-hairline)]'
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Main Results Grid */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-36 space-y-7">
        {/* Primary Scoped / Matching Grid */}
        {primaryArtists.length > 0 && (
          <section aria-label="Recommended artists">
            <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-5 sm:gap-y-6">
              {primaryArtists.map((artist) =>
                renderArtistTile(
                  artist,
                  normalizedLanguages.length > 1 ||
                    !scopedIdSet.has(artist.id)
                )
              )}
            </div>
          </section>
        )}

        {/* Cross-Language Catalog Matches (shown when searching) */}
        {otherCatalogMatches.length > 0 && (
          <section aria-label="More catalog artists" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider kafal-text-muted">
                More from catalog
              </h2>
              {activeLangFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveLangFilter('all')}
                  className="text-xs font-bold text-[#E11D48] dark:text-[#FF3B5C] cursor-pointer"
                >
                  Show all languages
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-5 sm:gap-y-6">
              {otherCatalogMatches.map((artist) =>
                renderArtistTile(artist, true)
              )}
            </div>
          </section>
        )}

        {/* Live Search Results */}
        {filteredLiveResults.length > 0 && (
          <section aria-label="Live search artist results" className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider kafal-text-muted">
              More artists matching &ldquo;{trimmedQuery}&rdquo;
            </h2>
            <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:gap-x-5 sm:gap-y-6">
              {filteredLiveResults.map((artist) =>
                renderArtistTile(artist, true)
              )}
            </div>
          </section>
        )}

        {/* Subtle loading indicator while fetching live artists */}
        {isSearchingLive && trimmedQuery.length >= 2 && (
          <div className="flex items-center justify-center gap-2 py-2 text-xs font-medium kafal-text-secondary">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF3B5C]" />
            <span>Searching more artists for &ldquo;{trimmedQuery}&rdquo;...</span>
          </div>
        )}

        {/* One-tap Custom Artist Addition (guarantees any artist can always be selected) */}
        {showAddCustomOption && !isSearchingLive && (
          <button
            type="button"
            onClick={handleAddCustomTypedArtist}
            className="w-full kafal-card rounded-2xl p-4 flex items-center justify-between gap-3 border border-[var(--border-hairline)] hover:border-[#FF3B5C]/60 cursor-pointer kafal-press text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-[#FF3B5C]/12 text-[#E11D48] dark:text-[#FF3B5C] flex items-center justify-center shrink-0">
                <Plus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold kafal-text-primary truncate">
                  Add &ldquo;{trimmedQuery}&rdquo;
                </p>
                <p className="text-xs kafal-text-secondary">
                  Select this artist even if not listed above
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 kafal-text-muted shrink-0" />
          </button>
        )}

        {/* Empty State (only when nothing matches at all and not actively searching) */}
        {totalVisibleMatches === 0 &&
          !isSearchingLive &&
          (!trimmedQuery || liveSearchCompletedFor === trimmedQuery) && (
            <div className="kafal-card rounded-3xl p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl kafal-elevated flex items-center justify-center mx-auto text-[#E11D48] dark:text-[#FF3B5C]">
                <Music2 className="w-6 h-6" />
              </div>
              <p className="font-display font-bold text-base kafal-text-primary">
                {trimmedQuery
                  ? `No exact match for "${trimmedQuery}"`
                  : 'No artists loaded yet'}
              </p>
              <p className="text-xs kafal-text-secondary">
                {trimmedQuery
                  ? 'Tap "Add" above to select this artist, or clear your search.'
                  : 'Continue to Explore to discover official releases in your selected languages.'}
              </p>
              {trimmedQuery && (
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveLangFilter('all');
                    }}
                    className="min-h-[40px] px-4 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-bold kafal-text-primary cursor-pointer kafal-press"
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          )}
      </main>

      {/* Sticky Bottom Primary CTA Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface border-t kafal-hairline">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <p className="text-xs kafal-text-secondary kafal-tabular">
            {scopedArtists.length === 0 && selectedCount === 0
              ? 'Custom language selected — discover official tracks in Explore.'
              : canConfirm
                ? `${selectedCount} ${
                    selectedCount === 1 ? 'artist' : 'artists'
                  } locked for your Explore feed & 2026 drops.`
                : `Pick ${remainingNeeded} more ${
                    remainingNeeded === 1 ? 'artist' : 'artists'
                  } to personalize your mix.`}
          </p>

          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleConfirmClick}
            className="w-full sm:w-auto sm:min-w-[230px] min-h-[48px] px-6 py-3 rounded-2xl bg-[#FF3B5C] hover:bg-[#e11d48] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer kafal-press disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF3B5C] focus-visible:ring-offset-2"
          >
            <span className="kafal-tabular">
              {variant === 'modal'
                ? `Save Artists · ${selectedCount} selected`
                : `Start Listening · ${selectedCount} selected`}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
