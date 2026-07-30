'use client';

import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Reveal } from '@/components/ui/reveal';
import { MiniHeatmap, type HeatmapDay } from './mini-heatmap';
import { CheckIcon, FlameIcon } from './icons';

export type PlatformStat = {
  /** Numeric stats count up; `null` renders a dash (connector has no value yet). */
  value: number | null;
  label: string;
};

export type PlatformRecentItem = {
  id: string;
  text: string;
  tag: string;
  /** Drives the check vs. dot marker — e.g. a rating gain vs. a rating loss. */
  done: boolean;
};

type PlatformCardProps = {
  icon: ReactNode;
  name: string;
  accent: string;
  streak: number;
  stat1: PlatformStat;
  stat2: PlatformStat;
  heatmap: HeatmapDay[];
  recent: PlatformRecentItem[];
  /** Shown in place of the recent list when there is nothing to show. */
  recentEmpty: string;
  /** Heading above the recent list — differs per platform (contests vs. breakdown). */
  recentLabel: string;
};

/**
 * Flame + day count, tinted with the platform accent while the streak is alive
 * and dropping to muted grey once it breaks.
 */
function StreakBadge({ count, accent }: { count: number; accent: string }) {
  const alive = count > 0;
  return (
    <div
      className="flex items-center gap-[0.3rem]"
      style={{ color: alive ? accent : 'var(--color-ash)' }}
    >
      <FlameIcon size={15} />
      <span className="font-mono text-sm font-bold">{count}d</span>
      <span className="text-[0.6875rem] tracking-[0.01em] text-ash">streak</span>
    </div>
  );
}

function StatBlock({ stat, accent }: { stat: PlatformStat; accent: string }) {
  return (
    <div className="flex-1 rounded-lg bg-white/[0.03] px-3 py-2.5">
      <div
        className="font-mono text-2xl font-bold tracking-[-0.02em]"
        style={{ color: accent }}
      >
        {stat.value === null ? <span className="text-ash">—</span> : <AnimatedNumber value={stat.value} />}
      </div>
      <div className="mt-0.5 text-[0.6875rem] tracking-[0.01em] text-ash">{stat.label}</div>
    </div>
  );
}

/**
 * One platform tile: identity + streak, two headline stats, a 14-day activity
 * strip, and a short recent-events list.
 *
 * Every accent-coloured surface is applied inline rather than through a
 * Tailwind class because the accent is chosen at runtime per platform.
 */
export function PlatformCard({
  icon,
  name,
  accent,
  streak,
  stat1,
  stat2,
  heatmap,
  recent,
  recentEmpty,
  recentLabel
}: PlatformCardProps) {
  return (
    <Card interactive accent={accent} className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon}
          <span className="text-[0.9375rem] font-semibold tracking-[-0.01em] text-bone">{name}</span>
        </div>
        <StreakBadge count={streak} accent={accent} />
      </div>

      <div className="mb-4 flex gap-4">
        <StatBlock stat={stat1} accent={accent} />
        <StatBlock stat={stat2} accent={accent} />
      </div>

      <div className="mb-3.5">
        <div className="mb-1.5 text-[0.6875rem] uppercase tracking-[0.04em] text-ash">
          Last 14 days
        </div>
        <MiniHeatmap days={heatmap} accent={accent} label={`${name} activity, last 14 days`} />
      </div>

      <div>
        <div className="mb-1.5 text-[0.6875rem] uppercase tracking-[0.04em] text-ash">
          {recentLabel}
        </div>
        {recent.length === 0 ? (
          <p className="text-[0.8125rem] text-ash">{recentEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {recent.map((item, i) => (
              <Reveal key={item.id} as="li" delay={Math.min(i, 4) as 0 | 1 | 2 | 3 | 4}>
                <span className="flex items-center gap-2 text-[0.8125rem] text-bone/75">
                  <span
                    className="flex w-3 shrink-0 justify-center"
                    style={{ color: item.done ? accent : 'var(--color-ash)' }}
                    aria-hidden="true"
                  >
                    {item.done ? <CheckIcon size={12} /> : <span>·</span>}
                  </span>
                  <span className="flex-1 truncate">{item.text}</span>
                  <span className="shrink-0 font-mono text-[0.6875rem] text-ash">{item.tag}</span>
                </span>
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
