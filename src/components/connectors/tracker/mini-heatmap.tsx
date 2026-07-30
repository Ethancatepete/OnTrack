'use client';

export type HeatmapDay = { date: string; count: number };

/**
 * Maps a raw daily count onto one of four intensity levels.
 *
 * The source design hardcoded levels 0-3, but the three platforms have very
 * different natural scales — three LeetCode solves is a heavy day while fifteen
 * GitHub commits is unremarkable. Normalising against the window's own maximum
 * (the approach GitHub's real calendar takes) keeps the contrast meaningful for
 * each platform instead of leaving GitHub permanently saturated and Codeforces
 * permanently dim.
 */
function levelFor(count: number, max: number): number {
  if (count <= 0) return 0;
  if (max <= 0) return 0;
  return Math.min(3, Math.max(1, Math.ceil((count / max) * 3)));
}

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return 'No data';
  return d.toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' });
}

/**
 * Last-14-days activity strip: a 14-column grid of square cells tinted with the
 * platform accent. Accent shades come through inline `style` because the accent
 * is a runtime value — Tailwind can only emit classes it can see at build time.
 */
export function MiniHeatmap({
  days,
  accent,
  label
}: {
  days: HeatmapDay[];
  accent: string;
  label: string;
}) {
  const max = days.reduce((acc, day) => Math.max(acc, day.count), 0);
  const levels = ['rgba(255,255,255,0.05)', `${accent}33`, `${accent}77`, `${accent}cc`];

  return (
    <div
      className="grid grid-cols-[repeat(14,minmax(0,1fr))] gap-[3px]"
      role="img"
      aria-label={label}
    >
      {days.map((day) => (
        <div
          key={day.date}
          title={`${formatDate(day.date)}: ${day.count}`}
          className="w-full rounded-[2px] pt-[100%] transition-colors duration-200"
          style={{ background: levels[levelFor(day.count, max)] }}
        />
      ))}
    </div>
  );
}

/**
 * Returns the trailing `n` days, left-padding with zero-count placeholders when
 * the connector returned a shorter series so the grid never collapses.
 */
export function lastDays(days: HeatmapDay[] | undefined, n: number): HeatmapDay[] {
  const source = days ?? [];
  const tail = source.slice(-n);
  if (tail.length === n) return tail;

  const padding: HeatmapDay[] = Array.from({ length: n - tail.length }, (_, i) => ({
    date: `pad-${i}`,
    count: 0
  }));
  return [...padding, ...tail];
}
