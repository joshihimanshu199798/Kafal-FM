import { Track } from '../data/tracks';
import { isYouTubeThumbnailUrl, sanitizeImageUrl } from './artworkFallback';
import { canUseSameOriginApi } from './capacitorRuntime';
import {
  logRejectedAlbumCover,
  verifyStrictAlbumCandidate,
} from './albumMatchVerification';
import { cacheThumbnailUrlLocally } from './offlineCache';
import { parseTrackEntities } from './trackMetadataParser';

// Bumped to v6 to enforce strict >=0.8 album+artist matching and clear unverified cached covers
const SQUARE_ARTWORK_CACHE_KEY = 'kafal_square_artwork_cache_v6';
const CACHE_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const MAX_CACHE_ENTRIES = 520;
const REQUEST_TIMEOUT_MS = 4200;
const MAX_CONCURRENT_LOOKUPS = 12;

interface CachedSquareArtworkEntry {
  url: string;
  cachedAt: number;
  signature: string;
}

type SquareArtworkCacheMap = Record<string, CachedSquareArtworkEntry>;

export type SquareArtworkKind = 'track' | 'album' | 'mix' | 'artist';

export interface ArtworkFallbackCandidate {
  title: string;
  artist?: string;
}

export interface CleanSquareCoverQuery {
  id?: string;
  /** Distinct logical card/entity ID (e.g. `track:abc`, `album:making-memories`, `mix:late-night-unwind`) for global uniqueness */
  uniqueOwnerId?: string;
  title?: string;
  artist?: string;
  fallbackQueryTitle?: string;
  fallbackCandidates?: ArtworkFallbackCandidate[];
  kind?: SquareArtworkKind;
  existingSrc?: string | null;
  excludeUrls?: Set<string>;
}

let memoryCache: SquareArtworkCacheMap | null = null;
const inFlightLookups = new Map<string, Promise<string | null>>();
const failedQueryKeys = new Map<string, number>();
const FAILED_RETRY_COOLDOWN_MS = 3 * 60 * 1000;

/**
 * In-memory cover ownership registry scoped by shelf/row group (prefix before `:`)
 * so items inside the same row or grid never duplicate each other's artwork, while
 * legitimate album/single covers remain usable across separate Explore shelves.
 */
const scopedClaimedUrlOwnerMap = new Map<string, Map<string, string>>(); // scopeGroup -> (normalizedUrl -> ownerId)
const ownerClaimedEntryMap = new Map<string, { scopeGroup: string; url: string }>(); // ownerId -> entry

function getOwnerScopeGroup(ownerId?: string): string {
  if (!ownerId) return '';
  const colonIdx = ownerId.indexOf(':');
  return colonIdx > 0 ? ownerId.slice(0, colonIdx) : 'global';
}

function normalizeUrlForClaim(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/\?.*$/, '')
    .replace(/\/\d+x\d+[^/]*\.(jpg|jpeg|png|webp)$/i, '/600x600bb.$1')
    .replace(/\/\d+x\d+-\d+-\d+-\d+-\d+\.(jpg|jpeg|png|webp)$/i, '/1000x1000-000000-80-0-0.jpg')
    .replace(/ab67616d0000(?:4851|1e02)/i, 'ab67616d0000b273')
    .replace(/-(?:50x50|150x150|500x500)\.(jpg|jpeg|png|webp)$/i, '-500x500.$1');
}

export function isUrlClaimedByAnotherOwner(
  url: string,
  ownerId?: string
): boolean {
  if (!ownerId || !url) return false;
  const scopeGroup = getOwnerScopeGroup(ownerId);
  const groupMap = scopedClaimedUrlOwnerMap.get(scopeGroup);
  if (!groupMap) return false;
  const norm = normalizeUrlForClaim(url);
  const existingOwner = groupMap.get(norm);
  return Boolean(existingOwner && existingOwner !== ownerId);
}

export function claimCoverUrlForOwner(url: string, ownerId?: string): void {
  if (!ownerId || !url) return;
  const scopeGroup = getOwnerScopeGroup(ownerId);
  let groupMap = scopedClaimedUrlOwnerMap.get(scopeGroup);
  if (!groupMap) {
    groupMap = new Map<string, string>();
    scopedClaimedUrlOwnerMap.set(scopeGroup, groupMap);
  }
  const norm = normalizeUrlForClaim(url);
  const prev = ownerClaimedEntryMap.get(ownerId);
  if (
    prev &&
    prev.scopeGroup === scopeGroup &&
    prev.url !== norm &&
    groupMap.get(prev.url) === ownerId
  ) {
    groupMap.delete(prev.url);
  }
  const existingOwner = groupMap.get(norm);
  if (!existingOwner || existingOwner === ownerId) {
    groupMap.set(norm, ownerId);
    ownerClaimedEntryMap.set(ownerId, { scopeGroup, url: norm });
  }
}

function buildEffectiveExcludedUrls(
  explicit?: Set<string>,
  ownerId?: string
): Set<string> {
  const excluded = new Set<string>();
  if (explicit) {
    for (const u of explicit) {
      excluded.add(u);
      excluded.add(normalizeUrlForClaim(u));
    }
  }
  if (ownerId) {
    const scopeGroup = getOwnerScopeGroup(ownerId);
    const groupMap = scopedClaimedUrlOwnerMap.get(scopeGroup);
    if (groupMap) {
      for (const [normUrl, claimedOwner] of groupMap.entries()) {
        if (claimedOwner !== ownerId) {
          excluded.add(normUrl);
        }
      }
    }
  }
  return excluded;
}

function isUrlExcluded(url: string, excludedUrls: Set<string>): boolean {
  if (excludedUrls.size === 0) return false;
  return excludedUrls.has(url) || excludedUrls.has(normalizeUrlForClaim(url));
}

