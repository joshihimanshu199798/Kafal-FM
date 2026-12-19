import { ArtistProfile, RegionType, Track, TrackRegion } from '../data/tracks';
import {
  getArtistLanguage,
  getArtistLanguageGroup,
  getArtistLanguageLabel,
} from '../data/multiLanguageCatalog';
import { fetchAllSongsByArtist } from '../utils/smartSearch';
import { isCompilationOrMashupTitle } from '../utils/queueUtils';
import { isCompilationOrBannerRelease } from '../utils/squareArtworkResolver';

export interface ArtistSyncProgress {
  percent: number;
  stage: string;
  foundCount: number;
}

export interface ArtistDiscographyResult {
  artistId: string;
  artistName: string;
  songs: Track[];
  fetchedAt: number;
  fromCache: boolean;
}

interface StoredArtistSongsCache {
  fetchedAt: number;
  artistId: string;
  artistName: string;
  songs: Track[];
  version?: number;
}

interface ItunesResultItem {
  wrapperType?: string;
  kind?: string;
  artistId?: number;
  artistType?: string;
  trackId?: number;
  artistName?: string;
  collectionName?: string;
  trackName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
  trackViewUrl?: string;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const CACHE_PREFIX = 'kafal_artist_songs_';
const CACHE_SCHEMA_VERSION = 7;

export function getArtistSlug(artist: ArtistProfile): string {
  const base = (artist.id || artist.name || 'artist')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'artist';
}

export function getArtistSongsCacheKey(artist: ArtistProfile): string {
  return `${CACHE_PREFIX}${getArtistSlug(artist)}`;
}

/**
 * Normalizes a song title for deduplication across singles, albums, and catalog entries.
 */
export function normalizeSongTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/-\s*(single|ep|version|remastered|live|audio|video).*$/i, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function upgradeArtworkTo600(url?: string): string | undefined {
  if (!url || typeof url !== 'string') return undefined;
  return url.replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, '/600x600bb.jpg');
}

function cleanHonorifics(name: string): string {
  return name
    .replace(/^(late|sw\.?|padma\s*shri|shri|smt\.?)\s+/i, '')
    .trim();
}

const KNOWN_ARTIST_ALT_SPELLING: Record<string, string[]> = {
  'hira-singh-rana': ['Hira Singh Rana', 'Heera Singh Rana'],
  'pappu-karki': ['Pappu Karki'],
  'narendra-singh-negi': ['Narendra Singh Negi'],
  'priyanka-meher': ['Priyanka Meher'],
  'inder-arya': ['Inder Arya'],
  'pandavaas': ['Pandavaas', 'Pandavaas Creations'],
  'pritam-bhartwan': ['Pritam Bhartwan'],
  'meena-rana': ['Meena Rana'],
  'amit-saagar': ['Amit Saagar', 'Amit Sagar'],
  'mohan-upreti-kalpana': ['Mohan Upreti', 'Kalpana Chauhan'],
  'chander-singh-rahi': ['Chander Singh Rahi'],
  'basanti-bisht': ['Basanti Bisht'],
  'girish-sundriyal': ['Girish Sundriyal'],
  'anisha-ranghar': ['Anisha Ranghar'],
  'new-wave-2026': [
    'Mukesh Rawat',
    'Meghna Chandra',
    'Anurag Kant',
    'Pammy Nawal',
    'Suri Sajwan',
    'Maya Bits',
    'Yogesh Gusain',
    'Himanshu Arya',
    'Bhawana Kandpal',
  ],
};

/**
 * Builds STRICT aliases representing ONLY this artist's own name (never external co-singers).
 */
export function buildOwnArtistAliases(artist: ArtistProfile): string[] {
  const aliases = new Set<string>();
  const addAlias = (raw?: string) => {
    if (!raw) return;
    const cleaned = cleanHonorifics(raw);
    if (cleaned.length >= 3) aliases.add(cleaned.toLowerCase());
  };

  const mapped = KNOWN_ARTIST_ALT_SPELLING[artist.id];
  if (mapped && mapped.length > 0) {
    mapped.forEach((m) => addAlias(m));
  } else if (!/collective/i.test(artist.name)) {
    artist.name.split(/\s*[&,]\s*/).forEach((part) => addAlias(part));
  } else {
    artist.searchKeywords
      .filter((k) => !/mashakbeen|rongpaz|uk rapi/i.test(k))
      .forEach((k) => addAlias(k));
  }

  addAlias(artist.devanagariName);
  return Array.from(aliases);
}

