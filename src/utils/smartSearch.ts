import { Track, ALBUMS } from '../data/tracks';
import {
  getTrackAudioSourceKind,
  searchCopyrightFreeCatalog,
} from '../services/audioSourceEngine';

export interface SmartSearchMatch {
  track: Track;
  score: number;
  matchedLyric?: string;
  matchedAlbumId?: string;
}

export interface LiveYouTubeMatch {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSeconds: number;
  thumbnail: string;
  publishedAt?: number;
  releaseDate?: string;
  releaseYear?: string;
  languageId?: string;
  sourceTier: 'Invidious/Piped' | 'YouTube Scraper' | 'Encyclopedia Verified';
}

export interface GlobalFreeTrackMatch {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  durationSeconds: number;
  durationText: string;
  license: string;
  licenseUrl?: string;
  sourceName:
    | 'Openverse'
    | 'Internet Archive'
    | 'Wikimedia Commons'
    | 'Audius'
    | 'CC0 Starter';
  sourceUrl: string;
  thumbnail?: string;
}

const DEVANAGARI_MAP: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
  क: 'ka', ख: 'kha', ग: 'ga', घ: 'gha', ङ: 'nga',
  च: 'cha', छ: 'chha', ज: 'ja', झ: 'jha', ञ: 'nya',
  ट: 'ta', ठ: 'tha', ड: 'da', ढ: 'dha', ण: 'na',
  त: 'ta', थ: 'tha', द: 'da', ध: 'dha', न: 'na',
  प: 'pa', फ: 'pha', ब: 'ba', भ: 'bha', म: 'ma',
  य: 'ya', र: 'ra', ल: 'la', व: 'va',
  श: 'sha', ष: 'sha', स: 'sa', ह: 'ha',
  ड़: 'da', ढ़: 'dha',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '',
};

/**
 * Transliterates Devanagari script (e.g., बेडू पाको, रूप कु मंतर) into Latin phonetics
 */
