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
import {
  getCachedResolvedArtwork,
  isLowResOrVideoThumbnailUrl,
  normalizeMusicArtworkUrl,
  resolveTrackArtwork,
  subscribeResolvedArtwork,
} from '../utils/trackArtworkPipeline';

export type SafeCoverVariant = 'card' | 'tile' | 'avatar' | 'hero' | 'backdrop';

export interface SafeCoverImageProps {
  src?: string | null;
  videoId?: string | null;
  trackId?: string;
  trackKey?: string;
  durationSeconds?: number;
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
 * - Frame-1 synchronous render via trackArtworkPipeline cache -> normalized square art -> instant fallback
 * - Upgrades googleusercontent.com (=w1000-h1000) & mzstatic.com (1000x1000bb) with safe onError fallback chain
 * - Detects low-res, ytimg.com, or non-square loaded thumbnails and triggers free public iTunes Search fallback
 *   keyed by canonical trackKey with AbortController/requestSeq cancellation on fast skips
 * - Crossfades smoothly over 250ms once preloaded, never blocking UI or scroll
 */
export const SafeCoverImage: React.FC<SafeCoverImageProps> = React.memo(({
  src,
  videoId,
  trackId,
  trackKey,
  durationSeconds,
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
  const requestSeqRef = useRef(0);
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

  // Re-check instant & pipeline caches only when THIS track (or full hydration) updates
  const canonicalWatchKey = useMemo(
    () => (trackKey || trackId || '').trim(),
    [trackKey, trackId]
  );
  useEffect(() => {
    const unsub1 = subscribeInstantArtworkCache(() => setCacheTick((t) => t + 1));
    const unsub2 = subscribeResolvedArtwork((updatedKey) => {
      if (!updatedKey || !canonicalWatchKey || updatedKey === canonicalWatchKey) {
        setCacheTick((t) => t + 1);
      }
    });
    return () => {
      unsub1();
      unsub2();
    };
  }, [canonicalWatchKey]);

  const cleanVideoId = useMemo(
    () => extractCleanYouTubeId(videoId) || extractCleanYouTubeId(src),
    [videoId, src]
  );
  const displayTitle = (title || fallbackQueryTitle || alt || '').trim();
  const displayArtist = (artist || '').trim();

  const trackMetaInput = useMemo(
    () => ({
      id: trackId || trackKey || undefined,
      title: displayTitle,
      artist: displayArtist,
      thumbnailUrl: src || undefined,
      youtubeId: cleanVideoId || undefined,
      durationSeconds,
    }),
    [trackId, trackKey, displayTitle, displayArtist, src, cleanVideoId, durationSeconds]
  );

  // Normalize incoming direct src (upgrades googleusercontent =w1000-h1000 / mzstatic 1000x1000bb)
  const normalizedDirect = useMemo(() => normalizeMusicArtworkUrl(src), [src]);

  // Synchronous instant URL + ordered fallback chain for very first paint
  const { instantBaseUrl, baseFallbackChain } = useMemo(() => {
    void cacheTick;
    const pipelineHit = preferSquareArt
      ? getCachedResolvedArtwork(trackMetaInput)
      : null;

    if (pipelineHit && pipelineHit.url) {
      const chain = [
        ...pipelineHit.fallbackUrls,
        normalizedDirect?.primaryUrl,
        ...(normalizedDirect?.fallbackUrls || []),
        sanitizeImageUrl(src),
        buildYouTubeMqUrl(cleanVideoId),
        DEFAULT_COVER_IMAGE,
      ].filter((u, i, arr): u is string => Boolean(u) && u !== pipelineHit.url && arr.indexOf(u) === i);
      return { instantBaseUrl: pipelineHit.url, baseFallbackChain: chain };
    }

    if (normalizedDirect && normalizedDirect.isMusicSquare) {
      const chain = [
        ...normalizedDirect.fallbackUrls,
        buildYouTubeMqUrl(cleanVideoId),
        DEFAULT_COVER_IMAGE,
      ].filter((u, i, arr): u is string => Boolean(u) && u !== normalizedDirect.primaryUrl && arr.indexOf(u) === i);
      return { instantBaseUrl: normalizedDirect.primaryUrl, baseFallbackChain: chain };
    }

    const legacyInstant = getInstantArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      thumbnailUrl: src,
      youtubeId: cleanVideoId,
    });
    const chain = [
      sanitizeImageUrl(src),
      buildYouTubeMqUrl(cleanVideoId),
      DEFAULT_COVER_IMAGE,
    ].filter((u, i, arr): u is string => Boolean(u) && u !== legacyInstant && arr.indexOf(u) === i);

    return { instantBaseUrl: legacyInstant, baseFallbackChain: chain };
  }, [
    cacheTick,
    preferSquareArt,
    trackMetaInput,
    normalizedDirect,
    trackId,
    displayTitle,
    displayArtist,
    src,
    cleanVideoId,
  ]);

  // Ordered fallback index walking 1000x1000 -> 600x600 -> original -> mqdefault -> default
  const [fallbackIdx, setFallbackIdx] = useState(0);
  const [baseIsNonSquare, setBaseIsNonSquare] = useState(false);
  const [upgradedIsNonSquare, setUpgradedIsNonSquare] = useState(false);

  useEffect(() => {
    setFallbackIdx(0);
  }, [instantBaseUrl]);

  const activeBaseSrc = useMemo(() => {
    if (fallbackIdx === 0) return instantBaseUrl;
    const next = baseFallbackChain[fallbackIdx - 1];
    return next || DEFAULT_COVER_IMAGE;
  }, [fallbackIdx, instantBaseUrl, baseFallbackChain]);

  useEffect(() => {
    setBaseIsNonSquare(false);
  }, [activeBaseSrc, trackId, trackKey]);

  // Background square-cover upgrade (never blocks base paint)
  const [upgradedSrc, setUpgradedSrc] = useState<string | null>(() => {
    if (!preferSquareArt) return null;
    const pHit = getCachedResolvedArtwork(trackMetaInput);
    if (pHit?.url && pHit.url !== activeBaseSrc) return pHit.url;
    const hit = getCachedUpgradedArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      youtubeId: cleanVideoId,
    });
    return hit && hit !== activeBaseSrc ? hit : null;
  });
  const [upgradedFallbackChain, setUpgradedFallbackChain] = useState<string[]>([]);
  const [upgradedFallbackIdx, setUpgradedFallbackIdx] = useState(0);
  const [upgradedReady, setUpgradedReady] = useState(false);

  useEffect(() => {
    setUpgradedIsNonSquare(false);
  }, [upgradedSrc, trackId, trackKey]);

  const shouldRunBgUpgrade = Boolean(
    preferSquareArt &&
      variant !== 'backdrop' &&
      isNearViewport &&
      (displayTitle || displayArtist) &&
      (baseIsNonSquare || isLowResOrVideoThumbnailUrl(activeBaseSrc))
  );

  // Immediately clear any previous track's upgraded overlay whenever identity or base changes
  useEffect(() => {
    setUpgradedSrc(null);
    setUpgradedFallbackChain([]);
    setUpgradedFallbackIdx(0);
    setUpgradedReady(false);
  }, [trackId, trackKey, instantBaseUrl]);

  useEffect(() => {
    if (!shouldRunBgUpgrade) {
      return;
    }

    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    let cancelled = false;

    const cachedPipe = getCachedResolvedArtwork(trackMetaInput);
    if (cachedPipe?.url && cachedPipe.url !== instantBaseUrl && !baseIsNonSquare) {
      setUpgradedSrc(cachedPipe.url);
      setUpgradedFallbackChain(cachedPipe.fallbackUrls || []);
      setUpgradedFallbackIdx(0);
      setUpgradedReady(true);
      return () => {
        controller.abort();
      };
    }

    const cachedLegacy = getCachedUpgradedArtwork({
      id: trackId,
      title: displayTitle,
      artist: displayArtist,
      youtubeId: cleanVideoId,
    });
    if (cachedLegacy && cachedLegacy !== instantBaseUrl && !baseIsNonSquare) {
      setUpgradedSrc(cachedLegacy);
      setUpgradedFallbackChain([]);
      setUpgradedFallbackIdx(0);
      setUpgradedReady(true);
      return () => {
        controller.abort();
      };
    }

    const isSongOrTrack =
      artworkKind === 'track' && variant !== 'avatar';

    if (isSongOrTrack) {
      // BitChord-inspired free public iTunes Search API resolver keyed by canonical trackKey
      void resolveTrackArtwork(trackMetaInput, {
        requestSeq: seq,
        getCurrentSeq: () => requestSeqRef.current,
        signal: controller.signal,
        forceFallbackDueToAspect: baseIsNonSquare,
      }).then((result) => {
        if (
          cancelled ||
          seq !== requestSeqRef.current ||
          !result.url ||
          !result.isSquare ||
          result.url === instantBaseUrl
        ) {
          return;
        }
        setUpgradedSrc(result.url);
        setUpgradedFallbackChain(result.fallbackUrls || []);
        setUpgradedFallbackIdx(0);
        setUpgradedReady(false);
      });
    } else {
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
        if (cancelled || seq !== requestSeqRef.current || !foundUrl || foundUrl === instantBaseUrl) {
          return;
        }
        setUpgradedSrc(foundUrl);
        setUpgradedFallbackChain([]);
        setUpgradedFallbackIdx(0);
        setUpgradedReady(false);
      });
    }

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    shouldRunBgUpgrade,
    baseIsNonSquare,
    trackMetaInput,
    trackId,
    displayTitle,
    displayArtist,
    cleanVideoId,
    artworkKind,
    variant,
    instantBaseUrl,
  ]);

  const handleBaseError = useCallback(() => {
    setFallbackIdx((prev) => {
      if (prev < baseFallbackChain.length) {
        return prev + 1;
      }
      return baseFallbackChain.length + 1;
    });
  }, [baseFallbackChain.length]);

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

  const activeUpgradedSrc = useMemo(() => {
    if (!upgradedSrc) return null;
    if (upgradedFallbackIdx === 0) return upgradedSrc;
    return upgradedFallbackChain[upgradedFallbackIdx - 1] || null;
  }, [upgradedSrc, upgradedFallbackIdx, upgradedFallbackChain]);

  const handleUpgradedError = useCallback(() => {
    if (upgradedFallbackIdx < upgradedFallbackChain.length) {
      setUpgradedFallbackIdx((prev) => prev + 1);
      return;
    }
    setUpgradedSrc(null);
    setUpgradedFallbackChain([]);
    setUpgradedFallbackIdx(0);
    setUpgradedReady(false);
    setUpgradedIsNonSquare(false);
  }, [upgradedFallbackIdx, upgradedFallbackChain.length]);

  const handleUpgradedLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (
        isYouTubePlaceholderDimensions(
          img.naturalWidth,
          img.naturalHeight,
          activeUpgradedSrc || ''
        )
      ) {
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
      if (activeUpgradedSrc) {
        onImageLoaded?.({
          src: activeUpgradedSrc,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          isWidescreen: img.naturalHeight > 0 && ratio >= 1.22,
        });
      }
    },
    [activeUpgradedSrc, handleUpgradedError, onImageLoaded]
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
    activeUpgradedSrc && activeUpgradedSrc !== activeBaseSrc && upgradedReady
  );
  const activeNonSquare =
    variant !== 'backdrop' &&
    (showingUpgraded ? upgradedIsNonSquare : baseIsNonSquare);
  const activeBackdropSrc =
    showingUpgraded && activeUpgradedSrc ? activeUpgradedSrc : activeBaseSrc;

  return (
    <div
      ref={containerRef}
      className={`${hasExplicitPosition ? '' : 'relative '}overflow-hidden bg-[#14171D] ${className}`}
    >
      {/* For non-square thumbnails on small cards/tiles only: skip heavy blur-xl on hero for locked 60fps */}
      {activeNonSquare && activeBackdropSrc && variant !== 'hero' && (
        <img
          src={activeBackdropSrc}
          alt=""
          aria-hidden={true}
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-md opacity-75 pointer-events-none select-none"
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
          variant !== 'backdrop' && variant !== 'hero' && baseIsNonSquare
            ? containImgClassName
            : imgClassName
        } relative z-[1] block`}
      />

      {/* Preloaded square upgrade layer crossfades smoothly (250ms) when available */}
      {activeUpgradedSrc && activeUpgradedSrc !== activeBaseSrc && (
        <img
          key={activeUpgradedSrc}
          src={activeUpgradedSrc}
          alt={variant === 'backdrop' ? '' : alt}
          aria-hidden={true}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleUpgradedError}
          onLoad={handleUpgradedLoad}
          className={`absolute inset-0 z-[2] ${
            variant !== 'backdrop' && variant !== 'hero' && upgradedIsNonSquare
              ? containImgClassName
              : imgClassName
          } transition-opacity duration-[220ms] ease-out ${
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
