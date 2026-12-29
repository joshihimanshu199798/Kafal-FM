import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'node:dns/promises';
import net from 'node:net';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a === 127) return true; // Loopback 127.0.0.0/8
    if (a === 169 && b === 254) return true; // Link-local & cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // Benchmark 198.18.0.0/15
    if (a >= 224) return true; // Multicast & reserved 224.0.0.0+
    return false;
  }

  if (net.isIPv6(clean)) {
    const normalized = clean.split('%')[0];
    if (normalized === '::' || normalized === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIPv4(mapped)) {
        return isPrivateOrReservedIp(mapped);
      }
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateOrReservedIp(v4);
        }
      }
      return true;
    }
    const firstHextet = parseInt(normalized.split(':')[0] || '0', 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // Link-local fe80::/10
    if ((firstHextet & 0xff00) === 0xff00) return true; // Multicast ff00::/8
    return false;
  }

  return true;
}

function sanitizeHttpUrlString(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('INVALID_URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('MALFORMED_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('UNSUPPORTED_PROTOCOL');
  }
  if (parsed.username || parsed.password) {
    throw new Error('HOST_NOT_PERMITTED');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('HOST_NOT_PERMITTED');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('HOST_NOT_PERMITTED');
    }
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('DNS_LOOKUP_FAILED');
  }

  if (!records || records.length === 0) {
    throw new Error('DNS_LOOKUP_FAILED');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('HOST_NOT_PERMITTED');
    }
  }

  return parsed;
}

async function fetchSafeExternalUrl(
  rawUrl: string,
  options: {
    headers?: Record<string, string>;
    signal?: AbortSignal;
    maxRedirects?: number;
  } = {}
): Promise<{ response: Response; finalUrl: URL }> {
  const maxRedirects = options.maxRedirects ?? 3;
  let currentUrl = await assertSafePublicUrl(rawUrl);

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const res = await fetch(currentUrl.toString(), {
      signal: options.signal,
      redirect: 'manual',
      headers: options.headers,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === maxRedirects) {
        throw new Error('TOO_MANY_REDIRECTS');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextUrl);
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error('TOO_MANY_REDIRECTS');
}

async function readResponseBufferWithLimit(
  response: Response,
  maxBytes: number
): Promise<Buffer> {
  const contentLengthHeader = response.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
  }

  if (!response.body) {
    const arr = await response.arrayBuffer();
    if (arr.byteLength > maxBytes) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
    return Buffer.from(arr);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error('PAYLOAD_TOO_LARGE');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total);
}

