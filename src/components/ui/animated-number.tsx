'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks/use-reduced-motion';

type AnimatedNumberProps = {
  value: number;
  /** Fixed decimal places. 0 renders a rounded integer. */
  decimals?: number;
  durationMs?: number;
  className?: string;
};

/** Cubic ease-out — fast start, gentle settle. */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Counts up to `value` on mount and whenever `value` changes.
 *
 * The inspiration artifacts used framer-motion's useMotionValue/animate for
 * this; we drive it with requestAnimationFrame instead so the app takes on no
 * animation dependency. The RAF handle is always cancelled on cleanup — an
 * uncancelled loop here was a real defect on the landing page previously.
 */
export function AnimatedNumber({
  value,
  decimals = 0,
  durationMs = 1400,
  className
}: AnimatedNumberProps) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const frameRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      return;
    }

    const start = performance.now();
    const from = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      setDisplay(from + (value - from) * easeOutCubic(progress));
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current);
    };
  }, [value, durationMs, reducedMotion]);

  return (
    <span className={className}>
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display).toLocaleString()}
    </span>
  );
}
