'use client';

import { useEffect, useState } from 'react';

type ActivityDay = { date: string; count: number };
type ActivityCalendar = {
  days: ActivityDay[];
  totalAc: number;
  acStreak: number;
  longestAcStreak: number;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

// Codeforces-blue ramp, matching the platform card accent.
function bucketColor(count: number): string {
  if (count <= 0) return 'rgba(255,255,255,0.05)';
  if (count === 1) return 'rgba(26,140,255,0.28)';
  if (count <= 3) return 'rgba(26,140,255,0.5)';
  if (count <= 6) return 'rgba(26,140,255,0.75)';
  return '#1a8cff';
}

function buildGrid(days: ActivityDay[]): (ActivityDay | null)[][] {
  if (days.length === 0) return [];
  const firstDate = new Date(days[0].date + 'T00:00:00Z');
  const firstDow = firstDate.getUTCDay();
  const padded: (ActivityDay | null)[] = [...Array(firstDow).fill(null), ...days];
  const cols = Math.ceil(padded.length / 7);
  const grid: (ActivityDay | null)[][] = [];
  for (let row = 0; row < 7; row++) {
    grid[row] = [];
    for (let col = 0; col < cols; col++) {
      grid[row][col] = padded[col * 7 + row] ?? null;
    }
  }
  return grid;
}

export function CodeforcesActivity({
  data,
  year,
  setYear
}: {
  data: ActivityCalendar | null;
  year: string;
  setYear: (y: string) => void;
}) {
  if (!data) {
    return <p className="text-sm text-ash">No Codeforces activity.</p>;
  }

  const grid = buildGrid(data.days);
  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const heading = year === 'rolling'
    ? `${data.totalAc} ACs in the last year`
    : `${data.totalAc} ACs in ${year}`;

  return (
    <section aria-label="Codeforces activity" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{heading}</span>
          <span className="text-ash">AC streak: <strong className="text-bone">{data.acStreak}</strong></span>
          <span className="text-ash">Longest: <strong className="text-bone">{data.longestAcStreak}</strong></span>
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
                      title={day ? `${day.date}: ${day.count} AC${day.count === 1 ? '' : 's'}` : ''}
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
        {[0, 1, 3, 6, 10].map((c) => (
          <div key={c} style={{ width: 11, height: 11, backgroundColor: bucketColor(c), borderRadius: 2 }} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}

/**
 * Container component that fetches Codeforces activity from the same /rating endpoint
 * (one HTTP request — the backend computes both the rating history and activity calendar).
 */
const CURRENT_YEAR = new Date().getUTCFullYear();
const YEAR_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'rolling', label: 'Last 12 months' },
  ...Array.from({ length: CURRENT_YEAR - 2008 + 1 }, (_, i) => {
    const y = CURRENT_YEAR - i;
    return { value: String(y), label: String(y) };
  })
];

export function CodeforcesActivitySection() {
  const [status, setStatus] = useState<Status>('idle');
  const [activity, setActivity] = useState<ActivityCalendar | null>(null);
  const [year, setYear] = useState<string>('rolling');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setStatus('loading');
      try {
        const url = year === 'rolling'
          ? '/api/connectors/codeforces/activity'
          : `/api/connectors/codeforces/activity?year=${year}`;
        const r = await fetch(url);
        if (r.status === 404) {
          if (!cancelled) setStatus('loaded');
          return;
        }
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Fetch failed');
        if (!cancelled) {
          setActivity({
            days: body.days,
            totalAc: body.totalAc,
            acStreak: body.acStreak,
            longestAcStreak: body.longestAcStreak
          });
          setStatus('loaded');
        }
      } catch {
        if (!cancelled) setStatus('error');
      }
    }
    load();
    return () => { cancelled = true; };
  }, [year]);

  if (status === 'loading' || status === 'idle') {
    return <p className="text-sm text-ash">Loading Codeforces activity…</p>;
  }
  if (status === 'error') {
    return <p role="alert" className="text-sm text-danger">Failed to load Codeforces activity.</p>;
  }

  return <CodeforcesActivity data={activity} year={year} setYear={setYear} />;
}
