'use client';

import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type FieldProps = {
  label: string;
  /** Rendered under the control. Suppressed while `error` is present. */
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  /** Receives the generated id, plus describedby wiring for hint/error. */
  children: (props: {
    id: string;
    'aria-describedby': string | undefined;
    invalid: boolean;
  }) => ReactNode;
};

/**
 * Label + control + hint/error, with the accessibility wiring done once.
 *
 * `children` is a render prop rather than a plain node because the generated
 * id and `aria-describedby` have to reach the control itself — passing them
 * down any other way would mean either cloning elements or asking every call
 * site to repeat `useId`, and both invite the mismatch this exists to prevent.
 *
 * The label uses the same uppercase eyebrow treatment as the dashboard's
 * section headings, so form labels and section labels read as one system.
 */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label
        htmlFor={id}
        className="text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase"
      >
        {label}
      </label>

      {children({ id, 'aria-describedby': describedBy, invalid: Boolean(error) })}

      {error ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-ash">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
