'use client';

import { useEffect, useState } from 'react';

type ContributionDay = { date: string; count: number };
type ContributionStats = {
  totalContributions: number;
  totalCommits: number;
  totalIssues: number;
  totalPullRequests: number;
  totalPullRequestReviews: number;
  totalRepositories: number;
};
type Calendar = {
  total: number;
  days: ContributionDay[];
  currentStreak: number;
  longestStreak: number;
  stats: ContributionStats;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

// GitHub's own dark-theme calendar palette, so the graph reads as the real
// thing rather than a light-mode chart dropped onto a dark surface.
function bucketColor(count: number): string {
  if (count <= 0) return '#161b22';
  if (count <= 3) return '#0e4429';
  if (count <= 7) return '#006d32';
  if (count <= 14) return '#26a641';
  return '#39d353';
}

function buildGrid(days: ContributionDay[]): (ContributionDay | null)[][] {
  // 7 rows (Sun-Sat), 53 cols (weeks). Pad the start with nulls so the first day
  // lands in the correct day-of-week row.
  if (days.length === 0) return [];
  const firstDate = new Date(days[0].date + 'T00:00:00Z');
  const firstDow = firstDate.getUTCDay(); // 0=Sun
  const padded: (ContributionDay | null)[] = [
    ...Array(firstDow).fill(null),
    ...days
  ];
  const cols = Math.ceil(padded.length / 7);
  const grid: (ContributionDay | null)[][] = [];
  for (let row = 0; row < 7; row++) {
    grid[row] = [];
    for (let col = 0; col < cols; col++) {
      grid[row][col] = padded[col * 7 + row] ?? null;
    }
  }
  return grid;
}

const CURRENT_YEAR = new Date().getUTCFullYear();
const YEAR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'rolling', label: 'Last 12 months' },
  ...Array.from({ length: CURRENT_YEAR - 2008 + 1 }, (_, i) => {
    const y = CURRENT_YEAR - i;
    return { value: String(y), label: String(y) };
  })
];

export function ContributionGraph() {
  const [status, setStatus] = useState<Status>('idle');
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<string>('rolling');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus((prev) => (prev === 'idle' ? 'loading' : 'loading'));
      try {
        const url = year === 'rolling'
          ? '/api/connectors/github/contributions'
          : `/api/connectors/github/contributions?year=${year}`;
        const response = await fetch(url);
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'Fetch failed');
        if (!cancelled) {
          setCalendar(body as Calendar);
          setStatus('loaded');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unknown error');
          setStatus('error');
        }
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [year]);

  if (status === 'loading' || status === 'idle') {
    return <p className="text-sm text-ash">Loading contributions…</p>;
  }
  if (status === 'error' || !calendar) {
    return (
      <p role="alert" className="text-sm text-danger">
        {error ?? 'Failed to load contributions'}
      </p>
    );
  }

  const grid = buildGrid(calendar.days);
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const heading = year === 'rolling'
    ? `${calendar.total} contributions in the last year`
    : `${calendar.total} contributions in ${year}`;

  return (
    <section aria-label="GitHub contributions" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{heading}</span>
          <span className="text-ash">Current streak: <strong className="text-bone">{calendar.currentStreak}</strong></span>
          <span className="text-ash">Longest: <strong className="text-bone">{calendar.longestStreak}</strong></span>
        </div>
        <label className="text-xs text-ash">
          Year{' '}
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="ml-1 rounded border border-[var(--border-subtle)] bg-raised px-1 py-0.5 text-xs text-bone"
          >
            {YEAR_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-x-auto pb-2">
        <div className="inline-block">
          <div className="mb-1 flex gap-[3px] pl-6 text-[10px] text-ash">
            {Array.from({ length: grid[0]?.length ?? 0 }).map((_, col) => {
              const firstDay = grid[0]?.[col];
              if (!firstDay) return <span key={col} style={{ width: 11 }} />;
              const month = new Date(firstDay.date + 'T00:00:00Z').getUTCMonth();
              const day = new Date(firstDay.date + 'T00:00:00Z').getUTCDate();
              if (day <= 7) return <span key={col} style={{ width: 11 }}>{monthLabels[month]}</span>;
              return <span key={col} style={{ width: 11 }} />;
            })}
          </div>
          <div className="flex gap-[3px]">
            <div className="flex flex-col gap-[3px] pr-1 text-[10px] text-ash">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, dayIdx) => (
                <span
                  key={dayIdx}
                  className={dayIdx === 1 || dayIdx === 3 || dayIdx === 5 ? '' : 'invisible'}
                  style={{ height: 11, lineHeight: '11px' }}
                >
                  {label}
                </span>
              ))}
            </div>
            {Array.from({ length: grid[0]?.length ?? 0 }).map((_, weekIdx) => (
              <div key={weekIdx} className="flex flex-col gap-[3px]">
                {Array.from({ length: 7 }).map((_, dayIdx) => {
                  const day = grid[dayIdx]?.[weekIdx] ?? null;
                  return (
                    <div
                      key={dayIdx}
                      title={day ? `${day.date}: ${day.count} contribution${day.count === 1 ? '' : 's'}` : ''}
                      style={{
                        width: 11,
                        height: 11,
                        backgroundColor: day ? bucketColor(day.count) : 'transparent',
                        borderRadius: 2
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-[10px] text-ash">
        <span>Less</span>
        {[0, 3, 6, 12, 20].map((c) => (
          <div key={c} style={{ width: 11, height: 11, backgroundColor: bucketColor(c), borderRadius: 2 }} />
        ))}
        <span>More</span>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-[var(--border-subtle)] bg-white/[0.02] p-3 text-xs sm:grid-cols-3">
        <div>
          <div className="text-ash">All-time contributions</div>
          <div className="font-medium">{calendar.stats.totalContributions.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-ash">Commits</div>
          <div className="font-medium">{calendar.stats.totalCommits.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-ash">Pull requests</div>
          <div className="font-medium">{calendar.stats.totalPullRequests.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-ash">Issues</div>
          <div className="font-medium">{calendar.stats.totalIssues.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-ash">PR reviews</div>
          <div className="font-medium">{calendar.stats.totalPullRequestReviews.toLocaleString()}</div>
        </div>
        <div>
          <div className="text-ash">Repositories created</div>
          <div className="font-medium">{calendar.stats.totalRepositories.toLocaleString()}</div>
        </div>
      </div>
    </section>
  );
}
