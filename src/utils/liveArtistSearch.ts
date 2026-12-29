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
const RECENT_ARTIST_SEARCHES_KEY = 'kafal_recent_artist_searches_v1';
const RECENT_DISCOVERED_ARTISTS_KEY = 'kafal_recent_discovered_artists_v1';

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

/**
 * Bounded Levenshtein edit distance for conservative typo tolerance.
 * Returns maxDist + 1 immediately when distance exceeds maxDist.
 */
export function boundedEditDistance(
  a: string,
  b: string,
  maxDist: number
): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;

  const prev = new Array<number>(lenB + 1);
  const curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) prev[j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const codeA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j += 1) {
      const cost = codeA === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j += 1) prev[j] = curr[j];
  }
  return prev[lenB];
}

function isConservativeFuzzyMatch(queryToken: string, targetToken: string): boolean {
  if (!queryToken || !targetToken) return false;
  if (queryToken.length < 4 || targetToken.length < 4) return false;
  // Require matching first character for 4-char tokens to prevent false positives
  if (queryToken.length <= 4 && queryToken[0] !== targetToken[0]) return false;
  const maxDist = queryToken.length >= 7 ? 2 : 1;
  return boundedEditDistance(queryToken, targetToken, maxDist) <= maxDist;
}

export function readRecentArtistSearches(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_ARTIST_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length >= 2)
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function saveRecentArtistSearch(query: string): string[] {
  const clean = query.trim();
  if (clean.length < 2) return readRecentArtistSearches();
  const next = [
    clean,
    ...readRecentArtistSearches().filter(
      (item) => item.toLowerCase() !== clean.toLowerCase()
    ),
  ].slice(0, 6);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(RECENT_ARTIST_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function clearRecentArtistSearches(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_ARTIST_SEARCHES_KEY);
  } catch {
    // ignore
  }
}

export function readRecentDiscoveredArtists(): ArtistProfile[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_DISCOVERED_ARTISTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seenIds = new Set<string>();
    const unique: ArtistProfile[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') {
        continue;
      }
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      unique.push(item);
      if (unique.length >= 12) break;
    }
    return unique;
  } catch {
    return [];
  }
}

