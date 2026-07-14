import Link from 'next/link';

export function DashboardHeader({ authenticated }: { authenticated: boolean }) {
  return (
    <header className="mb-6 flex items-center justify-between">
      <h1>ToWin</h1>
      <nav className="flex gap-4 text-sm" aria-label="Primary">
        <Link href="/" className="text-slate-700 hover:text-slate-900">Attention</Link>
        <Link href="/inbox" className="text-slate-700 hover:text-slate-900">Inbox</Link>
        {authenticated ? (
          <Link href="/sign-out" className="text-slate-700 hover:text-slate-900">Sign out</Link>
        ) : (
          <Link href="/sign-in" className="text-slate-700 hover:text-slate-900">Sign in</Link>
        )}
      </nav>
    </header>
  );
}