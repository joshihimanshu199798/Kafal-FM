import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Heart } from 'lucide-react';

interface PulsingHeartIconProps {
  isLiked: boolean;
  className?: string;
  ringClassName?: string;
}

/**
 * Tactile Framer Motion heart icon that triggers a multi-beat pulse sequence
 * and expanding radial pulse ring exclusively when a song transitions to liked.
 */
export const PulsingHeartIcon: React.FC<PulsingHeartIconProps> = ({
  isLiked,
  className = 'w-4 h-4',
  ringClassName = 'border-current',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const prevLikedRef = useRef<boolean>(isLiked);
  const [pulseSeq, setPulseSeq] = useState<{
    key: number;
    kind: 'idle' | 'like' | 'unlike';
  }>({ key: 0, kind: 'idle' });

  useEffect(() => {
    const prev = prevLikedRef.current;
    prevLikedRef.current = isLiked;

    if (!prev && isLiked) {
      setPulseSeq((curr) => ({ key: curr.key + 1, kind: 'like' }));
    } else if (prev && !isLiked) {
      setPulseSeq((curr) => ({ key: curr.key + 1, kind: 'unlike' }));
    }
  }, [isLiked]);

  const animateState = prefersReducedMotion
    ? { scale: 1, rotate: 0 }
    : pulseSeq.kind === 'like'
      ? {
          scale: [1, 1.4, 0.88, 1.18, 0.96, 1],
          rotate: [0, -10, 6, -3, 0, 0],
        }
      : pulseSeq.kind === 'unlike'
        ? {
            scale: [1, 0.84, 1],
            rotate: 0,
          }
        : { scale: 1, rotate: 0 };

  const transitionConfig = prefersReducedMotion
    ? { duration: 0.01 }
    : pulseSeq.kind === 'like'
      ? {
          duration: 0.52,
          times: [0, 0.24, 0.48, 0.72, 0.88, 1],
          ease: [0.22, 1, 0.36, 1] as const,
        }
      : {
          duration: 0.22,
          ease: 'easeOut' as const,
        };

  return (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <AnimatePresence>
        {!prefersReducedMotion &&
          pulseSeq.kind === 'like' &&
          pulseSeq.key > 0 && (
            <motion.span
              key={`heart-ring-${pulseSeq.key}`}
              aria-hidden="true"
              initial={{ scale: 0.6, opacity: 0.75 }}
              animate={{ scale: 1.95, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-none absolute -inset-1 rounded-full border-2 ${ringClassName}`}
            />
          )}
      </AnimatePresence>

      <motion.span
        key={`heart-icon-${pulseSeq.key}`}
        initial={false}
        animate={animateState}
        transition={transitionConfig}
        whileTap={prefersReducedMotion ? undefined : { scale: 0.86 }}
        className="inline-flex items-center justify-center origin-center"
      >
        <Heart
          className={`${className} ${isLiked ? 'fill-current' : ''}`}
        />
      </motion.span>
    </span>
  );
};
