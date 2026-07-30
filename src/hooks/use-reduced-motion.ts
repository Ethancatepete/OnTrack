'use client';

import { useEffect, useState } from 'react';

/**
 * Tracks the user's OS-level "reduce motion" preference and stays in sync if
 * they change it mid-session.
 *
 * Returns `false` on the server and during the first client render so markup
 * matches and hydration doesn't mismatch; the real value lands in the effect.
 * Animations should therefore treat `false` as "animate" and bail when `true`.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);

    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}
