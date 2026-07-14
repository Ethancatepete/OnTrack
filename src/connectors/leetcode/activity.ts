import { type ParsedCalendar } from './client';

export type ActivityDay = { date: string; count: number }; // date YYYY-MM-DD, count = submissions

export type ActivityCalendar = {
  days: ActivityDay[];
  totalSubmissions: number;
  currentStreak: number;
  longestStreak: number;
};

/**
 * Build a submission activity calendar from a LeetCode parsed calendar.
 * - No `year`: rolling 365 days ending today UTC.
 * - `year` provided: Jan 1 → Dec 31 (or today if current year).
 *
 * Note: LeetCode's `count` here is total submissions (not just AC). Same as the
 * official LeetCode submission graph. The client only exposes the timestamp→count
 * map; AC vs total breakdown is not in the calendar payload.
 */
export function computeActivityCalendar(
  calendar: ParsedCalendar,
  now: Date = new Date(),
  year?: number
): ActivityCalendar {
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
    days.push({ date: key, count: calendar.get(key) ?? 0 });
  }

  let totalSubmissions = 0;
  for (const day of days) totalSubmissions += day.count;

  if (calendar.size === 0 || days.length === 0) {
    return { days, totalSubmissions: 0, currentStreak: 0, longestStreak: 0 };
  }

  // Longest streak within the window.
  const activeDays = days.filter((d) => d.count > 0).map((d) => d.date).sort();
  let longest = 0;
  let running = 1;
  for (let i = 1; i < activeDays.length; i++) {
    const prev = new Date(activeDays[i - 1] + 'T00:00:00Z');
    const curr = new Date(activeDays[i] + 'T00:00:00Z');
    const diff = Math.round((curr.getTime() - prev.getTime()) / 86_400_000);
    if (diff === 1) running += 1;
    else {
      if (running > longest) longest = running;
      running = 1;
    }
  }
  if (running > longest) longest = running;

  // Current streak: walk back from today (only meaningful for rolling/current-year view).
  let currentStreak = 0;
  if (year === undefined || year === now.getUTCFullYear()) {
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    let cursor = new Date(todayUtc);
    if (!calendar.has(cursor.toISOString().slice(0, 10))) {
      cursor.setUTCDate(cursor.getUTCDate() - 1);
      if (!calendar.has(cursor.toISOString().slice(0, 10))) {
        return { days, totalSubmissions, currentStreak: 0, longestStreak: longest };
      }
    }
    while (calendar.has(cursor.toISOString().slice(0, 10))) {
      currentStreak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    }
  }

  return { days, totalSubmissions, currentStreak, longestStreak: longest };
}