export function transliterateDevanagariToLatin(input: string): string {
  if (!/[\u0900-\u097F]/.test(input)) return input;
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (DEVANAGARI_MAP[ch] !== undefined) {
      let mapped = DEVANAGARI_MAP[ch];
      // If consonant is followed by a vowel matra or halant, drop the inherent trailing 'a'
      if (
        mapped.length > 1 &&
        mapped.endsWith('a') &&
        next &&
        /[\u093E-\u094D]/.test(next)
      ) {
        mapped = mapped.slice(0, -1);
      }
      out += mapped;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Normalizes Garhwali / Kumaoni / Hindi phonetic & particle variations:
 * ko <-> ku, ka <-> ku, aa -> a, ee -> i, oo -> u, ph -> f, w -> v, z -> j,
 * chh -> ch, sh -> s, th -> t, bh -> b, dh -> d, kh -> k, gh -> g
 */
export function normalizePahadiPhoneticToken(token: string): string {
  const latin = transliterateDevanagariToLatin(token).toLowerCase().trim();
  if (!latin) return '';

  // Normalize Pahadi genitive postpositions (ko / ku / ka -> ku)
  if (latin === 'ko' || latin === 'ka' || latin === 'ku' || latin === 'ki') {
    return 'ku';
  }

  return latin
    .replace(/[^a-z0-9]/g, '')
    .replace(/aa+/g, 'a')
    .replace(/ee+/g, 'i')
    .replace(/oo+/g, 'u')
    .replace(/ou/g, 'u')
    .replace(/au/g, 'o')
    .replace(/ai/g, 'e')
    .replace(/chh/g, 'ch')
    .replace(/sh/g, 's')
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/([a-z])\1+/g, '$1')
    // Normalize trailing 'o' / 'u' / 'a' in short Pahadi roots (e.g., roopo / roopu -> rup, pako / pakko -> pak)
    .replace(/(o|u)$/g, 'u');
}

export function tokenizePhonetic(text: string): string[] {
  const rawWords = text
    .toLowerCase()
    .split(/[\s,.\-—•/()'"!?]+/)
    .filter(Boolean);
  return rawWords.map(normalizePahadiPhoneticToken).filter((t) => t.length > 0);
}

/**
 * Checks whether a query phonetic token matches a target token via whole-word or word-prefix match
 * (Never loose internal substring matching that returns unrelated songs).
 */
function tokenMatchesPrefixOrWhole(queryToken: string, candidateToken: string): boolean {
  if (!queryToken || !candidateToken) return false;
  if (queryToken === candidateToken) return true;
  if (queryToken.length >= 2 && candidateToken.startsWith(queryToken)) return true;
  if (candidateToken.length >= 3 && queryToken.startsWith(candidateToken)) return true;
  return false;
}

/**
 * Tier 1: 0ms Phonetic & Devanagari Local Matcher across the 38-track Encyclopedia
 */
export function runSmartLocalSearch(tracks: Track[], rawQuery: string): SmartSearchMatch[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return tracks.map((track) => ({ track, score: 1 }));
  }

  const lowerRaw = trimmed.toLowerCase();
  const queryTokens = tokenizePhonetic(trimmed);
  if (queryTokens.length === 0) {
    return tracks.map((track) => ({ track, score: 1 }));
  }

  // Check if query matches an Album title
  let globalMatchedAlbumId: string | undefined;
  for (const album of ALBUMS) {
    const albumTokens = tokenizePhonetic(`${album.title} ${album.devanagariTitle}`);
    const albumHit = queryTokens.every((qt) =>
      albumTokens.some((at) => tokenMatchesPrefixOrWhole(qt, at))
    );
    if (albumHit) {
      globalMatchedAlbumId = album.id;
      break;
    }
  }

  const results: SmartSearchMatch[] = [];

  for (const track of tracks) {
    let score = 0;
    let matchedLyric: string | undefined;

    // 1. Exact Devanagari prefix/word match
    if (track.devanagariTitle.includes(trimmed)) {
      score += 140;
    }

    // 2. Title & Devanagari Title token match (whole-word or word-prefix)
    const titleTokens = tokenizePhonetic(`${track.title} ${track.devanagariTitle}`);
    const matchedTitleTokens = queryTokens.filter((qt) =>
      titleTokens.some((tt) => tokenMatchesPrefixOrWhole(qt, tt))
    );

    if (matchedTitleTokens.length === queryTokens.length) {
      score += 120;
    } else if (matchedTitleTokens.length > 0 && queryTokens.length > 1) {
      score += matchedTitleTokens.length * 35;
    }

    // 3. Artist & Album & Folk Form token match
    const metaTokens = tokenizePhonetic(
      `${track.artist} ${track.albumTitle} ${track.folkForm} ${track.region} ${track.valley} ${track.instruments.join(' ')}`
    );
    const allTokensInTitleOrMeta = queryTokens.every(
      (qt) =>
        titleTokens.some((tt) => tokenMatchesPrefixOrWhole(qt, tt)) ||
        metaTokens.some((mt) => tokenMatchesPrefixOrWhole(qt, mt))
    );

    if (allTokensInTitleOrMeta) {
      score += 85;
    }

    // 4. Lyric Line Matcher (Devanagari & Romanized & Meaning)
    const totalLines = Math.max(
      track.lyrics.devanagari.length,
      track.lyrics.romanized.length,
      track.lyrics.meaning.length
    );

    for (let i = 0; i < totalLines; i++) {
      const devLine = track.lyrics.devanagari[i] || '';
      const romLine = track.lyrics.romanized[i] || '';
      const meanLine = track.lyrics.meaning[i] || '';

      const lineTokens = tokenizePhonetic(`${devLine} ${romLine} ${meanLine}`);
      const lineMatchesAllQueryTokens = queryTokens.every((qt) =>
        lineTokens.some((lt) => tokenMatchesPrefixOrWhole(qt, lt))
      );

      if (lineMatchesAllQueryTokens || devLine.toLowerCase().includes(lowerRaw)) {
        score += 75;
        if (!matchedLyric) {
          matchedLyric = `${devLine} — "${romLine}"`;
        }
        break;
      }
    }

    // 5. Glossary word match
    for (const g of track.glossary || []) {
      const gTokens = tokenizePhonetic(`${g.word} ${g.devanagari} ${g.literal}`);
      if (queryTokens.every((qt) => gTokens.some((gt) => tokenMatchesPrefixOrWhole(qt, gt)))) {
        score += 50;
        break;
      }
    }

    if (score > 0) {
      results.push({
        track,
        score,
        matchedLyric,
        matchedAlbumId:
          globalMatchedAlbumId ||
          (tokenizePhonetic(track.albumTitle).some((at) =>
            queryTokens.some((qt) => tokenMatchesPrefixOrWhole(qt, at))
          )
            ? track.albumId
            : undefined),
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

const INVIDIOUS_INSTANCES = [
  'https://inv.thepixora.com',
  'https://invidious.nerdvpn.de',
  'https://invidious.tiekoetter.com',
];

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://pipedapi.tokhmi.xyz',
  'https://pipedapi.syncpundit.io',
];

function formatSeconds(sec: number): string {
  if (!sec || sec <= 0) return '4:05';
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function buildContextualMusicQuery(
  rawQuery: string,
  selectedLanguages?: string[]
): string {
  const q = transliterateDevanagariToLatin(rawQuery).trim();
  const hasExplicitContext =
    /pahadi|garhwali|kumaoni|jaunsari|uttarakhand|hindi|punjabi|haryanvi|english|bhojpuri|rajasthani|marathi|gujarati|bengali|tamil|telugu|malayalam|kannada|song|audio|official/i.test(
      q
    );
  if (hasExplicitContext) return q;
  const active = (selectedLanguages || []).filter(Boolean);
  if (active.length === 1) {
    const langLabel = active[0];
    return `${q} ${langLabel} official song`;
  }
  if (active.length > 1 && active.length <= 3) {
    return `${q} ${active.slice(0, 2).join(' ')} song`;
  }
  return `${q} official song`;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 3800,
  externalSignal?: AbortSignal
): Promise<Response> {
  if (externalSignal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

/**
 * Tier 2: Multi-Mirror Invidious & Piped API Race
 */
async function raceInvidiousAndPipedSearch(
  query: string,
  selectedLanguages?: string[],
  signal?: AbortSignal
): Promise<LiveYouTubeMatch[]> {
  if (signal?.aborted) return [];
  const searchQuery = buildContextualMusicQuery(query, selectedLanguages);

  const invidiousPromises = INVIDIOUS_INSTANCES.map(async (base): Promise<LiveYouTubeMatch[]> => {
    const res = await fetchWithTimeout(
      `${base}/api/v1/search?q=${encodeURIComponent(searchQuery)}&type=video`,
      3500,
      signal
    );
    if (!res.ok) throw new Error('Invidious status error');
    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) throw new Error('Empty Invidious');
    const mapped: LiveYouTubeMatch[] = items
      .filter((it: { videoId?: string }) => typeof it?.videoId === 'string' && it.videoId.length === 11)
      .slice(0, 6)
      .map((it: { videoId: string; title?: string; author?: string; lengthSeconds?: number }) => ({
        videoId: it.videoId,
        title: it.title || query,
        channel: it.author || 'Kafal FM Discovery',
        durationSeconds: Number(it.lengthSeconds) || 240,
        durationText: formatSeconds(Number(it.lengthSeconds) || 240),
        thumbnail: `https://i.ytimg.com/vi/${it.videoId}/hqdefault.jpg`,
        sourceTier: 'Invidious/Piped',
      }));
    if (mapped.length === 0) throw new Error('No valid videos');
    return mapped;
  });

  const pipedPromises = PIPED_INSTANCES.map(async (base): Promise<LiveYouTubeMatch[]> => {
    const res = await fetchWithTimeout(
      `${base}/search?q=${encodeURIComponent(searchQuery)}&filter=videos`,
      3500,
      signal
    );
    if (!res.ok) throw new Error('Piped status error');
    const data = await res.json();
    const items = data?.items || [];
    if (!Array.isArray(items) || items.length === 0) throw new Error('Empty Piped');
    const mapped: LiveYouTubeMatch[] = items
      .map((it: { url?: string; title?: string; uploaderName?: string; duration?: number }) => {
        const match = String(it.url || '').match(/v=([a-zA-Z0-9_-]{11})/);
        const videoId = match ? match[1] : '';
        if (!videoId) return null;
        const dur = Number(it.duration) || 240;
        return {
          videoId,
          title: it.title || query,
          channel: it.uploaderName || 'Kafal FM Discovery',
          durationSeconds: dur,
          durationText: formatSeconds(dur),
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          sourceTier: 'Invidious/Piped' as const,
        };
      })
      .filter(Boolean)
      .slice(0, 6) as LiveYouTubeMatch[];
    if (mapped.length === 0) throw new Error('No valid Piped videos');
    return mapped;
  });

  return Promise.any([...invidiousPromises, ...pipedPromises]);
}

/**
 * Tier 3: Server-Side & CORS-Proxy YouTube Scraper Fallback (parses ytInitialData videoRenderer)
 */
async function fallbackYouTubeScraper(
  query: string,
  selectedLanguages?: string[],
  signal?: AbortSignal
): Promise<LiveYouTubeMatch[]> {
  if (signal?.aborted) return [];
  const searchQuery = buildContextualMusicQuery(query, selectedLanguages);
  const langsParam =
    selectedLanguages && selectedLanguages.length > 0
      ? `&languages=${encodeURIComponent(selectedLanguages.join(','))}`
      : '';

  // 3A: Fast Server-side proxy endpoint (/api/yt-search)
  try {
    const serverRes = await fetchWithTimeout(
      `/api/yt-search?q=${encodeURIComponent(searchQuery)}${langsParam}`,
      4200,
      signal
    );
    if (serverRes.ok) {
      const data = await serverRes.json();
      if (Array.isArray(data?.results) && data.results.length > 0) {
        return data.results.map(
          (r: {
            videoId: string;
            title: string;
            channel: string;
            durationText: string;
            durationSeconds: number;
            thumbnail: string;
          }) => ({
            ...r,
            sourceTier: 'YouTube Scraper' as const,
          })
        );
      }
    }
  } catch {
    if (signal?.aborted) return [];
    // Proceed to AllOrigins proxy fallback
  }

  if (signal?.aborted) return [];

  // 3B: AllOrigins CORS proxy fallback
  try {
    const targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
    const proxyRes = await fetchWithTimeout(
      `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`,
      4500,
      signal
    );
    if (proxyRes.ok) {
      const payload = await proxyRes.json();
      const html = String(payload?.contents || '');
      const regex = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})".*?"title":\{"runs":\[\{"text":"([^"]+)"\}/g;
      const matches: LiveYouTubeMatch[] = [];
      const seen = new Set<string>();
      let m: RegExpExecArray | null;
      while ((m = regex.exec(html)) !== null && matches.length < 6) {
        const videoId = m[1];
        const title = m[2];
        if (!seen.has(videoId)) {
          seen.add(videoId);
          matches.push({
            videoId,
            title,
            channel: 'YouTube Music',
            durationSeconds: 245,
            durationText: '4:05',
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            sourceTier: 'YouTube Scraper',
          });
        }
      }
      if (matches.length > 0) return matches;
    }
  } catch {
    // Ignore
  }

  return [];
}

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_MAX_ENTRIES = 80;
const liveSearchCache = new Map<
  string,
  { ts: number; items: LiveYouTubeMatch[] }
>();
const suggestCache = new Map<string, { ts: number; items: string[] }>();

function getFreshCacheEntry<T>(
  cache: Map<string, { ts: number; items: T }>,
  key: string
): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > SEARCH_CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.items;
}

function setFreshCacheEntry<T>(
  cache: Map<string, { ts: number; items: T }>,
  key: string,
  items: T
) {
  if (cache.size >= SEARCH_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { ts: Date.now(), items });
}

/**
 * Combined Live YouTube Search Pipeline (Tiers 1 + 2 + 3)
 * Ensures Top-Most Live Results strictly honor active languages & non-music filters.
 * Uses a fast in-memory TTL cache so repeated/backspaced queries resolve instantaneously.
 */
export async function searchLiveYouTubeMatches(
  rawQuery: string,
  localMatches: SmartSearchMatch[],
  selectedLanguages?: string[],
  signal?: AbortSignal
): Promise<LiveYouTubeMatch[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed || signal?.aborted) return [];

  // Convert top local encyclopedia matches into immediate verified video items
  const localVerified: LiveYouTubeMatch[] = localMatches.slice(0, 6).map((m) => ({
    videoId: m.track.youtubeId,
    title:
      m.track.devanagariTitle && m.track.devanagariTitle !== m.track.title
        ? `${m.track.title} (${m.track.devanagariTitle})`
        : m.track.title,
    channel: m.track.artist,
    durationSeconds: m.track.durationSeconds,
    durationText: formatSeconds(m.track.durationSeconds),
    thumbnail: `https://i.ytimg.com/vi/${m.track.youtubeId}/hqdefault.jpg`,
    sourceTier: 'Encyclopedia Verified',
  }));

  const cacheKey = `${trimmed.toLowerCase()}::${(selectedLanguages || []).slice().sort().join(',')}`;
  const cachedRemote = getFreshCacheEntry(liveSearchCache, cacheKey);
  if (cachedRemote) {
    return mergeUniqueVideos(localVerified, cachedRemote);
  }

  const [mirrorsRes, scraperRes] = await Promise.allSettled([
    raceInvidiousAndPipedSearch(trimmed, selectedLanguages, signal),
    fallbackYouTubeScraper(trimmed, selectedLanguages, signal),
  ]);

  if (signal?.aborted) return [];

  const mirrorItems = mirrorsRes.status === 'fulfilled' ? mirrorsRes.value : [];
  const scraperItems = scraperRes.status === 'fulfilled' ? scraperRes.value : [];
  const combinedRemote = [...scraperItems, ...mirrorItems];
  if (combinedRemote.length > 0) {
    setFreshCacheEntry(liveSearchCache, cacheKey, combinedRemote);
  }

  return mergeUniqueVideos(localVerified, combinedRemote);
}

function mergeUniqueVideos(
  primary: LiveYouTubeMatch[],
  secondary: LiveYouTubeMatch[]
): LiveYouTubeMatch[] {
  const map = new Map<string, LiveYouTubeMatch>();
  // Put live discovered matches and top verified matches together without duplicates
  for (const item of [...primary.slice(0, 4), ...secondary, ...primary.slice(4)]) {
    if (item.videoId && !map.has(item.videoId)) {
      map.set(item.videoId, item);
    }
  }
  return Array.from(map.values()).slice(0, 24);
}

/**
 * Tier 4: Live Suggestions from YouTube Autocomplete via same-origin server proxy
 * (`/api/yt-suggest`), avoiding cross-origin JSONP `<script>` injection and
 * uncaught cross-origin "Script error." exceptions on rapid typing/aborts.
 */
export async function fetchYouTubeJsonpSuggestions(
  rawQuery: string,
  signal?: AbortSignal
): Promise<string[]> {
  const trimmed = rawQuery.trim();
  if (!trimmed || trimmed.length < 2 || signal?.aborted) {
    return [];
  }

  const cacheKey = trimmed.toLowerCase();
  const cached = getFreshCacheEntry(suggestCache, cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const handleAbort = () => controller.abort();
  signal?.addEventListener('abort', handleAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), 2500);

  try {
    const queryWithHint = transliterateDevanagariToLatin(trimmed);
    const res = await fetch(
      `/api/yt-suggest?q=${encodeURIComponent(queryWithHint)}`,
      { signal: controller.signal }
    );
    if (!res.ok || signal?.aborted) return [];

    const data: unknown = await res.json();
    const list =
      data && typeof data === 'object' && Array.isArray((data as { suggestions?: unknown }).suggestions)
        ? (data as { suggestions: unknown[] }).suggestions
        : [];

    const results = list
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .slice(0, 6);
    if (results.length > 0) {
      setFreshCacheEntry(suggestCache, cacheKey, results);
    }
    return results;
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', handleAbort);
  }
}

let directAudioCooldownUntil = 0;
const DIRECT_AUDIO_COOLDOWN_MS = 10 * 60 * 1000;

/**
 * Mode 1 Playback Resolver: Race Piped `/streams/{videoId}` and Invidious `/api/v1/videos/{videoId}`
 * to extract direct `.m4a` / `.webm` audio stream URLs for native `<audio>` playback.
 * Uses a 10-minute circuit breaker when all public mirrors are unreachable/blocked so mobile
 * battery and radio aren't wasted retrying dead mirrors on every track switch.
 */
export async function resolveDirectAudioStream(videoId: string): Promise<string | null> {
  if (!videoId || videoId.length !== 11) return null;
  if (Date.now() < directAudioCooldownUntil) return null;

  const pipedTasks = PIPED_INSTANCES.map(async (base): Promise<string> => {
    const res = await fetchWithTimeout(`${base}/streams/${videoId}`, 3800);
    if (!res.ok) throw new Error('Piped stream error');
    const data = await res.json();
    const audioStreams: Array<{ url?: string; mimeType?: string; bitrate?: number }> =
      data?.audioStreams || [];
    const sorted = audioStreams
      .filter((s) => s.url)
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
    if (!sorted[0]?.url) throw new Error('No Piped audio stream');
    return sorted[0].url;
  });

  const invidiousTasks = INVIDIOUS_INSTANCES.map(async (base): Promise<string> => {
    const res = await fetchWithTimeout(`${base}/api/v1/videos/${videoId}`, 3800);
    if (!res.ok) throw new Error('Invidious stream error');
    const data = await res.json();
    const adaptive: Array<{ url?: string; type?: string; bitrate?: string }> =
      data?.adaptiveFormats || [];
    const audioOnly = adaptive.filter(
      (f) => f.url && typeof f.type === 'string' && f.type.startsWith('audio/')
    );
    if (!audioOnly[0]?.url) throw new Error('No Invidious audio format');
    return audioOnly[0].url;
  });

  try {
    const url = await Promise.any([...pipedTasks, ...invidiousTasks]);
    directAudioCooldownUntil = 0;
    return url;
  } catch {
    directAudioCooldownUntil = Date.now() + DIRECT_AUDIO_COOLDOWN_MS;
    return null;
  }
}

/**
 * Global Copyright-Free Audio Search across Openverse (Jamendo/Freesound/Wikimedia),
 * Internet Archive Open Music, and Wikimedia Commons.
 * Works globally for any song, instrument, or genre — not limited to YouTube.
 */
function formatDurationLabel(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export async function searchGlobalCopyrightFreeMusic(
  rawQuery: string,
  signal?: AbortSignal
): Promise<GlobalFreeTrackMatch[]> {
  const trimmed = transliterateDevanagariToLatin(rawQuery).trim();
  if (!trimmed || trimmed.length < 2 || signal?.aborted) return [];

  const [apiRes, clientRes] = await Promise.allSettled([
    (async () => {
      const res = await fetchWithTimeout(
        `/api/global-free-search?q=${encodeURIComponent(trimmed)}`,
        5000,
        signal
      );
      if (!res.ok) return [] as GlobalFreeTrackMatch[];
      const data = await res.json();
      return Array.isArray(data?.results)
        ? (data.results as GlobalFreeTrackMatch[])
        : [];
    })(),
    searchCopyrightFreeCatalog(trimmed),
  ]);

  if (signal?.aborted) return [];

  const apiMatches = apiRes.status === 'fulfilled' ? apiRes.value : [];
  const clientTracks = clientRes.status === 'fulfilled' ? clientRes.value : [];

  const mappedClient: GlobalFreeTrackMatch[] = clientTracks
    .filter((t) => Boolean(t.audioUrl))
    .map((t) => {
      const kind = getTrackAudioSourceKind(t);
      const sourceName: GlobalFreeTrackMatch['sourceName'] =
        kind === 'audius'
          ? 'Audius'
          : kind === 'archive'
            ? 'Internet Archive'
            : 'CC0 Starter';
      return {
        id: t.id,
        title: t.title,
        artist: t.artist,
        audioUrl: t.audioUrl!,
        durationSeconds: t.durationSeconds || 210,
        durationText: formatDurationLabel(t.durationSeconds || 210),
        license: t.license || 'CC-BY',
        licenseUrl: t.licenseUrl,
        sourceName,
        sourceUrl: t.sourceUrl || 'https://audius.co',
        thumbnail: t.thumbnailUrl,
      };
    });

  const merged: GlobalFreeTrackMatch[] = [];
  const seen = new Set<string>();
  for (const item of [...mappedClient, ...apiMatches]) {
    if (!item?.audioUrl || seen.has(item.audioUrl)) continue;
    seen.add(item.audioUrl);
    merged.push(item);
  }
  return merged;
}

export interface ArtistCatalogSearchResult {
  youtubeResults: LiveYouTubeMatch[];
  openAudioResults: GlobalFreeTrackMatch[];
}

/**
 * Fetches all possible songs for an artist and/or in-artist search query
 * across multi-query YouTube search and Openverse copyright-free audio.
 */
export async function fetchAllSongsByArtist(options: {
  artistName: string;
  region?: string;
  searchQuery?: string;
  keywords?: string[];
  deep?: boolean;
}): Promise<ArtistCatalogSearchResult> {
  const params = new URLSearchParams();
  if (options.artistName) params.set('artist', options.artistName);
  if (options.region) params.set('region', options.region);
  if (options.searchQuery?.trim()) {
    params.set(
      'q',
      transliterateDevanagariToLatin(options.searchQuery.trim())
    );
  }
  if (options.keywords && options.keywords.length > 0) {
    params.set('keywords', options.keywords.join(','));
  }
  if (options.deep) params.set('deep', '1');

  try {
    const res = await fetchWithTimeout(
      `/api/artist-songs?${params.toString()}`,
      7500
    );
    if (!res.ok) {
      return { youtubeResults: [], openAudioResults: [] };
    }
    const data = await res.json();
    const youtubeResults: LiveYouTubeMatch[] = Array.isArray(data?.youtubeResults)
      ? data.youtubeResults.map(
          (r: {
            videoId: string;
            title: string;
            channel: string;
            durationText: string;
            durationSeconds: number;
            thumbnail: string;
          }) => ({
            ...r,
            sourceTier: 'YouTube Scraper' as const,
          })
        )
      : [];
    const openAudioResults: GlobalFreeTrackMatch[] = Array.isArray(
      data?.openAudioResults
    )
      ? data.openAudioResults
      : [];

    return { youtubeResults, openAudioResults };
  } catch {
    return { youtubeResults: [], openAudioResults: [] };
  }
}

const verifiedVideoCache = new Map<string, string>();

export interface PlayableYouTubeCandidate {
  videoId: string;
  title?: string;
  channel?: string;
  thumbnail?: string;
}

/**
 * Validates a videoId for public YouTube embeddability and resolves the top
 * playable result for the given query/artist if broken, restricted, or when forceSearch is true.
 */
export async function resolvePlayableYouTubeVideo(options: {
  videoId?: string;
  title: string;
  artist: string;
  searchQuery?: string;
  excludeIds?: string[];
  forceSearch?: boolean;
  exact?: boolean;
}): Promise<{
  playableVideoId: string | null;
  recovered: boolean;
  candidates: PlayableYouTubeCandidate[];
}> {
  const {
    videoId,
    title,
    artist,
    searchQuery,
    excludeIds = [],
    forceSearch = false,
    exact = false,
  } = options;
  const excludeSet = new Set(excludeIds);

  if (
    !forceSearch &&
    videoId &&
    !excludeSet.has(videoId) &&
    verifiedVideoCache.has(videoId)
  ) {
    const cached = verifiedVideoCache.get(videoId)!;
    if (!excludeSet.has(cached)) {
      return {
        playableVideoId: cached,
        recovered: cached !== videoId,
        candidates: [],
      };
    }
  }

  const expectedTitle = transliterateDevanagariToLatin(title || '').trim();
  const expectedArtist = transliterateDevanagariToLatin(artist || '').trim();
  const rawSearch = searchQuery?.trim()
    ? searchQuery.trim()
    : `${artist} ${title} official audio`.trim();
  const queryText = transliterateDevanagariToLatin(rawSearch);

  const params = new URLSearchParams();
  if (videoId) params.set('videoId', videoId);
  if (queryText) params.set('q', queryText);
  if (expectedTitle) params.set('title', expectedTitle);
  if (expectedArtist) params.set('artist', expectedArtist);
  if (excludeIds.length > 0) params.set('exclude', excludeIds.join(','));
  if (forceSearch) params.set('forceSearch', '1');
  if (exact || Boolean(searchQuery?.trim())) params.set('exact', '1');

  try {
    const res = await fetchWithTimeout(
      `/api/yt-resolve-playable?${params.toString()}`,
      6000
    );
    if (res.ok) {
      const data = await res.json();
      const resolvedId: string | null = data?.playableVideoId || null;
      const candidates: PlayableYouTubeCandidate[] = Array.isArray(data?.candidates)
        ? data.candidates
        : [];
      if (resolvedId && !excludeSet.has(resolvedId)) {
        if (!forceSearch) {
          if (videoId) verifiedVideoCache.set(videoId, resolvedId);
          verifiedVideoCache.set(resolvedId, resolvedId);
        }
        return {
          playableVideoId: resolvedId,
          recovered: Boolean(data?.recovered),
          candidates,
        };
      }
    }
  } catch {
    // Fall through to Piped client fallback
  }

  // Client-side Piped fallback if backend YouTube resolution failed
  if (queryText) {
    const titleWords = expectedTitle
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    try {
      const pipedResults = await Promise.any(
        PIPED_INSTANCES.map(async (base) => {
          const r = await fetchWithTimeout(
            `${base}/search?q=${encodeURIComponent(queryText)}&filter=videos`,
            3200
          );
          if (!r.ok) throw new Error('Piped search HTTP error');
          const json = await r.json();
          const items: Array<{
            url?: string;
            title?: string;
            uploaderName?: string;
            thumbnail?: string;
          }> = Array.isArray(json?.items) ? json.items : [];
          const candidates: PlayableYouTubeCandidate[] = [];
          for (const it of items) {
            const m = String(it?.url || '').match(/v=([a-zA-Z0-9_-]{11})/);
            const id = m ? m[1] : '';
            if (!id || excludeSet.has(id)) continue;
            const ytTitleLower = (it.title || '').toLowerCase();
            if (
              titleWords.length > 0 &&
              !titleWords.some((w) => ytTitleLower.includes(w))
            ) {
              continue;
            }
            candidates.push({
              videoId: id,
              title: it.title,
              channel: it.uploaderName,
              thumbnail: it.thumbnail,
            });
          }
          if (candidates.length === 0) throw new Error('No Piped candidates');
          return candidates;
        })
      );
      if (pipedResults.length > 0) {
        return {
          playableVideoId: pipedResults[0].videoId,
          recovered: pipedResults[0].videoId !== videoId,
          candidates: pipedResults,
        };
      }
    } catch {
      // No Piped candidates found
    }
  }

  return {
    playableVideoId: videoId && !excludeSet.has(videoId) ? videoId : null,
    recovered: false,
    candidates: [],
  };
}

export interface AutoSyncDiscoveredShow {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSeconds: number;
  thumbnail: string;
  description?: string;
  category:
    | 'Podcast'
    | 'Artist Interview'
    | 'Cultural Storytelling'
    | 'Folklore / Jagar'
    | 'Recorded Radio';
  region: 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'All';
  queryUsed: string;
}

export interface AutoSyncFeedResult {
  syncedAt: string;
  songs: LiveYouTubeMatch[];
  shows: AutoSyncDiscoveredShow[];
}

export async function fetchYouTubeVideoDescription(
  videoId: string
): Promise<{ description: string; lengthSeconds: number; author: string }> {
  if (!videoId || videoId.length !== 11) {
    return { description: '', lengthSeconds: 0, author: '' };
  }
  try {
    const res = await fetchWithTimeout(
      `/api/yt-video-details?videoId=${encodeURIComponent(videoId)}`,
      5500
    );
    if (!res.ok) return { description: '', lengthSeconds: 0, author: '' };
    const data = await res.json();
    return {
      description: typeof data?.description === 'string' ? data.description : '',
      lengthSeconds:
        typeof data?.lengthSeconds === 'number' ? data.lengthSeconds : 0,
      author: typeof data?.author === 'string' ? data.author : '',
    };
  } catch {
    return { description: '', lengthSeconds: 0, author: '' };
  }
}

/**
 * Autonomous Auto-Sync & Live Discovery Engine
 * Discovers and syncs fresh 2026 songs and shows strictly scoped to the user's selected languages.
 */
export async function fetchAutoSyncDiscoveryFeed(options?: {
  query?: string;
  artist?: string;
  artists?: string[];
  region?: string;
  languages?: string[];
  year?: number;
  force?: boolean;
}): Promise<AutoSyncFeedResult> {
  const params = new URLSearchParams();
  if (options?.query) params.set('q', transliterateDevanagariToLatin(options.query));
  if (options?.artist) params.set('artist', options.artist);
  if (options?.artists && options.artists.length > 0) {
    params.set('artists', options.artists.join(','));
  }
  if (options?.region) params.set('region', options.region);
  if (options?.languages && options.languages.length > 0) {
    params.set('languages', options.languages.join(','));
  }
  if (options?.year) params.set('year', String(options.year));
  if (options?.force) params.set('force', '1');

  try {
    const res = await fetchWithTimeout(
      `/api/auto-sync-feed?${params.toString()}`,
      7500
    );
    if (!res.ok) {
      return { syncedAt: new Date().toISOString(), songs: [], shows: [] };
    }
    const data = await res.json();
    const songs: LiveYouTubeMatch[] = Array.isArray(data?.songs)
      ? data.songs.map(
          (s: {
            videoId: string;
            title: string;
            channel: string;
            durationText: string;
            durationSeconds: number;
            thumbnail: string;
            publishedAt?: number;
            releaseDate?: string;
            releaseYear?: string;
            languageId?: string;
          }) => ({
            ...s,
            sourceTier: 'YouTube Scraper' as const,
          })
        )
      : [];
    const shows: AutoSyncDiscoveredShow[] = Array.isArray(data?.shows)
      ? data.shows
      : [];
    return {
      syncedAt: data?.syncedAt || new Date().toISOString(),
      songs,
      shows,
    };
  } catch {
    return { syncedAt: new Date().toISOString(), songs: [], shows: [] };
  }
}