/**
 * Splits a multi-artist credit string (e.g., "Narendra Singh Negi & Meena Rana")
 * into individual performer names and checks for an exact artist segment match.
 */
export function matchesOwnArtistName(
  candidateArtistName: string,
  ownAliases: string[]
): boolean {
  if (!candidateArtistName) return false;
  const trimmed = cleanHonorifics(candidateArtistName).toLowerCase();
  if (!trimmed || /^various artists?$/i.test(trimmed)) return false;
  if (/karaoke|tribute|cover band|in the style of/i.test(trimmed)) return false;

  const segments = trimmed
    .replace(/\b(feat\.?|ft\.?|featuring|with)\b/gi, ',')
    .split(/\s*[,&/+]\s*/)
    .map((seg) => cleanHonorifics(seg).toLowerCase())
    .filter(Boolean);

  for (const alias of ownAliases) {
    const normAlias = alias.toLowerCase().trim();
    if (!normAlias) continue;

    for (const seg of segments) {
      if (seg === normAlias) return true;
      // Handle minor spelling/spacing variations like "Narendra Singh Negi (Garhwali)"
      const segNoParen = seg.replace(/\([^)]*\)/g, '').trim();
      if (segNoParen === normAlias) return true;
    }
  }

  return false;
}

function getItunesArtistSearchTerms(artist: ArtistProfile): string[] {
  const mapped = KNOWN_ARTIST_ALT_SPELLING[artist.id];
  if (mapped && mapped.length > 0) {
    return mapped.slice(0, 6);
  }
  if (/collective/i.test(artist.name)) {
    return artist.searchKeywords
      .filter((k) => k.trim().length >= 3 && !/mashakbeen/i.test(k))
      .slice(0, 5);
  }
  if (artist.name.includes('&')) {
    return artist.name
      .split('&')
      .map((p) => cleanHonorifics(p))
      .filter((p) => p.length >= 3);
  }
  return [cleanHonorifics(artist.name)];
}

async function fetchJsonWithFallback(
  directUrl: string,
  proxyUrl: string
): Promise<{ results?: ItunesResultItem[] }> {
  const get = async (url: string, ms: number) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      window.clearTimeout(timer);
    }
  };

  try {
    return await get(directUrl, 6500);
  } catch {
    try {
      return await get(proxyUrl, 6500);
    } catch {
      return { results: [] };
    }
  }
}

async function lookupItunesArtistSongsById(
  artistId: number
): Promise<ItunesResultItem[]> {
  const direct = `https://itunes.apple.com/lookup?id=${artistId}&entity=song&country=IN&limit=200`;
  const proxy = `/api/itunes-lookup?id=${artistId}&limit=200`;
  const data = await fetchJsonWithFallback(direct, proxy);
  return Array.isArray(data?.results) ? data.results : [];
}

async function searchItunesArtists(term: string): Promise<ItunesResultItem[]> {
  const enc = encodeURIComponent(term);
  const direct = `https://itunes.apple.com/search?entity=musicArtist&country=IN&limit=10&term=${enc}`;
  const proxy = `/api/itunes-songs?entity=musicArtist&limit=10&term=${enc}`;
  const data = await fetchJsonWithFallback(direct, proxy);
  return Array.isArray(data?.results) ? data.results : [];
}

async function searchItunesSongsByArtistAttribute(
  term: string
): Promise<ItunesResultItem[]> {
  const enc = encodeURIComponent(term);
  const direct = `https://itunes.apple.com/search?entity=song&attribute=artistTerm&country=IN&limit=200&term=${enc}`;
  const proxy = `/api/itunes-songs?entity=song&attribute=artistTerm&limit=200&term=${enc}`;
  const data = await fetchJsonWithFallback(direct, proxy);
  return Array.isArray(data?.results) ? data.results : [];
}

