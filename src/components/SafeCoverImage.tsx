import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArtworkFallbackCandidate,
  SquareArtworkKind,
} from '../utils/squareArtworkResolver';
import {
  extractCleanYouTubeId,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import {
  DEFAULT_COVER_IMAGE,
  buildYouTubeMqUrl,
  getCachedUpgradedArtwork,
  getInstantArtwork,
  isYouTubePlaceholderDimensions,
  subscribeInstantArtworkCache,
  upgradeArtworkInBackground,
} from '../utils/instantArtworkResolver';

export type SafeCoverVariant = 'card' | 'tile' | 'avatar' | 'hero' | 'backdrop';

export interface SafeCoverImageProps {
  src?: string | null;
  videoId?: string | null;
  trackId?: string;
  uniqueOwnerId?: string;
  title?: string;
  artist?: string;
  fallbackQueryTitle?: string;
  fallbackCandidates?: ArtworkFallbackCandidate[];
  artworkKind?: SquareArtworkKind;
  preferSquareArt?: boolean;
  alt: string;
  variant?: SafeCoverVariant;
  className?: string;
  imgClassName?: string;
  isActive?: boolean;
  isPlaying?: boolean;
  showEqualizer?: boolean;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
  enableRecovery?: boolean;
  onImageLoaded?: (info: {
    src: string;
    naturalWidth: number;
    naturalHeight: number;
    isWidescreen: boolean;
  }) => void;
}

/**
 * Shared SafeCoverImage component:
 * - Renders getInstantArtwork() synchronously on the VERY FIRST PAINT (never strips ytimg.com,
 *   never blanks covers claimed by another card, never blocks UI waiting for API calls).
 * - Upgrades in the background via /api/artwork-search (1500ms timeout, max 4 concurrent,
 *   30-day IndexedDB cache, rootMargin 600px) and crossfades smoothly over 250ms once preloaded.
 * - Only rejects YouTube's 120x90 "not found" placeholder.
 * - On error: retries once with mqdefault.jpg, then falls back to DEFAULT_COVER_IMAGE.
 */
export const SafeCoverImage: React.FC<SafeCoverImageProps> = React.memo(({
  src,
  videoId,
  trackId,
  uniqueOwnerId,
  title,
  artist,
  fallbackQueryTitle,
  fallbackCandidates,
  artworkKind = 'track',
  preferSquareArt = true,
  alt,
  variant = 'card',
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
  loading,
  fetchPriority,
  enableRecovery = false,
  onImageLoaded,
}) => {
  void uniqueOwnerId;
  void fallbackCandidates;
  void enableRecovery;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cacheTick, setCacheTick] = useState(0);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => variant === 'hero' || variant === 'backdrop' || loading === 'eager'
  );

  // Observe proximity with generous 600px rootMargin so offscreen cards upgrade ahead of scroll
  useEffect(() => {
    if (isNearViewport) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setIsNearViewport(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isNearViewport]);

  // Re-check instant memory cache when startup IDB hydration finishes
  useEffect(() => {
    return subscribeInstantArtworkCache(() => {
      setCacheTick((t) => t + 1);
    });
  }, []);

  const cleanVideoId = useMemo(
    () => extractCleanYouTubeId(videoId) || extractCleanYouTubeId(src),
    [videoId, src]
  );
  const displayTitle = (title || fallbackQueryTitle || alt || '').trim();
  const displayArtist = (artist || '').trim();

  // Synchronous instant URL for very first paint (priority: cache -> src -> ytimg -> default)
  const instantBaseUrl = useMemo(() => {
    void cacheTick;
    return getInstantArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      thumbnailUrl: src,
      youtubeId: cleanVideoId,
    });
  }, [cacheTick, trackId, displayTitle, displayArtist, src, cleanVideoId]);

  const mqFallbackUrl = useMemo(
    () => buildYouTubeMqUrl(cleanVideoId),
    [cleanVideoId]
  );

  // Track base image error fallback chain: 0 = instantBaseUrl, 1 = mqdefault, 2 = DEFAULT_COVER_IMAGE
  const [fallbackStep, setFallbackStep] = useState<0 | 1 | 2>(0);
  const [baseIsNonSquare, setBaseIsNonSquare] = useState(false);
  const [upgradedIsNonSquare, setUpgradedIsNonSquare] = useState(false);

  useEffect(() => {
    setFallbackStep(0);
  }, [instantBaseUrl]);

  const activeBaseSrc = useMemo(() => {
    if (fallbackStep === 0) return instantBaseUrl;
    if (fallbackStep === 1 && mqFallbackUrl && mqFallbackUrl !== instantBaseUrl) {
      return mqFallbackUrl;
    }
    return DEFAULT_COVER_IMAGE;
  }, [fallbackStep, instantBaseUrl, mqFallbackUrl]);

  useEffect(() => {
    setBaseIsNonSquare(false);
  }, [activeBaseSrc, trackId]);

  // Background square-cover upgrade (never blocks base paint)
  const [upgradedSrc, setUpgradedSrc] = useState<string | null>(() => {
    if (!preferSquareArt) return null;
    const hit = getCachedUpgradedArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      youtubeId: cleanVideoId,
    });
    return hit && hit !== activeBaseSrc ? hit : null;
  });
  const [upgradedReady, setUpgradedReady] = useState(false);

  useEffect(() => {
    setUpgradedIsNonSquare(false);
  }, [upgradedSrc, trackId]);

  const shouldRunBgUpgrade = Boolean(
    preferSquareArt &&
      variant !== 'backdrop' &&
      isNearViewport &&
      (displayTitle || displayArtist) &&
      // Skip upgrade if direct src is already a clean non-YouTube cover
      !(
        sanitizeImageUrl(src) &&
        !/ytimg\.com|img\.youtube\.com/i.test(sanitizeImageUrl(src) || '')
      )
  );

  // Immediately clear any previous track's upgraded overlay whenever trackId or instantBaseUrl changes
  useEffect(() => {
    setUpgradedSrc(null);
    setUpgradedReady(false);
  }, [trackId, instantBaseUrl]);

  useEffect(() => {
    if (!shouldRunBgUpgrade) {
      setUpgradedSrc(null);
      setUpgradedReady(false);
      return;
    }

    const cached = getCachedUpgradedArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      youtubeId: cleanVideoId,
    });
    if (cached && cached !== instantBaseUrl) {
      setUpgradedSrc(cached);
      setUpgradedReady(true);
      return;
    }

    let cancelled = false;
    const apiKind =
      artworkKind === 'album'
        ? 'album'
        : artworkKind === 'mix'
          ? 'mix'
          : variant === 'avatar'
            ? 'artist'
            : 'song';

    void upgradeArtworkInBackground({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      youtubeId: cleanVideoId,
      kind: apiKind,
    }).then((foundUrl) => {
      if (cancelled || !foundUrl || foundUrl === instantBaseUrl) return;
      setUpgradedSrc(foundUrl);
      setUpgradedReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [
    shouldRunBgUpgrade,
    trackId,
    displayTitle,
    displayArtist,
    cleanVideoId,
    artworkKind,
    variant,
    instantBaseUrl,
  ]);

  const handleBaseError = useCallback(() => {
    setFallbackStep((prev) => {
      if (prev === 0 && mqFallbackUrl && mqFallbackUrl !== instantBaseUrl) {
        return 1;
      }
      return 2;
    });
  }, [mqFallbackUrl, instantBaseUrl]);

  const handleBaseLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      // Only reject the YouTube 120x90 "not found" placeholder — accept everything else
      if (isYouTubePlaceholderDimensions(img.naturalWidth, img.naturalHeight, activeBaseSrc)) {
        handleBaseError();
        return;
      }
      const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
      const nonSquare =
        img.naturalWidth > 0 &&
        img.naturalHeight > 0 &&
        (ratio >= 1.12 || ratio <= 0.89);
      setBaseIsNonSquare(nonSquare);
      onImageLoaded?.({
        src: activeBaseSrc,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        isWidescreen: img.naturalHeight > 0 && ratio >= 1.22,
      });
    },
    [activeBaseSrc, handleBaseError, onImageLoaded]
  );

  const handleUpgradedError = useCallback(() => {
    setUpgradedSrc(null);
    setUpgradedReady(false);
    setUpgradedIsNonSquare(false);
  }, []);

  const handleUpgradedLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (isYouTubePlaceholderDimensions(img.naturalWidth, img.naturalHeight, upgradedSrc || '')) {
        handleUpgradedError();
        return;
      }
      const ratio = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
      const nonSquare =
        img.naturalWidth > 0 &&
        img.naturalHeight > 0 &&
        (ratio >= 1.12 || ratio <= 0.89);
      setUpgradedIsNonSquare(nonSquare);
      setUpgradedReady(true);
      if (upgradedSrc) {
        onImageLoaded?.({
          src: upgradedSrc,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          isWidescreen: img.naturalHeight > 0 && ratio >= 1.22,
        });
      }
    },
    [upgradedSrc, handleUpgradedError, onImageLoaded]
  );

  const effectiveLoading: 'eager' | 'lazy' =
    loading ?? (variant === 'hero' || variant === 'backdrop' ? 'eager' : 'lazy');
  const effectiveFetchPriority: 'high' | 'low' | 'auto' =
    fetchPriority ?? (effectiveLoading === 'eager' ? 'high' : 'auto');
  const hasExplicitPosition = /\b(?:absolute|fixed|sticky|static)\b/.test(className);

  const containImgClassName = useMemo(() => {
    const replaced = imgClassName
      .replace(/\bobject-cover\b/g, 'object-contain')
      .replace(/\bobject-fill\b/g, 'object-contain');
    return /\bobject-contain\b/.test(replaced) ? replaced : `${replaced} object-contain`;
  }, [imgClassName]);

  const showingUpgraded = Boolean(
    upgradedSrc && upgradedSrc !== activeBaseSrc && upgradedReady
  );
  const activeNonSquare =
    variant !== 'backdrop' &&
    (showingUpgraded ? upgradedIsNonSquare : baseIsNonSquare);
  const activeBackdropSrc =
    showingUpgraded && upgradedSrc ? upgradedSrc : activeBaseSrc;

  return (
    <div
      ref={containerRef}
      className={`${hasExplicitPosition ? '' : 'relative '}overflow-hidden bg-[#14171D] ${className}`}
    >
      {/* For 16:9 YouTube thumbnails or non-square artwork: blurred scaled-up fill behind full object-contain art */}
      {activeNonSquare && activeBackdropSrc && (
        <img
          src={activeBackdropSrc}
          alt=""
          aria-hidden={true}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-xl opacity-85 pointer-events-none select-none"
        />
      )}

      {/* Immediate base artwork layer painted synchronously on frame 1 */}
      <img
        src={activeBaseSrc}
        alt={variant === 'backdrop' ? '' : alt}
        aria-hidden={variant === 'backdrop' ? true : undefined}
        loading={effectiveLoading}
        fetchPriority={effectiveFetchPriority}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={handleBaseError}
        onLoad={handleBaseLoad}
        className={`${
          variant !== 'backdrop' && baseIsNonSquare ? containImgClassName : imgClassName
        } relative z-[1] block`}
      />

      {/* Preloaded square upgrade layer crossfades smoothly (250ms) when available */}
      {upgradedSrc && upgradedSrc !== activeBaseSrc && (
        <img
          key={upgradedSrc}
          src={upgradedSrc}
          alt={variant === 'backdrop' ? '' : alt}
          aria-hidden={true}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleUpgradedError}
          onLoad={handleUpgradedLoad}
          className={`absolute inset-0 z-[2] ${
            variant !== 'backdrop' && upgradedIsNonSquare ? containImgClassName : imgClassName
          } transition-opacity duration-[250ms] ease-out ${
            upgradedReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {showEqualizer && isActive && (
        <div className="absolute inset-0 z-[3] bg-[#0D1318]/55 flex items-center justify-center">
          <div className="flex items-end gap-[3px] h-3.5">
            <span
              className={`w-[3px] rounded-full bg-white origin-bottom transition-transform duration-200 ${
                isPlaying ? 'h-full animate-eq-1' : 'h-1 opacity-75'
              }`}
            />
            <span
              className={`w-[3px] rounded-full bg-white origin-bottom transition-transform duration-200 ${
                isPlaying ? 'h-full animate-eq-2' : 'h-1 opacity-75'
              }`}
            />
            <span
              className={`w-[3px] rounded-full bg-white origin-bottom transition-transform duration-200 ${
                isPlaying ? 'h-full animate-eq-3' : 'h-1 opacity-75'
              }`}
            />
          </div>
        </div>
      )}
    </div>
  );
});

SafeCoverImage.displayName = 'SafeCoverImage';
