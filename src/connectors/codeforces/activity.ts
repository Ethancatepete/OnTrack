import type { CodeforcesSubmission } from './client';

export type ActivityDay = { date: string; count: number }; // date YYYY-MM-DD, count = ACs

export type ActivityCalendar = {
  days: ActivityDay[]; // 365 entries, oldest first
  totalAc: number;
  acStreak: number;
  longestAcStreak: number;
};

function utcDayKey(seconds: number): string {
  return new Date(seconds * 1000).toISOString().slice(0, 10);
}

/**
 * Build an activity calendar from submissions.
 * - No `year`: rolling 365 days ending today UTC.
 * - `year` provided: that calendar year (Jan 1 to today if current year, Jan 1 to Dec 31 otherwise).
 *
 * `count` per day = number of accepted (OK) submissions on that UTC day.
 * Streaks count consecutive UTC days with at least 1 AC.
 */
export function computeActivityCalendar(
  submissions: CodeforcesSubmission[],
  now: Date = new Date(),
  year?: number
): ActivityCalendar {
  const counts = new Map<string, number>();
  for (const s of submissions) {
    if (s.verdict !== 'OK') continue;
    const key = utcDayKey(s.creationTimeSeconds);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  // Build the day window.
  const days: ActivityDay[] = [];
  let windowStart: Date;
  let windowEnd: Date;
  if (year !== undefined) {
    windowStart = new Date(Date.UTC(year, 0, 1));
    windowEnd = new Date(Date.UTC(year, 11, 31));
    if (year === now.getUTCFullYear()) {
      windowEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    }
  } else {
    windowEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    windowStart = new Date(windowEnd);
    windowStart.setUTCDate(windowStart.getUTCDate() - 364);
  }
  for (let d = new Date(windowStart); d <= windowEnd; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, count: counts.get(key) ?? 0 });
  }

  // totalAc + streaks only count ACs within the window.
  let totalAc = 0;
  for (const day of days) totalAc += day.count;

  if (counts.size === 0 || days.length === 0) {
    return { days, totalAc: 0, acStreak: 0, longestAcStreak: 0 };
  }

  // Longest streak within the window.
  const windowSet = new Set(days.filter((d) => d.count > 0).map((d) => d.date));
  const sortedDays = Array.from(windowSet).sort();
  let longest = 0;
  let running = 1;
  for (let i = 1; i < sortedDays.length; i++) {
    const prev = new Date(sortedDays[i - 1] + 'T00:00:00Z');
    const curr = new Date(sortedDays[i] + 'T00:00:00Z');
    const diff = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    if (diff === 1) running += 1;
    else {
      if (running > longest) longest = running;
      running = 1;
    }
  }
  if (running > longest) longest = running;

  // Current streak: walk back from today (only meaningful for rolling view).
  let acStreak = 0;
  if (year === undefined || year === now.getUTCFullYear()) {
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    let cursor = new Date(todayUtc);
    if (!counts.has(cursor.toISOString().slice(0, 10))) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
      if (!counts.has(cursor.toISOString().slice(0, 10))) {
        return { days, totalAc, acStreak: 0, longestAcStreak: longest };
      }
    }
    while (counts.has(cursor.toISOString().slice(0, 10))) {
      acStreak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  }

  return { days, totalAc, acStreak, longestAcStreak: longest };
}
