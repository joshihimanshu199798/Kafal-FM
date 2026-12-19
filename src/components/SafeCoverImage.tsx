import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Music, User } from 'lucide-react';
import {
  cacheThumbnailUrlLocally,
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from '../utils/offlineCache';
import {
  buildArtworkCandidateChain,
  extractCleanYouTubeId,
  isYouTubeThumbnailUrl,
  pickDeterministicCoverPalette,
  sanitizeImageUrl,
} from '../utils/artworkFallback';
import {
  ArtworkFallbackCandidate,
  SquareArtworkKind,
  claimCoverUrlForOwner,
  getCachedCleanSquareCover,
  isUrlClaimedByAnotherOwner,
  resolveCleanSquareCover,
  upgradeToHighResSquareUrl,
} from '../utils/squareArtworkResolver';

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
  enableRecovery?: boolean;
  onImageLoaded?: (info: {
    src: string;
    naturalWidth: number;
    naturalHeight: number;
    isWidescreen: boolean;
  }) => void;
}

const SQUARE_RESOLVE_WAIT_MS = 4500;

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
  preferSquareArt,
  alt,
  variant = 'card',
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
  loading,
  enableRecovery = false,
  onImageLoaded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState<boolean>(
    () => variant === 'hero' || variant === 'backdrop' || loading === 'eager'
  );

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
      { rootMargin: '300px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isNearViewport]);

  const cleanInitialVideoId = useMemo(
    () => extractCleanYouTubeId(videoId) || extractCleanYouTubeId(src),
    [videoId, src]
  );

  const rawSanitizedNonYtSrc = useMemo(() => {
    const clean = sanitizeImageUrl(src);
    if (!clean) return '';
    if (isYouTubeThumbnailUrl(clean)) return '';
    return upgradeToHighResSquareUrl(clean) || clean;
  }, [src]);

  // If another distinct card/row already claimed this exact cover URL, treat it as a duplicate
  // and let this item resolve its own unique high-res square artwork instead of repeating banners.
  const isDuplicateDirectSrc = useMemo(() => {
    if (!rawSanitizedNonYtSrc || !uniqueOwnerId) return false;
    return isUrlClaimedByAnotherOwner(rawSanitizedNonYtSrc, uniqueOwnerId);
  }, [rawSanitizedNonYtSrc, uniqueOwnerId]);

  const sanitizedNonYtSrc = isDuplicateDirectSrc ? '' : rawSanitizedNonYtSrc;

  // Claim direct non-YouTube covers for uniqueOwnerId so other cards/rows don't reuse the same cover
  useEffect(() => {
    if (sanitizedNonYtSrc && uniqueOwnerId) {
      claimCoverUrlForOwner(sanitizedNonYtSrc, uniqueOwnerId);
    }
  }, [sanitizedNonYtSrc, uniqueOwnerId]);

  const displayTitle = (title || alt || '').trim();
  const displayArtist = (artist || '').trim();
  const cleanFallbackQueryTitle = (fallbackQueryTitle || '').trim();
  const fallbackCandidatesKey = useMemo(
    () =>
      (fallbackCandidates || [])
        .slice(0, 6)
        .map((c) => `${c.title}|${c.artist || ''}`)
        .join(';;'),
    [fallbackCandidates]
  );

  const shouldPreferSquareArt =
    preferSquareArt !== undefined ? preferSquareArt : variant !== 'backdrop';

  const canResolveSquareArt = Boolean(
    shouldPreferSquareArt &&
      !sanitizedNonYtSrc &&
      (displayTitle ||
        displayArtist ||
        cleanFallbackQueryTitle ||
        (fallbackCandidates && fallbackCandidates.length > 0))
  );

  const squareLookupKey = `${artworkKind}|${uniqueOwnerId || ''}|${trackId || ''}|${displayTitle}|${cleanFallbackQueryTitle}|${displayArtist}|${fallbackCandidatesKey}`;

  const [resolvedSquareUrl, setResolvedSquareUrl] = useState<string>(() => {
    if (!canResolveSquareArt) return '';
    return (
      getCachedCleanSquareCover({
        id: trackId,
        uniqueOwnerId,
        title: displayTitle,
        artist: displayArtist,
        fallbackQueryTitle: cleanFallbackQueryTitle,
        fallbackCandidates,
        kind: artworkKind,
        existingSrc: sanitizedNonYtSrc || null,
      }) || ''
    );
  });

  const [awaitingSquareLookup, setAwaitingSquareLookup] = useState<boolean>(() => {
    if (!canResolveSquareArt) return false;
    const cached = getCachedCleanSquareCover({
      id: trackId,
      uniqueOwnerId,
      title: displayTitle,
      artist: displayArtist,
      fallbackQueryTitle: cleanFallbackQueryTitle,
      fallbackCandidates,
      kind: artworkKind,
      existingSrc: sanitizedNonYtSrc || null,
    });
    return !cached;
  });

  // Resolve clean, text-free 1:1 square album/single artwork (iTunes 600x600 / JioSaavn 500x500)
  // with global owner uniqueness so mismatched Explore cards & All Songs rows never reuse identical artwork
  useEffect(() => {
    if (!canResolveSquareArt) {
      setResolvedSquareUrl('');
      setAwaitingSquareLookup(false);
      return;
    }

    const cached = getCachedCleanSquareCover({
      id: trackId,
      uniqueOwnerId,
      title: displayTitle,
      artist: displayArtist,
      fallbackQueryTitle: cleanFallbackQueryTitle,
      fallbackCandidates,
      kind: artworkKind,
      existingSrc: sanitizedNonYtSrc || null,
    });
    if (cached) {
      setResolvedSquareUrl(cached);
      setAwaitingSquareLookup(false);
      return;
    }

    if (!isNearViewport) {
      return;
    }

    let cancelled = false;

    const safetyTimer = window.setTimeout(() => {
      if (!cancelled) {
        setAwaitingSquareLookup(false);
      }
    }, SQUARE_RESOLVE_WAIT_MS);

    void resolveCleanSquareCover({
      id: trackId,
      uniqueOwnerId,
      title: displayTitle,
      artist: displayArtist,
      fallbackQueryTitle: cleanFallbackQueryTitle,
      fallbackCandidates,
      kind: artworkKind,
      existingSrc: sanitizedNonYtSrc || null,
    }).then((cleanUrl) => {
      if (cancelled) return;
      window.clearTimeout(safetyTimer);
      if (cleanUrl) {
        setResolvedSquareUrl(cleanUrl);
      }
      setAwaitingSquareLookup(false);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
    };
  }, [
    canResolveSquareArt,
    isNearViewport,
    squareLookupKey,
    trackId,
    uniqueOwnerId,
    displayTitle,
    displayArtist,
    cleanFallbackQueryTitle,
    artworkKind,
    sanitizedNonYtSrc,
  ]);

  const preferredCleanSrc = sanitizedNonYtSrc || resolvedSquareUrl;

  // Stable identity key so identical resolved URLs do not reset isLoaded to false
  const artworkIdentityKey = `${trackId || ''}|${cleanInitialVideoId}|${preferredCleanSrc}|${isDuplicateDirectSrc ? 'dup' : 'own'}`;

  // Unified cache key: check square artwork blob first, then offline trackId blob
  const cacheKey = preferredCleanSrc
    ? `sq:${preferredCleanSrc}`
    : trackId && cleanInitialVideoId
      ? `${trackId}:${cleanInitialVideoId}`
      : cleanInitialVideoId
        ? `yt:${cleanInitialVideoId}`
        : trackId || '';

  const lookupCachedBlob = useCallback((): string | null => {
    if (variant === 'avatar') return null;
    if (cacheKey) {
      const hit = getCachedThumbnailBlobUrl(cacheKey);
      if (hit) return hit;
    }
    if (trackId) {
      const trackHit = getCachedThumbnailBlobUrl(trackId);
      if (trackHit) return trackHit;
    }
    return null;
  }, [variant, cacheKey, trackId]);

  const [cachedBlobUrl, setCachedBlobUrl] = useState<string | null>(() =>
    variant === 'avatar' ? null : lookupCachedBlob()
  );
  const [blobFailed, setBlobFailed] = useState(variant === 'avatar');
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [isLoaded, setIsLoaded] = useState<boolean>(() => Boolean(cachedBlobUrl));
  const [imageAspectState, setImageAspectState] = useState<
    'square' | 'letterboxed43' | 'widescreen169'
  >('square');
  const imgRef = useRef<HTMLImageElement | null>(null);

  const palette = useMemo(
    () =>
      pickDeterministicCoverPalette(
        `${trackId || ''}|${cleanInitialVideoId || ''}|${displayTitle}|${displayArtist}`
      ),
    [trackId, cleanInitialVideoId, displayTitle, displayArtist]
  );

  useEffect(() => {
    if (variant === 'avatar') {
      setCachedBlobUrl(null);
      setBlobFailed(true);
      return;
    }
    const initialHit = lookupCachedBlob();
    setCachedBlobUrl(initialHit);
    setBlobFailed(false);
    if (initialHit) {
      setIsLoaded(true);
    }
    if (!cacheKey && !trackId) return;
    return subscribeThumbnailBlobUpdates(() => {
      const nextBlob = lookupCachedBlob();
      if (nextBlob) {
        setCachedBlobUrl(nextBlob);
        setBlobFailed(false);
        setIsLoaded(true);
      }
    });
  }, [cacheKey, trackId, variant, lookupCachedBlob]);

  useEffect(() => {
    setCandidateIndex(0);
    setImageAspectState('square');
    if (lookupCachedBlob()) {
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
    }
  }, [artworkIdentityKey, lookupCachedBlob]);

  void enableRecovery;
  const candidates = useMemo(() => {
    // Allow immediate rendering if a local cached Blob already exists even while square lookup runs
    if (awaitingSquareLookup && !cachedBlobUrl) return [];
    return buildArtworkCandidateChain({
      cachedBlobUrl: variant === 'avatar' ? null : cachedBlobUrl,
      blobFailed: variant === 'avatar' ? true : blobFailed,
      thumbnailUrl: preferredCleanSrc || (isDuplicateDirectSrc ? null : src),
      videoId: cleanInitialVideoId,
      recoveredVideoId: null,
      preferHighRes: variant === 'hero' || variant === 'backdrop',
    });
  }, [
    awaitingSquareLookup,
    cachedBlobUrl,
    blobFailed,
    preferredCleanSrc,
    isDuplicateDirectSrc,
    src,
    cleanInitialVideoId,
    variant,
  ]);

  const activeCandidate =
    candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  const resolvedSrc = activeCandidate ? activeCandidate.src : '';
  const isVideoThumbnailCandidate = Boolean(
    activeCandidate &&
      (activeCandidate.kind === 'youtube' ||
        activeCandidate.kind === 'youtube-proxy' ||
        isYouTubeThumbnailUrl(activeCandidate.src))
  );
  const isDefaultTierYouTubeSrc = Boolean(
    resolvedSrc &&
      /(?:\/|%2F)default\.(?:jpg|webp)(?:[?#&]|$)/i.test(resolvedSrc)
  );
  const isLetterboxedYouTubeSrc = Boolean(
    resolvedSrc &&
      /(?:\/|%2F)(?:hqdefault|sddefault|default)\.(?:jpg|webp)(?:[?#&]|$)/i.test(
        resolvedSrc
      )
  );
  const hasExplicitBaseScale = /(?:^|\s)scale-/.test(imgClassName);

  let cropScaleClass = '';
  if (imgClassName.includes('object-cover') && !hasExplicitBaseScale) {
    if (variant === 'avatar') {
      if (isVideoThumbnailCandidate || imageAspectState !== 'square') {
        cropScaleClass = 'scale-[1.12] origin-top';
      }
    } else if (isLetterboxedYouTubeSrc || imageAspectState === 'letterboxed43') {
      // Trim 4:3 top/bottom letterbox bars gently without over-zooming pixels
      cropScaleClass = 'scale-[1.18]';
    }
  }

  const handleBrokenImage = useCallback(() => {
    setIsLoaded(false);
    if (activeCandidate) {
      if (activeCandidate.kind === 'blob') {
        setBlobFailed(true);
        return;
      }
      setCandidateIndex((prev) => prev + 1);
    }
  }, [activeCandidate]);

  const evaluateLoadedImage = useCallback(
    (img: HTMLImageElement) => {
      const tooLowResForCard =
        (variant === 'card' || variant === 'hero') &&
        img.naturalWidth > 0 &&
        img.naturalHeight > 0 &&
        img.naturalWidth < 160 &&
        img.naturalHeight < 160;
      const looksLikeYtPlaceholder =
        img.naturalWidth === 0 ||
        img.naturalHeight === 0 ||
        tooLowResForCard ||
        (!isDefaultTierYouTubeSrc &&
          isVideoThumbnailCandidate &&
          img.naturalWidth <= 120 &&
          img.naturalHeight <= 90);

      if (looksLikeYtPlaceholder) {
        handleBrokenImage();
        return;
      }

      const ratio = img.naturalWidth / img.naturalHeight;
      const isWidescreen = ratio >= 1.22;

      if (ratio >= 1.5) {
        setImageAspectState('widescreen169');
      } else if (ratio >= 1.2 && isVideoThumbnailCandidate) {
        setImageAspectState('letterboxed43');
      } else if (ratio >= 1.2) {
        setImageAspectState('widescreen169');
      } else {
        setImageAspectState('square');
      }

      setIsLoaded(true);

      onImageLoaded?.({
        src: resolvedSrc,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        isWidescreen,
      });

      if (
        variant !== 'avatar' &&
        cacheKey &&
        activeCandidate &&
        activeCandidate.kind !== 'blob' &&
        activeCandidate.cacheSourceUrl
      ) {
        void cacheThumbnailUrlLocally(cacheKey, activeCandidate.cacheSourceUrl);
      }
    },
    [
      isDefaultTierYouTubeSrc,
      isVideoThumbnailCandidate,
      handleBrokenImage,
      onImageLoaded,
      resolvedSrc,
      variant,
      cacheKey,
      activeCandidate,
    ]
  );

  // Recover synchronously when the browser already has resolvedSrc cached before onLoad binds
  useEffect(() => {
    if (!resolvedSrc || isLoaded) return;
    const img = imgRef.current;
    if (!img || !img.complete) return;
    if (img.naturalWidth > 0) {
      evaluateLoadedImage(img);
    } else {
      handleBrokenImage();
    }
  }, [resolvedSrc, isLoaded, evaluateLoadedImage, handleBrokenImage]);

  const effectiveLoading: 'eager' | 'lazy' =
    loading ?? (variant === 'hero' || variant === 'backdrop' ? 'eager' : 'lazy');

  const showCleanIconFallback =
    !awaitingSquareLookup && !activeCandidate && variant !== 'backdrop';

  const hasExplicitPosition = /\b(?:absolute|fixed|sticky|static)\b/.test(className);

  return (
    <div
      ref={containerRef}
      className={`${hasExplicitPosition ? '' : 'relative '}overflow-hidden ${className}`}
      style={{ background: palette.backgroundCss }}
    >
      {/* Clean gradient/shimmer backdrop while square art fades in; monogram renders only if all fallbacks fail */}
      {!isLoaded && (
        <div
          aria-label={variant === 'backdrop' ? undefined : alt}
          aria-hidden={variant === 'backdrop'}
          className="absolute inset-0 flex flex-col items-center justify-center text-white select-none overflow-hidden"
          style={{ background: palette.backgroundCss }}
        >
          {variant !== 'backdrop' && (
            <>
              {(awaitingSquareLookup || Boolean(activeCandidate)) && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-white/5 via-white/15 to-transparent animate-pulse"
                />
              )}

              <svg
                aria-hidden="true"
                viewBox="0 0 120 44"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-[42%] opacity-22"
              >
                <path
                  d="M0 44 L0 28 L22 14 L42 25 L68 6 L94 23 L120 12 L120 44 Z"
                  fill="rgba(255, 255, 255, 0.22)"
                />
                <path
                  d="M0 44 L18 30 L48 16 L76 31 L102 18 L120 28 L120 44 Z"
                  fill="rgba(13, 19, 24, 0.35)"
                />
              </svg>

              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-1/3 -left-1/3 w-[90%] h-[90%] rounded-full opacity-35 blur-md"
                style={{ backgroundColor: palette.accentDotColor }}
              />

              {showCleanIconFallback && (
                <div className="relative z-10 flex items-center justify-center w-full h-full">
                  <div
                    className={`rounded-full bg-white/12 backdrop-blur-xs border border-white/15 flex items-center justify-center shadow-xs ${
                      variant === 'hero'
                        ? 'w-16 h-16'
                        : variant === 'tile' || variant === 'avatar'
                          ? 'w-7 h-7'
                          : 'w-11 h-11'
                    }`}
                  >
                    {variant === 'avatar' ? (
                      <User
                        aria-hidden="true"
                        className={`text-white/85 ${
                          variant === 'avatar' ? 'w-3.5 h-3.5' : 'w-5 h-5'
                        }`}
                      />
                    ) : (
                      <Music
                        aria-hidden="true"
                        className={`text-white/85 ${
                          variant === 'hero'
                            ? 'w-7 h-7'
                            : variant === 'tile'
                              ? 'w-3.5 h-3.5'
                              : 'w-5 h-5'
                        }`}
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {resolvedSrc && (
        <img
          key={resolvedSrc}
          ref={imgRef}
          src={resolvedSrc}
          alt={variant === 'backdrop' ? '' : alt}
          aria-hidden={variant === 'backdrop' ? true : undefined}
          loading={effectiveLoading}
          fetchPriority={variant === 'hero' ? 'high' : 'auto'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleBrokenImage}
          onLoad={(e) => evaluateLoadedImage(e.currentTarget)}
          className={`${imgClassName} ${cropScaleClass} ${
            activeCandidate?.kind === 'blob'
              ? 'opacity-100'
              : `transition-opacity duration-200 ease-out ${isLoaded ? 'opacity-100' : 'opacity-0'}`
          }`}
        />
      )}

      {showEqualizer && isActive && (
        <div className="absolute inset-0 bg-[#0D1318]/55 flex items-center justify-center">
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
