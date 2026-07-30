/**
 * Minimal className joiner. Deliberately dependency-free — we don't pull in
 * clsx/tailwind-merge for what is a two-line concern in this codebase.
 * Falsy values are dropped so `cn('a', cond && 'b')` works.
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
