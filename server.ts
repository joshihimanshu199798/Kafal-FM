import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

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
        'Uttarakhandi Folk Song';
      const channel =
        v.ownerText?.runs?.[0]?.text ||
        v.longBylineText?.runs?.[0]?.text ||
        v.shortBylineText?.runs?.[0]?.text ||
        'Uttarakhand Music';
      const durationText =
        v.lengthText?.simpleText ||
        v.lengthText?.runs?.[0]?.text ||
        '4:10';
      const durationSeconds = parseDurationTextToSeconds(durationText);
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
  app.use(express.json({ limit: '2mb' }));

  // Baseline browser security headers for API and app responses.
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Keep expensive provider proxy routes from being used as an unrestricted relay.
  const apiRateLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again shortly.' },
  });
  app.use('/api', apiRateLimit);

  // Fast Server-Side YouTube Search Proxy (parses ytInitialData videoRenderer objects)
  app.get('/api/yt-search', async (req, res) => {
    const rawQ = String(req.query.q || '').trim();
    const limit = Math.min(40, Math.max(8, Number(req.query.limit) || 24));
    if (!rawQ) {
      res.json({ results: [] });
      return;
    }

    const results = await fetchYouTubeSearchResults(rawQ, limit);
    res.json({ results });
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

  // Backup iTunes Song/Artist Search & Lookup Proxies (used only if browser direct fetch fails)
  app.get('/api/itunes-songs', async (req, res) => {
    const term = String(req.query.term || '').trim();
    const entity = String(req.query.entity || 'song').trim();
    const attribute = String(req.query.attribute || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 200));
    if (!term) {
      res.json({ resultCount: 0, results: [] });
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
        headers: { 'User-Agent': 'KafalFM/2.5 (Artist-Discography)' },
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

  app.get('/api/itunes-lookup', async (req, res) => {
    const id = String(req.query.id || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 200));
    if (!id) {
      res.json({ resultCount: 0, results: [] });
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
        headers: { 'User-Agent': 'KafalFM/2.5 (Artist-Discography)' },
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

  // CORS-safe Image Proxy for Offline Blob Caching & Resilient Artwork Fallback
  app.get('/api/proxy-image', async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'Invalid image URL.' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Malformed image URL.' });
      return;
    }

    if (
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.username ||
      parsedUrl.password ||
      (parsedUrl.port && parsedUrl.port !== '443')
    ) {
      res.status(400).json({ error: 'Only public HTTPS image URLs are supported.' });
      return;
    }

    const hostname = parsedUrl.hostname.toLowerCase().replace(/\.$/, '');
    // This endpoint is for known public artwork CDNs only, not an arbitrary URL fetcher.
    const allowedImageHosts = [
      'i.ytimg.com',
      'img.youtube.com',
      'images.unsplash.com',
      'images.pexels.com',
      'lh3.googleusercontent.com',
    ];
    const isAllowedHost =
      allowedImageHosts.includes(hostname) ||
      hostname === 'mzstatic.com' ||
      hostname.endsWith('.mzstatic.com');

    if (!isAllowedHost) {
      res.status(403).json({ error: 'Image host not permitted.' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const imgRes = await fetch(parsedUrl.toString(), {
        signal: controller.signal,
        // Never follow redirects: a trusted CDN must not redirect this server to an internal host.
        redirect: 'error',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; KafalFM/2.6; +https://kafal.fm)',
          Accept: 'image/avif,image/webp,image/apng,image/*',
        },
      });
      if (!imgRes.ok) {
        res.status(imgRes.status).end();
        return;
      }

      const contentType = (imgRes.headers.get('content-type') || '').toLowerCase();
      if (!/^image\/(avif|webp|png|jpeg|gif|svg\+xml)(?:\s*;|$)/.test(contentType)) {
        res.status(415).json({ error: 'Upstream response is not a supported image.' });
        return;
      }

      const maxBytes = 8 * 1024 * 1024;
      const contentLength = Number(imgRes.headers.get('content-length') || 0);
      if (contentLength > maxBytes) {
        res.status(422).json({ error: 'Image payload out of bounds.' });
        return;
      }

      const reader = imgRes.body?.getReader();
      if (!reader) {
        res.status(502).json({ error: 'Empty image response.' });
        return;
      }

      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel();
          res.status(422).json({ error: 'Image payload out of bounds.' });
          return;
        }
        chunks.push(value);
      }

      if (totalBytes === 0) {
        res.status(404).end();
        return;
      }
      // Reject YouTube's tiny unavailable-video placeholder so clients can use their fallback artwork.
      if ((hostname === 'i.ytimg.com' || hostname === 'img.youtube.com') && totalBytes < 1600) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', contentType.split(';')[0]);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), totalBytes));
    } catch {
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

  // Autonomous Auto-Sync & Live Discovery Feed (Songs, Podcasts, Artist Interviews & Storytelling)
  let autoSyncCache: {
    timestamp: number;
    key: string;
    payload: Record<string, unknown>;
  } | null = null;

  app.get('/api/auto-sync-feed', async (req, res) => {
    const seedQuery = String(req.query.q || '').trim();
    const seedArtist = String(req.query.artist || '').trim();
    const seedRegion = String(req.query.region || 'Garhwali').trim();
    const force = String(req.query.force || '') === '1';
    const cacheKey = `${seedQuery}|${seedArtist}|${seedRegion}`.toLowerCase();

    if (
      !force &&
      autoSyncCache &&
      autoSyncCache.key === cacheKey &&
      Date.now() - autoSyncCache.timestamp < 180000
    ) {
      res.json(autoSyncCache.payload);
      return;
    }

    const songQueries = seedQuery
      ? [
          `${seedQuery} Pahadi Garhwali Kumaoni song`,
          `${seedArtist || seedRegion} new Pahadi song`,
        ]
      : seedArtist
      ? [
          `${seedArtist} hit Pahadi songs`,
          `${seedArtist} latest Garhwali Kumaoni song`,
        ]
      : [
          'New Garhwali song 2025 2026 official',
          'New Kumaoni song 2025 2026 official',
          'Jaunsari Harul new folk song',
        ];

    const podcastAndInterviewQueries = seedArtist
      ? [
          `${seedArtist} interview Uttarakhand podcast`,
          `${seedArtist} biography story Pahadi`,
        ]
      : [
          'Narendra Singh Negi interview Garhwali podcast',
          'Pritam Bhartwan interview Jagar Dhol Sagar',
          'Priyanka Meher Pahadi singer interview',
          'Jeetu Bagdwal Garhwali folk story documentary',
          'Rajula Malushahi Kumaoni folk story ballad',
          'Pappu Karki Kumaoni tribute documentary interview',
        ];

    try {
      const [songBatches, podcastBatches] = await Promise.all([
        Promise.allSettled(
          songQueries.map((qStr) => fetchYouTubeSearchResults(qStr, 8))
        ),
        Promise.allSettled(
          podcastAndInterviewQueries.map((qStr) =>
            fetchYouTubeSearchResults(qStr, 4)
          )
        ),
      ]);

      const discoveredSongs: ServerYouTubeResult[] = [];
      const seenSongIds = new Set<string>();
      for (const b of songBatches) {
        if (b.status === 'fulfilled') {
          for (const item of b.value) {
            if (item.videoId && !seenSongIds.has(item.videoId)) {
              seenSongIds.add(item.videoId);
              discoveredSongs.push(item);
            }
          }
        }
      }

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
        const qUsed = podcastAndInterviewQueries[idx] || '';
        const category:
          | 'Podcast'
          | 'Artist Interview'
          | 'Cultural Storytelling'
          | 'Recorded Radio' = /story|bagdwal|malushahi|ballad|katha/i.test(qUsed)
          ? 'Cultural Storytelling'
          : /tribute|radio|baithak/i.test(qUsed)
          ? 'Recorded Radio'
          : /podcast|dhol sagar/i.test(qUsed)
          ? 'Podcast'
          : 'Artist Interview';

        const region: 'Garhwali' | 'Kumaoni' | 'Jaunsari' | 'All' =
          /kumaon|malushahi|pappu/i.test(qUsed)
            ? 'Kumaoni'
            : /jaunsar/i.test(qUsed)
            ? 'Jaunsari'
            : 'Garhwali';

        for (const item of b.value.slice(0, 2)) {
          if (
            item.videoId &&
            !seenShowIds.has(item.videoId) &&
            !seenSongIds.has(item.videoId)
          ) {
            seenShowIds.add(item.videoId);
            discoveredShows.push({
              ...item,
              category,
              region,
              queryUsed: qUsed,
            });
          }
        }
      });

      const payload = {
        syncedAt: new Date().toISOString(),
        songs: discoveredSongs.slice(0, 16),
        shows: discoveredShows.slice(0, 12),
      };

      autoSyncCache = {
        timestamp: Date.now(),
        key: cacheKey,
        payload,
      };

      res.json(payload);
    } catch {
      res.json({
        syncedAt: new Date().toISOString(),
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

  // Resilient RSS-to-JSON Endpoint (Tries rss2json API, then falls back to direct XML parsing for standard RSS & YouTube Atom feeds)
  app.get('/api/podcasts/rss', async (req, res) => {
    const rssUrl = String(req.query.rss_url || '').trim();
    if (!rssUrl || !rssUrl.startsWith('http')) {
      res.status(400).json({ status: 'error', items: [] });
      return;
    }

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

    // 2. Direct Server-Side XML Parser (handles RSS 2.0 & YouTube Atom XML feeds)
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 6000);
    try {
      const xmlRes = await fetch(rssUrl, {
        signal: c2.signal,
        headers: {
          'User-Agent': 'KafalFM/2.0 (Podcast-RSS-Sync)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
        },
      });
      if (!xmlRes.ok) {
        res.json({ status: 'error', items: [] });
        return;
      }
      const xml = await xmlRes.text();
      const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);

      if (isAtom) {
        const feedTitle = extractTag(xml, 'title') || 'YouTube Podcast Feed';
        const feedAuthor =
          extractTag(xml, 'name') || extractTag(xml, 'author') || feedTitle;
        const entryBlocks = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
        const items = entryBlocks.slice(0, 15).map((entry) => {
          const videoId = extractTag(entry, 'yt:videoId');
          const title = extractTag(entry, 'title') || 'Podcast Episode';
          const pubDate =
            extractTag(entry, 'published') || extractTag(entry, 'updated');
          const description =
            extractTag(entry, 'media:description') ||
            extractTag(entry, 'summary') ||
            title;
          const thumb =
            extractAttr(entry, 'media:thumbnail', 'url') ||
            (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : '');
          const link =
            extractAttr(entry, 'link', 'href') ||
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
        extractAttr(channelHeader, 'itunes:image', 'href') ||
        extractTag(channelHeader, 'url') ||
        '';
      const feedDesc =
        extractTag(channelHeader, 'itunes:summary') ||
        extractTag(channelHeader, 'description') ||
        '';

      const itemBlocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
      const items = itemBlocks.slice(0, 20).map((item) => {
        const title = extractTag(item, 'title') || 'Untitled Episode';
        const pubDate = extractTag(item, 'pubDate');
        const link = extractTag(item, 'link');
        const guid = extractTag(item, 'guid') || link || title;
        const description =
          extractTag(item, 'content:encoded') ||
          extractTag(item, 'itunes:summary') ||
          extractTag(item, 'description') ||
          '';
        const enclosureUrl =
          extractAttr(item, 'enclosure', 'url') ||
          extractAttr(item, 'media:content', 'url') ||
          '';
        const enclosureType =
          extractAttr(item, 'enclosure', 'type') || 'audio/mpeg';
        const duration = extractTag(item, 'itunes:duration');
        const thumbnail =
          extractAttr(item, 'itunes:image', 'href') || feedImage;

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

  // Server-side in-memory cache for 360° dossiers to prevent redundant Gemini API calls
  const serverDossierCache = new Map<
    string,
    { dossier: Record<string, unknown>; sources: Array<{ uri: string; title: string }> }
  >();

  // Enrich or Generate 360° Song & Album Intelligence Dossier using Gemini + Google Search Grounding
  app.post('/api/dossier360', async (req, res) => {
    const { title, artist, albumTitle, region, folkForm, query, forceRefresh } =
      req.body || {};
    const targetQuery = (query || `${title || ''} ${artist || ''}`).trim();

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

    res.status(200).json({
      enriched: false,
      quotaExceeded:
        lastErrorMessage.includes('429') ||
        lastErrorMessage.includes('RESOURCE_EXHAUSTED'),
      error:
        'Gemini API quota reached. Using built-in 360° Pahadi encyclopedia data. You can select a billing-enabled API key in Settings > Secrets for higher limits.',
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

    const cleanMood = String(moodQuery || '').trim();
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
      const isAuthErr =
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('403') ||
        msg.includes('400');
      const isQuotaErr = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');

      res.status(isAuthErr ? 403 : isQuotaErr ? 429 : 502).json({
        code: isAuthErr ? 'AUTH_ERROR' : isQuotaErr ? 'QUOTA_ERROR' : 'UPSTREAM_ERROR',
        error: isAuthErr
          ? 'Gemini API authentication failed. Please check or update your API key in Settings > Secrets.'
          : isQuotaErr
          ? 'Gemini API quota exceeded. Please try again shortly or check your billing-enabled API key in Settings > Secrets.'
          : `Failed to generate AI mood playlist: ${msg}`,
      });
    }
  });

  // Ensure browsers always fetch the latest service worker instead of a stale cached sw.js
  app.use('/sw.js', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kafal FM server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