function isAuthenticMusicTrack(item: ItunesResultItem): boolean {
  if (
    (item.wrapperType && item.wrapperType !== 'track') ||
    (item.kind && item.kind !== 'song')
  ) {
    return false;
  }
  if (!item.trackName || !item.artistName) return false;
  if (item.trackTimeMillis && (item.trackTimeMillis < 45000 || item.trackTimeMillis > 720000)) {
    return false;
  }

  const combined = `${item.trackName} ${item.collectionName || ''} ${item.artistName}`;
  if (
    isCompilationOrMashupTitle(item.trackName) ||
    /\b(karaoke|instrumental|ringtone|in the style of|tribute to|type beat|8d audio|slowed \+ reverb|mashup|jukebox|non[\s-]?stop|mega\s*mix)\b/i.test(
      combined
    )
  ) {
    return false;
  }
  return true;
}

function scoreItunesCandidate(item: ItunesResultItem): number {
  let score = 0;
  const title = (item.trackName || '').toLowerCase();
  const album = (item.collectionName || '').toLowerCase();
  const genre = (item.primaryGenreName || '').toLowerCase();

  if (item.previewUrl) score += 25;
  if (item.artworkUrl100) score += 10;
  if (item.trackTimeMillis && item.trackTimeMillis > 90000) score += 15;
  if (/regional indian|indian|folk|world|devotional|bollywood/.test(genre)) {
    score += 20;
  }
  if (!/remix|lofi|dj mix|unplugged/i.test(title)) score += 15;
  if (!/karaoke|instrumental|compilation/i.test(album)) score += 10;
  if (isCompilationOrBannerRelease(item.collectionName, item.artistName, item.trackName)) {
    score -= 65;
  } else if (/\s-\s*(single|ep)$/i.test(album)) {
    score += 18;
  }
  return score;
}

function detectTrackRegion(
  title: string,
  album: string,
  defaultRegion: TrackRegion
): TrackRegion {
  if (
    defaultRegion !== 'Garhwali' &&
    defaultRegion !== 'Kumaoni' &&
    defaultRegion !== 'Jaunsari'
  ) {
    return defaultRegion;
  }
  const combined = `${title} ${album}`.toLowerCase();
  if (/kumaoni|kumaon|nyoli|chanchari|jhora|chholiya/.test(combined)) {
    return 'Kumaoni';
  }
  if (/jaunsar|jaunsari|harul|taandi|mahasu/.test(combined)) {
    return 'Jaunsari';
  }
  if (/garhwali|garhwal|jagar|thadya|mangal/.test(combined)) {
    return 'Garhwali';
  }
  return defaultRegion;
}

