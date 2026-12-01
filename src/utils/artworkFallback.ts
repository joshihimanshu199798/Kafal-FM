import garhwaliRegionalArt from '../assets/images/garhwali_regional_art_1795280299313.jpg';
import kumaoniRegionalArt from '../assets/images/kumaoni_regional_art_1795280300034.jpg';
import jaunsariRegionalArt from '../assets/images/jaunsari_regional_art_1795280301980.jpg';
import hindiPunjabiRegionalArt from '../assets/images/hindi_punjabi_art_1795280313087.jpg';
import globalAlpineRegionalArt from '../assets/images/global_alpine_art_1795280300338.jpg';
import { canUseSameOriginApi } from './capacitorRuntime';

export interface RegionalFallbackConfig {
  key: 'garhwali' | 'kumaoni' | 'jaunsari' | 'hindi_punjabi' | 'alpine';
  label: string;
  imageSrc: string;
  gradientClass: string;
  accentHex: string;
  badgeTextColor: string;
}

export type ArtworkCandidateKind =
  | 'blob'
  | 'direct'
  | 'proxy'
  | 'youtube'
  | 'youtube-proxy'
  | 'regional';

export interface ArtworkCandidate {
  src: string;
  kind: ArtworkCandidateKind;
  /** Original remote URL to cache locally in IndexedDB once verified */
  cacheSourceUrl?: string;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts a clean 11-character YouTube video ID from a raw ID, watch URL,
 * youtu.be short link, embed/shorts URL, or ytimg thumbnail URL.
 */
export function extractCleanYouTubeId(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  // Strip surrounding angle brackets or quotes if present
  const cleaned = trimmed.replace(/^['"<]+|['">]+$/g, '').trim();
  if (YOUTUBE_ID_REGEX.test(cleaned)) {
    return cleaned;
  }

  // Match common YouTube URL patterns
  const patterns: RegExp[] = [
    /[?&]v=([A-Za-z0-9_-]{11})(?:&|$|#)/,
    /youtu\.be\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/,
    /youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/,
    /ytimg\.com\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//,
  ];

  for (const pattern of patterns) {
    const match = cleaned.match(pattern);
    if (match && match[1] && YOUTUBE_ID_REGEX.test(match[1])) {
      return match[1];
    }
  }

  return '';
}

/**
 * Normalizes and validates an image URL so invalid URL formats, whitespace,
 * protocol-relative paths, and mixed-content HTTP links are handled safely.
 */
export function sanitizeImageUrl(raw?: string | null): string | null {
  if (!raw) return null;
  let value = raw.trim();
  if (!value) return null;

  const lower = value.toLowerCase();
  if (
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'none' ||
    lower === 'n/a' ||
    lower.startsWith('javascript:') ||
    lower.startsWith('file:') ||
    lower.startsWith('vbscript:')
  ) {
    return null;
  }

  if (value.startsWith('blob:') || value.startsWith('data:image/')) {
    return value;
  }

  // Permit relative local paths (Vite base: './' bundled assets or same-origin routes)
  if (
    value.startsWith('./') ||
    value.startsWith('../') ||
    (value.startsWith('/') && !value.startsWith('//'))
  ) {
    return value;
  }

  // Convert protocol-relative URLs (e.g. //i.ytimg.com/...)
  if (value.startsWith('//')) {
    value = `https:${value}`;
  }

  // Handle accidental bare YouTube host strings without scheme
  if (
    !value.includes('://') &&
    /^(?:i\d?\.ytimg\.com|img\.youtube\.com|lh\d\.googleusercontent\.com|is\d-ssl\.mzstatic\.com)/i.test(
      value
    )
  ) {
    value = `https://${value}`;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    // Upgrade insecure http:// artwork URLs to https:// to avoid mixed-content blocking
    if (
      parsed.protocol === 'http:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    ) {
      parsed.protocol = 'https:';
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Builds a same-origin CORS-safe proxy URL for remote artwork hosts that block
 * direct browser loading or hotlinking.
 */
export function buildProxiedImageUrl(remoteUrl: string): string | null {
  if (!remoteUrl || !/^https?:\/\//i.test(remoteUrl)) return null;
  if (!canUseSameOriginApi()) return null;
  if (remoteUrl.includes('/api/proxy-image')) return remoteUrl;
  return `/api/proxy-image?url=${encodeURIComponent(remoteUrl)}`;
}

/**
 * Detects whether a direct or proxied artwork URL points to YouTube's ytimg CDN.
 */
export function isYouTubeThumbnailUrl(url: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return lower.includes('ytimg.com') || lower.includes('img.youtube.com');
}

/**
 * Resolves the Gemini-generated regional fallback artwork and matching
 * gradient placeholder palette for a given track/album region.
 */
export function getRegionalFallbackArtwork(
  region?: string | null
): RegionalFallbackConfig {
  const normalized = (region || '').trim().toLowerCase();

  if (
    normalized.includes('garhwal') ||
    normalized.includes('tehri') ||
    normalized.includes('chamoli') ||
    normalized.includes('pauri') ||
    normalized.includes('rudraprayag') ||
    normalized.includes('uttarkashi')
  ) {
    return {
      key: 'garhwali',
      label: 'Garhwal Himalayas',
      imageSrc: garhwaliRegionalArt,
      gradientClass:
        'from-[#C86D3B] via-[#6B3B2B] to-[#1A242D]',
      accentHex: '#D97B48',
      badgeTextColor: '#FFF5EC',
    };
  }

  if (
    normalized.includes('kumaon') ||
    normalized.includes('almora') ||
    normalized.includes('nainital') ||
    normalized.includes('pithoragarh') ||
    normalized.includes('bageshwar') ||
    normalized.includes('champawat')
  ) {
    return {
      key: 'kumaoni',
      label: 'Kumaon Peaks',
      imageSrc: kumaoniRegionalArt,
      gradientClass:
        'from-[#1E5B6E] via-[#263C4B] to-[#111921]',
      accentHex: '#63B3C8',
      badgeTextColor: '#EFF9FC',
    };
  }

  if (
    normalized.includes('jaunsar') ||
    normalized.includes('chakrata') ||
    normalized.includes('himachal') ||
    normalized.includes('kinnaur')
  ) {
    return {
      key: 'jaunsari',
      label: 'Jaunsar Bawar',
      imageSrc: jaunsariRegionalArt,
      gradientClass:
        'from-[#2D5A43] via-[#3A4332] to-[#171E19]',
      accentHex: '#D49A56',
      badgeTextColor: '#F3FAF4',
    };
  }

  if (
    normalized.includes('hindi') ||
    normalized.includes('punjabi') ||
    normalized.includes('bollywood') ||
    normalized.includes('sufi') ||
    normalized.includes('indie')
  ) {
    return {
      key: 'hindi_punjabi',
      label: 'North India',
      imageSrc: hindiPunjabiRegionalArt,
      gradientClass:
        'from-[#B85A3A] via-[#5A2D3C] to-[#1B1822]',
      accentHex: '#E08B55',
      badgeTextColor: '#FFF5F0',
    };
  }

  return {
    key: 'alpine',
    label: 'Alpine Soundscape',
    imageSrc: globalAlpineRegionalArt,
    gradientClass:
      'from-[#476078] via-[#2A3947] to-[#121920]',
    accentHex: '#C86D3B',
    badgeTextColor: '#F2F6FA',
  };
}

interface BuildCandidateChainOptions {
  cachedBlobUrl?: string | null;
  blobFailed?: boolean;
  thumbnailUrl?: string | null;
  videoId?: string | null;
  recoveredVideoId?: string | null;
  preferHighRes?: boolean;
}

/**
 * Builds an ordered, deduplicated list of artwork candidates covering:
 * 1. Local IndexedDB blob cache (instant & offline-safe)
 * 2. Sanitized direct URL + CORS-safe `/api/proxy-image` fallback
 * 3. YouTube thumbnail tiers + CORS-safe `/api/proxy-image` fallback
 */
export function buildArtworkCandidateChain({
  cachedBlobUrl,
  blobFailed = false,
  thumbnailUrl,
  videoId,
  recoveredVideoId,
  preferHighRes = false,
}: BuildCandidateChainOptions): ArtworkCandidate[] {
  const candidates: ArtworkCandidate[] = [];
  const seen = new Set<string>();

  const pushUnique = (candidate: ArtworkCandidate) => {
    if (!candidate.src || seen.has(candidate.src)) return;
    seen.add(candidate.src);
    candidates.push(candidate);
  };

  // 1. Locally cached IndexedDB blob URL (only before a recovered video replaces it)
  if (cachedBlobUrl && !blobFailed && !recoveredVideoId) {
    pushUnique({
      src: cachedBlobUrl,
      kind: 'blob',
    });
  }

  // Extract clean YouTube video ID from recovered ID, videoId prop, or even thumbnailUrl
  const cleanVideoId =
    extractCleanYouTubeId(recoveredVideoId) ||
    extractCleanYouTubeId(videoId) ||
    extractCleanYouTubeId(thumbnailUrl);

  const safeThumbUrl = !recoveredVideoId ? sanitizeImageUrl(thumbnailUrl) : null;

  const isLetterboxedYtThumb = Boolean(
    safeThumbUrl &&
      isYouTubeThumbnailUrl(safeThumbUrl) &&
      /\/(?:hqdefault|sddefault|default)\.(?:jpg|webp)/i.test(safeThumbUrl)
  );

  const pushThumbnailCandidates = () => {
    if (!safeThumbUrl) return;
    pushUnique({
      src: safeThumbUrl,
      kind: isYouTubeThumbnailUrl(safeThumbUrl) ? 'youtube' : 'direct',
      cacheSourceUrl: /^https?:\/\//i.test(safeThumbUrl)
        ? safeThumbUrl
        : undefined,
    });
    const proxiedThumb = buildProxiedImageUrl(safeThumbUrl);
    if (proxiedThumb) {
      pushUnique({
        src: proxiedThumb,
        kind: isYouTubeThumbnailUrl(safeThumbUrl) ? 'youtube-proxy' : 'proxy',
        cacheSourceUrl: safeThumbUrl,
      });
    }
  };

  const pushYouTubeCandidates = () => {
    if (!cleanVideoId) return;
    if (preferHighRes) {
      const tiers = [
        `https://i.ytimg.com/vi/${cleanVideoId}/maxresdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`,
        `https://i.ytimg.com/vi/${cleanVideoId}/sddefault.jpg`,
        `https://i.ytimg.com/vi/${cleanVideoId}/hqdefault.jpg`,
      ];
      for (const ytUrl of tiers) {
        pushUnique({
          src: ytUrl,
          kind: 'youtube',
          cacheSourceUrl: ytUrl,
        });
      }
      const proxyMq = buildProxiedImageUrl(
        `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`
      );
      if (proxyMq) {
        pushUnique({
          src: proxyMq,
          kind: 'youtube-proxy',
          cacheSourceUrl: `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`,
        });
      }
    } else {
      // mqdefault (320x180) is native 16:9 with zero top/bottom black letterbox bars
      const mqUrl = `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`;
      const hqUrl = `https://i.ytimg.com/vi/${cleanVideoId}/hqdefault.jpg`;
      pushUnique({
        src: mqUrl,
        kind: 'youtube',
        cacheSourceUrl: mqUrl,
      });
      pushUnique({
        src: hqUrl,
        kind: 'youtube',
        cacheSourceUrl: hqUrl,
      });
      const proxyMq = buildProxiedImageUrl(mqUrl);
      if (proxyMq) {
        pushUnique({
          src: proxyMq,
          kind: 'youtube-proxy',
          cacheSourceUrl: mqUrl,
        });
      }
    }
  };

  if (preferHighRes || isLetterboxedYtThumb) {
    // Prioritize native 16:9 YouTube frames (zero black letterbox bars) ahead of hqdefault/sddefault
    pushYouTubeCandidates();
    pushThumbnailCandidates();
  } else {
    // Cards/thumbnails with custom non-letterboxed artwork prioritize explicit thumbnailUrl first
    pushThumbnailCandidates();
    pushYouTubeCandidates();
  }

  return candidates;
}