export function saveRecentDiscoveredArtist(artist: ArtistProfile): ArtistProfile[] {
  const existing = readRecentDiscoveredArtists();
  const compact = compactArtistSearchText(artist.name);
  const next = [
    artist,
    ...existing.filter(
      (item) => item.id !== artist.id && compactArtistSearchText(item.name) !== compact
    ),
  ].slice(0, 12);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(RECENT_DISCOVERED_ARTISTS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

export function slugifyLiveArtistId(name: string): string {
  const norm = normalizeArtistSearchText(name);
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
  let hash = 0;
  for (let i = 0; i < norm.length; i += 1) {
    hash = (hash * 31 + norm.charCodeAt(i)) >>> 0;
  }
  if (base) return `custom-artist-${base}-${hash.toString(36)}`;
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

/**
 * Priority-ranked artist search matcher:
 * 100 exact name
 *  95 normalized exact name
 *  85 prefix match
 *  80 acronym match
 *  72 full token match in artist name
 *  62 alias / keyword / Devanagari exact or substring match
 *  55 transliteration / normalized substring across fields
 *  40 conservative fuzzy typo match (no weak unrelated hits)
 */
export function scoreArtistQueryMatch(
  artist: ArtistProfile,
  rawQuery: string
): number {
  const qLower = (rawQuery || '').trim().toLowerCase();
  const qNorm = normalizeArtistSearchText(rawQuery);
  const qCompact = qNorm.replace(/\s+/g, '');
  if (!qLower && !qNorm) return 1;

  const qTokens = qNorm.split(' ').filter(Boolean);
  const nameLower = (artist.name || '').trim().toLowerCase();
  const nameNorm = normalizeArtistSearchText(artist.name);
  const nameCompact = nameNorm.replace(/\s+/g, '');
  const nameTokens = nameNorm.split(' ').filter(Boolean);
  const acronym = buildArtistAcronym(artist.name);

  // 1. Exact name match
  if (nameLower && qLower && nameLower === qLower) return 100;

  // 2. Normalized exact name match (ignores case/accents/punctuation/spacing)
  if (
    (qNorm && nameNorm === qNorm) ||
    (qCompact && nameCompact === qCompact)
  ) {
    return 95;
  }

  // 3. Prefix match on artist name
  if (
    (qLower && nameLower.startsWith(qLower)) ||
    (qNorm && nameNorm.startsWith(qNorm)) ||
    (qCompact && qCompact.length >= 2 && nameCompact.startsWith(qCompact))
  ) {
    return 85;
  }

  // 4. Acronym match
  if (acronym && qCompact && acronym === qCompact) return 80;

  // 5. Full token match inside artist name (handles "Rao Krish" or last-name queries)
  if (
    qTokens.length > 0 &&
    qTokens.every(
      (qt) =>
        nameTokens.some((nt) => nt === qt || nt.startsWith(qt)) ||
        nameNorm.includes(qt)
    )
  ) {
    return 72;
  }

  // 6. Alias, Devanagari, and explicit keyword match
  const aliasAndKeywords = [
    artist.devanagariName || '',
    ...(artist.searchKeywords || []),
  ].filter(Boolean);
  const aliasRaw = aliasAndKeywords.join(' ').toLowerCase();
  const aliasNorm = normalizeArtistSearchText(aliasAndKeywords.join(' '));
  const aliasCompact = aliasNorm.replace(/\s+/g, '');

  if (
    (qLower && aliasRaw.includes(qLower)) ||
    (qNorm && aliasNorm.includes(qNorm)) ||
    (qCompact && qCompact.length >= 3 && aliasCompact.includes(qCompact))
  ) {
    return 62;
  }

  // 7. Normalized substring across all searchable artist metadata
  const allFieldsRaw = [
    artist.name,
    artist.devanagariName || '',
    getArtistLanguageLabel(artist),
    artist.region || '',
    artist.dialect || '',
    ...(artist.searchKeywords || []),
  ].join(' ');
  const combinedRaw = allFieldsRaw.toLowerCase();
  const combinedNorm = normalizeArtistSearchText(allFieldsRaw);
  const combinedCompact = combinedNorm.replace(/\s+/g, '');

  if (
    (qNorm && combinedNorm.includes(qNorm)) ||
    (qLower && combinedRaw.includes(qLower)) ||
    (qCompact && qCompact.length >= 3 && combinedCompact.includes(qCompact))
  ) {
    return 55;
  }

  if (
    qTokens.length > 0 &&
    qTokens.every(
      (token) =>
        combinedNorm.includes(token) ||
        combinedCompact.includes(token) ||
        combinedRaw.includes(token)
    )
  ) {
    return 55;
  }

  if (acronym && qCompact.length >= 2 && acronym.startsWith(qCompact)) {
    return 50;
  }

  // 8. Conservative fuzzy typo tolerance on artist name & keyword tokens
  if (qTokens.length > 0 && qNorm.length >= 4) {
    const candidateTokens = Array.from(
      new Set([
        ...nameTokens,
        ...aliasNorm.split(' ').filter(Boolean),
      ])
    ).filter((t) => t.length >= 4);

    if (candidateTokens.length > 0) {
      const allTokensFuzzyMatched = qTokens.every((qt) => {
        if (qt.length < 4) {
          return candidateTokens.some((ct) => ct.startsWith(qt) || ct === qt);
        }
        return candidateTokens.some(
          (ct) => ct === qt || ct.startsWith(qt) || isConservativeFuzzyMatch(qt, ct)
        );
      });
      if (allTokensFuzzyMatched) return 40;
    }

    // Whole compact name typo match (e.g. "arijitsing" -> "arijitsingh")
    if (
      qCompact.length >= 6 &&
      nameCompact.length >= 6 &&
      isConservativeFuzzyMatch(qCompact, nameCompact)
    ) {
      return 40;
    }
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

export interface LiveArtistSearchOutcome {
  artists: ArtistProfile[];
  error?: string;
}

export async function searchLiveArtistsWithStatus(params: {
  query: string;
  existingArtists: ArtistProfile[];
  fallbackLang?: LanguageId;
  selectedLanguages?: LanguageId[];
  customLanguages?: CustomLanguageEntry[];
  limit?: number;
  signal?: AbortSignal;
}): Promise<LiveArtistSearchOutcome> {
  const trimmed = (params.query || '').trim();
  if (trimmed.length < 2) return { artists: [] };

  const limit = params.limit ?? 12;
  const cacheKey = `${trimmed.toLowerCase()}::${params.fallbackLang || 'any'}`;
  const cached = liveArtistCache.get(cacheKey);
  if (cached) {
    const existingCompact = new Set(
      params.existingArtists.map((a) => compactArtistSearchText(a.name))
    );
    const existingIds = new Set(params.existingArtists.map((a) => a.id));
    return {
      artists: cached
        .filter(
          (a) =>
            !existingIds.has(a.id) &&
            !existingCompact.has(compactArtistSearchText(a.name))
        )
        .slice(0, limit),
    };
  }

  const enc = encodeURIComponent(trimmed);
  const [artistRes, songRes] = await Promise.allSettled([
    fetch(`/api/itunes-songs?entity=musicArtist&limit=15&term=${enc}`, {
      signal: params.signal,
    }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
    fetch(`/api/itunes-songs?entity=song&limit=25&term=${enc}`, {
      signal: params.signal,
    }).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }),
  ]);

  if (params.signal?.aborted) return { artists: [] };

  const bothFailed =
    artistRes.status === 'rejected' && songRes.status === 'rejected';
  if (bothFailed) {
    return {
      artists: [],
      error: 'Unable to reach live artist catalog right now. Showing local results only.',
    };
  }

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

  const seenBuiltIds = new Set<string>();
  const allBuilt: ArtistProfile[] = [];
  for (const c of Array.from(candidateMap.values()).sort(
    (a, b) => b.score - a.score
  )) {
    const profile = buildCustomArtistProfile({
      name: c.name,
      genre: c.genre,
      photoUrl: c.photoUrl,
      fallbackLang: params.fallbackLang,
      selectedLanguages: params.selectedLanguages,
      customLanguages: params.customLanguages,
    });
    if (seenBuiltIds.has(profile.id)) continue;
    seenBuiltIds.add(profile.id);
    allBuilt.push(profile);
    if (allBuilt.length >= Math.max(limit, 16)) break;
  }

  liveArtistCache.set(cacheKey, allBuilt);
  if (liveArtistCache.size > 60) {
    const oldest = liveArtistCache.keys().next().value;
    if (oldest) liveArtistCache.delete(oldest);
  }

  return {
    artists: allBuilt
      .filter(
        (a) =>
          !catalogIds.has(a.id) &&
          !catalogCompactNames.has(compactArtistSearchText(a.name))
      )
      .slice(0, limit),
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
  const res = await searchLiveArtistsWithStatus(params);
  return res.artists;
}