function convertItunesItemToTrack(
  item: ItunesResultItem,
  artist: ArtistProfile
): Track {
  const artistGroup = getArtistLanguageGroup(artist);
  const isUttarakhandi = artistGroup === 'pahadi';
  const artistLanguage = getArtistLanguage(artist);
  const trackName = (
    item.trackName || (isUttarakhandi ? 'Untitled Pahadi Song' : 'Untitled Track')
  ).trim();
  const albumName = (item.collectionName || 'Single').trim();
  const releaseYear = item.releaseDate ? item.releaseDate.slice(0, 4) : '2024';
  const durationSeconds = item.trackTimeMillis
    ? Math.max(45, Math.round(item.trackTimeMillis / 1000))
    : 240;
  const highResCover = upgradeArtworkTo600(
    item.artworkUrl100 || item.artworkUrl60
  );
  const resolvedArtistName = (item.artistName || artist.name).trim();
  const region: TrackRegion = isUttarakhandi
    ? detectTrackRegion(trackName, albumName, artist.region)
    : (getArtistLanguageLabel(artist) as TrackRegion);
  const languageLabel = isUttarakhandi
    ? (region as RegionType)
    : getArtistLanguageLabel(artist);
  const trackId = item.trackId
    ? `itunes-${artist.id}-${item.trackId}`
    : `itunes-${artist.id}-${normalizeSongTitleKey(trackName).replace(/\s+/g, '-')}`;

  return {
    id: trackId,
    itunesTrackId: item.trackId,
    title: trackName,
    devanagariTitle: trackName,
    artist: resolvedArtistName,
    artistId: artist.id,
    albumId: `itunes-album-${artist.id}`,
    albumTitle: albumName,
    releaseYear,
    isLatestRelease: Number(releaseYear) >= 2024,
    valley: isUttarakhandi
      ? `${region}, Devbhoomi Uttarakhand`
      : `${languageLabel} Music`,
    era: Number(releaseYear) <= 2005 ? 'Golden Classics' : 'Modern Indie',
    region,
    language: artistLanguage,
    languageGroup: artistGroup,
    languageLabel,
    folkForm: isUttarakhandi
      ? `${region} Folk / Vocal`
      : item.primaryGenreName || `${languageLabel} Contemporary`,
    instruments: isUttarakhandi
      ? ['Bansuri', 'Dhol-Damau', 'Hurka']
      : ['Vocals', 'Acoustic Guitar', 'Keys'],
    youtubeId: '',
    youtubeSearchQuery: isUttarakhandi
      ? `${resolvedArtistName} ${trackName} ${region} official song`
      : `${resolvedArtistName} ${trackName} official audio`,
    previewUrl: item.previewUrl,
    sourceName: 'Apple Music / iTunes India',
    sourceUrl: item.trackViewUrl,
    thumbnailUrl: highResCover,
    durationSeconds,
    moods: ['roadtrip'],
    culturalNote: `Verified discography track "${trackName}" from ${albumName} (${releaseYear}) by ${resolvedArtistName}.`,
    lyrics: isUttarakhandi
      ? {
          devanagari: [
            trackName,
            'डांडी-काँठ्यूं की छैल, उत्तराखंड की ठंडी बयार',
            'ढोल-दमाऊं और बांसुरी की मीठी तान',
            'अपणी माटी, अपणी बोली, अपणो संस्कृति को मान',
          ],
          romanized: [
            trackName,
            'Dandi-kanthyun ki chhail, Uttarakhand ki thandi bayar',
            'Dhol-damau aur bansuri ki meethi taan',
            'Apni maati, apni boli, apno sanskriti ko maan',
          ],
          meaning: [
            `${trackName} — ${resolvedArtistName} (${albumName})`,
            'Across the misty mountain ridges blows the cool Uttarakhand breeze.',
            'Carried on the sweet melody of the Dhol-Damau and bamboo flute,',
            'Tap "AI Enrich" to fetch full synchronized lyrics and glossary.',
          ],
        }
      : {
          devanagari: [trackName, `${resolvedArtistName} — ${albumName}`],
          romanized: [
            trackName,
            `${resolvedArtistName} · ${artistLanguage} Release (${releaseYear})`,
          ],
          meaning: [
            `${trackName} — ${resolvedArtistName} (${albumName})`,
            'Verified track from full artist discography.',
          ],
        },
    credits: {
      leadSingers: resolvedArtistName,
      coSingers: '',
      lyricist: resolvedArtistName,
      composer: resolvedArtistName,
      arranger: isUttarakhandi
        ? 'Uttarakhand Music Production'
        : 'Studio Production',
      studio: isUttarakhandi ? 'Uttarakhand' : artistLanguage,
      label: albumName,
      director: 'Official Release',
      cast: resolvedArtistName,
    },
    behindTheScenes: {
      originAndInspiration: `Discovered dynamically from ${resolvedArtistName}'s discography (${albumName}, ${releaseYear}).`,
      makingAndAnecdotes: 'Open the Artist tab inside Now Playing for song and artist details.',
    },
    glossary: [],
    musicology: {
      folkFormDescription: `${region} vocal composition from "${albumName}".`,
      bpm: 108,
      taal: 'Pahadi Dadra (6/8)',
      raagInfluence: 'Raag Pahadi',
      instrumentRoles: [],
    },
    mediaAppearances: [],
    isInternetDiscovered: true,
  };
}

/**
 * Synchronously reads cached artist discography from localStorage if within 24h TTL and schema matches.
 */
