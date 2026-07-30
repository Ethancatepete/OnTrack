'use client';

import { useEffect, useRef, type ElementType, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type RevealProps = {
  children: ReactNode;
  /** Stagger step: 1-4 maps to 0.08s increments, matching the .rd* classes. */
  delay?: 0 | 1 | 2 | 3 | 4;
  /** Render a different element (e.g. 'section', 'li'). Defaults to div. */
  as?: ElementType;
  className?: string;
};

/**
 * Fades content up as it scrolls into view.
 *
 * The visual states live in globals.css (.reveal / .reveal.in) rather than in
 * JS, which means the reduced-motion media query there can neutralise the
 * animation without this component knowing about it. We still unobserve after
 * the first intersection so scrolling back up doesn't re-trigger.
 */
export function Reveal({ children, delay = 0, as, className }: RevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const Tag = (as ?? 'div') as ElementType;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    // Reduced motion: globals.css already pins the end state, so skip the
    // observer entirely rather than paying for it.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.classList.add('in');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag ref={ref} className={cn('reveal', delay > 0 && `rd${delay}`, className)}>
      {children}
    </Tag>
  );
}
