import React, { useEffect, useMemo, useState } from 'react';
import { Mountain, Music } from 'lucide-react';
import { resolvePlayableYouTubeVideo } from '../utils/smartSearch';
import {
  cacheThumbnailUrlLocally,
  getCachedThumbnailBlobUrl,
  subscribeThumbnailBlobUpdates,
} from '../utils/offlineCache';
import {
  buildArtworkCandidateChain,
  extractCleanYouTubeId,
  getRegionalFallbackArtwork,
  isYouTubeThumbnailUrl,
} from '../utils/artworkFallback';

interface TrackArtworkProps {
  trackId?: string;
  videoId?: string;
  thumbnailUrl?: string;
  region?: string;
  alt: string;
  artist?: string;
  className?: string;
  imgClassName?: string;
  isActive?: boolean;
  isPlaying?: boolean;
  showEqualizer?: boolean;
}

export const TrackArtwork: React.FC<TrackArtworkProps> = ({
  trackId,
  videoId,
  thumbnailUrl,
  region,
  alt,
  artist,
  className = '',
  imgClassName = 'w-full h-full object-cover',
  isActive = false,
  isPlaying = false,
  showEqualizer = false,
}) => {
  const cleanInitialVideoId = useMemo(
    () => extractCleanYouTubeId(videoId) || extractCleanYouTubeId(thumbnailUrl),
    [videoId, thumbnailUrl]
  );

  const cacheKey = trackId || (cleanInitialVideoId ? `yt-${cleanInitialVideoId}` : '');

  const [cachedBlobUrl, setCachedBlobUrl] = useState<string | null>(() =>
    getCachedThumbnailBlobUrl(cacheKey)
  );
  const [blobFailed, setBlobFailed] = useState(false);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [recoveredId, setRecoveredId] = useState<string | null>(null);
  const [attemptedRecovery, setAttemptedRecovery] = useState(false);
  const [regionalFailed, setRegionalFailed] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [imageAspectState, setImageAspectState] = useState<
    'square' | 'letterboxed43' | 'widescreen169'
  >('square');

  const regionalFallback = useMemo(
    () => getRegionalFallbackArtwork(region),
    [region]
  );

  useEffect(() => {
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
  }, [cacheKey]);

  // Reset fallback pipeline whenever track/artwork source changes
  useEffect(() => {
    setCandidateIndex(0);
    setRecoveredId(null);
    setAttemptedRecovery(false);
    setRegionalFailed(false);
    setIsLoaded(false);
    setImageAspectState('square');
  }, [trackId, videoId, thumbnailUrl]);

  const candidates = useMemo(
    () =>
      buildArtworkCandidateChain({
        cachedBlobUrl,
        blobFailed,
        thumbnailUrl,
        videoId,
        recoveredVideoId: recoveredId,
        preferHighRes: false,
      }),
    [cachedBlobUrl, blobFailed, thumbnailUrl, videoId, recoveredId]
  );

  const activeCandidate =
    candidateIndex < candidates.length ? candidates[candidateIndex] : null;

  // Attempt YouTube playable video recovery once all remote/proxy candidates fail
  useEffect(() => {
    if (
      activeCandidate ||
      attemptedRecovery ||
      !alt ||
      !artist ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      return;
    }

    setAttemptedRecovery(true);
    let cancelled = false;

    resolvePlayableYouTubeVideo({
      videoId: cleanInitialVideoId,
      title: alt,
      artist,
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
        // Fall through cleanly to regional Gemini artwork or gradient placeholder
      });

    return () => {
      cancelled = true;
    };
  }, [activeCandidate, attemptedRecovery, cleanInitialVideoId, alt, artist]);

  // Determine final displayed source: active remote/blob candidate -> Gemini regional fallback -> gradient placeholder
  const useRegionalFallback = !activeCandidate && !regionalFailed;
  const resolvedSrc = activeCandidate
    ? activeCandidate.src
    : useRegionalFallback
      ? regionalFallback.imageSrc
      : '';

  const isVideoThumbnailCandidate = Boolean(
    activeCandidate &&
      (activeCandidate.kind === 'youtube' ||
        activeCandidate.kind === 'youtube-proxy' ||
        isYouTubeThumbnailUrl(activeCandidate.src))
  );
  const isLetterboxedYouTubeSrc = Boolean(
    resolvedSrc && /\/(?:hqdefault|sddefault)\.jpg(?:[?#]|$)/i.test(resolvedSrc)
  );
  const hasExplicitBaseScale = /(?:^|\s)scale-/.test(imgClassName);
  const cropScaleClass =
    !imgClassName.includes('object-cover') || hasExplicitBaseScale
      ? ''
      : isLetterboxedYouTubeSrc || imageAspectState === 'letterboxed43'
        ? 'scale-[1.36]'
        : isVideoThumbnailCandidate || imageAspectState === 'widescreen169'
          ? 'scale-110'
          : '';

  const handleBrokenImage = () => {
    setIsLoaded(false);
    if (activeCandidate) {
      if (activeCandidate.kind === 'blob') {
        setBlobFailed(true);
        return;
      }
      setCandidateIndex((prev) => prev + 1);
      return;
    }
    if (useRegionalFallback) {
      setRegionalFailed(true);
    }
  };

  return (
    <div
      className={`relative overflow-hidden bg-[var(--bg-elevated)] ${className}`}
    >
      {/* Smooth shimmer skeleton while artwork resolves */}
      {resolvedSrc && !isLoaded && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-br ${regionalFallback.gradientClass} opacity-35 animate-pulse`}
        />
      )}

      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleBrokenImage}
          onLoad={(e) => {
            const img = e.currentTarget;
            // YouTube returns a 120x90 grey placeholder for private/deleted videos
            if (
              activeCandidate &&
              activeCandidate.kind !== 'blob' &&
              isYouTubeThumbnailUrl(activeCandidate.src) &&
              img.naturalWidth <= 120 &&
              img.naturalHeight <= 90
            ) {
              handleBrokenImage();
              return;
            }
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              const ratio = img.naturalWidth / img.naturalHeight;
              if (ratio >= 1.5) {
                setImageAspectState('widescreen169');
              } else if (ratio >= 1.2 && isVideoThumbnailCandidate) {
                setImageAspectState('letterboxed43');
              } else if (ratio >= 1.2) {
                setImageAspectState('widescreen169');
              } else {
                setImageAspectState('square');
              }
            }
            setIsLoaded(true);
            // Opportunistically cache verified remote thumbnails locally in IndexedDB
            if (
              cacheKey &&
              activeCandidate &&
              activeCandidate.kind !== 'blob' &&
              activeCandidate.cacheSourceUrl
            ) {
              void cacheThumbnailUrlLocally(
                cacheKey,
                activeCandidate.cacheSourceUrl
              );
            }
          }}
          className={`${imgClassName} ${cropScaleClass} transition-opacity duration-200 ${
            isLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        /* Visually appealing region-aware gradient placeholder if all images fail or videoId is missing */
        <div
          aria-label={alt}
          className={`w-full h-full bg-gradient-to-br ${regionalFallback.gradientClass} flex flex-col items-center justify-center text-white p-1.5 relative`}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-20"
            style={{
              background:
                'radial-gradient(circle at 30% 20%, rgba(255,255,255,0.45), transparent 65%)',
            }}
          />
          <Mountain className="relative z-10 w-1/2 h-1/2 max-w-6 max-h-6 opacity-90 drop-shadow-xs" />
          <Music className="relative z-10 w-3 h-3 opacity-80 -mt-0.5" />
        </div>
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