export function getCachedArtistDiscography(
  artist: ArtistProfile
): ArtistDiscographyResult | null {
  try {
    const raw = localStorage.getItem(getArtistSongsCacheKey(artist));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredArtistSongsCache;
    if (
      !parsed ||
      parsed.version !== CACHE_SCHEMA_VERSION ||
      !Array.isArray(parsed.songs) ||
      typeof parsed.fetchedAt !== 'number'
    ) {
      return null;
    }
    const age = Date.now() - parsed.fetchedAt;
    if (age > CACHE_TTL_MS) return null;
    if (parsed.songs.length === 0 && age > 10 * 60 * 1000) return null;

    return {
      artistId: parsed.artistId || artist.id,
      artistName: parsed.artistName || artist.name,
      songs: parsed.songs,
      fetchedAt: parsed.fetchedAt,
      fromCache: true,
    };
  } catch {
    return null;
  }
}

/**
 * Returns the cached song count for an artist card badge, or null if not cached yet.
 */
export function getCachedArtistSongCount(artist: ArtistProfile): number | null {
  const cached = getCachedArtistDiscography(artist);
  return cached ? cached.songs.length : null;
}

/**
 * Merges curated local catalog songs belonging to this artist with fetched discography songs without duplicates.
 */
function mergeAndDeduplicateDiscography(
  artist: ArtistProfile,
  curatedTracks: Track[],
  fetchedTracks: Track[]
): Track[] {
  const byNormTitle = new Map<string, Track>();

  for (const ct of curatedTracks) {
    const key = normalizeSongTitleKey(ct.title) || ct.id;
    if (!byNormTitle.has(key)) {
      byNormTitle.set(key, ct);
    }
  }

  for (const ft of fetchedTracks) {
    const key = normalizeSongTitleKey(ft.title);
    if (!key) continue;

    const existing = byNormTitle.get(key);
    if (existing) {
      byNormTitle.set(key, {
        ...existing,
        previewUrl: existing.previewUrl || ft.previewUrl,
        thumbnailUrl: existing.thumbnailUrl || ft.thumbnailUrl,
        itunesTrackId: existing.itunesTrackId || ft.itunesTrackId,
        youtubeSearchQuery:
          existing.youtubeSearchQuery ||
          ft.youtubeSearchQuery ||
          (getArtistLanguageGroup(artist) === 'other'
            ? `${existing.artist} ${existing.title} official audio`
            : `${existing.artist} ${existing.title} ${existing.region} Garhwali Kumaoni song`),
      });
    } else {
      byNormTitle.set(key, {
        ...ft,
        artistId: artist.id,
      });
    }
  }

  return Array.from(byNormTitle.values());
}

/**
 * Dynamically fetches ALL authentic songs by an artist via iTunes Artist ID lookup + strict artistTerm search,
 * reports smooth progress to the UI, caches in localStorage (`kafal_artist_songs_<slug>`) for 24h,
 * and falls back strictly to verified YouTube tracks only if iTunes has < 3 results.
 */
