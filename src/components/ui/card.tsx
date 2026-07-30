'use client';

import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type CardProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  /** Lifts and brightens the border on hover. Off for static/among-many cards. */
  interactive?: boolean;
  /** Tints border + background with a platform/status accent (any CSS colour). */
  accent?: string;
};

/**
 * The shared surface primitive for both dashboards.
 *
 * Border colour is driven by an inline custom property rather than a Tailwind
 * class because accents are dynamic per platform (LeetCode orange, Codeforces
 * blue, GitHub lime) — Tailwind can only generate classes it can see at build
 * time, so a runtime value has to come through style.
 */
export function Card({ children, className, interactive, accent, style, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-surface',
        interactive &&
          'transition-[transform,border-color] duration-200 hover:-translate-y-1 motion-reduce:hover:translate-y-0',
        className
      )}
      style={{
        borderColor: accent ? `${accent}38` : 'var(--border-subtle)',
        ...(accent ? { background: `linear-gradient(160deg, ${accent}0d 0%, transparent 60%)` } : null),
        ...style
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
