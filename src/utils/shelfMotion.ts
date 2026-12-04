import type { Variants } from 'motion/react';

/**
 * Shared Framer Motion choreography for Explore shelf cards.
 * Uses compositor-only properties (opacity + transform) and caps stagger index
 * so off-screen horizontal rail cards are immediately ready when swiped into view.
 */
export const SHELF_VIEWPORT = {
  once: true,
  amount: 0.08,
} as const;

export const SHELF_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function createShelfCardVariants(
  prefersReducedMotion: boolean | null
): Variants {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 1, y: 0, scale: 1 },
      visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.01 },
      },
    };
  }

  return {
    hidden: {
      opacity: 0,
      y: 16,
      scale: 0.97,
    },
    visible: (index: number = 0) => ({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.38,
        delay: Math.min(Math.max(index, 0), 7) * 0.05,
        ease: SHELF_EASE,
      },
    }),
  };
}

export const SHELF_CONTAINER_VARIANTS: Variants = {
  hidden: {},
  visible: {},
};

/**
 * Shared Motion choreography for vertical EditorialTrackRow lists
 * (Explore feed, search results, playlists, and year explorer).
 * Caps stagger index so long lists stay responsive and instant to scroll.
 */
export function createTrackRowVariants(
  prefersReducedMotion: boolean | null
): Variants {
  if (prefersReducedMotion) {
    return {
      hidden: { opacity: 1, y: 0 },
      visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.01 },
      },
    };
  }

  return {
    hidden: {
      opacity: 0,
      y: 10,
    },
    visible: (index: number = 0) => ({
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.28,
        delay: Math.min(Math.max(index, 0), 9) * 0.032,
        ease: SHELF_EASE,
      },
    }),
  };
}
