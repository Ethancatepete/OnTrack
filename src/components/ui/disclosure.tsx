'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Collapsible section built on native `<details>`.
 *
 * No state, no height animation, no library. The browser already gives us
 * keyboard operation, the correct expanded/collapsed announcement, and
 * in-page find that opens the section when a match is inside it — all of
 * which a div-and-useState version would have to reimplement badly.
 *
 * The marker is replaced with a rotating chevron; `list-style: none` on the
 * summary is required for Safari, which otherwise keeps its own triangle.
 */
export function Disclosure({
  summary,
  children,
  defaultOpen = false,
  className
}: {
  summary: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <details open={defaultOpen} className={cn('group', className)}>
      <summary
        className={cn(
          'flex cursor-pointer list-none items-center gap-2 rounded-md py-1',
          'text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase',
          'transition-colors duration-150 select-none hover:text-bone',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood',
          '[&::-webkit-details-marker]:hidden'
        )}
      >
        <svg
          aria-hidden="true"
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
        {summary}
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}
