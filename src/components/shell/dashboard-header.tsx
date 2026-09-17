'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { SignOutButton } from './sign-out-button';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/', label: 'Attention' },
  { href: '/chat', label: 'Agent' },
  { href: '/inbox', label: 'Inbox' }
] as const;

/**
 * Sticky app header in the ora nav idiom: translucent backdrop-blurred bar with
 * a hairline bottom border, so content scrolls under it without a hard seam.
 */
export function DashboardHeader({ authenticated }: { authenticated: boolean }) {
  const pathname = usePathname();

  return (
    <header
      className={cn(
        'sticky top-0 z-50 -mx-4 mb-8 flex h-16 items-center justify-between',
        'border-b border-[var(--border-subtle)] bg-obsidian/85 px-4 backdrop-blur-xl'
      )}
    >
      <Link
        href="/"
        aria-label="ToWin"
        className="font-display text-2xl tracking-tight text-bone"
      >
        To<span className="text-blood">Win</span>
      </Link>

      <nav className="flex items-center gap-6 text-sm" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'font-medium transition-colors duration-150',
                active ? 'text-bone' : 'text-ash hover:text-bone'
              )}
            >
              {item.label}
            </Link>
          );
        })}
        {authenticated ? (
          <SignOutButton />
        ) : (
          <Link
            href="/sign-in"
            className="rounded-lg bg-bone px-4 py-1.5 font-medium text-obsidian transition-colors duration-150 hover:bg-white"
          >
            Sign in
          </Link>
        )}
      </nav>
    </header>
  );
}
