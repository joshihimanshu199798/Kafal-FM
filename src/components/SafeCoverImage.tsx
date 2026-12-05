import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolvePlayableYouTubeVideo } from '../utils/smartSearch';
import {
  cacheThumbnailUrlLocally,
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from '../utils/offlineCache';
import {
  buildArtworkCandidateChain,
  buildCoverInitials,
  extractCleanYouTubeId,
  isYouTubeThumbnailUrl,
  pickDeterministicCoverPalette,
  sanitizeImageUrl,
} from '../utils/artworkFallback';

export type SafeCoverVariant = 'card' | 'tile' | 'avatar' | 'hero' | 'backdrop';

export interface SafeCoverImageProps {
  src?: string | null;
  videoId?: string | null;
  trackId?: string;
  title?: string;
  artist?: string;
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

export const SafeCoverImage: React.FC<SafeCoverImageProps> = ({
  src,
  videoId,
  trackId,
  title,
  artist,
  alt,
  variant = 'card',
  className = '',
  imgClassName = 'w-full h-full object-cover object-center',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
  loading,
  enableRecovery = true,
  onImageLoaded,
}) => {
  const cleanInitialVideoId = useMemo(
    () => extractCleanYouTubeId(videoId) || extractCleanYouTubeId(src),
    [videoId, src]
  );

  const sanitizedNonYtSrc = useMemo(() => {
    const clean = sanitizeImageUrl(src);
    if (!clean) return '';
    return isYouTubeThumbnailUrl(clean) ? '' : clean;
  }, [src]);

  // Stable identity key so identical resolved YouTube URLs do not reset isLoaded to false
  const artworkIdentityKey = `${trackId || ''}|${cleanInitialVideoId}|${sanitizedNonYtSrc}`;

  const cacheKey =
    trackId || (cleanInitialVideoId ? `yt-${cleanInitialVideoId}` : '');

  const [cachedBlobUrl, setCachedBlobUrl] = useState<string | null>(() =>
    variant === 'avatar' ? null : getCachedThumbnailBlobUrl(cacheKey)
  );
  const [blobFailed, setBlobFailed] = useState(variant === 'avatar');
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [recoveredId, setRecoveredId] = useState<string | null>(null);
  const [attemptedRecovery, setAttemptedRecovery] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [imageAspectState, setImageAspectState] = useState<
    'square' | 'letterboxed43' | 'widescreen169'
  >('square');
  const imgRef = useRef<HTMLImageElement | null>(null);

  const displayTitle = (title || alt || '').trim();
  const displayArtist = (artist || '').trim();

  const palette = useMemo(
    () =>
      pickDeterministicCoverPalette(
        `${trackId || ''}|${cleanInitialVideoId || ''}|${displayTitle}|${displayArtist}`
      ),
    [trackId, cleanInitialVideoId, displayTitle, displayArtist]
  );

  const initials = useMemo(
    () => buildCoverInitials(displayTitle, displayArtist),
    [displayTitle, displayArtist]
  );

  useEffect(() => {
    if (variant === 'avatar') {
      setCachedBlobUrl(null);
      setBlobFailed(true);
      return;
    }
    setCachedBlobUrl(getCachedThumbnailBlobUrl(cacheKey));
    setBlobFailed(false);
    if (!cacheKey) return;
    return subscribeThumbnailBlobUpdates(() => {
      const nextBlob = getCachedThumbnailBlobUrl(cacheKey);
      setCachedBlobUrl(nextBlob);
      if (nextBlob) {
        setBlobFailed(false);
      }
    });
  }, [cacheKey, variant]);

  useEffect(() => {
    setCandidateIndex(0);
    setRecoveredId(null);
    setAttemptedRecovery(false);
    setIsLoaded(false);
    setImageAspectState('square');
  }, [artworkIdentityKey]);

  const candidates = useMemo(
    () =>
      buildArtworkCandidateChain({
        cachedBlobUrl: variant === 'avatar' ? null : cachedBlobUrl,
        blobFailed: variant === 'avatar' ? true : blobFailed,
        thumbnailUrl: src,
        videoId,
        recoveredVideoId: recoveredId,
        preferHighRes: variant === 'hero' || variant === 'backdrop',
      }),
    [cachedBlobUrl, blobFailed, src, videoId, recoveredId, variant]
  );

  const activeCandidate =
    candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  // Attempt YouTube playable video recovery once if all image candidates fail
  useEffect(() => {
    if (
      !enableRecovery ||
      variant === 'backdrop' ||
      activeCandidate ||
      attemptedRecovery ||
      !displayTitle ||
      !displayArtist ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }

    setAttemptedRecovery(true);
    let cancelled = false;

    resolvePlayableYouTubeVideo({
      videoId: cleanInitialVideoId,
      title: displayTitle,
      artist: displayArtist,
      excludeIds: cleanInitialVideoId ? [cleanInitialVideoId] : [],
    })
      .then((res) => {
        if (cancelled) return;
        const nextId = extractCleanYouTubeId(res.playableVideoId);
        if (nextId && nextId !== cleanInitialVideoId) {
          setRecoveredId(nextId);
          setCandidateIndex(0);
          setIsLoaded(false);
        }
      })
      .catch(() => {
        // Fallback gradient card stays rendered cleanly
      });

    return () => {
      cancelled = true;
    };
  }, [
    enableRecovery,
    variant,
    activeCandidate,
    attemptedRecovery,
    cleanInitialVideoId,
    displayTitle,
    displayArtist,
  ]);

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
        cropScaleClass = 'scale-[1.28] origin-top';
      }
    } else if (isLetterboxedYouTubeSrc || imageAspectState === 'letterboxed43') {
      cropScaleClass = 'scale-[1.36]';
    } else if (isVideoThumbnailCandidate || imageAspectState === 'widescreen169') {
      cropScaleClass = 'scale-110';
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
      // YouTube returns a 120x90 grey placeholder when hqdefault/mqdefault/maxresdefault is missing.
      // default.jpg itself is natively 120x90 when valid (and HTTP 404 -> onError when deleted).
      const looksLikeYtPlaceholder =
        img.naturalWidth === 0 ||
        img.naturalHeight === 0 ||
        (!isDefaultTierYouTubeSrc &&
          (isVideoThumbnailCandidate || Boolean(cleanInitialVideoId)) &&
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
      cleanInitialVideoId,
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
    loading ??
    (variant === 'hero' || variant === 'backdrop' || variant === 'tile' || isActive
      ? 'eager'
      : 'lazy');

  const showMonogramFallback = !activeCandidate && variant !== 'backdrop';
  const showDetailedCardLabels =
    showMonogramFallback &&
    (variant === 'card' || variant === 'hero') &&
    Boolean(displayTitle);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: palette.backgroundCss }}
    >
      {/* Deterministic Nanda Devi Glacier / Copper / Midnight Gradient Backdrop;
          Monogram badge renders ONLY after the full hqdefault -> mqdefault -> default cascade fails */}
      {!isLoaded && (
        <div
          aria-label={variant === 'backdrop' ? undefined : alt}
          aria-hidden={variant === 'backdrop'}
          className="absolute inset-0 flex flex-col items-center justify-center text-white select-none overflow-hidden"
          style={{ background: palette.backgroundCss }}
        >
          {variant !== 'backdrop' && (
            <>
              {/* Subtle Alpine Peak SVG Ridge Silhouette */}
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

              {/* Soft Top-Left Glacier/Copper Highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-1/3 -left-1/3 w-[90%] h-[90%] rounded-full opacity-35 blur-md"
                style={{ backgroundColor: palette.accentDotColor }}
              />

              {/* Monogram initials appear ONLY after all thumbnail cascade fallbacks fail */}
              {showMonogramFallback && (
                <div className="relative z-10 flex flex-col items-center justify-center text-center px-2 max-w-full">
                  <span
                    className={`font-display font-extrabold tracking-tight text-white drop-shadow-xs leading-none ${
                      variant === 'hero'
                        ? 'text-3xl sm:text-4xl'
                        : variant === 'tile' || variant === 'avatar'
                          ? 'text-xs sm:text-sm'
                          : 'text-xl sm:text-2xl'
                    }`}
                  >
                    {initials}
                  </span>

                  {showDetailedCardLabels && (
                    <div className="mt-1.5 max-w-full px-1">
                      <p className="text-[10.5px] font-bold text-white/95 truncate max-w-[120px] leading-tight">
                        {displayTitle}
                      </p>
                      {displayArtist && (
                        <p className="text-[9.5px] font-medium text-white/75 truncate max-w-[120px] leading-tight mt-0.5">
                          {displayArtist}
                        </p>
                      )}
                    </div>
                  )}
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
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleBrokenImage}
          onLoad={(e) => evaluateLoadedImage(e.currentTarget)}
          className={`${imgClassName} ${cropScaleClass} transition-opacity duration-200 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}

      {showEqualizer && isActive && (
        <div className="absolute inset-0 bg-[#0D1318]/48 backdrop-blur-[1px] flex items-center justify-center">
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
};
