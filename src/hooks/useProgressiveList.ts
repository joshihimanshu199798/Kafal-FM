import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface ProgressiveListResult<T> {
  visibleItems: T[];
  hasMore: boolean;
  remainingCount: number;
  loadMore: () => void;
  reset: () => void;
  sentinelRef: (node: HTMLElement | null) => void;
}

/**
 * Chunked/paginated rendering hook with IntersectionObserver auto-loading
 * so long playlists and tracklists stay at 60fps on Android WebView.
 */
export function useProgressiveList<T>(
  items: readonly T[],
  options?: {
    initialCount?: number;
    stepCount?: number;
    resetKey?: string | number | null;
    rootMargin?: string;
  }
): ProgressiveListResult<T> {
  const initialCount = options?.initialCount ?? 40;
  const stepCount = options?.stepCount ?? 40;
  const resetKey = options?.resetKey ?? null;
  const rootMargin = options?.rootMargin ?? '360px 0px';

  const [limit, setLimit] = useState(initialCount);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const nodeRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setLimit(initialCount);
  }, [resetKey, initialCount]);

  const loadMore = useCallback(() => {
    setLimit((prev) => Math.min(items.length, prev + stepCount));
  }, [items.length, stepCount]);

  const reset = useCallback(() => {
    setLimit(initialCount);
  }, [initialCount]);

  const hasMore = limit < items.length;
  const remainingCount = Math.max(0, items.length - limit);

  useEffect(() => {
    if (!hasMore || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      observerRef.current?.disconnect();
      observerRef.current = null;
      return;
    }

    const node = nodeRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setLimit((prev) => Math.min(items.length, prev + stepCount));
        }
      },
      { rootMargin }
    );
    observer.observe(node);
    observerRef.current = observer;

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [hasMore, items.length, stepCount, rootMargin]);

  const sentinelRef = useCallback(
    (node: HTMLElement | null) => {
      nodeRef.current = node;
      if (observerRef.current) {
        observerRef.current.disconnect();
        if (node && hasMore) {
          observerRef.current.observe(node);
        }
      }
    },
    [hasMore]
  );

  const visibleItems = useMemo(
    () => (items.length <= limit ? (items as T[]) : items.slice(0, limit)),
    [items, limit]
  );

  return {
    visibleItems,
    hasMore,
    remainingCount,
    loadMore,
    reset,
    sentinelRef,
  };
}
