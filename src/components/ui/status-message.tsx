'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'success' | 'error' | 'info';

const TONES: Record<StatusTone, string> = {
  success: 'text-success',
  error: 'text-danger',
  info: 'text-ash'
};

/**
 * Inline feedback under a form control.
 *
 * The ARIA role is derived from the tone rather than passed in, because that is
 * exactly the decision call sites were getting wrong: several rendered a bare
 * `<p role="status">` with no styling at all, and errors announced as polite
 * when they needed to interrupt. Errors get `alert` (assertive), everything
 * else gets `status` (polite).
 */
export function StatusMessage({
  tone,
  children,
  className
}: {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn('flex items-center gap-1.5 text-xs', TONES[tone], className)}
    >
      <span aria-hidden="true" className="text-[0.9em] leading-none">
        {tone === 'success' ? '✓' : tone === 'error' ? '✕' : '·'}
      </span>
      {children}
    </p>
  );
}
