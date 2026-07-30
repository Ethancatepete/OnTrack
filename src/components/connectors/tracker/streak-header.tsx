'use client';

/**
 * Section masthead for the coding tracker.
 *
 * Summarises the three platform streaks into a combined total and a best-of,
 * plus a live "active today" dot. Every number is derived from connector data —
 * platforms that aren't configured contribute zero rather than a placeholder.
 */
export function StreakHeader({
  streaks,
  activeToday
}: {
  streaks: number[];
  activeToday: boolean;
}) {
  const total = streaks.reduce((sum, n) => sum + n, 0);
  const best = streaks.length > 0 ? Math.max(...streaks) : 0;

  return (
    <div className="mb-6">
      {/* Bebas Neue ships a single 400 weight, so no font-bold here — asking
          for one only triggers synthetic bolding. */}
      {/* This is the dashboard's only h1. The wordmark in DashboardHeader is a
          link, not a heading, so the document outline starts here. */}
      <h1 className="font-display mb-1 text-3xl tracking-tight text-bone">Coding Tracker</h1>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="text-[0.8125rem] text-ash">
          <span className="font-mono font-semibold text-bone">{total}</span> combined streak days
        </div>
        <div className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
        <div className="text-[0.8125rem] text-ash">
          Best: <span className="font-mono font-semibold text-bronze">{best}d</span>
        </div>
        <div className="h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
        <div className="flex items-center gap-1.5 text-[0.8125rem]">
          <span
            className={`inline-block h-2 w-2 rounded-full ${activeToday ? 'bg-success' : 'bg-ash'}`}
            aria-hidden="true"
          />
          <span className="text-ash">{activeToday ? 'Active today' : 'Nothing logged today'}</span>
        </div>
      </div>
    </div>
  );
}
