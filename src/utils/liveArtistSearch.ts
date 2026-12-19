import { ArtistProfile } from '../data/tracks';
import {
  CustomLanguageEntry,
  LanguageId,
  getArtistLanguageLabel,
  getLanguageEntry,
} from '../data/multiLanguageCatalog';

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

const liveArtistCache = new Map<string, ArtistProfile[]>();

export function normalizeArtistSearchText(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.'’`´"(),&+/\\|_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactArtistSearchText(value: string): string {
  return normalizeArtistSearchText(value).replace(/\s+/g, '');
}

export function buildArtistAcronym(value: string): string {
  const parts = normalizeArtistSearchText(value).split(' ').filter(Boolean);
  if (parts.length < 2) return '';
  return parts.map((p) => p[0]).join('');
}

export function slugifyLiveArtistId(name: string): string {
  const base = normalizeArtistSearchText(name)
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48);
  if (base) return `custom-artist-${base}`;
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return `custom-artist-${hash.toString(36)}`;
}

export function buildArtistMonogram(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'KF';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[words.length - 1][0] || ''}`.toUpperCase();
}

export function upgradeItunesArtworkUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  return url.replace(/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, '600x600bb.$1');
}

export function inferArtistLanguageFromGenre(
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

export function splitLiveArtistCredits(raw: string): string[] {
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

export function scoreArtistQueryMatch(
  artist: ArtistProfile,
  rawQuery: string
): number {
  const qNorm = normalizeArtistSearchText(rawQuery);
  const qCompact = qNorm.replace(/\s+/g, '');
  const qLower = rawQuery.trim().toLowerCase();
  if (!qNorm && !qLower) return 1;

  const qTokens = qNorm.split(' ').filter(Boolean);
  const nameNorm = normalizeArtistSearchText(artist.name);
  const nameCompact = nameNorm.replace(/\s+/g, '');
  const nameLower = artist.name.trim().toLowerCase();
  const acronym = buildArtistAcronym(artist.name);

  if (
    nameLower === qLower ||
    (qNorm && nameNorm === qNorm) ||
    (qCompact && nameCompact === qCompact)
  ) {
    return 100;
  }
  if (
    nameLower.startsWith(qLower) ||
    (qNorm && nameNorm.startsWith(qNorm)) ||
    (qCompact && nameCompact.startsWith(qCompact))
  ) {
    return 85;
  }
  if (acronym && qCompact && acronym === qCompact) return 80;
  if (qNorm && nameNorm.includes(qNorm)) return 70;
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
  const combinedNorm = normalizeArtistSearchText(fieldsRaw.join(' '));
  const combinedCompact = combinedNorm.replace(/\s+/g, '');

  if (qLower && combinedRaw.includes(qLower)) return 55;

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

  if (acronym && qCompact.length >= 2 && acronym.startsWith(qCompact)) {
    return 50;
  }

  return 0;
}

export function buildCustomArtistProfile(params: {
  name: string;
  genre?: string;
  photoUrl?: string;
  fallbackLang?: LanguageId;
  selectedLanguages?: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
}): ArtistProfile {
  const cleanName = params.name.trim();
  const fallbackLang: LanguageId = params.fallbackLang || 'hindi';
  const inferredLang = inferArtistLanguageFromGenre(
    params.genre,
    fallbackLang,
    params.selectedLanguages || []
  );
  const langEntry = getLanguageEntry(
    inferredLang,
    params.customLanguages || []
  );
  const langLabel = langEntry?.name || inferredLang;
  const slugId = slugifyLiveArtistId(cleanName);
  return {
    id: slugId,
    name: cleanName,
    devanagariName: '',
    region: inferredLang,
    languageId: inferredLang,
    languageLabel: langLabel,
    roleTitle: params.genre ? `${params.genre} Artist` : 'Music Artist',
    bio: `Artist profile on Kafal FM (${langLabel}).`,
    photoVideoId: '',
    photoUrl: params.photoUrl || undefined,
    monogram: buildArtistMonogram(cleanName),
    searchKeywords: Array.from(
      new Set(
        [cleanName, normalizeArtistSearchText(cleanName), langLabel].filter(
          Boolean
        )
      )
    ),
  };
}

export async function searchLiveArtists(params: {
  query: string;
  existingArtists: ArtistProfile[];
  fallbackLang?: LanguageId;
  selectedLanguages?: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  limit?: number;
  signal?: AbortSignal;
}): Promise<ArtistProfile[]> {
  const trimmed = (params.query || '').trim();
  if (trimmed.length < 2) return [];

  const limit = params.limit ?? 12;
  const cacheKey = `${trimmed.toLowerCase()}::${params.fallbackLang || 'any'}`;
  const cached = liveArtistCache.get(cacheKey);
  if (cached) {
    const existingCompact = new Set(
      params.existingArtists.map((a) => compactArtistSearchText(a.name))
    );
    const existingIds = new Set(params.existingArtists.map((a) => a.id));
    return cached
      .filter(
        (a) =>
          !existingIds.has(a.id) &&
          !existingCompact.has(compactArtistSearchText(a.name))
      )
      .slice(0, limit);
  }

  const enc = encodeURIComponent(trimmed);
  const [artistRes, songRes] = await Promise.allSettled([
    fetch(`/api/itunes-songs?entity=musicArtist&limit=15&term=${enc}`, {
      signal: params.signal,
    }).then((r) => (r.ok ? r.json() : { results: [] })),
    fetch(`/api/itunes-songs?entity=song&limit=25&term=${enc}`, {
      signal: params.signal,
    }).then((r) => (r.ok ? r.json() : { results: [] })),
  ]);

  if (params.signal?.aborted) return [];

  const artistRows: ItunesArtistResult[] =
    artistRes.status === 'fulfilled' && Array.isArray(artistRes.value?.results)
      ? artistRes.value.results
      : [];
  const songRows: ItunesSongResult[] =
    songRes.status === 'fulfilled' && Array.isArray(songRes.value?.results)
      ? songRes.value.results
      : [];

  const artworkByArtistId = new Map<number, string>();
  const artworkByName = new Map<string, string>();
  const genreByName = new Map<string, string>();

  for (const song of songRows) {
    const art = upgradeItunesArtworkUrl(song.artworkUrl100);
    if (song.artistId && art && !artworkByArtistId.has(song.artistId)) {
      artworkByArtistId.set(song.artistId, art);
    }
    const credits = [
      ...(song.collectionArtistName
        ? splitLiveArtistCredits(song.collectionArtistName)
        : []),
      ...splitLiveArtistCredits(song.artistName || ''),
    ];
    for (const credit of credits) {
      const key = compactArtistSearchText(credit);
      if (!key) continue;
      if (art && !artworkByName.has(key)) artworkByName.set(key, art);
      if (song.primaryGenreName && !genreByName.has(key)) {
        genreByName.set(key, song.primaryGenreName);
      }
    }
  }

  const catalogCompactNames = new Set(
    params.existingArtists.map((a) => compactArtistSearchText(a.name))
  );
  const catalogIds = new Set(params.existingArtists.map((a) => a.id));

  const candidateMap = new Map<
    string,
    {
      name: string;
      genre?: string;
      photoUrl?: string;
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
    if (clean.includes(',') || clean.includes(' & ')) {
      splitLiveArtistCredits(clean).forEach((part) => addCandidate(part, genre));
      return;
    }

    const compact = compactArtistSearchText(clean);
    if (!compact) return;
    const slugId = slugifyLiveArtistId(clean);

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
    const score = scoreArtistQueryMatch(tempProfile, trimmed);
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

  const allBuilt = Array.from(candidateMap.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(limit, 16))
    .map((c) =>
      buildCustomArtistProfile({
        name: c.name,
        genre: c.genre,
        photoUrl: c.photoUrl,
        fallbackLang: params.fallbackLang,
        selectedLanguages: params.selectedLanguages,
        customLanguages: params.customLanguages,
      })
    );

  liveArtistCache.set(cacheKey, allBuilt);
  if (liveArtistCache.size > 60) {
    const oldest = liveArtistCache.keys().next().value;
    if (oldest) liveArtistCache.delete(oldest);
  }

  return allBuilt
    .filter(
      (a) =>
        !catalogIds.has(a.id) &&
        !catalogCompactNames.has(compactArtistSearchText(a.name))
    )
    .slice(0, limit);
}