export async function fetchArtistFullDiscography(
  artist: ArtistProfile,
  curatedCatalogTracks: Track[],
  options?: {
    forceRefresh?: boolean;
    onProgress?: (progress: ArtistSyncProgress) => void;
  }
): Promise<ArtistDiscographyResult> {
  const report = (percent: number, stage: string, foundCount = 0) => {
    options?.onProgress?.({ percent, stage, foundCount });
  };

  const ownAliases = buildOwnArtistAliases(artist);

  // Filter curated tracks strictly for THIS artist (never match co-singer collaborator keywords)
  const artistCuratedTracks = curatedCatalogTracks.filter(
    (t) =>
      t.artistId === artist.id || matchesOwnArtistName(t.artist, ownAliases)
  );

  if (!options?.forceRefresh) {
    const cached = getCachedArtistDiscography(artist);
    if (cached && cached.songs.length > 0) {
      const merged = mergeAndDeduplicateDiscography(
        artist,
        artistCuratedTracks,
        cached.songs
      );
      report(100, `Loaded ${merged.length} songs from cache`, merged.length);
      return {
        ...cached,
        songs: merged,
      };
    }
  }

  const searchTerms = getItunesArtistSearchTerms(artist);
  report(12, `Connecting to iTunes India for ${artist.name}...`, 0);

  // Step 1: Resolve verified iTunes Artist IDs so we fetch the EXACT artist's full catalog
  const artistSearchResults = await Promise.allSettled(
    searchTerms.map((term) => searchItunesArtists(term))
  );

  const matchedArtistIds = new Set<number>();
  for (const res of artistSearchResults) {
    if (res.status !== 'fulfilled') continue;
    const candidates = res.value.filter(
      (a) =>
        a.artistId &&
        a.artistName &&
        matchesOwnArtistName(a.artistName, ownAliases)
    );
    // Prefer Indian / Regional / Folk genre artist records when multiple namesakes exist
    const regionalMatches = candidates.filter((a) =>
      /regional|indian|folk|world|devotional|bollywood|pop/i.test(
        a.primaryGenreName || ''
      )
    );
    const chosen = regionalMatches.length > 0 ? regionalMatches : candidates;
    chosen.slice(0, 2).forEach((c) => {
      if (c.artistId) matchedArtistIds.add(c.artistId);
    });
  }

  report(
    36,
    matchedArtistIds.size > 0
      ? `Verified artist profile found — fetching full discography...`
      : `Searching iTunes India artist catalog...`,
    0
  );

  // Step 2: Fetch up to 200 songs per verified Artist ID + attribute=artistTerm search for collaborations
  const [lookupBatches, attrSearchBatches] = await Promise.all([
    Promise.allSettled(
      Array.from(matchedArtistIds).map((id) => lookupItunesArtistSongsById(id))
    ),
    Promise.allSettled(
      searchTerms.map((term) => searchItunesSongsByArtistAttribute(term))
    ),
  ]);

  const rawItems: ItunesResultItem[] = [];
  for (const b of lookupBatches) {
    if (b.status === 'fulfilled') rawItems.push(...b.value);
  }
  for (const b of attrSearchBatches) {
    if (b.status === 'fulfilled') rawItems.push(...b.value);
  }

  report(
    68,
    `Filtering authentic ${artist.name} recordings...`,
    rawItems.length
  );

  const bestByNormalizedTitle = new Map<
    string,
    { item: ItunesResultItem; score: number }
  >();

  for (const item of rawItems) {
    if (!isAuthenticMusicTrack(item)) continue;
    if (!item.artistName || !matchesOwnArtistName(item.artistName, ownAliases)) {
      continue;
    }

    const normKey = normalizeSongTitleKey(item.trackName || '');
    if (!normKey) continue;

    const score = scoreItunesCandidate(item);
    const prev = bestByNormalizedTitle.get(normKey);
    if (!prev || score > prev.score) {
      bestByNormalizedTitle.set(normKey, { item, score });
    }
  }

  const itunesTracks: Track[] = Array.from(bestByNormalizedTitle.values()).map(
    ({ item }) => convertItunesItemToTrack(item, artist)
  );

  report(
    84,
    `Deduplicating & upgrading cover art (${itunesTracks.length} found)...`,
    itunesTracks.length
  );

  // Step 3: Strict YouTube fallback ONLY if iTunes returned fewer than 3 tracks (e.g. archival legends)
  const supplementedTracks: Track[] = [];
  if (itunesTracks.length < 3) {
    try {
      const ytRes = await fetchAllSongsByArtist({
        artistName: cleanHonorifics(artist.name),
        region: artist.region,
        keywords: [],
        deep: true,
      });

      const seenYtTitles = new Set(
        itunesTracks.map((t) => normalizeSongTitleKey(t.title))
      );

      for (const yt of ytRes.youtubeResults) {
        if (yt.durationSeconds < 90 || yt.durationSeconds > 720) continue;
        if (
          /jukebox|nonstop|non-stop|mashup|status|shorts|tribute|reaction|interview|news|karaoke|instrumental|cover by/i.test(
            yt.title
          )
        ) {
          continue;
        }

        const titleLower = yt.title.toLowerCase();
        const channelLower = yt.channel.toLowerCase();
        const matchesStrictYt = ownAliases.some(
          (al) => channelLower.includes(al) || titleLower.includes(al)
        );
        if (!matchesStrictYt) continue;
        if (isCompilationOrMashupTitle(yt.title)) continue;
        if (yt.durationSeconds && yt.durationSeconds > 720) continue;

        const cleanTitle = yt.title
          .replace(/\|.*$/, '')
          .replace(/\((?:Official|Full|Audio|Video|HD|4K)[^)]*\)/gi, '')
          .trim();
        if (isCompilationOrMashupTitle(cleanTitle)) continue;
        const normKey = normalizeSongTitleKey(cleanTitle);
        if (!normKey || seenYtTitles.has(normKey)) continue;

        seenYtTitles.add(normKey);
        const artistGroup = getArtistLanguageGroup(artist);
        const isPahadi = artistGroup === 'pahadi';
        const artistLabel = getArtistLanguageLabel(artist);
        const artistLang = getArtistLanguage(artist);
        supplementedTracks.push({
          id: `yt-disc-${artist.id}-${yt.videoId}`,
          title: cleanTitle || yt.title,
          devanagariTitle: cleanTitle || yt.title,
          artist: cleanHonorifics(artist.name),
          artistId: artist.id,
          albumId: `yt-album-${artist.id}`,
          albumTitle: yt.channel || 'Official Release',
          releaseYear: '2024',
          valley: isPahadi
            ? `${artistLabel}, Uttarakhand`
            : `${artistLabel} Music`,
          era: 'Modern Indie',
          region: isPahadi ? artist.region : (artistLabel as TrackRegion),
          language: artistLang,
          languageGroup: artistGroup,
          languageLabel: artistLabel,
          folkForm: isPahadi ? `${artistLabel} Folk` : `${artistLabel} Contemporary`,
          instruments: isPahadi
            ? ['Bansuri', 'Dhol-Damau']
            : ['Vocals', 'Acoustic Guitar', 'Keys'],
          youtubeId: yt.videoId,
          youtubeSearchQuery: isPahadi
            ? `${cleanHonorifics(artist.name)} ${cleanTitle} ${artistLabel} Garhwali Kumaoni song`
            : `${cleanHonorifics(artist.name)} ${cleanTitle} official audio`,
          thumbnailUrl: yt.thumbnail,
          durationSeconds: yt.durationSeconds || 240,
          moods: ['roadtrip'],
          culturalNote: `Live discography track by ${cleanHonorifics(artist.name)} (${yt.channel}).`,
          lyrics: {
            devanagari: [cleanTitle || yt.title],
            romanized: [cleanTitle || yt.title],
            meaning: [`${cleanTitle || yt.title} — ${artist.name}`],
          },
          credits: {
            leadSingers: artist.name,
            coSingers: '',
            lyricist: artist.name,
            composer: artist.name,
            arranger: isPahadi ? 'Uttarakhand Studio' : 'Studio Production',
            studio: isPahadi ? 'Uttarakhand' : artistLabel,
            label: yt.channel,
            director: 'Official',
            cast: artist.name,
          },
          behindTheScenes: {
            originAndInspiration: `Discovered via Kafal FM Artist Discography Sync.`,
            makingAndAnecdotes: 'Synced via Kafal FM Artist Discography.',
          },
          glossary: [],
          musicology: {
            folkFormDescription: isPahadi
              ? `${artistLabel} folk recording.`
              : `${artistLabel} contemporary recording.`,
            bpm: 108,
            taal: isPahadi ? 'Pahadi Dadra (6/8)' : '4/4 Contemporary Groove',
            raagInfluence: isPahadi ? 'Raag Pahadi' : 'Contemporary',
            instrumentRoles: [],
          },
          mediaAppearances: [],
          isInternetDiscovered: true,
        });
      }
    } catch {
      // Ignore fallback fetch errors
    }
  }

  const allSongs = mergeAndDeduplicateDiscography(artist, artistCuratedTracks, [
    ...itunesTracks,
    ...supplementedTracks,
  ]);

  const fetchedAt = Date.now();
  try {
    const payload: StoredArtistSongsCache = {
      fetchedAt,
      artistId: artist.id,
      artistName: artist.name,
      songs: allSongs,
      version: CACHE_SCHEMA_VERSION,
    };
    localStorage.setItem(
      getArtistSongsCacheKey(artist),
      JSON.stringify(payload)
    );
  } catch {
    // Ignore localStorage quota overflow
  }

  report(100, `Synced ${allSongs.length} verified songs`, allSongs.length);

  return {
    artistId: artist.id,
    artistName: artist.name,
    songs: allSongs,
    fetchedAt,
    fromCache: false,
  };
}