// Lightweight concurrency semaphore so initial Explore/All Songs paint never saturates connections
let activeLookups = 0;
const pendingQueue: Array<() => void> = [];

async function runWithConcurrencyLimit<T>(task: () => Promise<T>): Promise<T> {
  if (activeLookups >= MAX_CONCURRENT_LOOKUPS) {
    await new Promise<void>((resolve) => {
      pendingQueue.push(resolve);
    });
  }
  activeLookups += 1;
  try {
    return await task();
  } finally {
    activeLookups -= 1;
    const next = pendingQueue.shift();
    if (next) next();
  }
}

function normalizeForMatch(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(
      /\b(official|video|audio|song|lyric|lyrics|full|hd|4k|mix|radio|vol\.?\s*\d+|deluxe|edition|feat\.?|ft\.?)\b/gi,
      ' '
    )
    .replace(/[^a-z0-9\u0900-\u097f\u0a00-\u0a7f\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isGenericMixLabel(title: string): boolean {
  const lower = title.trim().toLowerCase();
  return (
    !lower ||
    /^(daily mix|late night|midnight|morning energy|afternoon flow|evening drive|modern classics|top tracks|today'?s biggest|bollywood|punjabi|hindi|english|pahadi|garhwali|kumaoni|best of|acoustic|unplugged|chill|trending)\b/.test(
      lower
    ) ||
    /\b(mix|radio|station|essentials|rewind|throwbacks|hits|unwind|unplugged|top tracks|of 20\d{2}|vol\.?\s*\d+)\b/.test(
      lower
    )
  );
}

function isGenericArtistInput(artist: string): boolean {
  const lower = artist.trim().toLowerCase();
  return (
    !lower ||
    /^(various artists?|unknown artist|unknown|kafal fm|spotify|mix|playlist|compilation|official|music)$/i.test(
      lower
    )
  );
}

/**
 * Detects compilation, playlist, chart, or text-banner releases whose cover art
 * typically carries big promotional banners like "TOP TRACKS OF 2026 INDIA",
 * "PUNJABI", "V-POP ICON", "BOLLYWOOD HITS", "NON-STOP JUKEBOX", etc.
 */
export function isCompilationOrBannerRelease(
  collectionName?: string,
  artistName?: string,
  targetTitle?: string
): boolean {
  const col = (collectionName || '').trim().toLowerCase();
  const art = (artistName || '').trim().toLowerCase();
  const titleNorm = normalizeForMatch(targetTitle || '');

  if (
    /\b(compilation|karaoke|tribute|in the style of|ringtone|lullaby|piano cover|cover band)\b/i.test(
      art
    )
  ) {
    return true;
  }

  // Allow official movie/soundtrack albums credited to Various Artists unless a hits/jukebox banner is detected
  if (/\bvarious artists?\b/i.test(art) && !titleNorm) {
    return true;
  }

  if (!col) return false;

  // If the album/collection literally IS the song title (e.g. "At Peace - Single"), allow it
  const colNorm = normalizeForMatch(col.replace(/\s*-\s*(single|ep)$/i, ''));
  if (titleNorm && colNorm && (colNorm === titleNorm || colNorm.includes(titleNorm))) {
    // Still block if it explicitly wraps the song in a karaoke/tribute/playlist compilation
    if (/\b(karaoke|tribute|jukebox|mashup|top tracks|top \d+|v-pop|k-pop icon)\b/i.test(col)) {
      return true;
    }
    return false;
  }

  // Reject single-word genre/language banner albums ("Punjabi", "Bollywood", "Hindi", "Pop")
  if (
    /^(punjabi|hindi|bollywood|indian|desi|bhangra|pop|indie|hip[\s-]?hop|rap|rock|chill|romantic|sad|party|workout|gym|drive|lofi|hits|charts?|trending|viral)$/i.test(
      col
    )
  ) {
    return true;
  }

  // Reject chart/playlist/banner compilation album names
  const bannerPatterns: RegExp[] = [
    /\btop\s+(tracks|hits|songs|\d+)\b/i,
    /\bof\s+20\d{2}\b/i,
    /\bhits\s+(of\s+)?20\d{2}\b/i,
    /\b20\d{2}\s+(india|hits|punjabi|bollywood|hindi|pop|chart|playlist|special|essential)\b/i,
    /\b(v-pop|k-pop|j-pop|c-pop|i-pop|pop)\s*(icon|icons|hits|essentials|stars?|chart|wave|vibes?)\b/i,
    /\b(punjabi|hindi|bollywood|desi|indian|bhangra|indie|romantic|party|sad|chill|love|workout|road\s*trip|gym|club|dance|monsoon|midnight|morning)\s+(hits|vibes|essentials|classics|party|beats|anthems|tunes|songs|tracks|mix|jukebox|mashup|collection|chart|top|club|jam|jams|special|favourites|favorites|pop|bangers|mood|chill|unwind|playlist)\b/i,
    /\b(best|greatest|super|mega|ultimate|essential|all[\s-]?time|non[\s-]?stop|evergreen|viral|trending|biggest|fresh|new|hot|chart)\s*(of|hits|songs|tracks|collection|mix|jukebox|playlist|classics|bangers)\b/i,
    /\b(jukebox|mashup|non[\s-]?stop|compilation|various artists|karaoke|instrumental|tribute|8d audio|slowed|reverb|lofi flip|dj mix|mixtape|soundtrack hits|radio hits|now that'?s what i call|vol\.?\s*\d+)\b/i,
    /\b(india\s*top|top\s*india|punjab\s*top|bollywood\s*top|chartbusters?|blockbusters?|superhits?)\b/i,
  ];

  return bannerPatterns.some((re) => re.test(col));
}

function buildTrackSignature(
  track: Pick<Track, 'id' | 'title' | 'artist'>
): string {
  const parsed = parseTrackEntities(track as Track);
  const title = normalizeForMatch(parsed.cleanTitle || track.title);
  const artist = normalizeForMatch(parsed.primaryArtist || track.artist);
  return `${title}|${artist}`;
}

function buildGenericCacheKey(query: CleanSquareCoverQuery): {
  cacheKey: string;
  signature: string;
  primaryTitle: string;
  secondaryTitle: string;
  artist: string;
} {
  const rawTitle = (query.title || '').trim();
  const rawFallback = (query.fallbackQueryTitle || '').trim();
  let rawArtist = (query.artist || '').trim();

  // Extract clean artist from "[Artist] Mix" labels if needed
  const strippedMixArtist = rawTitle
    .replace(/\s+(mix|radio|station|essentials)$/i, '')
    .trim();
  if (
    (query.kind === 'mix' || query.kind === 'artist') &&
    (!rawArtist || isGenericArtistInput(rawArtist)) &&
    strippedMixArtist &&
    !isGenericMixLabel(rawTitle)
  ) {
    rawArtist = strippedMixArtist;
  }

  // If the display title is a generic mix/edition/concept or "[Artist] Mix" label
  // and we have a real cover track title, lead with the real song title.
  const isArtistMixLabel = Boolean(
    (query.kind === 'mix' || query.kind === 'artist') &&
      /\b(mix|radio|station|essentials)\b$/i.test(rawTitle)
  );
  const useFallbackFirst = Boolean(
    rawFallback && (isGenericMixLabel(rawTitle) || isArtistMixLabel)
  );
  const primaryTitle = useFallbackFirst ? rawFallback : rawTitle || rawFallback;
  const secondaryTitle = useFallbackFirst ? rawTitle : rawFallback;

  const normPrimary = normalizeForMatch(primaryTitle);
  const normArtist = normalizeForMatch(rawArtist);
  const ownerPart = query.uniqueOwnerId ? `|${query.uniqueOwnerId}` : '';
  const signature = `${query.kind || 'track'}|${normPrimary}|${normArtist}${ownerPart}`;
  const cacheKey = query.uniqueOwnerId
    ? `owner:${query.uniqueOwnerId}`
    : query.id
      ? `${query.kind || 'track'}:${query.id}`
      : `sig:${signature}`;

  return {
    cacheKey,
    signature,
    primaryTitle,
    secondaryTitle,
    artist: rawArtist,
  };
}

function loadCache(): SquareArtworkCacheMap {
  if (memoryCache) return memoryCache;
  if (typeof window === 'undefined') {
    memoryCache = {};
    return memoryCache;
  }
  const now = Date.now();
  const cleaned: SquareArtworkCacheMap = {};

  try {
    const raw = window.localStorage.getItem(SQUARE_ARTWORK_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SquareArtworkCacheMap;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (
            v &&
            typeof v.url === 'string' &&
            /^https:\/\//i.test(v.url) &&
            !isYouTubeThumbnailUrl(v.url) &&
            typeof v.cachedAt === 'number' &&
            now - v.cachedAt < CACHE_TTL_MS
          ) {
            cleaned[k] = v;
          }
        }
      }
    }
  } catch {
    // ignore corrupted storage entry
  }

  memoryCache = cleaned;
  return memoryCache;
}

let persistCacheTimer: number | null = null;
let pendingPersistMap: SquareArtworkCacheMap | null = null;

function flushPersistCacheNow(): void {
  if (persistCacheTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(persistCacheTimer);
    persistCacheTimer = null;
  }
  const map = pendingPersistMap || memoryCache;
  pendingPersistMap = null;
  if (!map || typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHE_ENTRIES) {
      entries.sort((a, b) => b[1].cachedAt - a[1].cachedAt);
      const trimmed: SquareArtworkCacheMap = {};
      for (const [k, v] of entries.slice(0, MAX_CACHE_ENTRIES)) {
        trimmed[k] = v;
      }
      memoryCache = trimmed;
    }
    window.localStorage.setItem(
      SQUARE_ARTWORK_CACHE_KEY,
      JSON.stringify(memoryCache || map)
    );
  } catch {
    // Ignore localStorage quota issues cleanly
  }
}

function persistCache(map: SquareArtworkCacheMap): void {
  if (typeof window === 'undefined') return;
  pendingPersistMap = map;
  if (persistCacheTimer !== null) return;
  persistCacheTimer = window.setTimeout(() => {
    persistCacheTimer = null;
    flushPersistCacheNow();
  }, 600);
}

export function clearSquareArtworkCache(): void {
  memoryCache = {};
  pendingPersistMap = null;
  failedQueryKeys.clear();
  scopedClaimedUrlOwnerMap.clear();
  ownerClaimedEntryMap.clear();
  if (persistCacheTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(persistCacheTimer);
    persistCacheTimer = null;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SQUARE_ARTWORK_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export function upgradeToHighResSquareUrl(rawUrl?: string): string | null {
  const clean = sanitizeImageUrl(rawUrl);
  if (!clean) return null;
  if (isYouTubeThumbnailUrl(clean)) return null;
  // Apple iTunes / mzstatic: upgrade any small thumbnail (60x60 / 100x100 / 200x200) to crisp 600x600
  if (/mzstatic\.com/i.test(clean)) {
    return clean.replace(
      /\/\d+x\d+[^/]*\.(jpg|jpeg|png|webp)(\?.*)?$/i,
      '/600x600bb.jpg'
    );
  }
  // Deezer CDN: upgrade 56x56 / 250x250 / 500x500 covers to ultra-sharp 1000x1000
  if (/dzcdn\.net/i.test(clean)) {
    return clean.replace(
      /\/\d+x\d+-\d+-\d+-\d+-\d+\.(jpg|jpeg|png|webp)(\?.*)?$/i,
      '/1000x1000-000000-80-0-0.jpg'
    );
  }
  // Spotify CDN: upgrade tiny 64x64 (4851) or 300x300 (1e02) thumbs to crisp 640x640 (b273)
  if (/scdn\.co/i.test(clean)) {
    return clean
      .replace(/ab67616d00004851/i, 'ab67616d0000b273')
      .replace(/ab67616d00001e02/i, 'ab67616d0000b273');
  }
  // JioSaavn CDN: upgrade 50x50 / 150x150 covers to crisp 500x500 square artwork
  if (/saavncdn\.com/i.test(clean)) {
    return clean.replace(
      /-(?:50x50|150x150)\.(jpg|jpeg|png|webp)$/i,
      '-500x500.$1'
    );
  }
  // Google / YT Music square art (lh3.googleusercontent.com): upgrade tiny w60/w120/w226 to w600-h600
  if (/googleusercontent\.com/i.test(clean)) {
    return clean.replace(/=w\d+-h\d+[^&]*/i, '=w600-h600-l90-rj');
  }
  return clean;
}

function tokenOverlap(a: string, b: string): number {
  const na = normalizeForMatch(a);
  const nb = normalizeForMatch(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) return 0.88;
  const tokA = na.split(' ').filter((w) => w.length >= 2);
  const tokB = new Set(nb.split(' ').filter((w) => w.length >= 2));
  if (tokA.length === 0 || tokB.size === 0) return 0;
  let hits = 0;
  for (const w of tokA) {
    if (tokB.has(w)) hits += 1;
  }
  return hits / Math.max(tokA.length, tokB.size);
}

interface ItunesCandidate {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  collectionType?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
}

async function queryItunesSquareArtwork(
  cleanTitle: string,
  primaryArtist: string,
  entity: 'song' | 'album',
  excludedUrls: Set<string>
): Promise<string | null> {
  const hasRealArtist = !isGenericArtistInput(primaryArtist);
  const term = `${cleanTitle} ${hasRealArtist ? primaryArtist : ''}`.trim();
  if (!term) return null;

  const endpoints: string[] = [];
  if (canUseSameOriginApi()) {
    endpoints.push(
      `/api/itunes-songs?term=${encodeURIComponent(term)}&entity=${entity}&limit=15`
    );
  }
  endpoints.push(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=${entity}&country=IN&limit=15`
  );

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS
    );
    try {
      const res = await fetch(endpoint, { signal: controller.signal });
      if (!res.ok) continue;
      const json = (await res.json()) as { results?: ItunesCandidate[] };
      const results = Array.isArray(json.results) ? json.results : [];
      if (results.length === 0) continue;

      let bestUrl: string | null = null;
      let bestScore = 0;

      for (const item of results) {
        const candidateUrl = upgradeToHighResSquareUrl(
          item.artworkUrl100 || item.artworkUrl60
        );
        if (!candidateUrl || isUrlExcluded(candidateUrl, excludedUrls)) continue;

        const candidateAlbum = item.collectionName || item.trackName || '';
        const candidateArtist = item.artistName || '';

        if (entity === 'album') {
          const verdict = verifyStrictAlbumCandidate({
            source: 'itunes',
            albumTitle: cleanTitle,
            artist: primaryArtist,
            candidateAlbum,
            candidateArtist,
            candidateUrl,
          });
          if (!verdict.accepted) continue;
        }

        // Hard-block compilation / chart / genre banner albums ("Top Tracks of 2026 India", "PUNJABI", "V-POP ICON")
        if (
          isCompilationOrBannerRelease(
            item.collectionName,
            item.artistName,
            cleanTitle
          )
        ) {
          continue;
        }

        const targetName =
          entity === 'album'
            ? candidateAlbum
            : item.trackName || item.collectionName || '';
        const titleScore = cleanTitle ? tokenOverlap(cleanTitle, targetName) : 0.5;
        const collectionScore = cleanTitle
          ? tokenOverlap(cleanTitle, item.collectionName || '')
          : 0.5;
        const effectiveTitleScore = Math.max(titleScore, collectionScore * 0.92);
        const artistScore = hasRealArtist
          ? tokenOverlap(primaryArtist, candidateArtist)
          : 0.6;

        // Require BOTH title AND artist relevance so wrong-artist foreign pop songs (e.g. V-POP ICON) never match
        if (cleanTitle && effectiveTitleScore < 0.42) continue;
        if (hasRealArtist && artistScore < 0.35) continue;

        let combined = effectiveTitleScore * 0.55 + artistScore * 0.45;

        // Prefer official singles / EPs / self-titled releases over multi-artist soundtracks
        const colLower = (item.collectionName || '').toLowerCase();
        if (/\s-\s*(single|ep)$/i.test(colLower)) {
          combined += 0.14;
        }
        if (collectionScore >= 0.7) {
          combined += 0.12;
        }
        if (/\b(remix|lofi|slowed|reverb|karaoke|instrumental|8d|mashup)\b/i.test(targetName)) {
          combined -= 0.25;
        }

        if (combined > bestScore) {
          bestScore = combined;
          bestUrl = candidateUrl;
        }
      }

      if (bestUrl) return bestUrl;
    } catch {
      // Try next endpoint
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  return null;
}

interface JioSaavnImageItem {
  quality?: string;
  url?: string;
  link?: string;
}

interface JioSaavnSongCandidate {
  name?: string;
  title?: string;
  primaryArtists?: string;
  artists?: {
    primary?: Array<{ name?: string }>;
  };
  album?: { name?: string };
  image?: JioSaavnImageItem[] | string;
}

function pickBestJioSaavnImage(
  rawImage?: JioSaavnImageItem[] | string
): string | null {
  if (!rawImage) return null;
  if (typeof rawImage === 'string') {
    return upgradeToHighResSquareUrl(rawImage);
  }
  if (!Array.isArray(rawImage) || rawImage.length === 0) return null;
  const preferred =
    rawImage.find(
      (i) =>
        /500x500/i.test(i.quality || '') ||
        /500x500/i.test(i.url || i.link || '')
    ) || rawImage[rawImage.length - 1];
  return upgradeToHighResSquareUrl(preferred?.url || preferred?.link);
}

async function queryJioSaavnSquareArtwork(
  cleanTitle: string,
  primaryArtist: string,
  excludedUrls: Set<string>,
  kind: SquareArtworkKind = 'track'
): Promise<string | null> {
  const hasRealArtist = !isGenericArtistInput(primaryArtist);
  const term = `${cleanTitle} ${hasRealArtist ? primaryArtist : ''}`.trim();
  if (!term) return null;

  const isAlbumMode = kind === 'album';
  const endpoints = [
    isAlbumMode
      ? `https://jiosaavn-api-privatecvc2.vercel.app/search/albums?query=${encodeURIComponent(term)}&limit=10`
      : `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(term)}&limit=10`,
  ];

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS
    );
    try {
      const res = await fetch(endpoint, { signal: controller.signal });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: { results?: JioSaavnSongCandidate[] } | JioSaavnSongCandidate[];
        results?: JioSaavnSongCandidate[];
      };
      const results: JioSaavnSongCandidate[] = Array.isArray(json.results)
        ? json.results
        : Array.isArray(json.data)
          ? json.data
          : Array.isArray(json.data?.results)
            ? json.data.results
            : [];
      if (results.length === 0) continue;

      let bestUrl: string | null = null;
      let bestScore = 0;

      for (const item of results) {
        const candidateUrl = pickBestJioSaavnImage(item.image);
        if (!candidateUrl || isUrlExcluded(candidateUrl, excludedUrls)) continue;

        const itemTitle = item.name || item.title || '';
        const primaryArtistsRaw = item.primaryArtists as unknown;
        const primaryArtistsStr =
          typeof primaryArtistsRaw === 'string'
            ? primaryArtistsRaw
            : Array.isArray(primaryArtistsRaw)
              ? primaryArtistsRaw
                  .map((a) =>
                    typeof a === 'string'
                      ? a
                      : a && typeof a === 'object'
                        ? String((a as { name?: string }).name || '')
                        : ''
                  )
                  .filter(Boolean)
                  .join(' ')
              : '';
        const itemArtist =
          (item.artists?.primary || []).map((a) => a.name || '').filter(Boolean).join(' ') ||
          primaryArtistsStr;
        const albumName = isAlbumMode ? itemTitle : item.album?.name || '';

        if (isAlbumMode) {
          const verdict = verifyStrictAlbumCandidate({
            source: 'jiosaavn',
            albumTitle: cleanTitle,
            artist: primaryArtist,
            candidateAlbum: albumName,
            candidateArtist: itemArtist,
            candidateUrl,
          });
          if (!verdict.accepted) continue;
        }

        // Hard-block compilation / chart / banner albums on JioSaavn too
        if (isCompilationOrBannerRelease(albumName, itemArtist, cleanTitle)) {
          continue;
        }

        const titleScore = cleanTitle
          ? Math.max(
              tokenOverlap(cleanTitle, itemTitle),
              tokenOverlap(cleanTitle, albumName) * 0.9
            )
          : 0.5;
        const artistScore = hasRealArtist
          ? tokenOverlap(primaryArtist, itemArtist)
          : 0.6;

        if (cleanTitle && titleScore < 0.42) continue;
        if (hasRealArtist && artistScore < 0.3) continue;

        let combined = titleScore * 0.56 + artistScore * 0.44;
        if (
          cleanTitle &&
          albumName &&
          tokenOverlap(cleanTitle, albumName) >= 0.7
        ) {
          combined += 0.12;
        }
        if (/\b(remix|lofi|slowed|reverb|karaoke|instrumental|mashup)\b/i.test(itemTitle)) {
          combined -= 0.25;
        }

        if (combined > bestScore) {
          bestScore = combined;
          bestUrl = candidateUrl;
        }
      }

      if (bestUrl) return bestUrl;
    } catch {
      // Try next mirror
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Synchronous lookup for a clean, text-free 1:1 square artwork URL already cached locally.
 * Respects `uniqueOwnerId` so distinct Explore cards and All Songs rows never reuse another item's claimed artwork.
 */
export function getCachedCleanSquareCover(
  query: CleanSquareCoverQuery
): string | null {
  const excluded = buildEffectiveExcludedUrls(
    query.excludeUrls,
    query.uniqueOwnerId
  );

  const existingNonYt = upgradeToHighResSquareUrl(query.existingSrc || undefined);
  if (existingNonYt && !isUrlExcluded(existingNonYt, excluded)) {
    claimCoverUrlForOwner(existingNonYt, query.uniqueOwnerId);
    return existingNonYt;
  }

  const { cacheKey, signature } = buildGenericCacheKey(query);
  const cache = loadCache();
  const byOwnerOrId = cache[cacheKey];
  if (byOwnerOrId && !isUrlExcluded(byOwnerOrId.url, excluded)) {
    claimCoverUrlForOwner(byOwnerOrId.url, query.uniqueOwnerId);
    return byOwnerOrId.url;
  }
  const bySig = cache[`sig:${signature}`];
  if (bySig && !isUrlExcluded(bySig.url, excluded)) {
    claimCoverUrlForOwner(bySig.url, query.uniqueOwnerId);
    return bySig.url;
  }
  return null;
}

/**
 * Resolves and caches a clean, text-free 1:1 square album/single cover from
 * Apple iTunes (600x600) and JioSaavn (500x500) metadata APIs.
 * Blocks compilation/banner covers, requires artist+title match, enforces unique
 * cover ownership across distinct items (`uniqueOwnerId`), and walks
 * `fallbackCandidates` when needed.
 */
export async function resolveCleanSquareCover(
  query: CleanSquareCoverQuery
): Promise<string | null> {
  const cached = getCachedCleanSquareCover(query);
  if (cached) return cached;

  const { cacheKey, signature, primaryTitle, secondaryTitle, artist } =
    buildGenericCacheKey(query);

  const extraCandidates = Array.isArray(query.fallbackCandidates)
    ? query.fallbackCandidates
    : [];

  if (!primaryTitle && !artist && extraCandidates.length === 0) return null;

  const lastFailedAt = failedQueryKeys.get(signature);
  if (lastFailedAt && Date.now() - lastFailedAt < FAILED_RETRY_COOLDOWN_MS) {
    return null;
  }

  const existingFlight = inFlightLookups.get(signature);
  if (existingFlight) {
    const res = await existingFlight;
    if (res && !isUrlClaimedByAnotherOwner(res, query.uniqueOwnerId)) {
      claimCoverUrlForOwner(res, query.uniqueOwnerId);
      return res;
    }
    return null;
  }

  const promise = runWithConcurrencyLimit(async (): Promise<string | null> => {
    try {
      const queryServerArtworkCandidates = async (
        qTitle: string,
        qArtist: string,
        qKind: SquareArtworkKind,
        liveExcluded: Set<string>
      ): Promise<string | null> => {
        if (!canUseSameOriginApi()) return null;
        const c = new AbortController();
        const t = globalThis.setTimeout(() => c.abort(), REQUEST_TIMEOUT_MS);
        try {
          const url = `/api/artwork-search?title=${encodeURIComponent(
            qTitle
          )}&artist=${encodeURIComponent(qArtist)}&kind=${encodeURIComponent(
            qKind === 'album' ? 'album' : qKind === 'mix' || qKind === 'artist' ? qKind : 'song'
          )}`;
          const res = await fetch(url, { signal: c.signal });
          if (!res.ok) return null;
          const json = (await res.json()) as {
            candidates?: Array<{
              url?: string;
              title?: string;
              artist?: string;
              album?: string;
              source?: string;
            }>;
            rejected?: Array<{
              source?: string;
              albumTitle?: string;
              artist?: string;
              candidateAlbum?: string;
              candidateArtist?: string;
              candidateUrl?: string;
              titleSimilarity?: number;
              artistSimilarity?: number;
              reason?: string;
            }>;
          };
          if (qKind === 'album' && Array.isArray(json.rejected)) {
            for (const r of json.rejected) {
              logRejectedAlbumCover({
                source: r.source || 'server',
                albumTitle: r.albumTitle || qTitle,
                artist: r.artist || qArtist,
                candidateAlbum: r.candidateAlbum || '',
                candidateArtist: r.candidateArtist || '',
                candidateUrl: r.candidateUrl,
                titleSimilarity: typeof r.titleSimilarity === 'number' ? r.titleSimilarity : 0,
                artistSimilarity: typeof r.artistSimilarity === 'number' ? r.artistSimilarity : 0,
                reason: r.reason || 'rejected by server strict matcher',
                timestamp: Date.now(),
              });
            }
          }
          const list = Array.isArray(json.candidates) ? json.candidates : [];
          for (const item of list) {
            const up = upgradeToHighResSquareUrl(item.url);
            if (!up || isUrlExcluded(up, liveExcluded)) continue;
            if (isCompilationOrBannerRelease(item.album, item.artist, qTitle)) {
              continue;
            }
            if (qKind === 'album') {
              const verdict = verifyStrictAlbumCandidate({
                source: item.source || 'artwork-search',
                albumTitle: qTitle,
                artist: qArtist,
                candidateAlbum: item.album || item.title,
                candidateArtist: item.artist,
                candidateUrl: up,
              });
              if (!verdict.accepted) continue;
            }
            return up;
          }
          return null;
        } catch {
          return null;
        } finally {
          globalThis.clearTimeout(t);
        }
      };

      const excludedUrls = buildEffectiveExcludedUrls(
        query.excludeUrls,
        query.uniqueOwnerId
      );
      const entityOrder: Array<'album' | 'song'> =
        query.kind === 'album' ? ['album'] : ['song', 'album'];

      let resolved: string | null = null;

      // 0. Unified cached server-side resolver (Deezer 1000x1000 + iTunes 600x600 + JioSaavn 500x500)
      if (primaryTitle) {
        resolved = await queryServerArtworkCandidates(
          primaryTitle,
          artist,
          query.kind || 'track',
          excludedUrls
        );
      }

      // 1. Direct/cached Apple iTunes (600x600) fallback if server search had no unclaimed match
      if (!resolved && primaryTitle) {
        const liveExcluded = buildEffectiveExcludedUrls(
          query.excludeUrls,
          query.uniqueOwnerId
        );
        for (const entity of entityOrder) {
          resolved = await queryItunesSquareArtwork(
            primaryTitle,
            artist,
            entity,
            liveExcluded
          );
          if (resolved) break;
        }
      }

      // 2. Fallback to JioSaavn (500x500 crisp official Indian/Punjabi/Hindi/Uttarakhandi art)
      if (!resolved && primaryTitle) {
        const liveExcluded = buildEffectiveExcludedUrls(
          query.excludeUrls,
          query.uniqueOwnerId
        );
        resolved = await queryJioSaavnSquareArtwork(
          primaryTitle,
          artist,
          liveExcluded,
          query.kind || 'track'
        );
      }

      // 3. Walk distinct mix/artist fallback track candidates ONLY for non-album kinds
      // (For albums, never substitute an unrelated track search as the cached album cover — fall back to lead track artwork in UI)
      if (!resolved && query.kind !== 'album' && extraCandidates.length > 0) {
        const seenAttempt = new Set<string>([
          `${normalizeForMatch(primaryTitle)}|${normalizeForMatch(artist)}`,
        ]);
        for (const cand of extraCandidates.slice(0, 6)) {
          const cTitle = (cand.title || '').trim();
          const cArtist = (cand.artist || artist || '').trim();
          const attemptKey = `${normalizeForMatch(cTitle)}|${normalizeForMatch(cArtist)}`;
          if (!cTitle || seenAttempt.has(attemptKey)) continue;
          seenAttempt.add(attemptKey);

          const liveExcluded = buildEffectiveExcludedUrls(
            query.excludeUrls,
            query.uniqueOwnerId
          );
          resolved =
            (await queryServerArtworkCandidates(
              cTitle,
              cArtist,
              'track',
              liveExcluded
            )) ||
            (await queryItunesSquareArtwork(cTitle, cArtist, 'song', liveExcluded)) ||
            (await queryJioSaavnSquareArtwork(cTitle, cArtist, liveExcluded, 'track'));
          if (resolved) break;
        }
      }

      // 4. Secondary title ONLY for non-album kinds
      if (
        !resolved &&
        query.kind !== 'album' &&
        secondaryTitle &&
        secondaryTitle !== primaryTitle
      ) {
        const liveExcluded = buildEffectiveExcludedUrls(
          query.excludeUrls,
          query.uniqueOwnerId
        );
        resolved =
          (await queryServerArtworkCandidates(
            secondaryTitle,
            artist,
            'track',
            liveExcluded
          )) ||
          (await queryItunesSquareArtwork(
            secondaryTitle,
            artist,
            'song',
            liveExcluded
          )) ||
          (await queryJioSaavnSquareArtwork(
            secondaryTitle,
            artist,
            liveExcluded,
            'track'
          ));
      }

      // 5. Artist-only top official single/album art fallback ONLY for mixes/artists (never steal an unrelated single cover for a specific named track)
      if (
        !resolved &&
        artist &&
        !isGenericArtistInput(artist) &&
        (query.kind === 'mix' || query.kind === 'artist')
      ) {
        const liveExcluded = buildEffectiveExcludedUrls(
          query.excludeUrls,
          query.uniqueOwnerId
        );
        resolved =
          (await queryServerArtworkCandidates(
            '',
            artist,
            query.kind,
            liveExcluded
          )) ||
          (await queryItunesSquareArtwork('', artist, 'album', liveExcluded)) ||
          (await queryJioSaavnSquareArtwork('', artist, liveExcluded));
      }

      if (resolved) {
        claimCoverUrlForOwner(resolved, query.uniqueOwnerId);
        const cache = loadCache();
        const entry: CachedSquareArtworkEntry = {
          url: resolved,
          cachedAt: Date.now(),
          signature,
        };
        cache[cacheKey] = entry;
        cache[`sig:${signature}`] = entry;
        if (query.id && !query.uniqueOwnerId) {
          cache[query.id] = entry;
        }
        persistCache(cache);
        failedQueryKeys.delete(signature);
        return resolved;
      }

      failedQueryKeys.set(signature, Date.now());
      return null;
    } catch {
      return null;
    } finally {
      inFlightLookups.delete(signature);
    }
  });

  inFlightLookups.set(signature, promise);
  return promise;
}

/**
 * Returns a cached clean 1:1 square artwork URL for a specific track if already resolved.
 */
export function getCachedSquareArtworkUrl(
  track: Pick<Track, 'id' | 'title' | 'artist' | 'thumbnailUrl'>
): string | null {
  const ownerId = `track:${track.id}`;
  const existingNonYt = upgradeToHighResSquareUrl(track.thumbnailUrl);
  if (existingNonYt && !isUrlClaimedByAnotherOwner(existingNonYt, ownerId)) {
    claimCoverUrlForOwner(existingNonYt, ownerId);
    return existingNonYt;
  }

  const parsed = parseTrackEntities(track as Track);
  return getCachedCleanSquareCover({
    id: track.id,
    uniqueOwnerId: ownerId,
    title: parsed.cleanTitle || track.title,
    artist: parsed.primaryArtist || track.artist,
    kind: 'track',
    existingSrc:
      existingNonYt && !isUrlClaimedByAnotherOwner(existingNonYt, ownerId)
        ? existingNonYt
        : null,
  });
}

/**
 * Resolves and caches a unique, clean, text-free 1:1 square official cover image
 * for a track (preferring Apple iTunes 600x600 & JioSaavn 500x500 album art over
 * YouTube video thumbnails or compilation banners).
 */
export async function resolveUniqueSquareArtwork(
  track: Track,
  usedArtworkUrls: Set<string> = new Set()
): Promise<string | null> {
  const parsed = parseTrackEntities(track);
  const cleanTitle = (parsed.cleanTitle || track.title || '').trim();
  const primaryArtist = (parsed.primaryArtist || track.artist || '').trim();
  const signature = buildTrackSignature(track);
  const ownerId = `track:${track.id}`;

  const cached = getCachedSquareArtworkUrl(track);
  if (cached && !isUrlExcluded(cached, usedArtworkUrls)) {
    return cached;
  }

  const resolved = await resolveCleanSquareCover({
    id: track.id,
    uniqueOwnerId: ownerId,
    title: cleanTitle,
    artist: primaryArtist,
    kind: 'track',
    existingSrc: null,
    excludeUrls: usedArtworkUrls,
  });

  if (resolved) {
    const cache = loadCache();
    cache[track.id] = {
      url: resolved,
      cachedAt: Date.now(),
      signature,
    };
    persistCache(cache);
  }
  return resolved;
}

/**
 * Predictively resolves & warms square artwork URLs in the background for a batch
 * of tracks (e.g. next/prev queued tracks, upcoming Explore shelves, top albums).
 * Deduplicates by normalized title/artist and caps concurrency cleanly.
 */
export function preloadSquareArtworkForTracks(
  tracks: Array<Pick<Track, 'id' | 'title' | 'artist' | 'thumbnailUrl'>>,
  maxItems = 18
): void {
  if (typeof window === 'undefined' || !tracks.length) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const batch = tracks.slice(0, maxItems);
  const run = () => {
    const seenSig = new Set<string>();
    const queue: Array<{
      id: string;
      title: string;
      artist: string;
      existingSrc: string | null;
    }> = [];

    for (const t of batch) {
      if (!t || !t.title) continue;
      const existing = upgradeToHighResSquareUrl(t.thumbnailUrl);
      const parsed = parseTrackEntities(t as Track);
      const cleanTitle = (parsed.cleanTitle || t.title || '').trim();
      const cleanArtist = (parsed.primaryArtist || t.artist || '').trim();
      const sig = `${normalizeForMatch(cleanTitle)}|${normalizeForMatch(cleanArtist)}`;
      if (!cleanTitle || seenSig.has(sig)) continue;
      seenSig.add(sig);

      const cached = getCachedCleanSquareCover({
        id: t.id,
        title: cleanTitle,
        artist: cleanArtist,
        kind: 'track',
        existingSrc: existing,
      });
      if (cached) continue;
      queue.push({
        id: t.id,
        title: cleanTitle,
        artist: cleanArtist,
        existingSrc: existing,
      });
    }

    let idx = 0;
    const workers = Math.min(3, queue.length);
    const worker = async () => {
      while (idx < queue.length) {
        const item = queue[idx];
        idx += 1;
        if (!item) continue;
        await resolveCleanSquareCover({
          id: item.id,
          title: item.title,
          artist: item.artist,
          kind: 'track',
          existingSrc: item.existingSrc,
        });
      }
    };
    for (let i = 0; i < workers; i += 1) {
      void worker();
    }
  };

  if ('requestIdleCallback' in window) {
    (
      window as Window & {
        requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => number;
      }
    ).requestIdleCallback(run, { timeout: 2000 });
  } else {
    globalThis.setTimeout(run, 400);
  }
}

/**
 * Resolves and caches square cover artwork into IndexedDB for every track in a
 * playlist/collection with concurrency 4 and live progress updates.
 */
export async function precachePlaylistArtworkWithProgress(
  tracks: Array<Pick<Track, 'id' | 'title' | 'artist' | 'thumbnailUrl' | 'youtubeId'>>,
  onProgress?: (progress: { completed: number; total: number; cached: number }) => void
): Promise<{ total: number; cached: number }> {
  const uniqueTracks: Array<
    Pick<Track, 'id' | 'title' | 'artist' | 'thumbnailUrl' | 'youtubeId'>
  > = [];
  const seen = new Set<string>();
  for (const t of tracks) {
    if (!t?.id || seen.has(t.id)) continue;
    seen.add(t.id);
    uniqueTracks.push(t);
  }

  const total = uniqueTracks.length;
  if (total === 0) {
    onProgress?.({ completed: 0, total: 0, cached: 0 });
    return { total: 0, cached: 0 };
  }

  let completed = 0;
  let cached = 0;
  let cursor = 0;

  const worker = async () => {
    while (cursor < total) {
      const idx = cursor;
      cursor += 1;
      const t = uniqueTracks[idx];
      if (!t) continue;

      try {
        const existing = upgradeToHighResSquareUrl(t.thumbnailUrl);
        const parsed = parseTrackEntities(t as Track);
        const cleanTitle = (parsed.cleanTitle || t.title || '').trim();
        const cleanArtist = (parsed.primaryArtist || t.artist || '').trim();

        let targetUrl =
          existing ||
          getCachedCleanSquareCover({
            id: t.id,
            title: cleanTitle,
            artist: cleanArtist,
            kind: 'track',
            existingSrc: null,
          });

        if (!targetUrl && cleanTitle) {
          targetUrl = await resolveCleanSquareCover({
            id: t.id,
            title: cleanTitle,
            artist: cleanArtist,
            kind: 'track',
            existingSrc: null,
          });
        }

        if (!targetUrl && t.youtubeId && /^[A-Za-z0-9_-]{11}$/.test(t.youtubeId.trim())) {
          targetUrl = `https://i.ytimg.com/vi/${t.youtubeId.trim()}/hqdefault.jpg`;
        }

        if (targetUrl) {
          const key = !isYouTubeThumbnailUrl(targetUrl) ? `sq:${targetUrl}` : t.id;
          const ok = await cacheThumbnailUrlLocally(key, targetUrl);
          if (ok) cached += 1;
        }
      } catch {
        // Ignore single cover failure and continue batch
      } finally {
        completed += 1;
        onProgress?.({ completed, total, cached });
      }
    }
  };

  const workerCount = Math.min(4, total);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return { total, cached };
}
