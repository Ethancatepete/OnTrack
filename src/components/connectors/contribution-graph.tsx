'use client';

import { useEffect, useState } from 'react';

type ContributionDay = { date: string; count: number };
type Calendar = {
  total: number;
  days: ContributionDay[];
  currentStreak: number;
  longestStreak: number;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

function bucketColor(count: number): string {
  if (count <= 0) return '#ebedf0';
  if (count <= 3) return '#9be9a8';
  if (count <= 7) return '#40c463';
  if (count <= 14) return '#30a14e';
  return '#216e39';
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

export function ContributionGraph() {
  const [status, setStatus] = useState<Status>('idle');
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus('loading');
      try {
        const response = await fetch('/api/connectors/github/contributions');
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
  }, []);

  if (status === 'loading' || status === 'idle') {
    return <p className="text-sm text-slate-600">Loading contributions…</p>;
  }
  if (status === 'error' || !calendar) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {error ?? 'Failed to load contributions'}
      </p>
    );
  }

  const grid = buildGrid(calendar.days);
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <section aria-label="GitHub contributions" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
        <span className="font-medium">{calendar.total} contributions in the last year</span>
        <span className="text-slate-600">Current streak: <strong>{calendar.currentStreak}</strong></span>
        <span className="text-slate-600">Longest: <strong>{calendar.longestStreak}</strong></span>
      </div>
      <div className="overflow-x-auto">
        <div className="inline-block">
          <div className="mb-1 flex gap-[3px] pl-6 text-[10px] text-slate-500">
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
            <div className="flex flex-col gap-[3px] pr-1 text-[10px] text-slate-500">
              <span>Mon</span>
              <span className="invisible">Wed</span>
              <span>Wed</span>
              <span className="invisible">Fri</span>
              <span>Fri</span>
              <span className="invisible">Sun</span>
            </div>
            {grid.map((row, rowIdx) => (
              <div key={rowIdx} className="flex flex-col gap-[3px]">
                {row.map((day, colIdx) => (
                  <div
                    key={colIdx}
                    title={day ? `${day.date}: ${day.count} contribution${day.count === 1 ? '' : 's'}` : ''}
                    style={{
                      width: 11,
                      height: 11,
                      backgroundColor: day ? bucketColor(day.count) : 'transparent',
                      borderRadius: 2
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-[10px] text-slate-500">
        <span>Less</span>
        {[0, 3, 6, 12, 20].map((c) => (
          <div key={c} style={{ width: 11, height: 11, backgroundColor: bucketColor(c), borderRadius: 2 }} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
