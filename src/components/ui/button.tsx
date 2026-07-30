'use client';

import { forwardRef } from 'react';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-bone text-obsidian hover:bg-white',
  secondary:
    'border border-[var(--border-subtle)] text-bone hover:border-[var(--border-hover)] hover:bg-white/[0.03]',
  ghost: 'text-ash hover:text-bone hover:bg-white/[0.03]'
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm'
};

/**
 * Every button style in the app, in one place.
 *
 * Before this existed the same handful of Tailwind strings were retyped in six
 * components and had already drifted — different padding, different hover
 * colour, some missing the focus ring entirely. The focus ring is the reason
 * this is a component rather than a constant: it is the easiest thing to forget
 * and the most damaging to omit.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className, type = 'button', ...rest },
  ref
) {
  return (
    <button ref={ref} type={type} className={cn(buttonClasses(variant, size), className)} {...rest} />
  );
});

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/**
 * The same classes, for elements that must not be a `<button>`.
 *
 * Anchors and `next/link` cannot be swapped for a button without breaking
 * navigation semantics, so rather than reach for an `asChild` polymorphism
 * helper (and the dependency it implies) they borrow the class string directly.
 */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md'): string {
  return cn(
    'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md',
    'font-medium whitespace-nowrap transition-colors duration-150',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size]
  );
}