const ALLOWED_PROXY_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractJsonBlock(rawText: string): Record<string, unknown> | null {
  if (!rawText) return null;
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : rawText.trim();
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export interface ServerYouTubeResult {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSeconds: number;
  thumbnail: string;
  description?: string;
  publishedAt?: number;
  releaseDate?: string;
  releaseYear?: string;
  languageId?: string;
}

function parseDurationTextToSeconds(text: string): number {
  if (!text) return 240;
  const parts = text.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 240;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 240;
}

const MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const SERVER_COMPILATION_SPAM_RE =
  /(ਸਬਸਕ੍ਰਾਈਬ|\b(subscribe|vibe\s*song|chakma|dj\s*remix|whatsapp\s*status|status|cover\s*song|slowed\s*and\s*reverb|8d\s*audio|sale|mobile\s*offers?|fair\s*compare|unboxing|review|trailer|teaser|shorts|#shorts|mashup|juke\s*box|video\s+jukebox|audio\s+jukebox|non[\s-]?stop|nonstop|back[\s-]?to[\s-]?back|full\s+album|playlist\s*\d*|top\s*\d+|trending\s+songs?(?:\s*20\d{2})?|latest\s+romantic\s+songs?|best\s+of\s+(?:20\d{2}|all\s+time|\d+)|mega\s*mix|medley|lofi\s*mix|all\s+songs\s+of|1\s*hour|30\s*min(?:utes)?\s+of|superhit\s+songs?\s+collection|evergreen\s+hits?\s+collection|audio\s+collection|sponsored|flipkart|amazon\s*deal|price\s*drop|buying\s*guide|smartphone\s*compare|gadget\s*review|discount\s*offer|giveaway)\b|(?:video\s+jukebox|latest\s+romantic\s+songs|trending\s+songs)\s*(?:feat|pl|\.{2,}|…))/i;

const SERVER_REMASTER_OR_PROMO_RE =
  /\b(?:[48]k\s*(?:uhd\s*)?(?:video\s*song|video|remaster)|remastered|teaser|trailer|promo|on\s+dooh|dialogues?|sale|mobile\s*offers?|fair\s*compare|unboxing|review|shorts)\b/i;

const SERVER_VERIFIED_OFFICIAL_LABELS = [
  'T-Series',
  'YRF',
  'Sony Music India',
  'Zee Music Company',
  'Tips Official',
  'Saregama',
  'Speed Records',
  'White Hill Music',
  'Desi Melodies',
  'Warner Music India',
  'Universal Music India',
  'Mass Appeal India',
  'Rehaan Records',
];

const SERVER_VERIFIED_LABEL_RE =
  /\b(?:t[\s-]*series|yrf|yash\s*raj\s*films|sony\s*music(?:\s*india)?|zee\s*music(?:\s*company)?|tips\s*(?:official|music)?|saregama|speed\s*records|white\s*hill\s*music|desi\s*melodies|warner\s*music(?:\s*india)?|universal\s*music(?:\s*india)?|mass\s*appeal(?:\s*india)?|rehaan\s*records|pandavaas(?:\s*creations)?|himalayan\s*films|geet\s*mp3|single\s*track\s*studios|desi\s*music\s*factory|times\s*music|republic\s*records|interscope|island\s*records|columbia\s*records|atlantic\s*records|xo\s*records|vevo)\b|\s-\s*topic$/i;

const SERVER_VERIFIED_CHART_ARTIST_NAMES = [
  'arijit singh',
  'pritam',
  'shreya ghoshal',
  'anuv jain',
  'aditya rikhari',
  'diljit dosanjh',
  'jubin nautiyal',
  'vishal-shekhar',
  'vishal shekhar',
  'atif aslam',
  'king',
  'darshan raval',
  'sachet-parampara',
  'karan aujla',
  'shubh',
  'ap dhillon',
  'talwiinder',
  'arjan dhillon',
  'sidhu moose wala',
  'ammy virk',
  'guru randhawa',
  'b praak',
  'harrdy sandhu',
  'parmish verma',
  'dhanda nyoliwala',
  'masoom sharma',
  'banjaare',
  'vikram sarkar',
  'mitta ror',
  'bintu pabra',
  'ajay hooda',
  'kd desirock',
  'gulzaar chhaniwala',
  'pranjal dahiya',
  'narendra singh negi',
  'pritam bhartwan',
  'pawandeep rajan',
  'pandavaas',
  'meena rana',
  'inder arya',
  'b.k. samant',
  'bk samant',
  'kishan mahipal',
  'gajendra rana',
  'the weeknd',
  'sabrina carpenter',
  'djo',
  'billie eilish',
  'bruno mars',
  'taylor swift',
  'post malone',
  'dua lipa',
];

function isCleanSingleSongResult(item: ServerYouTubeResult): boolean {
  if (!item || !item.videoId || !item.title) return false;
  if (SERVER_COMPILATION_SPAM_RE.test(item.title)) return false;
  if (SERVER_REMASTER_OR_PROMO_RE.test(item.title)) return false;
  if (item.channel && SERVER_COMPILATION_SPAM_RE.test(item.channel)) return false;
  if (item.durationSeconds > 480 || item.durationSeconds < 45) return false;
  return true;
}

function isVerifiedArtistOrLabelResult(
  item: ServerYouTubeResult,
  requestedArtists: string[] = []
): boolean {
  const channel = (item.channel || '').trim();
  const title = (item.title || '').trim();
  if (!channel && !title) return false;
  if (SERVER_VERIFIED_LABEL_RE.test(channel) || SERVER_VERIFIED_LABEL_RE.test(title)) {
    return true;
  }
  const hay = `${channel} ${title}`.toLowerCase();
  for (const name of requestedArtists) {
    const clean = name.trim().toLowerCase();
    if (clean.length >= 3 && hay.includes(clean)) {
      return true;
    }
  }
  for (const chartArtist of SERVER_VERIFIED_CHART_ARTIST_NAMES) {
    if (hay.includes(chartArtist)) {
      return true;
    }
  }
  return false;
}

function parseRelativeYouTubeTime(
  publishedText?: string,
  titleHint?: string
): { publishedAt?: number; releaseDate?: string; releaseYear?: string } {
  const now = Date.now();
  const clean = (publishedText || '').trim().toLowerCase();
  const m = clean.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (m) {
    const qty = Number(m[1]);
    const unit = m[2];
    const msPerUnit: Record<string, number> = {
      second: 1000,
      minute: 60 * 1000,
      hour: 60 * 60 * 1000,
      day: 24 * 60 * 60 * 1000,
      week: 7 * 24 * 60 * 60 * 1000,
      month: 30 * 24 * 60 * 60 * 1000,
      year: 365 * 24 * 60 * 60 * 1000,
    };
    const ts = Math.max(0, now - qty * (msPerUnit[unit] || 0));
    const dt = new Date(ts);
    return {
      publishedAt: ts,
      releaseDate: dt.toISOString(),
      releaseYear: String(dt.getUTCFullYear()),
    };
  }
  const combinedHint = `${publishedText || ''} ${titleHint || ''}`;
  const monthYearMatch = combinedHint.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*,?\s*(19[6-9]\d|20[0-2]\d)\b/i
  );
  if (monthYearMatch) {
    const monthKey = monthYearMatch[1].toLowerCase();
    const monthIdx = MONTH_INDEX_MAP[monthKey] ?? 5;
    const yr = Number(monthYearMatch[2]);
    const dt = new Date(Date.UTC(yr, monthIdx, 15));
    return {
      publishedAt: dt.getTime(),
      releaseDate: dt.toISOString(),
      releaseYear: String(yr),
    };
  }
  const explicitYear = (titleHint || '').match(/\b(19[6-9]\d|20[0-2]\d)\b/);
  if (explicitYear) {
    const yr = Number(explicitYear[1]);
    const dt = new Date(Date.UTC(yr, 5, 15));
    return {
      publishedAt: dt.getTime(),
      releaseDate: dt.toISOString(),
      releaseYear: String(yr),
    };
  }
  return {};
}

function parseYtInitialDataHtml(
  html: string,
  maxResults = 32
): ServerYouTubeResult[] {
  const results: ServerYouTubeResult[] = [];
  const seen = new Set<string>();
  const marker = 'var ytInitialData = ';
  const idx = html.indexOf(marker);
  if (idx === -1) return results;

  const startBrace = html.indexOf('{', idx);
  const endScript = html.indexOf(';</script>', startBrace);
  if (startBrace === -1 || endScript === -1) return results;

  try {
    const jsonStr = html.slice(startBrace, endScript);
    const data = JSON.parse(jsonStr);
    const contents =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
        ?.sectionListRenderer?.contents || [];

    const pushRenderer = (v: {
      videoId?: string;
      title?: { runs?: Array<{ text?: string }>; simpleText?: string };
      ownerText?: { runs?: Array<{ text?: string }> };
      longBylineText?: { runs?: Array<{ text?: string }> };
      shortBylineText?: { runs?: Array<{ text?: string }> };
      lengthText?: { simpleText?: string; runs?: Array<{ text?: string }> };
      publishedTimeText?: { simpleText?: string; runs?: Array<{ text?: string }> };
      descriptionSnippet?: { runs?: Array<{ text?: string }> };
      detailedMetadataSnippets?: Array<{
        snippetText?: { runs?: Array<{ text?: string }> };
      }>;
    }) => {
      if (!v || !v.videoId || typeof v.videoId !== 'string') return;
      if (seen.has(v.videoId)) return;
      seen.add(v.videoId);

      const title =
        v.title?.runs?.[0]?.text ||
        v.title?.simpleText ||
        'Music Track';
      const channel =
        v.ownerText?.runs?.[0]?.text ||
        v.longBylineText?.runs?.[0]?.text ||
        v.shortBylineText?.runs?.[0]?.text ||
        'Official Music';
      const durationText =
        v.lengthText?.simpleText ||
        v.lengthText?.runs?.[0]?.text ||
        '4:10';
      const durationSeconds = parseDurationTextToSeconds(durationText);
      const publishedText =
        v.publishedTimeText?.simpleText ||
        v.publishedTimeText?.runs?.[0]?.text ||
        '';
      const parsedDate = parseRelativeYouTubeTime(publishedText, title);
      const snippetRuns =
        v.detailedMetadataSnippets?.[0]?.snippetText?.runs ||
        v.descriptionSnippet?.runs ||
        [];
      const description = snippetRuns
        .map((r) => r?.text || '')
        .join('')
        .replace(/\s+/g, ' ')
        .trim();

      results.push({
        videoId: v.videoId,
        title,
        channel,
        durationText,
        durationSeconds,
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        description: description || undefined,
        ...parsedDate,
      });
    };

    for (const section of contents) {
      const items = section?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        if (item?.videoRenderer) {
          pushRenderer(item.videoRenderer);
        } else if (item?.shelfRenderer?.content?.verticalListRenderer?.items) {
          for (const sub of item.shelfRenderer.content.verticalListRenderer.items) {
            if (sub?.videoRenderer) pushRenderer(sub.videoRenderer);
          }
        }
        if (results.length >= maxResults) break;
      }
      if (results.length >= maxResults) break;
    }
  } catch {
    // Ignore parse error
  }
  return results;
}

async function fetchYouTubeSearchResults(
  rawQ: string,
  maxResults = 25
): Promise<ServerYouTubeResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(rawQ)}&hl=en`;
    const response = await fetch(ytUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
      },
    });
    if (!response.ok) return [];
    const html = await response.text();
    return parseYtInitialDataHtml(html, maxResults);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  const ytSearchCache = new Map<string, { expiresAt: number; results: ServerYouTubeResult[] }>();
  const saavnSearchCache = new Map<string, { expiresAt: number; payload: { data: { results: unknown[] } } }>();
  const YT_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
  const SAAVN_CACHE_TTL_MS = 15 * 60 * 1000;

  const setBoundedCache = <T,>(map: Map<string, T>, key: string, value: T, max = 500) => {
    map.set(key, value);
    if (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
  };

  // Fast Server-Side YouTube Search Proxy (parses ytInitialData videoRenderer objects)
  app.get('/api/yt-search', async (req, res) => {
    const rawQ = String(req.query.q || '').trim().slice(0, 180);
    const limit = Math.min(40, Math.max(8, Number(req.query.limit) || 24));
    if (!rawQ) {
      res.json({ results: [] });
      return;
    }

    const cacheKey = `${rawQ.toLowerCase()}::${limit}`;
    const hit = ytSearchCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      res.json({ results: hit.results });
      return;
    }

    const results = await fetchYouTubeSearchResults(rawQ, limit);
    if (results.length > 0) {
      setBoundedCache(ytSearchCache, cacheKey, { expiresAt: Date.now() + YT_CACHE_TTL_MS, results });
    }
    res.json({ results });
  });

  // Fast Server-Side JioSaavn Search Proxy (uses official api.php + song.generateAuthToken -> CORS-enabled aac.saavncdn.com)
  app.get('/api/jiosaavn-search', async (req, res) => {
    const rawQ = String(req.query.query || req.query.q || '').trim().slice(0, 180);
    const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 8));
    if (!rawQ) {
      res.json({ data: { results: [] } });
      return;
    }

    const saavnCacheKey = `${rawQ.toLowerCase()}::${limit}`;
    const saavnHit = saavnSearchCache.get(saavnCacheKey);
    if (saavnHit && saavnHit.expiresAt > Date.now()) {
      res.json(saavnHit.payload);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const searchUrl =
        `https://www.jiosaavn.com/api.php?__call=search.getResults` +
        `&q=${encodeURIComponent(rawQ)}&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=${limit}`;
      const upstream = await fetch(searchUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/json, text/plain, */*',
        },
      });
      if (!upstream.ok) {
        res.json({ data: { results: [] } });
        return;
      }

      const json = (await upstream.json()) as {
        results?: Array<{
          id?: string;
          title?: string;
          subtitle?: string;
          image?: string;
          language?: string;
          year?: string;
          more_info?: {
            music?: string;
            album?: string;
            duration?: string | number;
            encrypted_media_url?: string;
            '320kbps'?: string;
            artistMap?: {
              primary_artists?: Array<{ name?: string }>;
            };
          };
        }>;
      };

      const rows = Array.isArray(json?.results) ? json.results.slice(0, Math.min(limit, 6)) : [];

      const enriched = await Promise.all(
        rows.map(async (item) => {
          const enc = item.more_info?.encrypted_media_url?.trim();
          if (!enc) return null;

          let basePath = '';
          const tokenCtrl = new AbortController();
          const tokenTimer = setTimeout(() => tokenCtrl.abort(), 2400);
          try {
            const authResp = await fetch(
              `https://www.jiosaavn.com/api.php?__call=song.generateAuthToken` +
                `&url=${encodeURIComponent(enc)}&bitrate=320&api_version=4&_format=json&ctx=web6dot0&_marker=0`,
              {
                signal: tokenCtrl.signal,
                headers: {
                  'User-Agent':
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
                  Accept: 'application/json',
                },
              }
            );
            if (!authResp.ok) return null;
            const authJson = (await authResp.json()) as { auth_url?: string };
            const rawAuthUrl = String(authJson?.auth_url || '').trim();
            if (!rawAuthUrl) return null;
            basePath = rawAuthUrl
              .split('?')[0]
              .replace(/^http:\/\//i, 'https://')
              .replace(/\/\/web\.saavncdn\.com\//i, '//aac.saavncdn.com/');
          } catch {
            return null;
          } finally {
            clearTimeout(tokenTimer);
          }

          if (!basePath || !basePath.includes('aac.saavncdn.com')) return null;

          const makeQualityUrl = (kbps: string) =>
            basePath.replace(/_(?:12|48|96|160|320)\.mp4$/i, `_${kbps}.mp4`);

          const rawImg = String(item.image || '')
            .replace(/^http:\/\//i, 'https://')
            .trim();
          const img500 = rawImg.replace(/-(?:50x50|150x150)\./i, '-500x500.');
          const img150 = rawImg.replace(/-(?:50x50|500x500)\./i, '-150x150.');

          const primaryArtistsArr = Array.isArray(item.more_info?.artistMap?.primary_artists)
            ? item.more_info!.artistMap!.primary_artists!.map((a) => ({
                name: String(a?.name || '').trim(),
              })).filter((a) => Boolean(a.name))
            : [];

          const fallbackArtist = String(
            item.more_info?.music ||
              String(item.subtitle || '').split(' - ')[0] ||
              ''
          ).trim();

          return {
            id: String(item.id || ''),
            name: String(item.title || ''),
            title: String(item.title || ''),
            duration: Number(item.more_info?.duration || 0) || 0,
            language: String(item.language || ''),
            year: String(item.year || ''),
            album: item.more_info?.album ? { name: String(item.more_info.album) } : undefined,
            primaryArtists:
              primaryArtistsArr.length > 0
                ? primaryArtistsArr.map((a) => a.name).join(', ')
                : fallbackArtist,
            artists: {
              primary:
                primaryArtistsArr.length > 0
                  ? primaryArtistsArr
                  : fallbackArtist
                    ? [{ name: fallbackArtist }]
                    : [],
            },
            image: rawImg
              ? [
                  { quality: '150x150', url: img150 },
                  { quality: '500x500', url: img500 },
                ]
              : [],
            downloadUrl: [
              { quality: '96kbps', url: makeQualityUrl('96') },
              { quality: '160kbps', url: makeQualityUrl('160') },
              { quality: '320kbps', url: makeQualityUrl('320') },
            ],
          };
        })
      );

      const payload = { data: { results: enriched.filter(Boolean) } };
      if (payload.data.results.length > 0) {
        setBoundedCache(saavnSearchCache, saavnCacheKey, {
          expiresAt: Date.now() + SAAVN_CACHE_TTL_MS,
          payload,
        });
      }
      res.json(payload);
    } catch {
      res.json({ data: { results: [] } });
    } finally {
      clearTimeout(timer);
    }
  });

  // Same-origin YouTube Autocomplete Suggestions Proxy (replaces unsafe cross-origin JSONP <script> tags)
  app.get('/api/yt-suggest', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    if (rawQ.length < 2) {
      res.json({ suggestions: [] });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const upstream = await fetch(
        `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(rawQ)}`,
        {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
          },
        }
      );
      if (!upstream.ok) {
        res.json({ suggestions: [] });
        return;
      }

      const data: unknown = await upstream.json();
      const rawList = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
      const suggestions = rawList
        .map((entry: unknown) =>
          (Array.isArray(entry) ? String(entry[0] ?? '') : String(entry ?? '')).trim().slice(0, 120)
        )
        .filter(Boolean)
        .slice(0, 6);

      res.json({ suggestions });
    } catch {
      res.json({ suggestions: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // ---------------------------------------------------------------------------
  // Free Recommendation Enrichment Proxies (7-day server cache, CORS-safe, zero keys)
  // - Deezer public API (no key): related artists & artist top tracks
  // - iTunes Search/Lookup API (no key): album full track lists
  // ---------------------------------------------------------------------------
  const RECO_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const recoEnrichCache = new Map<string, { timestamp: number; payload: unknown }>();

  const readRecoCache = (key: string): unknown | null => {
    const entry = recoEnrichCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp > RECO_CACHE_TTL_MS) {
      recoEnrichCache.delete(key);
      return null;
    }
    return entry.payload;
  };

  const writeRecoCache = (key: string, payload: unknown): void => {
    if (recoEnrichCache.size > 800) {
      const oldest = recoEnrichCache.keys().next().value;
      if (oldest) recoEnrichCache.delete(oldest);
    }
    recoEnrichCache.set(key, { timestamp: Date.now(), payload });
  };

  const sanitizeQueryParam = (val: unknown, maxLen = 120): string =>
    String(val ?? '')
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, maxLen);

  app.get('/api/reco/deezer-artist', async (req, res) => {
    const name = sanitizeQueryParam(req.query.name, 100);
    if (!name || name.length < 2) {
      res.json({ artist: null, relatedArtists: [], topTracks: [] });
      return;
    }
    const cacheKey = `dz-art:${name.toLowerCase()}`;
    const cached = readRecoCache(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const searchUrl = `https://api.deezer.com/search/artist?q=${encodeURIComponent(
        name
      )}&limit=3`;
      const sRes = await fetch(searchUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KafalFM/2.6 (Recommendation-Enrich)' },
      });
      if (!sRes.ok) {
        res.json({ artist: null, relatedArtists: [], topTracks: [], transientError: true });
        return;
      }
      const sJson = (await sRes.json()) as {
        data?: Array<{
          id?: number;
          name?: string;
          picture_medium?: string;
          picture_big?: string;
          nb_fan?: number;
        }>;
      };
      const first = Array.isArray(sJson?.data) ? sJson.data[0] : null;
      if (!first?.id) {
        const empty = { artist: null, relatedArtists: [], topTracks: [] };
        writeRecoCache(cacheKey, empty);
        res.json(empty);
        return;
      }

      const artistId = Math.floor(Number(first.id));
      const [relRes, topRes] = await Promise.allSettled([
        fetch(`https://api.deezer.com/artist/${artistId}/related?limit=12`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'KafalFM/2.6 (Recommendation-Enrich)' },
        }),
        fetch(`https://api.deezer.com/artist/${artistId}/top?limit=10`, {
          signal: controller.signal,
          headers: { 'User-Agent': 'KafalFM/2.6 (Recommendation-Enrich)' },
        }),
      ]);

      let relatedArtists: Array<{ name: string; imageUrl?: string; fans?: number }> = [];
      if (relRes.status === 'fulfilled' && relRes.value.ok) {
        const rJson = (await relRes.value.json()) as {
          data?: Array<{ name?: string; picture_medium?: string; nb_fan?: number }>;
        };
        relatedArtists = (rJson?.data || [])
          .filter((a) => typeof a?.name === 'string' && a.name.trim().length > 0)
          .slice(0, 12)
          .map((a) => ({
            name: String(a.name).trim(),
            imageUrl: typeof a.picture_medium === 'string' ? a.picture_medium : undefined,
            fans: typeof a.nb_fan === 'number' ? a.nb_fan : undefined,
          }));
      }

      let topTracks: Array<{
        title: string;
        artist: string;
        albumTitle?: string;
        durationSeconds?: number;
        coverUrl?: string;
      }> = [];
      if (topRes.status === 'fulfilled' && topRes.value.ok) {
        const tJson = (await topRes.value.json()) as {
          data?: Array<{
            title?: string;
            duration?: number;
            artist?: { name?: string };
            album?: { title?: string; cover_medium?: string; cover_big?: string };
          }>;
        };
        topTracks = (tJson?.data || [])
          .filter((t) => typeof t?.title === 'string' && t.title.trim().length > 0)
          .slice(0, 10)
          .map((t) => ({
            title: String(t.title).trim(),
            artist: String(t.artist?.name || first.name || name).trim(),
            albumTitle: typeof t.album?.title === 'string' ? t.album.title : undefined,
            durationSeconds:
              typeof t.duration === 'number' && t.duration > 0 ? t.duration : undefined,
            coverUrl:
              typeof t.album?.cover_big === 'string'
                ? t.album.cover_big
                : typeof t.album?.cover_medium === 'string'
                  ? t.album.cover_medium
                  : undefined,
          }));
      }

      const payload = {
        artist: {
          id: artistId,
          name: String(first.name || name).trim(),
          imageUrl: first.picture_big || first.picture_medium || undefined,
          fans: typeof first.nb_fan === 'number' ? first.nb_fan : undefined,
        },
        relatedArtists,
        topTracks,
      };
      writeRecoCache(cacheKey, payload);
      res.json(payload);
    } catch {
      res.json({ artist: null, relatedArtists: [], topTracks: [], transientError: true });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/reco/itunes-album', async (req, res) => {
    const collectionIdRaw = sanitizeQueryParam(req.query.collectionId, 32);
    const collectionId = /^\d+$/.test(collectionIdRaw) ? collectionIdRaw : '';
    const title = sanitizeQueryParam(req.query.title, 120);
    const artist = sanitizeQueryParam(req.query.artist, 100);
    if (!collectionId && !title) {
      res.json({ album: null, tracks: [] });
      return;
    }
    const cacheKey = collectionId
      ? `it-alb-id:${collectionId}`
      : `it-alb:${artist.toLowerCase()}:${title.toLowerCase()}`;
    const cached = readRecoCache(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      let resolvedId = collectionId;
      let albumMeta: {
        collectionId?: number;
        collectionName?: string;
        artistName?: string;
        releaseDate?: string;
        artworkUrl100?: string;
        primaryGenreName?: string;
      } | null = null;

      if (!resolvedId) {
        const searchTerm = `${title} ${artist}`.trim();
        const sUrl = `https://itunes.apple.com/search?entity=album&country=IN&limit=5&term=${encodeURIComponent(
          searchTerm
        )}`;
        const sRes = await fetch(sUrl, {
          signal: controller.signal,
          headers: { 'User-Agent': 'KafalFM/2.6 (Album-Lookup)' },
        });
        if (sRes.ok) {
          const sJson = (await sRes.json()) as {
            results?: Array<{
              collectionId?: number;
              collectionName?: string;
              artistName?: string;
              releaseDate?: string;
              artworkUrl100?: string;
              primaryGenreName?: string;
            }>;
          };
          const normTitle = title.toLowerCase();
          const normArtist = artist.toLowerCase();
          const candidates = Array.isArray(sJson?.results) ? sJson.results : [];
          const exact =
            candidates.find(
              (c) =>
                c.collectionName?.toLowerCase() === normTitle &&
                (!normArtist || c.artistName?.toLowerCase().includes(normArtist))
            ) ||
            candidates.find((c) =>
              c.collectionName?.toLowerCase().includes(normTitle)
            ) ||
            candidates[0];
          if (exact?.collectionId) {
            resolvedId = String(exact.collectionId);
            albumMeta = exact;
          }
        }
      }

      if (!resolvedId) {
        const empty = { album: null, tracks: [] };
        writeRecoCache(cacheKey, empty);
        res.json(empty);
        return;
      }

      const lUrl = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
        resolvedId
      )}&entity=song&country=IN&limit=60`;
      const lRes = await fetch(lUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KafalFM/2.6 (Album-Lookup)' },
      });
      if (!lRes.ok) {
        res.json({ album: null, tracks: [], transientError: true });
        return;
      }
      const lJson = (await lRes.json()) as {
        results?: Array<{
          wrapperType?: string;
          collectionId?: number;
          collectionName?: string;
          artistName?: string;
          trackName?: string;
          trackNumber?: number;
          trackTimeMillis?: number;
          releaseDate?: string;
          artworkUrl100?: string;
          primaryGenreName?: string;
        }>;
      };
      const rows = Array.isArray(lJson?.results) ? lJson.results : [];
      const colRow = rows.find((r) => r.wrapperType === 'collection') || albumMeta;
      const trackRows = rows
        .filter((r) => r.wrapperType === 'track' && typeof r.trackName === 'string')
        .map((r, idx) => ({
          title: String(r.trackName).trim(),
          artist: String(r.artistName || colRow?.artistName || artist).trim(),
          trackNumber: typeof r.trackNumber === 'number' ? r.trackNumber : idx + 1,
          durationSeconds:
            typeof r.trackTimeMillis === 'number' && r.trackTimeMillis > 0
              ? Math.round(r.trackTimeMillis / 1000)
              : undefined,
        }));

      const rawArt = colRow?.artworkUrl100 || '';
      const coverUrl = rawArt ? rawArt.replace(/100x100bb/i, '600x600bb') : undefined;
      const year = colRow?.releaseDate
        ? Number(String(colRow.releaseDate).slice(0, 4)) || undefined
        : undefined;

      const payload = {
        album: colRow
          ? {
              collectionId: String(resolvedId),
              title: String(colRow.collectionName || title).trim(),
              artist: String(colRow.artistName || artist).trim(),
              releaseYear: year,
              genre: colRow.primaryGenreName || undefined,
              coverUrl,
            }
          : null,
        tracks: trackRows,
      };
      writeRecoCache(cacheKey, payload);
      res.json(payload);
    } catch {
      res.json({ album: null, tracks: [], transientError: true });
    } finally {
      clearTimeout(timer);
    }
  });

  // Fetch Full YouTube Video Description & Duration for Podcast Episode Sheets & Chapters
  app.get('/api/yt-video-details', async (req, res) => {
    const videoId = String(req.query.videoId || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.status(400).json({ description: '', lengthSeconds: 0, author: '' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const watchRes = await fetch(
        `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`,
        {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9,hi;q=0.8',
          },
        }
      );
      if (!watchRes.ok) {
        res.json({ description: '', lengthSeconds: 0, author: '' });
        return;
      }
      const html = await watchRes.text();
      const marker = 'var ytInitialPlayerResponse = ';
      const idx = html.indexOf(marker);
      if (idx !== -1) {
        const startBrace = html.indexOf('{', idx);
        const endScript = html.indexOf(';</script>', startBrace);
        if (startBrace !== -1 && endScript !== -1) {
          const parsed = JSON.parse(html.slice(startBrace, endScript));
          const vd = parsed?.videoDetails || {};
          res.json({
            description: String(vd.shortDescription || ''),
            lengthSeconds: Number(vd.lengthSeconds || 0),
            author: String(vd.author || ''),
            title: String(vd.title || ''),
          });
          return;
        }
      }
      res.json({ description: '', lengthSeconds: 0, author: '' });
    } catch {
      res.json({ description: '', lengthSeconds: 0, author: '' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Cached iTunes Search/Lookup Proxies & Multi-Source High-Res Square Artwork Resolver
  interface ArtworkCandidateResult {
    url: string;
    title: string;
    artist: string;
    album: string;
    source: string;
    score: number;
  }
  interface RejectedArtworkLog {
    source: string;
    albumTitle: string;
    artist: string;
    candidateAlbum: string;
    candidateArtist: string;
    candidateUrl?: string;
    titleSimilarity: number;
    artistSimilarity: number;
    reason: string;
  }
  const artworkSearchCache = new Map<
    string,
    { timestamp: number; candidates: ArtworkCandidateResult[]; rejected?: RejectedArtworkLog[] }
  >();
  const artworkSearchInFlight = new Map<
    string,
    Promise<{ candidates: ArtworkCandidateResult[]; rejected: RejectedArtworkLog[] }>
  >();
  const itunesProxyCache = new Map<
    string,
    { timestamp: number; payload: { resultCount: number; results: unknown[] } }
  >();
  const ARTWORK_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

  const normalizeArtworkMatch = (raw: string): string =>
    String(raw || '')
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(
        /\b(official|video|audio|song|lyric|lyrics|full|hd|4k|mix|radio|vol\.?\s*\d+|deluxe|edition|feat\.?|ft\.?)\b/gi,
        ' '
      )
      .replace(/[^a-z0-9\u0900-\u097f\u0a00-\u0a7f\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const artworkTokenOverlap = (a: string, b: string): number => {
    const na = normalizeArtworkMatch(a);
    const nb = normalizeArtworkMatch(b);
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
  };

  const normalizeStrictAlbumText = (raw: string): string =>
    String(raw || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
      .replace(/\s*-\s*(single|ep|deluxe|edition|explicit)\s*$/gi, ' ')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const strictDiceBigramSim = (a: string, b: string): number => {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const build = (s: string) => {
      const padded = ` ${s} `;
      const arr: string[] = [];
      for (let i = 0; i < padded.length - 1; i += 1) {
        arr.push(padded.slice(i, i + 2));
      }
      return arr;
    };
    const bgA = build(a);
    const bgB = build(b);
    if (bgA.length === 0 || bgB.length === 0) return 0;
    const counts = new Map<string, number>();
    for (const g of bgB) counts.set(g, (counts.get(g) || 0) + 1);
    let hits = 0;
    for (const g of bgA) {
      const c = counts.get(g) || 0;
      if (c > 0) {
        hits += 1;
        counts.set(g, c - 1);
      }
    }
    return (2 * hits) / (bgA.length + bgB.length);
  };

  const computeStrictAlbumSim = (a: string, b: string): number => {
    const na = normalizeStrictAlbumText(a);
    const nb = normalizeStrictAlbumText(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const tokA = new Set(na.split(' ').filter(Boolean));
    const tokB = new Set(nb.split(' ').filter(Boolean));
    if (tokA.size === 0 || tokB.size === 0) return 0;
    let inter = 0;
    for (const t of tokA) if (tokB.has(t)) inter += 1;
    const union = tokA.size + tokB.size - inter;
    const jaccard = union > 0 ? inter / union : 0;
    const dice = strictDiceBigramSim(na, nb);
    return Number((jaccard * 0.55 + dice * 0.45).toFixed(4));
  };

  const computeStrictAlbumArtistSim = (expected: string, candidate: string): number => {
    const whole = computeStrictAlbumSim(expected, candidate);
    if (whole >= 0.8) return whole;
    const splitParts = (s: string) =>
      String(s || '')
        .split(/\s*(?:,|&|feat\.?|ft\.?|with|\/|\+)\s*/i)
        .map((p) => p.trim())
        .filter(Boolean);
    let best = whole;
    for (const ep of splitParts(expected)) {
      for (const cp of splitParts(candidate)) {
        const s = computeStrictAlbumSim(ep, cp);
        if (s > best) best = s;
      }
    }
    return best;
  };

  const isBannerOrCompilationAlbum = (
    collectionName?: string,
    artistName?: string,
    targetTitle?: string
  ): boolean => {
    const col = (collectionName || '').trim().toLowerCase();
    const art = (artistName || '').trim().toLowerCase();
    const titleNorm = normalizeArtworkMatch(targetTitle || '');

    if (
      /\b(compilation|karaoke|tribute|in the style of|ringtone|lullaby|piano cover|cover band)\b/i.test(
        art
      )
    ) {
      return true;
    }
    if (/\bvarious artists?\b/i.test(art) && !titleNorm) {
      return true;
    }
    if (!col) return false;

    const colNorm = normalizeArtworkMatch(col.replace(/\s*-\s*(single|ep)$/i, ''));
    if (titleNorm && colNorm && (colNorm === titleNorm || colNorm.includes(titleNorm))) {
      if (/\b(karaoke|tribute|jukebox|mashup|top tracks|top \d+|v-pop|k-pop icon)\b/i.test(col)) {
        return true;
      }
      return false;
    }

    if (
      /^(punjabi|hindi|bollywood|indian|desi|bhangra|pop|indie|hip[\s-]?hop|rap|rock|chill|romantic|sad|party|workout|gym|drive|lofi|hits|charts?|trending|viral)$/i.test(
        col
      )
    ) {
      return true;
    }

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
  };

  const upgradeServerSquareUrl = (raw?: string): string => {
    const clean = sanitizeHttpUrlString(raw || '');
    if (!clean) return '';
    if (/mzstatic\.com/i.test(clean)) {
      return clean.replace(/\/\d+x\d+[^/]*\.(jpg|jpeg|png|webp)(\?.*)?$/i, '/600x600bb.jpg');
    }
    if (/dzcdn\.net/i.test(clean)) {
      return clean.replace(/\/\d+x\d+-\d+-\d+-\d+-\d+\.(jpg|jpeg|png|webp)(\?.*)?$/i, '/1000x1000-000000-80-0-0.jpg');
    }
    if (/scdn\.co/i.test(clean)) {
      return clean
        .replace(/ab67616d00004851/i, 'ab67616d0000b273')
        .replace(/ab67616d00001e02/i, 'ab67616d0000b273');
    }
    if (/saavncdn\.com/i.test(clean)) {
      return clean.replace(/-(?:50x50|150x150)\.(jpg|jpeg|png|webp)$/i, '-500x500.$1');
    }
    return clean;
  };

  app.get('/api/artwork-search', async (req, res) => {
    const title = String(req.query.title || '').trim().slice(0, 140);
    const artist = String(req.query.artist || '').trim().slice(0, 120);
    const kind = String(req.query.kind || 'song').trim().toLowerCase();
    const isAlbumKind = kind === 'album';
    const isMixOrArtist = kind === 'mix' || kind === 'artist';
    const genericArtist =
      !artist ||
      /^(various artists?|unknown artist|unknown|kafal fm|spotify|mix|playlist|compilation|official|music)$/i.test(
        artist.trim()
      );
    const cleanArtist = genericArtist ? '' : artist;
    const searchTerm = `${title} ${cleanArtist}`.trim();
    if (!searchTerm) {
      res.json({ candidates: [], rejected: [] });
      return;
    }

    const isArtistNamedMix =
      isMixOrArtist &&
      Boolean(
        !title ||
          (cleanArtist &&
            artworkTokenOverlap(
              title.replace(/\s+(mix|radio|station|essentials)$/i, ''),
              cleanArtist
            ) >= 0.7)
      );

    const cacheKey = `v3:${kind}|${title.toLowerCase()}|${cleanArtist.toLowerCase()}`;
    const cached = artworkSearchCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < ARTWORK_CACHE_TTL_MS) {
      res.json({ candidates: cached.candidates, rejected: cached.rejected || [] });
      return;
    }

    let pending = artworkSearchInFlight.get(cacheKey);
    if (!pending) {
      pending = (async () => {
        const collected: ArtworkCandidateResult[] = [];
        const rejected: RejectedArtworkLog[] = [];

        const scoreAndPush = (params: {
          rawUrl?: string;
          itemTitle?: string;
          itemArtist?: string;
          albumName?: string;
          source: string;
          bonus?: number;
          isArtistPortrait?: boolean;
        }) => {
          const url = upgradeServerSquareUrl(params.rawUrl);
          if (!url || !/^https:\/\//i.test(url)) return;

          if (isAlbumKind) {
            const candidateAlbumName = String(params.albumName || params.itemTitle || '').trim();
            const candidateArtistName = String(params.itemArtist || '').trim();
            const titleSim = computeStrictAlbumSim(title, candidateAlbumName);
            const artistSim = cleanArtist
              ? computeStrictAlbumArtistSim(cleanArtist, candidateArtistName)
              : 0;

            if (!title || !cleanArtist || titleSim < 0.8 || artistSim < 0.8) {
              const reason = !cleanArtist
                ? 'missing artist for strict album match'
                : titleSim < 0.8 && artistSim < 0.8
                  ? 'album title and artist below 0.8 similarity'
                  : titleSim < 0.8
                    ? 'album title below 0.8 similarity'
                    : 'artist below 0.8 similarity';
              rejected.push({
                source: params.source,
                albumTitle: title,
                artist: cleanArtist || artist,
                candidateAlbum: candidateAlbumName,
                candidateArtist: candidateArtistName,
                candidateUrl: url,
                titleSimilarity: titleSim,
                artistSimilarity: artistSim,
                reason,
              });
              console.warn(
                `[RejectedAlbumCover] source=${params.source} album=${JSON.stringify(
                  title
                )} artist=${JSON.stringify(cleanArtist || artist)} candidateAlbum=${JSON.stringify(
                  candidateAlbumName
                )} candidateArtist=${JSON.stringify(
                  candidateArtistName
                )} titleSim=${titleSim.toFixed(2)} artistSim=${artistSim.toFixed(2)} reason=${reason}`
              );
              return;
            }

            if (
              isBannerOrCompilationAlbum(
                params.albumName,
                params.itemArtist,
                title
              )
            ) {
              rejected.push({
                source: params.source,
                albumTitle: title,
                artist: cleanArtist,
                candidateAlbum: candidateAlbumName,
                candidateArtist: candidateArtistName,
                candidateUrl: url,
                titleSimilarity: titleSim,
                artistSimilarity: artistSim,
                reason: 'compilation or banner release',
              });
              console.warn(
                `[RejectedAlbumCover] source=${params.source} album=${JSON.stringify(
                  title
                )} artist=${JSON.stringify(cleanArtist)} candidateAlbum=${JSON.stringify(
                  candidateAlbumName
                )} candidateArtist=${JSON.stringify(
                  candidateArtistName
                )} reason=compilation_or_banner`
              );
              return;
            }

            collected.push({
              url,
              title: String(params.itemTitle || candidateAlbumName || title),
              artist: String(candidateArtistName || cleanArtist),
              album: candidateAlbumName,
              source: params.source,
              score: titleSim * 0.52 + artistSim * 0.48 + (params.bonus || 0),
            });
            return;
          }

          if (
            isBannerOrCompilationAlbum(
              params.albumName,
              params.itemArtist,
              isArtistNamedMix ? '' : title
            )
          ) {
            return;
          }

          const targetTitle = params.itemTitle || params.albumName || '';
          const titleScore =
            title && !isArtistNamedMix && !params.isArtistPortrait
              ? Math.max(
                  artworkTokenOverlap(title, targetTitle),
                  artworkTokenOverlap(title, params.albumName || '') * 0.92
                )
              : 0.65;
          const artistScore = cleanArtist
            ? artworkTokenOverlap(cleanArtist, params.itemArtist || '')
            : 0.6;

          const minTitleScore = isMixOrArtist ? 0.35 : 0.65;
          const minArtistScore = isMixOrArtist ? 0.42 : 0.56;
          if (title && !isArtistNamedMix && !params.isArtistPortrait && titleScore < minTitleScore) {
            return;
          }
          if (cleanArtist && artistScore < minArtistScore) return;

          const noisePattern = /\b(remix|lofi|lo-fi|slowed|reverb|karaoke|instrumental|8d|mashup|cover|nightcore|sped up|ramleela|ramlila|abhinandan|status|reaction)\b/i;
          const candidateMeta = `${params.itemTitle || ''} ${params.albumName || ''}`;
          const queryMeta = `${title} ${cleanArtist}`;
          if (!isMixOrArtist && noisePattern.test(candidateMeta) && !noisePattern.test(queryMeta)) {
            return;
          }

          let combined = titleScore * 0.58 + artistScore * 0.42 + (params.bonus || 0);
          if (titleScore >= 0.95 && (!cleanArtist || artistScore >= 0.85)) {
            combined += 0.25;
          }
          if (/\s-\s*(single|ep)$/i.test(params.albumName || '')) {
            combined += 0.12;
          }
          collected.push({
            url,
            title: String(params.itemTitle || title),
            artist: String(params.itemArtist || cleanArtist),
            album: String(params.albumName || ''),
            source: params.source,
            score: combined,
          });
        };

        const runWithTimeout = async <T>(
          url: string,
          ms: number
        ): Promise<T | null> => {
          const c = new AbortController();
          const t = setTimeout(() => c.abort(), ms);
          try {
            const r = await fetch(url, {
              signal: c.signal,
              headers: {
                'User-Agent': 'KafalFM/2.6 (ArtworkResolver)',
                Accept: 'application/json',
              },
            });
            if (!r.ok) return null;
            return (await r.json()) as T;
          } catch {
            return null;
          } finally {
            clearTimeout(t);
          }
        };

        const effectiveSearchTerm = isArtistNamedMix && cleanArtist ? cleanArtist : searchTerm;
        const deezerUrl = isAlbumKind
          ? `https://api.deezer.com/search/album?q=${encodeURIComponent(effectiveSearchTerm)}&limit=10`
          : `https://api.deezer.com/search?q=${encodeURIComponent(effectiveSearchTerm)}&limit=12`;
        const deezerArtistUrl =
          isMixOrArtist && cleanArtist
            ? `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanArtist)}&limit=5`
            : '';
        const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(
          effectiveSearchTerm
        )}&media=music&entity=${isAlbumKind || isArtistNamedMix ? 'album' : 'song'}&country=IN&limit=12`;
        const saavnUrl = isAlbumKind
          ? `https://jiosaavn-api-privatecvc2.vercel.app/search/albums?query=${encodeURIComponent(
              effectiveSearchTerm
            )}&limit=10`
          : `https://jiosaavn-api-privatecvc2.vercel.app/search/songs?query=${encodeURIComponent(
              effectiveSearchTerm
            )}&limit=10`;

        const [dzRes, dzArtistRes, itRes, svRes] = await Promise.allSettled([
          runWithTimeout<{
            data?: Array<{
              title?: string;
              artist?: { name?: string };
              album?: { title?: string; cover_xl?: string; cover_big?: string };
              cover_xl?: string;
              cover_big?: string;
            }>;
          }>(deezerUrl, 3200),
          deezerArtistUrl
            ? runWithTimeout<{
                data?: Array<{
                  name?: string;
                  picture_xl?: string;
                  picture_big?: string;
                }>;
              }>(deezerArtistUrl, 3000)
            : Promise.resolve(null),
          runWithTimeout<{
            results?: Array<{
              trackName?: string;
              artistName?: string;
              collectionName?: string;
              artworkUrl100?: string;
              artworkUrl60?: string;
            }>;
          }>(itunesUrl, 3400),
          runWithTimeout<{
            data?:
              | {
                  results?: Array<{
                    name?: string;
                    title?: string;
                    primaryArtists?: string;
                    artist?: string;
                    artists?: { primary?: Array<{ name?: string }> };
                    album?: { name?: string };
                    image?: Array<{ quality?: string; url?: string; link?: string }> | string;
                  }>;
                }
              | Array<{
                  name?: string;
                  title?: string;
                  primaryArtists?: string;
                  artist?: string;
                  artists?: { primary?: Array<{ name?: string }> };
                  album?: { name?: string };
                  image?: Array<{ quality?: string; url?: string; link?: string }> | string;
                }>;
            results?: Array<{
              name?: string;
              title?: string;
              primaryArtists?: string;
              artist?: string;
              artists?: { primary?: Array<{ name?: string }> };
              album?: { name?: string };
              image?: Array<{ quality?: string; url?: string; link?: string }> | string;
            }>;
          }>(saavnUrl, 3400),
        ]);

        if (
          dzArtistRes.status === 'fulfilled' &&
          Array.isArray(dzArtistRes.value?.data)
        ) {
          for (const aItem of dzArtistRes.value.data) {
            scoreAndPush({
              rawUrl: aItem.picture_xl || aItem.picture_big,
              itemTitle: aItem.name,
              itemArtist: aItem.name,
              albumName: '',
              source: 'deezer-artist',
              bonus: 0.12,
              isArtistPortrait: true,
            });
          }
        }

        if (dzRes.status === 'fulfilled' && Array.isArray(dzRes.value?.data)) {
          for (const item of dzRes.value.data) {
            const rawArt = isAlbumKind
              ? item.cover_xl || item.cover_big
              : item.album?.cover_xl ||
                item.album?.cover_big ||
                item.cover_xl ||
                item.cover_big;
            scoreAndPush({
              rawUrl: rawArt,
              itemTitle: item.title,
              itemArtist: item.artist?.name,
              albumName: isAlbumKind ? item.title : item.album?.title,
              source: 'deezer',
              bonus: 0.08,
            });
          }
        }

        if (itRes.status === 'fulfilled' && Array.isArray(itRes.value?.results)) {
          for (const item of itRes.value.results) {
            scoreAndPush({
              rawUrl: item.artworkUrl100 || item.artworkUrl60,
              itemTitle: item.trackName || item.collectionName,
              itemArtist: item.artistName,
              albumName: item.collectionName,
              source: 'itunes',
              bonus: 0.05,
            });
          }
        }

        if (svRes.status === 'fulfilled' && svRes.value) {
          const svJson = svRes.value;
          const svList = Array.isArray(svJson.results)
            ? svJson.results
            : Array.isArray(svJson.data)
              ? svJson.data
              : Array.isArray(svJson.data?.results)
                ? svJson.data.results
                : [];
          for (const item of svList) {
            let imgUrl = '';
            if (typeof item.image === 'string') {
              imgUrl = item.image;
            } else if (Array.isArray(item.image) && item.image.length > 0) {
              const hi =
                item.image.find(
                  (i) =>
                    /500x500/i.test(i.quality || '') ||
                    /500x500/i.test(i.url || i.link || '')
                ) || item.image[item.image.length - 1];
              imgUrl = hi?.url || hi?.link || '';
            }
            const extractArtistField = (val: unknown): string => {
              if (!val) return '';
              if (typeof val === 'string') return val;
              if (Array.isArray(val)) {
                return val
                  .map((entry) =>
                    typeof entry === 'string'
                      ? entry
                      : entry && typeof entry === 'object'
                        ? String((entry as { name?: string }).name || '')
                        : ''
                  )
                  .filter(Boolean)
                  .join(', ');
              }
              if (typeof val === 'object') {
                const obj = val as { name?: string; primary?: unknown };
                if (obj.name) return String(obj.name);
                if (obj.primary) return extractArtistField(obj.primary);
              }
              return '';
            };
            const artistStr =
              extractArtistField(item.artists?.primary) ||
              extractArtistField(item.primaryArtists) ||
              extractArtistField(item.artist);
            scoreAndPush({
              rawUrl: imgUrl,
              itemTitle: item.name || item.title,
              itemArtist: artistStr,
              albumName: isAlbumKind ? item.name || item.title : item.album?.name,
              source: 'jiosaavn',
              bonus: 0.04,
            });
          }
        }

        collected.sort((a, b) => b.score - a.score);
        const deduped: ArtworkCandidateResult[] = [];
        const seenUrls = new Set<string>();
        for (const c of collected) {
          const norm = c.url.split('?')[0].toLowerCase();
          if (seenUrls.has(norm)) continue;
          seenUrls.add(norm);
          deduped.push(c);
          if (deduped.length >= 8) break;
        }

        if (artworkSearchCache.size > 900) {
          const oldest = artworkSearchCache.keys().next().value;
          if (oldest) artworkSearchCache.delete(oldest);
        }
        // Cache ONLY verified matches
        if (deduped.length > 0) {
          artworkSearchCache.set(cacheKey, {
            timestamp: Date.now(),
            candidates: deduped,
            rejected: rejected.slice(0, 12),
          });
        }
        return { candidates: deduped, rejected };
      })().finally(() => {
        artworkSearchInFlight.delete(cacheKey);
      });
      artworkSearchInFlight.set(cacheKey, pending);
    }

    const result = await pending;
    res.json({ candidates: result.candidates, rejected: result.rejected });
  });

  // Backup iTunes Song/Artist Search & Lookup Proxies (with 12h TTL memory cache to prevent rate limits)
  app.get('/api/itunes-songs', async (req, res) => {
    const term = String(req.query.term || '').trim();
    const entity = String(req.query.entity || 'song').trim();
    const attribute = String(req.query.attribute || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 200));
    if (!term) {
      res.json({ resultCount: 0, results: [] });
      return;
    }
    const cacheKey = `it:${entity}:${attribute}:${limit}:${term.toLowerCase()}`;
    const cached = itunesProxyCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < ARTWORK_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const attrPart = attribute ? `&attribute=${encodeURIComponent(attribute)}` : '';
      const url = `https://itunes.apple.com/search?entity=${encodeURIComponent(
        entity
      )}&country=IN&limit=${limit}${attrPart}&term=${encodeURIComponent(term)}`;
      const r = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KafalFM/2.6 (Artist-Discography)' },
      });
      if (!r.ok) {
        res.json({ resultCount: 0, results: [] });
        return;
      }
      const data = (await r.json()) as { resultCount: number; results: unknown[] };
      if (Array.isArray(data?.results) && data.results.length > 0) {
        if (itunesProxyCache.size > 600) {
          const oldest = itunesProxyCache.keys().next().value;
          if (oldest) itunesProxyCache.delete(oldest);
        }
        itunesProxyCache.set(cacheKey, { timestamp: Date.now(), payload: data });
      }
      res.json(data);
    } catch {
      res.json({ resultCount: 0, results: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/itunes-lookup', async (req, res) => {
    const id = String(req.query.id || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 200));
    if (!id) {
      res.json({ resultCount: 0, results: [] });
      return;
    }
    const cacheKey = `it-lookup:${limit}:${id}`;
    const cached = itunesProxyCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < ARTWORK_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(
        id
      )}&entity=song&country=IN&limit=${limit}`;
      const r = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KafalFM/2.6 (Artist-Discography)' },
      });
      if (!r.ok) {
        res.json({ resultCount: 0, results: [] });
        return;
      }
      const data = (await r.json()) as { resultCount: number; results: unknown[] };
      if (Array.isArray(data?.results) && data.results.length > 0) {
        itunesProxyCache.set(cacheKey, { timestamp: Date.now(), payload: data });
      }
      res.json(data);
    } catch {
      res.json({ resultCount: 0, results: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // CORS-safe Image Proxy for Offline Blob Caching & Resilient Artwork Fallback
  app.get('/api/proxy-image', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const { response: imgRes, finalUrl } = await fetchSafeExternalUrl(rawUrl, {
        signal: controller.signal,
        maxRedirects: 3,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; KafalFM/2.6; +https://kafal.fm)',
          Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,*/*;q=0.5',
        },
      });
      if (!imgRes.ok) {
        res.status(imgRes.status).end();
        return;
      }
      const rawContentType = (imgRes.headers.get('content-type') || '').toLowerCase();
      const mimeType = rawContentType.split(';')[0].trim();
      if (!ALLOWED_PROXY_IMAGE_MIMES.has(mimeType)) {
        res.status(415).json({ error: 'Upstream response is not a supported raster image.' });
        return;
      }
      const maxBytes = 8 * 1024 * 1024;
      const imgBuffer = await readResponseBufferWithLimit(imgRes, maxBytes);
      if (imgBuffer.byteLength === 0) {
        res.status(422).json({ error: 'Image payload out of bounds.' });
        return;
      }
      const finalHost = finalUrl.hostname.toLowerCase();
      // Reject YouTube's tiny ~1KB 120x90 grey unavailable placeholder so clients fall back cleanly
      if (
        (finalHost.includes('ytimg.com') || finalHost.includes('youtube.com')) &&
        imgBuffer.byteLength < 1600
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(imgBuffer);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'HOST_NOT_PERMITTED') {
        res.status(403).json({ error: 'Host not permitted.' });
        return;
      }
      if (code === 'INVALID_URL' || code === 'MALFORMED_URL' || code === 'UNSUPPORTED_PROTOCOL') {
        res.status(400).json({ error: 'Invalid image URL.' });
        return;
      }
      if (code === 'PAYLOAD_TOO_LARGE') {
        res.status(422).json({ error: 'Image payload out of bounds.' });
        return;
      }
      res.status(502).json({ error: 'Unable to fetch remote artwork.' });
    } finally {
      clearTimeout(timer);
    }
  });

  // Validates a YouTube videoId for public embeddability via oEmbed and resolves title+artist matched fallbacks
  app.get('/api/yt-resolve-playable', async (req, res) => {
    const videoId = String(req.query.videoId || '').trim();
    const q = String(req.query.q || '').trim();
    const expectedTitle = String(req.query.title || '').trim();
    const expectedArtist = String(req.query.artist || '').trim();
    const forceSearch = String(req.query.forceSearch || '') === '1';
    const exactQuery = String(req.query.exact || '') === '1';
    const excludeSet = new Set(
      String(req.query.exclude || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );

    const stopWords = new Set([
      'song',
      'official',
      'video',
      'audio',
      'garhwali',
      'kumaoni',
      'jaunsari',
      'pahadi',
      'uttarakhand',
      'uttarakhandi',
      'full',
      'hd',
      '4k',
      'new',
      'hit',
      'folk',
      'geet',
      'lok',
      'by',
      'ft',
      'feat',
    ]);

    const extractTokens = (text: string): string[] =>
      text
        .toLowerCase()
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !stopWords.has(t));

    const titleTokens = extractTokens(expectedTitle);
    const artistTokens = extractTokens(expectedArtist);

    const scoreCandidate = (item: ServerYouTubeResult): number => {
      const ytTitle = (item.title || '').toLowerCase();
      const ytCombined = `${item.title || ''} ${item.channel || ''}`.toLowerCase();
      let score = 0;

      if (titleTokens.length > 0) {
        let matchedTitleTokens = 0;
        for (const tok of titleTokens) {
          if (ytTitle.includes(tok)) matchedTitleTokens += 1;
        }
        const ratio = matchedTitleTokens / titleTokens.length;
        if (matchedTitleTokens === 0) {
          score -= 100; // Title does not match the requested song at all
        } else {
          score += Math.round(ratio * 70);
          if (matchedTitleTokens === titleTokens.length) score += 25;
        }
      }

      if (artistTokens.length > 0) {
        let matchedArtistTokens = 0;
        for (const tok of artistTokens) {
          if (ytCombined.includes(tok)) matchedArtistTokens += 1;
        }
        if (matchedArtistTokens > 0) {
          score += Math.round((matchedArtistTokens / artistTokens.length) * 30);
        }
      }

      if (/official|audio|lyrical|original/i.test(ytTitle)) score += 10;
      if (/jukebox|mashup|nonstop|non-stop|compilation|medley/i.test(ytTitle)) {
        score -= 60;
      }
      if (/status|shorts|reaction|interview|news|karaoke|instrumental/i.test(ytTitle)) {
        score -= 50;
      }
      if (item.durationSeconds > 840) score -= 45;
      if (item.durationSeconds < 45) score -= 45;
      return score;
    };

    const rankCandidates = (items: ServerYouTubeResult[]): ServerYouTubeResult[] => {
      const filtered = items.filter(
        (item) => item.videoId && !excludeSet.has(item.videoId)
      );
      if (titleTokens.length === 0 && artistTokens.length === 0) {
        return filtered;
      }
      return filtered
        .map((item) => ({ item, score: scoreCandidate(item) }))
        .filter((entry) => entry.score > -20)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.item);
    };

    const checkEmbeddable = async (id: string): Promise<boolean> => {
      if (!id || id.length !== 11 || excludeSet.has(id)) return false;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      try {
        const r = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(
            `https://www.youtube.com/watch?v=${id}`
          )}&format=json`,
          { signal: controller.signal }
        );
        return r.ok;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
      }
    };

    const fetchPipedSearchFallback = async (
      queryStr: string
    ): Promise<ServerYouTubeResult[]> => {
      const pipedInstances = [
        'https://pipedapi.kavin.rocks',
        'https://pipedapi.adminforge.de',
        'https://api.piped.yt',
      ];
      try {
        return await Promise.any(
          pipedInstances.map(async (base) => {
            const c = new AbortController();
            const t = setTimeout(() => c.abort(), 3200);
            try {
              const r = await fetch(
                `${base}/search?q=${encodeURIComponent(queryStr)}&filter=videos`,
                { signal: c.signal }
              );
              if (!r.ok) throw new Error('Piped search failed');
              const data = await r.json();
              const items = Array.isArray(data?.items) ? data.items : [];
              const mapped: ServerYouTubeResult[] = [];
              for (const item of items) {
                const rawUrl = String(item?.url || '');
                const m = rawUrl.match(/v=([a-zA-Z0-9_-]{11})/);
                const id = m ? m[1] : '';
                if (!id) continue;
                const durSec =
                  typeof item?.duration === 'number' && item.duration > 0
                    ? item.duration
                    : 240;
                const mins = Math.floor(durSec / 60);
                const secs = durSec % 60;
                mapped.push({
                  videoId: id,
                  title: String(item?.title || queryStr),
                  channel: String(item?.uploaderName || 'Uttarakhand Music'),
                  durationText: `${mins}:${secs < 10 ? '0' : ''}${secs}`,
                  durationSeconds: durSec,
                  thumbnail:
                    item?.thumbnail ||
                    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
                });
              }
              if (mapped.length === 0) throw new Error('Empty Piped search');
              return mapped;
            } finally {
              clearTimeout(t);
            }
          })
        );
      } catch {
        return [];
      }
    };

    if (!forceSearch && videoId && (await checkEmbeddable(videoId))) {
      let extraCandidates: ServerYouTubeResult[] = [];
      if (q) {
        const bgResults = await fetchYouTubeSearchResults(
          exactQuery ? q : `${q} song`,
          8
        );
        extraCandidates = rankCandidates(
          bgResults.filter((item) => item.videoId !== videoId)
        );
      }
      res.json({
        playableVideoId: videoId,
        recovered: false,
        candidates: extraCandidates.slice(0, 6),
      });
      return;
    }

    if (!q) {
      res.json({ playableVideoId: videoId || null, recovered: false, candidates: [] });
      return;
    }

    const effectiveSearchQuery = exactQuery ? q : `${q} Garhwali Kumaoni song`;
    let searchResults = await fetchYouTubeSearchResults(effectiveSearchQuery, 15);
    if (searchResults.length === 0) {
      searchResults = await fetchPipedSearchFallback(effectiveSearchQuery);
    }

    const ranked = rankCandidates(searchResults);

    const checks = await Promise.all(
      ranked.slice(0, 8).map(async (item) => ({
        item,
        ok: await checkEmbeddable(item.videoId),
      }))
    );

    const playableList = checks.filter((c) => c.ok).map((c) => c.item);
    res.json({
      playableVideoId: playableList[0]?.videoId || videoId || null,
      recovered: Boolean(playableList[0]?.videoId && playableList[0].videoId !== videoId),
      candidates: playableList,
    });
  });

  // Autonomous Auto-Sync & Live Discovery Feed (Strictly scoped by user's selected languages, 2026 newest-first)
  const autoSyncCacheMap = new Map<
    string,
    { timestamp: number; payload: Record<string, unknown> }
  >();

  const LANGUAGE_RSS_CHANNELS: Record<string, string[]> = {
    hindi: ['UCq-Fj5jknLsUf-MWSy4_brA'], // T-Series
    punjabi: ['UC2XdaAV7M7z6P9gK7u7c6aA', 'UCj22tfcQrWG7EMEKS0qLeEg'],
    english: ['UC-9-kyTW8ZkZNDHQJ6FgpwQ'],
    tamil: ['UC1d2hR1t5b0kR3eY0s5t2Xg'],
    telugu: ['UCKZSn5C-RzrLjpWbfdMEwDg'],
    korean: ['UC3IZKseVpdzPSBaWxBxundA'], // HYBE LABELS
  };

  async function fetchYouTubeChannelRss(
    channelId: string,
    languageId: string,
    maxItems = 5
  ): Promise<ServerYouTubeResult[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
        {
          signal: controller.signal,
          headers: { 'User-Agent': 'KafalFM/2.0' },
        }
      );
      if (!res.ok) return [];
      const xml = await res.text();
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
      const out: ServerYouTubeResult[] = [];
      for (const entry of entries.slice(0, maxItems)) {
        const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
        const title = entry.match(/<title>([^<]+)<\/title>/)?.[1]?.trim();
        const channel = entry.match(/<author>[\s\S]*?<name>([^<]+)<\/name>/)?.[1]?.trim();
        const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim();
        if (!videoId || !title) continue;
        const ts = published ? Date.parse(published) : NaN;
        const validTs = Number.isFinite(ts) ? ts : undefined;
        out.push({
          videoId,
          title: title
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'"),
          channel: channel || `${languageId} Music`,
          durationText: '3:45',
          durationSeconds: 225,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          publishedAt: validTs,
          releaseDate: validTs ? new Date(validTs).toISOString() : undefined,
          releaseYear: validTs
            ? String(new Date(validTs).getUTCFullYear())
            : undefined,
          languageId,
        });
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  function buildLanguageSearchQuery(langId: string, year: number): string {
    switch (langId) {
      case 'pahadi':
        return `Narendra Singh Negi Pritam Bhartwan Pawandeep Rajan Pandavaas Inder Arya Pahadi song ${year} official audio -jukebox -mashup -sale -review`;
      case 'garhwali':
        return `Narendra Singh Negi Pritam Bhartwan Pandavaas Garhwali song ${year} official audio single -jukebox -mashup -sale -review`;
      case 'kumaoni':
        return `Pawandeep Rajan Inder Arya Mohan Upreti Kumaoni song ${year} official audio single -jukebox -mashup -sale -review`;
      case 'jaunsari':
        return `Nandlal Bharti Jaunsari Harul folk song ${year} official audio single -jukebox -mashup -sale -review`;
      case 'haryanvi':
        return `Banjaare Dhanda Nyoliwala Masoom Sharma Mitta Ror Vikram Sarkar Ajay Hooda Haryanvi song ${year} official audio -jukebox -mashup -nonstop -sale -review -unboxing`;
      case 'punjabi':
        return `Karan Aujla Diljit Dosanjh Shubh Talwiinder Punjabi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`;
      case 'hindi':
        return `Arijit Singh Anuv Jain Aditya Rikhari Hindi song ${year} official audio single -jukebox -mashup -nonstop -playlist -sale -review`;
      case 'bhojpuri':
        return `Sharda Sinha Pawan Singh Manoj Tiwari Bhojpuri folk song ${year} official audio -jukebox -mashup -nonstop -sale -review`;
      case 'rajasthani':
        return `Mame Khan Chaudhary Rajasthani folk song ${year} official audio -jukebox -mashup -sale -review`;
      case 'english':
        return `The Weeknd Coldplay Ed Sheeran English pop indie single ${year} official audio -playlist -mix -teaser -sale -review`;
      case 'korean':
        return `IU Korean K-Pop single ${year} official MV audio -playlist -teaser -sale -review`;
      case 'spanish':
        return `Rosalia cancion espanol Latin pop single ${year} official audio -mix -teaser -sale -review`;
      default: {
        const pretty = langId
          .split('-')
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
          .join(' ');
        return `${pretty} official song single ${year} audio -jukebox -mashup -nonstop -sale -review -unboxing -shorts`;
      }
    }
  }

  app.get('/api/auto-sync-feed', async (req, res) => {
    const seedQuery = String(req.query.q || '').trim();
    const seedArtist = String(req.query.artist || '').trim();
    const rawArtists = String(req.query.artists || '').trim();
    const rawLanguages = String(req.query.languages || '').trim();
    const targetYear = Math.max(
      2026,
      Number(req.query.year) || new Date().getFullYear()
    );
    const force = String(req.query.force || '') === '1';

    const requestedLanguages = Array.from(
      new Set(
        rawLanguages
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    const effectiveLanguages =
      requestedLanguages.length > 0
        ? requestedLanguages.slice(0, 6)
        : ['hindi', 'punjabi', 'english'];

    const requestedArtistNames = Array.from(
      new Set(
        [
          ...(seedArtist ? [seedArtist] : []),
          ...rawArtists
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ].slice(0, 12)
      )
    );

    const cacheKey = `${seedQuery}|${seedArtist}|${requestedArtistNames.join(',')}|${effectiveLanguages.join(',')}|${targetYear}`.toLowerCase();
    const cached = autoSyncCacheMap.get(cacheKey);
    if (!force && cached && Date.now() - cached.timestamp < 180000) {
      res.json(cached.payload);
      return;
    }

    const labelHint = SERVER_VERIFIED_OFFICIAL_LABELS.slice(0, 5).join(' OR ');

    const artistLabelQuerySpecs: Array<{ languageId: string; query: string }> =
      requestedArtistNames.slice(0, 6).map((artistName, idx) => {
        const langId = effectiveLanguages[idx % effectiveLanguages.length] || '';
        const specificLabel =
          langId === 'punjabi'
            ? 'Speed Records OR White Hill Music OR Desi Melodies OR Rehaan Records'
            : langId === 'hindi'
              ? 'T-Series OR Sony Music India OR Zee Music Company OR YRF OR Tips Official'
              : langId === 'haryanvi'
                ? 'White Hill Music OR Desi Melodies OR T-Series OR Speed Records'
                : labelHint;
        return {
          languageId: '',
          query: `"${artistName}" (${specificLabel} OR "official audio") ${targetYear} -jukebox -mashup -nonstop -shorts -status -subscribe -cover`,
        };
      });

    const songQuerySpecs: Array<{ languageId: string; query: string }> = seedQuery
      ? effectiveLanguages.slice(0, 3).map((langId) => ({
          languageId: langId,
          query: `${seedQuery} ${langId} song ${targetYear} official`,
        }))
      : seedArtist
        ? [
            {
              languageId: '',
              query: `"${seedArtist}" (${labelHint} OR "official audio") ${targetYear} -jukebox -mashup -nonstop -shorts -status -subscribe`,
            },
          ]
        : requestedArtistNames.length > 0
          ? [
              ...artistLabelQuerySpecs,
              ...effectiveLanguages.slice(0, 2).map((langId) => ({
                languageId: langId,
                query: buildLanguageSearchQuery(langId, targetYear),
              })),
            ]
          : effectiveLanguages.map((langId) => ({
              languageId: langId,
              query: buildLanguageSearchQuery(langId, targetYear),
            }));

    const podcastQuerySpecs: Array<{ languageId: string; query: string }> =
      seedArtist
        ? [
            {
              languageId: effectiveLanguages[0],
              query: `${seedArtist} interview music podcast`,
            },
          ]
        : effectiveLanguages.slice(0, 4).map((langId) => ({
            languageId: langId,
            query: `${langId} music artist interview storytelling podcast ${targetYear}`,
          }));

    const rssTasks: Array<Promise<ServerYouTubeResult[]>> = [];
    if (!seedQuery && !seedArtist) {
      for (const langId of effectiveLanguages.slice(0, 4)) {
        const channels = LANGUAGE_RSS_CHANNELS[langId] || [];
        for (const chId of channels.slice(0, 1)) {
          rssTasks.push(fetchYouTubeChannelRss(chId, langId, 4));
        }
      }
    }

    try {
      const [songBatches, rssBatches, podcastBatches] = await Promise.all([
        Promise.allSettled(
          songQuerySpecs.map((spec) => fetchYouTubeSearchResults(spec.query, 8))
        ),
        Promise.allSettled(rssTasks),
        Promise.allSettled(
          podcastQuerySpecs.map((spec) => fetchYouTubeSearchResults(spec.query, 3))
        ),
      ]);

      const discoveredSongs: ServerYouTubeResult[] = [];
      const seenSongIds = new Set<string>();

      for (const rb of rssBatches) {
        if (rb.status !== 'fulfilled') continue;
        for (const item of rb.value) {
          if (
            item.videoId &&
            !seenSongIds.has(item.videoId) &&
            isCleanSingleSongResult(item) &&
            isVerifiedArtistOrLabelResult(item, requestedArtistNames)
          ) {
            seenSongIds.add(item.videoId);
            discoveredSongs.push(item);
          }
        }
      }

      songBatches.forEach((b, idx) => {
        if (b.status !== 'fulfilled') return;
        const langId = songQuerySpecs[idx]?.languageId;
        for (const item of b.value) {
          if (
            item.videoId &&
            !seenSongIds.has(item.videoId) &&
            isCleanSingleSongResult(item) &&
            isVerifiedArtistOrLabelResult(item, requestedArtistNames)
          ) {
            seenSongIds.add(item.videoId);
            discoveredSongs.push({
              ...item,
              languageId: item.languageId || (langId || undefined),
              releaseYear: item.releaseYear,
            });
          }
        }
      });

      // Strictly sort discovered songs by verified newest release date descending (Nov/Dec 2026 first; undated never faked as 2026)
      discoveredSongs.sort((a, b) => {
        const yA = Number(a.releaseYear) || 0;
        const yB = Number(b.releaseYear) || 0;
        if (yA !== yB) return yB - yA;
        return (b.publishedAt || 0) - (a.publishedAt || 0);
      });

      const discoveredShows: Array<
        ServerYouTubeResult & {
          category:
            | 'Podcast'
            | 'Artist Interview'
            | 'Cultural Storytelling'
            | 'Recorded Radio';
          region: 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'All';
          queryUsed: string;
        }
      > = [];
      const seenShowIds = new Set<string>();

      podcastBatches.forEach((b, idx) => {
        if (b.status !== 'fulfilled') return;
        const spec = podcastQuerySpecs[idx];
        const qUsed = spec?.query || '';
        const langId = spec?.languageId || 'all';
        const category:
          | 'Podcast'
          | 'Artist Interview'
          | 'Cultural Storytelling'
          | 'Recorded Radio' = /story|ballad|katha|folk/i.test(qUsed)
          ? 'Cultural Storytelling'
          : /radio|baithak/i.test(qUsed)
            ? 'Recorded Radio'
            : /podcast/i.test(qUsed)
              ? 'Podcast'
              : 'Artist Interview';

        const region: 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'All' =
          langId === 'kumaoni'
            ? 'Kumaoni'
            : langId === 'jaunsari'
              ? 'Jaunsari'
              : langId === 'garhwali'
                ? 'Garhwali'
                : 'All';

        for (const item of b.value.slice(0, 2)) {
          if (
            item.videoId &&
            !seenShowIds.has(item.videoId) &&
            !seenSongIds.has(item.videoId)
          ) {
            seenShowIds.add(item.videoId);
            discoveredShows.push({
              ...item,
              languageId: langId,
              category,
              region,
              queryUsed: qUsed,
            });
          }
        }
      });

      const payload = {
        syncedAt: new Date().toISOString(),
        languages: effectiveLanguages,
        songs: discoveredSongs.slice(0, 24),
        shows: discoveredShows.slice(0, 12),
      };

      autoSyncCacheMap.set(cacheKey, {
        timestamp: Date.now(),
        payload,
      });
      if (autoSyncCacheMap.size > 20) {
        const oldestKey = autoSyncCacheMap.keys().next().value;
        if (oldestKey) autoSyncCacheMap.delete(oldestKey);
      }

      res.json(payload);
    } catch {
      res.json({
        syncedAt: new Date().toISOString(),
        languages: effectiveLanguages,
        songs: [],
        shows: [],
      });
    }
  });

  // Zero-Key iTunes Podcast Search Proxy (resilient CORS-free discovery)
  app.get('/api/podcasts/itunes', async (req, res) => {
    const term = String(req.query.term || 'Uttarakhand').trim();
    const limit = Math.min(30, Math.max(5, Number(req.query.limit) || 25));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const url = `https://itunes.apple.com/search?media=podcast&country=IN&limit=${limit}&term=${encodeURIComponent(
        term
      )}`;
      const r = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'KafalFM/2.0 (Podcast-Discovery)' },
      });
      if (!r.ok) {
        res.json({ resultCount: 0, results: [] });
        return;
      }
      const data = await r.json();
      res.json(data);
    } catch {
      res.json({ resultCount: 0, results: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // Resilient RSS-to-JSON Endpoint (Validates public feed host, tries rss2json API, then falls back to safe direct XML parsing)
  app.get('/api/podcasts/rss', async (req, res) => {
    const rawRssUrl = String(req.query.rss_url || '').trim();
    let validatedFeedUrl: URL;
    try {
      validatedFeedUrl = await assertSafePublicUrl(rawRssUrl);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      res
        .status(code === 'HOST_NOT_PERMITTED' ? 403 : 400)
        .json({ status: 'error', items: [] });
      return;
    }

    const rssUrl = validatedFeedUrl.toString();

    const decodeXmlEntities = (str: string): string =>
      str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim();

    const extractTag = (block: string, tagName: string): string => {
      const escaped = tagName.replace(/:/g, '\\:');
      const regex = new RegExp(
        `<${escaped}(?:\\s+[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
        'i'
      );
      const m = block.match(regex);
      return m ? decodeXmlEntities(m[1]) : '';
    };

    const extractAttr = (
      block: string,
      tagName: string,
      attrName: string
    ): string => {
      const escaped = tagName.replace(/:/g, '\\:');
      const regex = new RegExp(
        `<${escaped}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*>`,
        'i'
      );
      const m = block.match(regex);
      return m ? decodeXmlEntities(m[1]) : '';
    };

    // 1. Try rss2json first
    try {
      const c1 = new AbortController();
      const t1 = setTimeout(() => c1.abort(), 4500);
      try {
        const r2j = await fetch(
          `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`,
          { signal: c1.signal }
        );
        if (r2j.ok) {
          const jData = await r2j.json();
          if (jData?.status === 'ok' && Array.isArray(jData?.items)) {
            res.json(jData);
            return;
          }
        }
      } finally {
        clearTimeout(t1);
      }
    } catch {
      // Fallback to direct XML fetch & parse
    }

    // 2. Direct Server-Side XML Parser (handles RSS 2.0 & YouTube Atom XML feeds with redirect & size safety)
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 6000);
    try {
      const { response: xmlRes } = await fetchSafeExternalUrl(rssUrl, {
        signal: c2.signal,
        maxRedirects: 3,
        headers: {
          'User-Agent': 'KafalFM/2.0 (Podcast-RSS-Sync)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
      });
      if (!xmlRes.ok) {
        res.json({ status: 'error', items: [] });
        return;
      }
      const xmlBuf = await readResponseBufferWithLimit(xmlRes, 2 * 1024 * 1024);
      const xml = xmlBuf.toString('utf8');
      const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);

      if (isAtom) {
        const feedTitle = extractTag(xml, 'title') || 'YouTube Podcast Feed';
        const feedAuthor =
          extractTag(xml, 'name') || extractTag(xml, 'author') || feedTitle;
        const entryBlocks = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
        const items = entryBlocks.slice(0, 15).map((entry) => {
          const rawVideoId = extractTag(entry, 'yt:videoId');
          const videoId = /^[a-zA-Z0-9_-]{11}$/.test(rawVideoId) ? rawVideoId : '';
          const title = extractTag(entry, 'title') || 'Podcast Episode';
          const pubDate =
            extractTag(entry, 'published') || extractTag(entry, 'updated');
          const description =
            extractTag(entry, 'media:description') ||
            extractTag(entry, 'summary') ||
            title;
          const thumb =
            sanitizeHttpUrlString(extractAttr(entry, 'media:thumbnail', 'url')) ||
            (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');
          const link =
            sanitizeHttpUrlString(extractAttr(entry, 'link', 'href')) ||
            (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');
          return {
            title,
            pubDate,
            link,
            guid: videoId || link,
            author: feedAuthor,
            thumbnail: thumb,
            description,
            enclosure: {},
          };
        });
        res.json({
          status: 'ok',
          feed: { title: feedTitle, author: feedAuthor, image: items[0]?.thumbnail || '' },
          items,
        });
        return;
      }

      // Standard Podcast RSS 2.0
      const channelHeader = xml.split(/<item[\s>]/i)[0] || xml;
      const feedTitle = extractTag(channelHeader, 'title') || 'Podcast Feed';
      const feedAuthor =
        extractTag(channelHeader, 'itunes:author') ||
        extractTag(channelHeader, 'author') ||
        feedTitle;
      const feedImage =
        sanitizeHttpUrlString(extractAttr(channelHeader, 'itunes:image', 'href')) ||
        sanitizeHttpUrlString(extractTag(channelHeader, 'url')) ||
        '';
      const feedDesc =
        extractTag(channelHeader, 'itunes:summary') ||
        extractTag(channelHeader, 'description') ||
        '';

      const itemBlocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
      const items = itemBlocks.slice(0, 20).map((item) => {
        const title = extractTag(item, 'title') || 'Untitled Episode';
        const pubDate = extractTag(item, 'pubDate');
        const link = sanitizeHttpUrlString(extractTag(item, 'link'));
        const guid = extractTag(item, 'guid') || link || title;
        const description =
          extractTag(item, 'content:encoded') ||
          extractTag(item, 'itunes:summary') ||
          extractTag(item, 'description') ||
          '';
        const enclosureUrl = sanitizeHttpUrlString(
          extractAttr(item, 'enclosure', 'url') ||
            extractAttr(item, 'media:content', 'url') ||
            ''
        );
        const enclosureType =
          extractAttr(item, 'enclosure', 'type') || 'audio/mpeg';
        const duration = extractTag(item, 'itunes:duration');
        const thumbnail =
          sanitizeHttpUrlString(extractAttr(item, 'itunes:image', 'href')) ||
          feedImage;

        return {
          title,
          pubDate,
          link,
          guid,
          author: extractTag(item, 'itunes:author') || feedAuthor,
          thumbnail,
          description,
          duration,
          enclosure: enclosureUrl
            ? { link: enclosureUrl, type: enclosureType }
            : {},
        };
      });

      res.json({
        status: 'ok',
        feed: {
          title: feedTitle,
          author: feedAuthor,
          image: feedImage,
          description: feedDesc,
        },
        items,
      });
    } catch {
      res.json({ status: 'error', items: [] });
    } finally {
      clearTimeout(t2);
    }
  });

  // Full Artist Catalog & In-Artist Live Search Endpoint (aggregates multi-query YouTube + Open Audio)
  app.get('/api/artist-songs', async (req, res) => {
    const artist = String(req.query.artist || '').trim();
    const region = String(req.query.region || '').trim();
    const q = String(req.query.q || '').trim();
    const keywords = String(req.query.keywords || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const deep = String(req.query.deep || '') === '1';

    if (!artist && !q) {
      res.json({ youtubeResults: [], openAudioResults: [] });
      return;
    }

    const queries: string[] = [];
    if (q) {
      if (artist) {
        queries.push(`${artist} ${q} song`);
        queries.push(`${artist} ${q} ${region || 'Pahadi'}`);
        if (keywords[0] && keywords[0].toLowerCase() !== artist.toLowerCase()) {
          queries.push(`${keywords[0]} ${q}`);
        }
      } else {
        queries.push(`${q} Uttarakhandi Pahadi song`);
        queries.push(`${q} Garhwali Kumaoni song`);
      }
    } else if (deep) {
      queries.push(`${artist} all songs`);
      queries.push(`${artist} ${region || 'Garhwali Kumaoni'} hit songs`);
      queries.push(`${artist} old classic folk songs`);
      queries.push(`${artist} new song audio`);
    } else {
      queries.push(`${artist} songs`);
      queries.push(`${artist} ${region || 'Garhwali Kumaoni'} hit song`);
      queries.push(`${artist} official video song`);
    }

    const openQuery = q ? `${artist} ${q}`.trim() : artist;

    try {
      const [ytBatches, openAudioRes] = await Promise.all([
        Promise.allSettled(
          queries.map((queryStr) => fetchYouTubeSearchResults(queryStr, 25))
        ),
        (async () => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2800);
          try {
            const ovRes = await fetch(
              `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(openQuery)}&page_size=6`,
              {
                signal: controller.signal,
                headers: {
                  'User-Agent': 'KafalFM/1.0 (https://kafalfm.app; music-archive)',
                },
              }
            );
            if (!ovRes.ok) return [];
            const data = await ovRes.json();
            const items = Array.isArray(data?.results) ? data.results : [];
            return items
              .filter(
                (it: { url?: string }) =>
                  typeof it?.url === 'string' && it.url.startsWith('http')
              )
              .map(
                (it: {
                  id: string;
                  title?: string;
                  creator?: string;
                  url: string;
                  duration?: number;
                  license?: string;
                  license_version?: string;
                  license_url?: string;
                  foreign_landing_url?: string;
                  thumbnail?: string;
                }) => {
                  const durSec = it.duration
                    ? Math.max(15, Math.round(it.duration / 1000))
                    : 180;
                  const m = Math.floor(durSec / 60);
                  const s = Math.floor(durSec % 60);
                  const licLabel = it.license
                    ? `CC ${it.license.toUpperCase()}${it.license_version ? ` ${it.license_version}` : ''}`
                    : 'Creative Commons';
                  return {
                    id: `ov-${it.id}`,
                    title: it.title || openQuery,
                    artist: it.creator || artist || 'Open Audio Creator',
                    audioUrl: it.url,
                    durationSeconds: durSec,
                    durationText: `${m}:${s < 10 ? '0' : ''}${s}`,
                    license: licLabel,
                    licenseUrl: it.license_url,
                    sourceName: 'Openverse' as const,
                    sourceUrl: it.foreign_landing_url || it.url,
                    thumbnail: it.thumbnail || undefined,
                  };
                }
              );
          } catch {
            return [];
          } finally {
            clearTimeout(timer);
          }
        })(),
      ]);

      const mergedMap = new Map<string, ServerYouTubeResult>();
      for (const batch of ytBatches) {
        if (batch.status === 'fulfilled') {
          for (const item of batch.value) {
            if (!mergedMap.has(item.videoId)) {
              mergedMap.set(item.videoId, item);
            }
          }
        }
      }

      // Rank individual songs (<= 14 min) ahead of long multi-song jukeboxes while preserving all results
      const allYt = Array.from(mergedMap.values()).sort((a, b) => {
        const aIsSingle = a.durationSeconds >= 60 && a.durationSeconds <= 840 ? 0 : 1;
        const bIsSingle = b.durationSeconds >= 60 && b.durationSeconds <= 840 ? 0 : 1;
        return aIsSingle - bIsSingle;
      });

      res.json({
        youtubeResults: allYt.slice(0, 60),
        openAudioResults: openAudioRes.slice(0, 6),
      });
    } catch {
      res.json({ youtubeResults: [], openAudioResults: [] });
    }
  });

  // Global Copyright-Free Audio Search (Openverse, Internet Archive, Wikimedia Commons)
  app.get('/api/global-free-search', async (req, res) => {
    const rawQ = String(req.query.q || '').trim();
    if (!rawQ) {
      res.json({ results: [] });
      return;
    }

    interface GlobalFreeResult {
      id: string;
      title: string;
      artist: string;
      audioUrl: string;
      durationSeconds: number;
      durationText: string;
      license: string;
      licenseUrl?: string;
      sourceName: 'Openverse' | 'Internet Archive' | 'Wikimedia Commons';
      sourceUrl: string;
      thumbnail?: string;
    }

    const fmtDuration = (sec: number): string => {
      if (!sec || sec <= 0) return '3:30';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const fetchJsonWithTimeout = async (url: string, ms = 4800) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ms);
      try {
        const r = await fetch(url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'KafalFM/1.0 (https://kafalfm.app; music-archive)',
          },
        });
        if (!r.ok) return null;
        return await r.json();
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };

    // 1. Openverse Audio API (CC0, CC-BY, CC-BY-SA, PDM across Wikimedia, Jamendo, Freesound)
    const openverseTask = async (): Promise<GlobalFreeResult[]> => {
      const data = await fetchJsonWithTimeout(
        `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(rawQ)}&page_size=10`,
        4500
      );
      const items = Array.isArray(data?.results) ? data.results : [];
      return items
        .filter((it: { url?: string }) => typeof it?.url === 'string' && it.url.startsWith('http'))
        .map(
          (it: {
            id: string;
            title?: string;
            creator?: string;
            url: string;
            duration?: number;
            license?: string;
            license_version?: string;
            license_url?: string;
            foreign_landing_url?: string;
            thumbnail?: string;
          }) => {
            const durSec = it.duration ? Math.max(15, Math.round(it.duration / 1000)) : 180;
            const licLabel = it.license
              ? `CC ${it.license.toUpperCase()}${it.license_version ? ` ${it.license_version}` : ''}`
              : 'Creative Commons';
            return {
              id: `ov-${it.id}`,
              title: it.title || rawQ,
              artist: it.creator || 'Open Audio Creator',
              audioUrl: it.url,
              durationSeconds: durSec,
              durationText: fmtDuration(durSec),
              license: licLabel,
              licenseUrl: it.license_url,
              sourceName: 'Openverse' as const,
              sourceUrl: it.foreign_landing_url || it.url,
              thumbnail: it.thumbnail || undefined,
            };
          }
        )
        .slice(0, 6);
    };

    // 2. Internet Archive Open Music / Netlabels / Public Domain Audio
    const internetArchiveTask = async (): Promise<GlobalFreeResult[]> => {
      const iaQuery = `mediatype:audio AND (collection:opensource_audio OR collection:audio_music OR collection:netlabels) AND (${rawQ})`;
      const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
        iaQuery
      )}&fl[]=identifier,title,creator,licenseurl&rows=5&output=json`;
      const data = await fetchJsonWithTimeout(searchUrl, 4500);
      const docs = Array.isArray(data?.response?.docs) ? data.response.docs : [];

      const resolved = await Promise.all(
        docs.slice(0, 4).map(
          async (doc: {
            identifier: string;
            title?: string;
            creator?: string;
            licenseurl?: string;
          }): Promise<GlobalFreeResult | null> => {
            const meta = await fetchJsonWithTimeout(
              `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`,
              3500
            );
            const files = Array.isArray(meta?.result) ? meta.result : [];
            const audioFile = files.find(
              (f: { name?: string; private?: string; length?: string }) =>
                typeof f?.name === 'string' &&
                f.private !== 'true' &&
                /\.(mp3|ogg|m4a)$/i.test(f.name) &&
                (!f.length || parseFloat(f.length) < 1200)
            );
            if (!audioFile) return null;
            const durSec = audioFile.length
              ? Math.max(20, Math.round(parseFloat(audioFile.length)))
              : 210;
            return {
              id: `ia-${doc.identifier}`,
              title: String(doc.title || doc.identifier),
              artist: String(doc.creator || 'Internet Archive Artist'),
              audioUrl: `https://archive.org/download/${encodeURIComponent(
                doc.identifier
              )}/${encodeURIComponent(audioFile.name)}`,
              durationSeconds: durSec,
              durationText: fmtDuration(durSec),
              license: doc.licenseurl?.includes('publicdomain')
                ? 'Public Domain'
                : 'Open Archive / CC',
              licenseUrl: doc.licenseurl,
              sourceName: 'Internet Archive' as const,
              sourceUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
              thumbnail: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
            };
          }
        )
      );

      return resolved.filter(Boolean) as GlobalFreeResult[];
    };

    // 3. Wikimedia Commons Direct Open-License Audio Search
    const wikimediaTask = async (): Promise<GlobalFreeResult[]> => {
      const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
        `filetype:audio ${rawQ}`
      )}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime|extmetadata&format=json`;
      const data = await fetchJsonWithTimeout(wmUrl, 4200);
      const pagesObj = data?.query?.pages || {};
      const pages = Object.values(pagesObj) as Array<{
        pageid: number;
        title?: string;
        imageinfo?: Array<{
          url?: string;
          descriptionurl?: string;
          extmetadata?: {
            LicenseShortName?: { value?: string };
            Artist?: { value?: string };
          };
        }>;
      }>;

      return pages
        .map((p) => {
          const info = p.imageinfo?.[0];
          if (!info?.url) return null;
          const cleanTitle = (p.title || 'Wikimedia Audio')
            .replace(/^File:/i, '')
            .replace(/\.(ogg|mp3|wav|flac|oga)$/i, '')
            .replace(/_/g, ' ');
          const rawArtist = info.extmetadata?.Artist?.value || 'Wikimedia Commons';
          const cleanArtist = rawArtist.replace(/<[^>]+>/g, '').trim() || 'Wikimedia Commons';
          const license =
            info.extmetadata?.LicenseShortName?.value || 'CC / Free Cultural Work';
          return {
            id: `wm-${p.pageid}`,
            title: cleanTitle,
            artist: cleanArtist.slice(0, 60),
            audioUrl: info.url,
            durationSeconds: 180,
            durationText: '3:00',
            license,
            sourceName: 'Wikimedia Commons' as const,
            sourceUrl: info.descriptionurl || info.url,
          };
        })
        .filter(Boolean) as GlobalFreeResult[];
    };

    try {
      const [ovRes, iaRes, wmRes] = await Promise.allSettled([
        openverseTask(),
        internetArchiveTask(),
        wikimediaTask(),
      ]);

      const combined: GlobalFreeResult[] = [
        ...(ovRes.status === 'fulfilled' ? ovRes.value : []),
        ...(iaRes.status === 'fulfilled' ? iaRes.value : []),
        ...(wmRes.status === 'fulfilled' ? wmRes.value : []),
      ];

      // Deduplicate by audioUrl
      const seen = new Set<string>();
      const unique = combined.filter((item) => {
        if (!item.audioUrl || seen.has(item.audioUrl)) return false;
        seen.add(item.audioUrl);
        return true;
      });

      res.json({ results: unique.slice(0, 12) });
    } catch {
      res.json({ results: [] });
    }
  });

  // SSRF-Safe Public Playlist URL Importer (Spotify, YouTube Music, Apple Music, JioSaavn, SoundCloud, JSON/CSV/M3U)
  app.post('/api/import-playlist-url', async (req, res) => {
    const rawInput = String(req.body?.url || '').trim().slice(0, 2048);
    if (!rawInput) {
      res.status(400).json({ ok: false, error: 'Please paste a playlist URL.' });
      return;
    }

    // Support spotify:playlist:<id> URIs as HTTPS links
    let normalizedUrl = rawInput;
    const uriMatch = rawInput.match(/^spotify:(playlist|album|track):([a-zA-Z0-9]+)$/i);
    if (uriMatch) {
      normalizedUrl = `https://open.spotify.com/${uriMatch[1].toLowerCase()}/${uriMatch[2]}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);

    const decodeHtmlEntities = (s: string) =>
      s
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\u00a0/g, ' ')
        .trim();

    try {
      const validated = await assertSafePublicUrl(normalizedUrl);
      const hostname = validated.hostname.toLowerCase();

      // 1. Spotify Public Embed Extraction (zero API key required)
      if (hostname === 'open.spotify.com' || hostname.endsWith('.spotify.com') || hostname === 'spotify.link') {
        let targetSpotifyUrl = validated.toString();
        if (hostname === 'spotify.link') {
          const hopRes = await fetchSafeExternalUrl(targetSpotifyUrl, {
            signal: controller.signal,
            maxRedirects: 3,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            },
          });
          targetSpotifyUrl = hopRes.finalUrl.toString();
        }

        const spMatch = targetSpotifyUrl.match(
          /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track)\/([a-zA-Z0-9]+)/i
        );
        if (!spMatch) {
          res.status(400).json({
            ok: false,
            error: 'Please paste a valid public Spotify playlist, album, or track URL (e.g., https://open.spotify.com/playlist/...).',
          });
          return;
        }

        const spKind = spMatch[1].toLowerCase();
        const spId = spMatch[2];
        const embedUrl = `https://open.spotify.com/embed/${spKind}/${spId}`;
        const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/${spKind}/${spId}`)}`;

        const [embedResult, oembedResult] = await Promise.allSettled([
          fetchSafeExternalUrl(embedUrl, {
            signal: controller.signal,
            maxRedirects: 2,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9',
            },
          }),
          fetchSafeExternalUrl(oembedUrl, {
            signal: controller.signal,
            maxRedirects: 2,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            },
          }),
        ]);

        let oembedTitle = '';
        let oembedCover: string | undefined;
        if (oembedResult.status === 'fulfilled' && oembedResult.value.response.ok) {
          try {
            const oembedJson = (await oembedResult.value.response.json()) as {
              title?: string;
              thumbnail_url?: string;
            };
            oembedTitle = decodeHtmlEntities(String(oembedJson.title || ''));
            oembedCover = sanitizeHttpUrlString(oembedJson.thumbnail_url || '') || undefined;
          } catch {
            // ignore oEmbed parse error
          }
        }

        if (embedResult.status !== 'fulfilled' || !embedResult.value.response.ok) {
          res.status(422).json({
            ok: false,
            error: 'Could not read that Spotify link. Make sure the playlist is set to Public, or export it as CSV/JSON and upload it below.',
          });
          return;
        }

        const htmlBuf = await readResponseBufferWithLimit(
          embedResult.value.response,
          4 * 1024 * 1024
        );
        const html = htmlBuf.toString('utf-8');

        let entity: Record<string, unknown> | null = null;
        const nextDataMatch = html.match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
        if (nextDataMatch?.[1]) {
          try {
            const nextData = JSON.parse(nextDataMatch[1]);
            entity = nextData?.props?.pageProps?.state?.data?.entity || null;
          } catch {
            entity = null;
          }
        }

        if (!entity) {
          const initialStateMatch = html.match(/<script[^>]*id="initial-state"[^>]*>([\s\S]*?)<\/script>/i);
          if (initialStateMatch?.[1]) {
            try {
              const decoded = Buffer.from(initialStateMatch[1].trim(), 'base64').toString('utf-8');
              const parsedState = JSON.parse(decoded);
              entity = parsedState?.data?.entity || null;
            } catch {
              entity = null;
            }
          }
        }

        const rawTrackList: Array<{
          title?: string;
          name?: string;
          subtitle?: string;
          artists?: Array<{ name?: string }>;
          duration?: number;
          uri?: string;
        }> = Array.isArray(entity?.trackList)
          ? (entity.trackList as Array<{
              title?: string;
              name?: string;
              subtitle?: string;
              artists?: Array<{ name?: string }>;
              duration?: number;
              uri?: string;
            }>)
          : [];

        const visualIdentity = entity?.visualIdentity as { image?: Array<{ url?: string }> } | undefined;
        const coverArt = entity?.coverArt as { sources?: Array<{ url?: string }> } | undefined;
        const coverSources: Array<{ url?: string }> =
          visualIdentity?.image || coverArt?.sources || [];
        const coverUrl =
          oembedCover || sanitizeHttpUrlString(coverSources[0]?.url || '') || undefined;

        const tracks =
          rawTrackList.length > 0
            ? rawTrackList
                .filter((t) => t?.title || t?.name)
                .map((t) => {
                  const artistFromArr = Array.isArray(t.artists)
                    ? t.artists.map((a) => a?.name).filter(Boolean).join(', ')
                    : '';
                  return {
                    title: decodeHtmlEntities(String(t.title || t.name || '')),
                    artist: decodeHtmlEntities(
                      String(t.subtitle || artistFromArr || 'Spotify Artist')
                    ),
                    durationSeconds:
                      typeof t.duration === 'number' && t.duration > 0
                        ? Math.round(t.duration / 1000)
                        : 210,
                    thumbnailUrl: coverUrl,
                    sourceTrackUri: typeof t.uri === 'string' ? t.uri : undefined,
                  };
                })
            : spKind === 'track' && (entity?.name || entity?.title)
              ? [
                  {
                    title: decodeHtmlEntities(String(entity.name || entity.title)),
                    artist: decodeHtmlEntities(
                      Array.isArray(entity.artists)
                        ? (entity.artists as Array<{ name?: string }>)
                            .map((a) => a?.name)
                            .filter(Boolean)
                            .join(', ')
                        : String(entity.subtitle || 'Spotify Artist')
                    ),
                    durationSeconds:
                      typeof entity.duration === 'number' && entity.duration > 0
                        ? Math.round(entity.duration / 1000)
                        : 210,
                    thumbnailUrl: coverUrl,
                    sourceTrackUri:
                      typeof entity.uri === 'string' ? entity.uri : undefined,
                  },
                ]
              : [];

        if (tracks.length === 0) {
          res.status(422).json({
            ok: false,
            error: 'No tracks found on this Spotify playlist. Make sure it is set to Public (not Private or Personalized Daily Mix), or upload a CSV / paste tracks below.',
          });
          return;
        }

        const playlistName = decodeHtmlEntities(
          oembedTitle || String(entity?.name || entity?.title || 'Spotify Playlist')
        );
        const ownerName = decodeHtmlEntities(String(entity?.subtitle || ''));

        res.json({
          ok: true,
          sourceApp: 'spotify',
          name: playlistName,
          description: ownerName
            ? `Imported from Spotify (${ownerName}) · ${tracks.length} tracks`
            : `Imported from Spotify · ${tracks.length} tracks`,
          coverUrl,
          ownerName: ownerName || undefined,
          sourceUrl: targetSpotifyUrl,
          tracks,
        });
        return;
      }

      // 2. YouTube & YouTube Music Playlists
      if (hostname.includes('youtube.com') || hostname === 'youtu.be') {
        const listId = validated.searchParams.get('list');
        const targetYtUrl = listId
          ? `https://www.youtube.com/playlist?list=${encodeURIComponent(listId)}&hl=en`
          : validated.toString();
        const { response: ytRes } = await fetchSafeExternalUrl(targetYtUrl, {
          signal: controller.signal,
          maxRedirects: 3,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (!ytRes.ok) {
          res.status(422).json({
            ok: false,
            error: 'Unable to fetch that YouTube / YouTube Music playlist. Ensure it is Unlisted or Public.',
          });
          return;
        }
        const html = (await readResponseBufferWithLimit(ytRes, 4 * 1024 * 1024)).toString('utf-8');
        const marker = 'var ytInitialData = ';
        const idx = html.indexOf(marker);
        const tracks: Array<{
          title: string;
          artist: string;
          durationSeconds?: number;
          thumbnailUrl?: string;
        }> = [];
        let playlistName = 'YouTube Music Playlist';
        let coverUrl: string | undefined;

        if (idx !== -1) {
          const startBrace = html.indexOf('{', idx);
          const endScript = html.indexOf(';</script>', startBrace);
          if (startBrace !== -1 && endScript !== -1) {
            const ytData = JSON.parse(html.slice(startBrace, endScript));
            playlistName =
              ytData?.metadata?.playlistMetadataRenderer?.title ||
              ytData?.header?.playlistHeaderRenderer?.title?.simpleText ||
              playlistName;
            const tabs = ytData?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
            const sectionContents =
              tabs[0]?.tabRenderer?.content?.sectionListRenderer?.contents || [];
            for (const sec of sectionContents) {
              const items = sec?.itemSectionRenderer?.contents || [];
              for (const item of items) {
                const plItems = item?.playlistVideoListRenderer?.contents || [];
                for (const entry of plItems) {
                  const v = entry?.playlistVideoRenderer;
                  if (!v?.videoId) continue;
                  const rawTitle =
                    v.title?.runs?.[0]?.text || v.title?.simpleText || '';
                  if (!rawTitle || /^\[(?:deleted|private) video\]$/i.test(rawTitle)) continue;
                  const rawChannel =
                    v.shortBylineText?.runs?.[0]?.text || 'YouTube Artist';
                  const dashMatch = rawTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
                  const cleanTitle = dashMatch
                    ? dashMatch[2].replace(/\((?:official|lyric|audio|video)[^)]*\)/gi, '').trim()
                    : rawTitle.replace(/\((?:official|lyric|audio|video)[^)]*\)/gi, '').trim();
                  const cleanArtist = dashMatch
                    ? dashMatch[1].trim()
                    : rawChannel.replace(/\s*-\s*Topic$/i, '').trim();
                  const lenSec = Number(v.lengthSeconds) || parseDurationTextToSeconds(v.lengthText?.simpleText || '');
                  const thumb = `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
                  if (!coverUrl) coverUrl = thumb;
                  tracks.push({
                    title: cleanTitle || rawTitle,
                    artist: cleanArtist || 'YouTube Artist',
                    durationSeconds: lenSec > 0 ? lenSec : 210,
                    thumbnailUrl: thumb,
                  });
                }
              }
            }
          }
        }

        if (tracks.length === 0) {
          res.status(422).json({
            ok: false,
            error: 'No tracks detected in that YouTube playlist link. Make sure the playlist URL includes ?list=... and is public.',
          });
          return;
        }

        res.json({
          ok: true,
          sourceApp: hostname.includes('music.youtube') ? 'youtube-music' : 'other',
          name: decodeHtmlEntities(playlistName),
          description: `Imported from YouTube (${tracks.length} tracks)`,
          coverUrl,
          sourceUrl: targetYtUrl,
          tracks: tracks.slice(0, 120),
        });
        return;
      }

      // 3. Generic Public Playlist Pages (Apple Music, JioSaavn, SoundCloud, Raw JSON/CSV/M3U)
      const { response: extRes, finalUrl } = await fetchSafeExternalUrl(validated.toString(), {
        signal: controller.signal,
        maxRedirects: 3,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      if (!extRes.ok) {
        res.status(422).json({
          ok: false,
          error: `Unable to load playlist page (HTTP ${extRes.status}). Try exporting CSV/JSON or pasting the song list directly.`,
        });
        return;
      }

      const contentType = (extRes.headers.get('content-type') || '').toLowerCase();
      const bodyText = (await readResponseBufferWithLimit(extRes, 4 * 1024 * 1024)).toString('utf-8');

      // Direct JSON / CSV / M3U link
      if (
        contentType.includes('application/json') ||
        contentType.includes('text/csv') ||
        contentType.includes('audio/mpegurl') ||
        contentType.includes('text/plain') ||
        /^\s*(\{|\[|#EXTM3U)/.test(bodyText)
      ) {
        res.json({
          ok: true,
          sourceApp: 'other',
          rawText: bodyText,
          sourceUrl: finalUrl.toString(),
          tracks: [],
        });
        return;
      }

      const finalHost = finalUrl.hostname.toLowerCase();
      const detectedApp = finalHost.includes('apple.com')
        ? 'apple-music'
        : finalHost.includes('jiosaavn.com') || finalHost.includes('saavn.com')
          ? 'jiosaavn'
          : finalHost.includes('soundcloud.com')
            ? 'soundcloud'
            : 'other';

      const ogTitleMatch = bodyText.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
      const htmlTitleMatch = bodyText.match(/<title>([^<]+)<\/title>/i);
      const ogImageMatch = bodyText.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
      const playlistName = decodeHtmlEntities(
        ogTitleMatch?.[1] || htmlTitleMatch?.[1] || 'Imported Playlist'
      )
        .replace(/\s*[-|]\s*(Apple Music|JioSaavn|SoundCloud).*$/i, '')
        .trim();
      const coverUrl = sanitizeHttpUrlString(ogImageMatch?.[1] || '') || undefined;

      const extractedTracks: Array<{
        title: string;
        artist: string;
        album?: string;
        durationSeconds?: number;
        thumbnailUrl?: string;
      }> = [];

      // Try JSON-LD structured playlist metadata (Apple Music / SoundCloud / etc.)
      const ldMatches = bodyText.matchAll(
        /<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi
      );
      for (const m of ldMatches) {
        try {
          const ld = JSON.parse(m[1]);
          const trackNodes = Array.isArray(ld?.track)
            ? ld.track
            : Array.isArray(ld?.itemListElement)
              ? ld.itemListElement.map((el: { item?: unknown }) => el?.item || el)
              : [];
          for (const tr of trackNodes) {
            if (!tr || typeof tr !== 'object') continue;
            const title = String(tr.name || tr.title || '').trim();
            if (!title) continue;
            const artist =
              typeof tr.byArtist === 'string'
                ? tr.byArtist
                : Array.isArray(tr.byArtist)
                  ? tr.byArtist.map((a: { name?: string }) => a?.name).filter(Boolean).join(', ')
                  : tr.byArtist?.name || 'Imported Artist';
            extractedTracks.push({
              title: decodeHtmlEntities(title),
              artist: decodeHtmlEntities(String(artist || 'Imported Artist')),
              album: typeof tr.inAlbum?.name === 'string' ? decodeHtmlEntities(tr.inAlbum.name) : undefined,
            });
          }
        } catch {
          // ignore malformed ld+json block
        }
      }

      // Apple Music serialized server data fallback
      if (extractedTracks.length === 0 && detectedApp === 'apple-music') {
        const appleDataMatch = bodyText.match(
          /<script[^>]+id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/i
        );
        if (appleDataMatch) {
          try {
            const rawJson = appleDataMatch[1];
            const itemMatches = rawJson.matchAll(
              /"title":"([^"]{2,120})","artistName":"([^"]{2,100})"/g
            );
            const seenPairs = new Set<string>();
            for (const im of itemMatches) {
              const title = decodeHtmlEntities(im[1]);
              const artist = decodeHtmlEntities(im[2]);
              const key = `${title.toLowerCase()}::${artist.toLowerCase()}`;
              if (!seenPairs.has(key)) {
                seenPairs.add(key);
                extractedTracks.push({ title, artist });
              }
              if (extractedTracks.length >= 120) break;
            }
          } catch {
            // ignore
          }
        }
      }

      // JioSaavn embedded song list fallback
      if (extractedTracks.length === 0 && detectedApp === 'jiosaavn') {
        const saavnMatches = bodyText.matchAll(
          /"song":"([^"]{2,120})","album":"([^"]{1,120})"[\s\S]{0,400}?"primary_artists":"([^"]{2,120})"/g
        );
        const seenPairs = new Set<string>();
        for (const sm of saavnMatches) {
          const title = decodeHtmlEntities(sm[1]);
          const album = decodeHtmlEntities(sm[2]);
          const artist = decodeHtmlEntities(sm[3]);
          const key = `${title.toLowerCase()}::${artist.toLowerCase()}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            extractedTracks.push({ title, artist, album });
          }
          if (extractedTracks.length >= 120) break;
        }
      }

      if (extractedTracks.length === 0) {
        res.status(422).json({
          ok: false,
          error: 'Could not extract individual tracks from that URL automatically. Export as CSV/JSON or paste the track list below to import instantly.',
        });
        return;
      }

      res.json({
        ok: true,
        sourceApp: detectedApp,
        name: playlistName,
        description: `Imported from ${finalHost} · ${extractedTracks.length} tracks`,
        coverUrl,
        sourceUrl: finalUrl.toString(),
        tracks: extractedTracks.slice(0, 150),
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'HOST_NOT_PERMITTED') {
        res.status(403).json({ ok: false, error: 'Host not permitted.' });
        return;
      }
      if (
        code === 'INVALID_URL' ||
        code === 'MALFORMED_URL' ||
        code === 'UNSUPPORTED_PROTOCOL'
      ) {
        res.status(400).json({ ok: false, error: 'Please enter a valid http/https playlist URL.' });
        return;
      }
      res.status(502).json({
        ok: false,
        error: 'Unable to fetch that playlist link right now. You can paste its track list or upload a CSV/JSON export below.',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Bounded server-side in-memory cache for 360° dossiers to prevent unbounded memory growth
  const MAX_DOSSIER_CACHE_ENTRIES = 200;
  const serverDossierCache = new Map<
    string,
    { dossier: Record<string, unknown>; sources: Array<{ uri: string; title: string }> }
  >();

  // Enrich or Generate 360° Song & Album Intelligence Dossier using Gemini + Google Search Grounding
  app.post('/api/dossier360', async (req, res) => {
    const { title, artist, albumTitle, region, folkForm, query, forceRefresh } =
      req.body || {};
    const targetQuery = String(query || `${title || ''} ${artist || ''}`)
      .trim()
      .slice(0, 220);

    if (!targetQuery) {
      res.status(400).json({ error: 'Missing song title or search query.' });
      return;
    }

    const cacheKey = targetQuery.toLowerCase();
    if (!forceRefresh && serverDossierCache.has(cacheKey)) {
      const cached = serverDossierCache.get(cacheKey)!;
      res.json({
        enriched: true,
        fromCache: true,
        dossier: cached.dossier,
        sources: cached.sources,
      });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(200).json({
        enriched: false,
        message: 'Using pre-populated offline Uttarakhandi encyclopedia.',
        dossier: null,
        sources: [],
      });
      return;
    }

    const prompt = `You are the chief ethnomusicologist and archivist for "Kafal FM (काफल)", the definitive encyclopedia of Uttarakhandi (Garhwali, Kumaoni, and Jaunsari) music.
Research authentic real-world details about the Uttarakhandi song or album: "${targetQuery}" (Artist hint: "${artist || 'Unknown'}", Album hint: "${albumTitle || ''}", Region: "${region || 'Uttarakhand'}", Folk Form: "${folkForm || 'Lok Geet'}").

Return ONLY a valid JSON object (no markdown commentary outside the JSON) matching this exact structure:
{
  "title": "Official English/Romanized Song Title",
  "devanagariTitle": "देवनागरी शीर्षक",
  "artist": "Lead Singer(s)",
  "region": "Garhwali" | "Kumaoni" | "Jaunsari",
  "valley": "Specific valley/district e.g. Pauri Garhwal, Almora, Chamoli, Pithoragarh, Chakrata",
  "era": "Golden Classics" | "2000s Revival" | "Modern Indie",
  "releaseYear": "e.g. 1994 or 2021",
  "folkForm": "e.g. Lok Geet, Chanchari, Chaitwal, Jagar, Biraha, Dance Folk",
  "youtubeId": "11-character YouTube video ID if found on YouTube, or empty string",
  "album": {
    "title": "Parent Album or Cassette Name",
    "releaseYear": "Year",
    "label": "e.g. Rama Cassettes, T-Series Regional, Neelam Cassettes, Pandavaas Creations",
    "linerNotes": "2-3 sentences on the cultural significance of this cassette/album.",
    "tracklist": ["Track 1 Title", "Track 2 Title", "Track 3 Title", "Track 4 Title"]
  },
  "credits": {
    "leadSingers": "Lead vocalist(s)",
    "coSingers": "Co-singers or chorus",
    "lyricist": "Poet / Lyricist name",
    "composer": "Music Director / Traditional Folk",
    "arranger": "Music Arranger / Producer",
    "studio": "Recording Studio (Delhi / Dehradun / Almora)",
    "label": "Record Label / Cassette Company",
    "director": "Video Director",
    "cast": "Featured Actors / Performers"
  },
  "behindTheScenes": {
    "originAndInspiration": "2-3 rich sentences on the emotional theme (khuded/migration, bugyal nature, festival, historical Panwara) and how the song was conceived.",
    "makingAndAnecdotes": "2-3 sentences on filming locations (villages, temples, valleys), recording trivia, and cultural milestones or viral impact."
  },
  "lyrics": {
    "devanagari": ["Line 1 in Devanagari", "Line 2 in Devanagari", "Line 3 in Devanagari", "Line 4 in Devanagari"],
    "romanized": ["Line 1 Romanized", "Line 2 Romanized", "Line 3 Romanized", "Line 4 Romanized"],
    "meaning": ["Line 1 English & Hindi meaning", "Line 2 English & Hindi meaning", "Line 3 English & Hindi meaning", "Line 4 English & Hindi meaning"]
  },
  "glossary": [
    { "word": "Pahadi word", "devanagari": "देवनागरी", "dialect": "Garhwali/Kumaoni", "literal": "Literal meaning", "culturalContext": "Deep cultural significance in the hills" }
  ],
  "musicology": {
    "folkFormDescription": "2 sentences explaining the traditional folk form and community dance/ritual context.",
    "bpm": 108,
    "taal": "e.g. Keherwa / Dadra / Chanchari 6/8",
    "raagInfluence": "e.g. Raag Pahadi / Bhupali / Jhinjhoti",
    "instrumentRoles": [
      { "instrument": "Dhol-Damau", "role": "Provides the ceremonial polyrhythmic heartbeat" },
      { "instrument": "Bansuri", "role": "Weaves pastoral mountain melodies between verses" }
    ]
  },
  "mediaAppearances": [
    {
      "category": "Artist Interviews & Podcasts",
      "title": "Interview or conversation title",
      "channel": "Channel or broadcaster name",
      "contextNote": "1-sentence description of what the artist discusses.",
      "searchQuery": "Exact YouTube search query to watch this interview"
    },
    {
      "category": "Live Stage & Kautik Performances",
      "title": "Live Kautik / Mahotsav stage performance title",
      "channel": "Organizer or channel",
      "contextNote": "1-sentence description of the live crowd & performance.",
      "searchQuery": "Exact YouTube search query to watch this live performance"
    },
    {
      "category": "Making-Of & Covers",
      "title": "Acoustic cover or behind-the-scenes feature",
      "channel": "Creator channel",
      "contextNote": "1-sentence note on this rendition.",
      "searchQuery": "Exact YouTube search query to watch this video"
    }
  ]
}`;

    const attempts: Array<{ model: string; useSearch: boolean }> = [
      { model: 'gemini-4-hydrogen', useSearch: true },
      { model: 'gemini-3.1-flash-lite', useSearch: false },
      { model: 'gemini-4-hydrogen', useSearch: false },
    ];

    let lastErrorMessage = '';
    for (const attempt of attempts) {
      try {
        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: prompt,
          config: attempt.useSearch
            ? { tools: [{ googleSearch: {} }] }
            : { responseMimeType: 'application/json' },
        });

        const rawText = response.text || '';
        const parsed = extractJsonBlock(rawText);

        const rawChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const sources = rawChunks
          .map((c: { web?: { uri?: string; title?: string } }) =>
            c.web?.uri
              ? {
                  uri: c.web.uri,
                  title: c.web.title || new URL(c.web.uri).hostname,
                }
              : null
          )
          .filter(Boolean) as Array<{ uri: string; title: string }>;

        if (parsed) {
          if (serverDossierCache.size >= MAX_DOSSIER_CACHE_ENTRIES) {
            const oldestKey = serverDossierCache.keys().next().value;
            if (oldestKey) serverDossierCache.delete(oldestKey);
          }
          serverDossierCache.set(cacheKey, { dossier: parsed, sources });
        }

        res.json({
          enriched: Boolean(parsed),
          dossier: parsed,
          sources,
        });
        return;
      } catch (err) {
        lastErrorMessage =
          err instanceof Error ? err.message : String(err || 'Unknown Gemini error');
        const isQuotaOrRateLimit =
          lastErrorMessage.includes('429') ||
          lastErrorMessage.includes('RESOURCE_EXHAUSTED') ||
          lastErrorMessage.includes('quota');
        if (!isQuotaOrRateLimit) {
          break;
        }
      }
    }

    const isCreditsDepleted = /402|prepayment credits|credits are depleted|billing/i.test(
      lastErrorMessage
    );
    const isQuotaExceeded =
      lastErrorMessage.includes('429') ||
      lastErrorMessage.includes('RESOURCE_EXHAUSTED');

    res.status(200).json({
      enriched: false,
      quotaExceeded: isQuotaExceeded,
      error: isCreditsDepleted
        ? 'AI Studio prepayment credits are depleted. Add funds in AI Studio Billing or update your key in Settings > Secrets. Showing built-in 360° Pahadi encyclopedia data.'
        : 'Gemini API quota reached. Using built-in 360° Pahadi encyclopedia data. You can select a billing-enabled API key in Settings > Secrets for higher limits.',
      dossier: null,
      sources: [],
    });
  });

  // AI-Driven Mood Playlist Generator (powered by Gemini 4 Hydrogen)
  app.post('/api/ai-mood-playlist', async (req, res) => {
    const {
      moodQuery = '',
      regionFilter = 'All',
      trackCount = 8,
      catalog = [],
    } = req.body || {};

    const cleanMood = String(moodQuery || '').trim().slice(0, 160);
    if (!cleanMood) {
      res.status(400).json({ error: 'Please enter a mood or emotional keyword.' });
      return;
    }

    if (!Array.isArray(catalog) || catalog.length === 0) {
      res.status(400).json({ error: 'Catalog tracks are required to build a mood playlist.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        code: 'NO_API_KEY',
        error:
          'Gemini API key is not configured on the server. Check Settings > Secrets or use offline keyword matching.',
      });
      return;
    }

    const desiredCount = Math.min(18, Math.max(3, Number(trackCount) || 8));
    const compactCatalog = catalog.slice(0, 120).map(
      (t: {
        id?: string;
        title?: string;
        artist?: string;
        region?: string;
        folkForm?: string;
        instruments?: string[];
        moods?: string[];
        era?: string;
        bpm?: number;
        raagInfluence?: string;
        culturalNote?: string;
      }) => ({
        id: String(t.id || ''),
        title: String(t.title || ''),
        artist: String(t.artist || ''),
        region: String(t.region || ''),
        folkForm: String(t.folkForm || ''),
        instruments: Array.isArray(t.instruments) ? t.instruments.slice(0, 5) : [],
        moods: Array.isArray(t.moods) ? t.moods : [],
        era: String(t.era || ''),
        bpm: Number(t.bpm) || 105,
        raagInfluence: String(t.raagInfluence || ''),
        note: String(t.culturalNote || '').slice(0, 140),
      })
    );

    const validIds = new Set(compactCatalog.map((c) => c.id).filter(Boolean));

    const prompt = `You are the music mood curator for "Kafal FM (काफल)", an authentic Garhwali, Kumaoni, and Jaunsari Uttarakhand music platform.
Curate a mood-driven playlist for the listener's emotional request: "${cleanMood}"
Region preference: "${regionFilter}"
Target playlist size: ${desiredCount} tracks.

Select ONLY track IDs that exist verbatim in the JSON catalog below. Match emotional themes, traditional forms (e.g., Jagar, Chanchari, Khuded, Maangal, Nyoli, Harul), instrumentation (e.g., Bansuri, Dhol-Damau, Hurka, Mashakbeen, Ransingha), tempo/BPM (e.g., high BPM >= 115 for Upbeat/Festive/Dance; gentle/acoustic for Bansuri/Nostalgic), and cultural notes. Order tracks smoothly for an engaging listening arc.

CATALOG:
${JSON.stringify(compactCatalog)}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You curate Uttarakhandi folk & modern Pahadi playlists strictly using valid track IDs from the provided catalog. Be culturally accurate, include authentic Devanagari titles, and return valid structured JSON.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              playlistTitle: {
                type: Type.STRING,
                description: 'Evocative English title for the curated mood playlist.',
              },
              devanagariTitle: {
                type: Type.STRING,
                description: 'Matching Devanagari Hindi/Pahadi playlist title.',
              },
              description: {
                type: Type.STRING,
                description: 'Concise 1-2 sentence mood summary.',
              },
              curatorNote: {
                type: Type.STRING,
                description: 'Brief cultural note explaining why these tracks fit the mood.',
              },
              moodTags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 concise emotional/musical tags.',
              },
              selectedTrackIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Ordered list of matching track IDs strictly from the catalog.',
              },
            },
            required: [
              'playlistTitle',
              'devanagariTitle',
              'description',
              'curatorNote',
              'moodTags',
              'selectedTrackIds',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        playlistTitle?: string;
        devanagariTitle?: string;
        description?: string;
        curatorNote?: string;
        moodTags?: string[];
        selectedTrackIds?: string[];
      };

      const seen = new Set<string>();
      const verifiedIds = (Array.isArray(parsed.selectedTrackIds) ? parsed.selectedTrackIds : [])
        .map((id) => String(id).trim())
        .filter((id) => {
          if (!validIds.has(id) || seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .slice(0, desiredCount);

      res.json({
        playlistTitle: parsed.playlistTitle || `${cleanMood} Uttarakhand Mix`,
        devanagariTitle: parsed.devanagariTitle || `${cleanMood} पहाड़ी प्लेलिस्ट`,
        description:
          parsed.description ||
          `AI-curated Uttarakhandi selection crafted around "${cleanMood}".`,
        curatorNote:
          parsed.curatorNote ||
          `Selected from the Kafal FM catalog matching emotional themes and instruments for "${cleanMood}".`,
        moodTags: Array.isArray(parsed.moodTags) ? parsed.moodTags.slice(0, 5) : [cleanMood],
        trackIds: verifiedIds,
        usedAi: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Gemini API error');
      const isCreditsDepleted = /402|prepayment credits|credits are depleted|billing/i.test(msg);
      const isAuthErr =
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('403') ||
        msg.includes('400');
      const isQuotaErr = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');

      res.status(isCreditsDepleted ? 402 : isAuthErr ? 403 : isQuotaErr ? 429 : 502).json({
        code: isCreditsDepleted
          ? 'BILLING_ERROR'
          : isAuthErr
            ? 'AUTH_ERROR'
            : isQuotaErr
              ? 'QUOTA_ERROR'
              : 'UPSTREAM_ERROR',
        error: isCreditsDepleted
          ? 'AI Studio prepayment credits are depleted. Add funds in AI Studio Billing (aistudio.google.com/billing) or update your key in Settings > Secrets.'
          : isAuthErr
            ? 'Gemini API authentication failed. Please check or update your API key in Settings > Secrets.'
            : isQuotaErr
              ? 'Gemini API quota exceeded. Please try again shortly or check your billing-enabled API key in Settings > Secrets.'
              : 'Unable to generate AI mood playlist right now. Please try again shortly.',
      });
    }
  });

  // Ensure browsers always fetch the latest service worker instead of a stale cached sw.js
  app.use('/sw.js', (_req, res, next) => {
    res.setHeader('Service-Worker-Allowed', '/');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // -----------------------------------------------------------------------
  // AI MUSIC CURATOR (Gemini Interactions API — gemini-helium)
  // Analyzes liked, listened, and searched signals and curates strictly
  // from real catalog candidate IDs (zero hallucinated tracks, zero overlap).
  // -----------------------------------------------------------------------
  app.post('/api/ai/curate', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI curation.',
      });
      return;
    }

    try {
      const body = (req.body || {}) as {
        likedSongs?: Array<{ title?: string; artist?: string; genre?: string; language?: string }>;
        recentListens?: Array<{ title?: string; artist?: string; genre?: string; language?: string }>;
        searchQueries?: string[];
        activeLanguages?: string[];
        candidates?: Array<{ id: string; title: string; artist: string; genre?: string; language?: string }>;
      };

      const candidates = Array.isArray(body.candidates)
        ? body.candidates
            .filter((c) => c && typeof c.id === 'string' && typeof c.title === 'string')
            .slice(0, 90)
        : [];

      if (candidates.length < 4) {
        res.status(400).json({
          error: 'Not enough catalog tracks available for AI curation.',
        });
        return;
      }

      const validIds = new Set(candidates.map((c) => c.id));
      const liked = (body.likedSongs || []).slice(0, 15);
      const listens = (body.recentListens || []).slice(0, 15);
      const searches = (body.searchQueries || []).filter((s) => typeof s === 'string' && s.trim()).slice(0, 12);
      const languages = (body.activeLanguages || []).filter((l) => typeof l === 'string' && l.trim()).slice(0, 6);

      const promptLines = [
        `Active languages: ${languages.join(', ') || 'All'}.`,
        liked.length > 0
          ? `Liked songs:\n${liked.map((s) => `- ${s.title} by ${s.artist} (${s.genre || 'Music'}, ${s.language || ''})`).join('\n')}`
          : 'Liked songs: (none yet)',
        listens.length > 0
          ? `Recently listened:\n${listens.map((s) => `- ${s.title} by ${s.artist} (${s.genre || 'Music'}, ${s.language || ''})`).join('\n')}`
          : 'Recently listened: (none yet)',
        searches.length > 0
          ? `Recent searches: ${searches.join(', ')}`
          : 'Recent searches: (none yet)',
        '',
        'Available playable catalog (ONLY choose IDs from this exact list):',
        ...candidates.map(
          (c) => `${c.id} | ${c.title} — ${c.artist} | ${c.genre || 'Music'} | ${c.language || ''}`
        ),
        '',
        'Task:',
        '1. Write a concise 1-sentence taste reading (max 18 words) summarizing their mood and sound.',
        '2. Pick 6 to 10 recommended songs using exact IDs from the catalog above, each with a crisp 3–6 word reason grounded in their likes/searches/listens.',
        '3. Create 2 cohesive themed albums (each 4 to 7 songs, strictly disjoint — NEVER reuse any song ID already placed in recommendations or in the other album!). Give each album a memorable, stylish title, a short subtitle, and a mood label.',
      ];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptLines.join('\n'),
        system_instruction:
          'You are Kafal FM’s music curator. Only reference exact track IDs provided in the catalog list. Keep album titles poetic, concise, and matching the exact language and genre vibe of the songs inside. Never repeat a track ID across recommendations and albums.',
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'A crisp 1-sentence insight into the listener taste.',
              },
              recommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['id', 'reason'],
                },
              },
              albums: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    subtitle: { type: 'string' },
                    mood: { type: 'string' },
                    trackIds: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                  },
                  required: ['title', 'subtitle', 'mood', 'trackIds'],
                },
              },
            },
            required: ['summary', 'recommendations', 'albums'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '';
      const parsed = extractJsonBlock(rawText) || (() => {
        try {
          return JSON.parse(rawText);
        } catch {
          return null;
        }
      })();

      if (!parsed || typeof parsed !== 'object') {
        res.status(502).json({
          error: 'AI curator returned an unexpected format. Please try refreshing.',
        });
        return;
      }

      // Strictly enforce catalog-only IDs and zero overlap across recommendations + albums
      const usedIds = new Set<string>();
      const rawRecs = Array.isArray((parsed as { recommendations?: unknown }).recommendations)
        ? ((parsed as { recommendations: Array<{ id?: string; reason?: string }> }).recommendations)
        : [];
      const recommendations: Array<{ id: string; reason: string }> = [];
      for (const r of rawRecs) {
        if (!r || typeof r.id !== 'string') continue;
        if (!validIds.has(r.id) || usedIds.has(r.id)) continue;
        usedIds.add(r.id);
        recommendations.push({
          id: r.id,
          reason: typeof r.reason === 'string' && r.reason.trim() ? r.reason.trim().slice(0, 60) : 'Tailored to your taste',
        });
        if (recommendations.length >= 10) break;
      }

      const rawAlbums = Array.isArray((parsed as { albums?: unknown }).albums)
        ? ((parsed as { albums: Array<{ title?: string; subtitle?: string; mood?: string; trackIds?: string[] }> }).albums)
        : [];
      const albums: Array<{ title: string; subtitle: string; mood: string; trackIds: string[] }> = [];
      for (const alb of rawAlbums) {
        if (!alb || typeof alb.title !== 'string' || !Array.isArray(alb.trackIds)) continue;
        const cleanTrackIds: string[] = [];
        for (const tid of alb.trackIds) {
          if (typeof tid !== 'string' || !validIds.has(tid) || usedIds.has(tid)) continue;
          usedIds.add(tid);
          cleanTrackIds.push(tid);
          if (cleanTrackIds.length >= 8) break;
        }
        if (cleanTrackIds.length >= 3) {
          albums.push({
            title: alb.title.trim().slice(0, 48),
            subtitle: typeof alb.subtitle === 'string' ? alb.subtitle.trim().slice(0, 80) : 'Curated from your listening taste',
            mood: typeof alb.mood === 'string' ? alb.mood.trim().slice(0, 28) : 'Curated',
            trackIds: cleanTrackIds,
          });
        }
        if (albums.length >= 3) break;
      }

      const summary =
        typeof (parsed as { summary?: unknown }).summary === 'string'
          ? (parsed as { summary: string }).summary.trim().slice(0, 140)
          : 'Curated from your liked songs, searches, and listening history.';

      res.json({
        summary,
        recommendations,
        albums,
        generatedAt: Date.now(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate AI recommendations right now.';
      const isCreditsDepleted = /402|prepayment credits|credits are depleted|billing/i.test(msg);
      const isQuota = /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
      const isKeyErr = /403|401|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg);
      const status = isCreditsDepleted ? 402 : isQuota ? 429 : isKeyErr ? 403 : 502;

      if (isCreditsDepleted) {
        console.warn('[AI Curator] Prepayment credits depleted (HTTP 402).');
      } else if (isQuota) {
        console.warn('[AI Curator] Rate/quota limit reached (HTTP 429).');
      } else if (isKeyErr) {
        console.warn('[AI Curator] Invalid or unauthorized API key (HTTP 403).');
      } else {
        console.warn('[AI Curator] Upstream request failed:', msg);
      }

      res.status(status).json({
        code: isCreditsDepleted
          ? 'BILLING_ERROR'
          : isQuota
            ? 'QUOTA_ERROR'
            : isKeyErr
              ? 'AUTH_ERROR'
              : 'UPSTREAM_ERROR',
        error: isCreditsDepleted
          ? 'AI Studio prepayment credits are depleted. Add funds in AI Studio Billing (aistudio.google.com/billing) or update your key in Settings > Secrets.'
          : isQuota
            ? 'Gemini quota reached. Try again shortly or upgrade your key in Settings > Secrets.'
            : isKeyErr
              ? 'Please verify your GEMINI_API_KEY in Settings > Secrets.'
              : 'AI curator could not complete right now. Please try again.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    app.use((req, res, next) => {
      const origSetHeader = res.setHeader.bind(res);
      res.setHeader = ((name: string, value: number | string | readonly string[]) => {
        if (
          name.toLowerCase() === 'cache-control' &&
          (req.path === '/' ||
            req.path.endsWith('.html') ||
            req.path.startsWith('/src/') ||
            req.path.endsWith('.tsx') ||
            req.path.endsWith('.ts'))
        ) {
          return origSetHeader(
            name,
            'no-store, no-cache, must-revalidate, proxy-revalidate'
          );
        }
        return origSetHeader(name, value);
      }) as typeof res.setHeader;
      res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, proxy-revalidate'
      );
      next();
    });
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader(
              'Cache-Control',
              'no-store, no-cache, must-revalidate, proxy-revalidate'
            );
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate, proxy-revalidate'
      );
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kafal FM server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
