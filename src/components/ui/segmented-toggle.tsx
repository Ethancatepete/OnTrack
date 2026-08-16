'use client';

import { cn } from '@/lib/utils';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
};

type SegmentedToggleProps<T extends string> = {
  options: readonly [SegmentedOption<T>, SegmentedOption<T>, ...SegmentedOption<T>[]];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Choose a view". */
  label: string;
  className?: string;
};

/**
 * Two-sided segmented control — the ora "billing toggle" pattern.
 *
 * A bordered pill where the active segment gets a raised background and a soft
 * shadow, so both sides of a choice stay visible at once and content swaps in
 * place instead of navigating. Uses radio semantics (not buttons) so screen
 * readers and arrow keys announce it as a single choice among options.
 */
export function SegmentedToggle<T extends string>({
  options,
  value,
  onChange,
  label,
  className
}: SegmentedToggleProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'relative inline-flex items-center gap-0 rounded-lg border p-1',
        'border-[var(--border-subtle)] bg-surface',
        className
      )}
    >
      {/* Sliding thumb: one element animating left position between
          equal-width segments. Width derives from the option count so it
          works for any number of segments; the `content:` box trick gives
          us a pure-CSS width that still respects the p-1 padding. */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-y-1 rounded-md bg-obsidian',
          'shadow-[0_1px_4px_rgba(0,0,0,0.45)]',
          'transition-transform duration-300 ease-out motion-reduce:transition-none'
        )}
        style={{
          left: '0.25rem',
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${activeIndex * 100}%)`
        }}
      />
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'relative z-10 flex-1 cursor-pointer whitespace-nowrap rounded-md px-4 py-1.5 text-sm font-medium',
              'transition-colors duration-300 focus-visible:outline-2',
              'focus-visible:outline-offset-2 focus-visible:outline-blood',
              active ? 'text-bone' : 'text-ash hover:text-bone'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
