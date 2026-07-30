'use client';

import { forwardRef } from 'react';
import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
};

/**
 * The one text-input style.
 *
 * `[color-scheme:dark]` is load-bearing rather than cosmetic: without it the
 * native pickers that Chrome renders for `type="datetime-local"` come up with a
 * white chrome on this dark surface. It is set here so no call site has to
 * remember which input types need it.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, ...rest },
  ref
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid || undefined}
      className={cn(
        'w-full rounded-md border bg-white/[0.03] px-3 py-2 text-sm text-bone',
        '[color-scheme:dark] transition-colors duration-150 placeholder:text-ash',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood',
        invalid
          ? 'border-danger/60'
          : 'border-[var(--border-subtle)] hover:border-[var(--border-hover)]',
        className
      )}
      {...rest}
    />
  );
});
