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
 * Rejects URLs pointing to removed external movie/TV metadata image hosts
 * so stale cached entries never fire broken network requests.
 */
export function isBlockedLegacyMovieUrl(raw?: string | null): boolean {
  if (!raw) return false;
  const lower = raw.toLowerCase();
  let decoded = lower;
  try {
    decoded = decodeURIComponent(lower);
  } catch {
    // keep raw lowercase string
  }
  return (
    decoded.includes('image.tmdb.org') ||
    decoded.includes('api.themoviedb.org') ||
    decoded.includes('themoviedb.org')
  );
}

/**
 * Normalizes and validates an image URL so invalid URL formats, whitespace,
 * protocol-relative paths, removed movie-poster hosts, and mixed-content HTTP links are handled safely.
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
    lower.startsWith('vbscript:') ||
    isBlockedLegacyMovieUrl(value)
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
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'image.tmdb.org' ||
      host === 'api.themoviedb.org' ||
      host === 'themoviedb.org' ||
      host.endsWith('.themoviedb.org')
    ) {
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
    const maxResUrl = `https://i.ytimg.com/vi/${cleanVideoId}/maxresdefault.jpg`;
    const sdUrl = `https://i.ytimg.com/vi/${cleanVideoId}/sddefault.jpg`;
    const hqUrl = `https://i.ytimg.com/vi/${cleanVideoId}/hqdefault.jpg`;
    const mqUrl = `https://i.ytimg.com/vi/${cleanVideoId}/mqdefault.jpg`;
    const tiers = preferHighRes ? [maxResUrl, sdUrl, hqUrl, mqUrl] : [sdUrl, hqUrl, mqUrl];

    // Crisp YouTube thumbnail cascade (omits blurry 120x90 default.jpg in favor of clean monogram fallback)
    for (const ytUrl of tiers) {
      pushUnique({
        src: ytUrl,
        kind: 'youtube',
        cacheSourceUrl: ytUrl,
      });
    }

    // Same-origin proxy fallback on web for restricted networks (skipped in Capacitor native APK)
    for (const ytUrl of tiers) {
      const proxyUrl = buildProxiedImageUrl(ytUrl);
      if (proxyUrl) {
        pushUnique({
          src: proxyUrl,
          kind: 'youtube-proxy',
          cacheSourceUrl: ytUrl,
        });
      }
    }
  };

  if (safeThumbUrl && !isYouTubeThumbnailUrl(safeThumbUrl)) {
    // External non-YouTube album art takes precedence, followed by YouTube resolution cascade
    pushThumbnailCandidates();
    pushYouTubeCandidates();
  } else if (cleanVideoId) {
    // For YouTube artwork, always cascade hqdefault.jpg -> mqdefault.jpg -> default.jpg first
    pushYouTubeCandidates();
    if (!isLetterboxedYtThumb && !preferHighRes) {
      pushThumbnailCandidates();
    }
  } else {
    pushThumbnailCandidates();
  }

  return candidates;
}

export interface DeterministicCoverPalette {
  name: string;
  backgroundCss: string;
  accentDotColor: string;
  subtleBorderColor: string;
}

const KAFAL_FALLBACK_PALETTES: DeterministicCoverPalette[] = [
  {
    name: 'Nanda Devi Glacier',
    backgroundCss:
      'linear-gradient(135deg, #0E7490 0%, #0284C7 44%, #0D1B24 100%)',
    accentDotColor: '#7DD3FC',
    subtleBorderColor: 'rgba(125, 211, 252, 0.28)',
  },
  {
    name: 'Kafal Copper',
    backgroundCss:
      'linear-gradient(135deg, #C2592B 0%, #9A3412 46%, #151E26 100%)',
    accentDotColor: '#FDBA74',
    subtleBorderColor: 'rgba(253, 186, 116, 0.28)',
  },
  {
    name: 'Midnight Ridge',
    backgroundCss:
      'linear-gradient(135deg, #1E293B 0%, #0F172A 54%, #0369A1 100%)',
    accentDotColor: '#38BDF8',
    subtleBorderColor: 'rgba(56, 189, 248, 0.24)',
  },
  {
    name: 'Glacier Copper Dusk',
    backgroundCss:
      'linear-gradient(135deg, #0369A1 0%, #1E293B 50%, #C2592B 100%)',
    accentDotColor: '#FDBA74',
    subtleBorderColor: 'rgba(255, 255, 255, 0.22)',
  },
  {
    name: 'Alpine Pine Ridge',
    backgroundCss:
      'linear-gradient(135deg, #0F766E 0%, #151E26 56%, #B45309 100%)',
    accentDotColor: '#5EEAD4',
    subtleBorderColor: 'rgba(94, 234, 212, 0.25)',
  },
];

export function pickDeterministicCoverPalette(
  seed: string
): DeterministicCoverPalette {
  const normalized = (seed || 'kafal-fm').trim().toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return KAFAL_FALLBACK_PALETTES[(h >>> 0) % KAFAL_FALLBACK_PALETTES.length];
}

export function buildCoverInitials(title?: string, artist?: string): string {
  const cleanWord = (input?: string): string => {
    if (!input) return '';
    const cleaned = input.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
    const firstWord = cleaned.split(/\s+/).find(Boolean) || '';
    return firstWord.slice(0, 1).toUpperCase();
  };

  const tChar = cleanWord(title);
  const aChar = cleanWord(artist);
  if (tChar && aChar) return `${tChar}${aChar}`;

  const words = (title || artist || 'KF')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'KF';
}

