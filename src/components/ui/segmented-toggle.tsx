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
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex items-center gap-0 rounded-lg border p-1',
        'border-[var(--border-subtle)] bg-surface',
        className
      )}
    >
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
              'cursor-pointer rounded-md px-4 py-1.5 text-sm font-medium',
              'transition-colors duration-150 focus-visible:outline-2',
              'focus-visible:outline-offset-2 focus-visible:outline-blood',
              active
                ? 'bg-obsidian text-bone shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                : 'bg-transparent text-ash hover:text-bone'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
