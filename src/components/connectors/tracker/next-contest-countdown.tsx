'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { CalendarIcon, TargetIcon, TrophyIcon } from './icons';

export type UpcomingContest = {
  id: number;
  name: string;
  type: string;
  phase: string;
  durationSeconds: number;
  startTimeSeconds: number;
};

export type ContestCountdownStats = {
  currentRating: number | null;
  maxRating: number | null;
  rank: string | null;
  contestCount: number;
  ratingUps: number;
};

/**
 * Codeforces rank tiers, using the official chart colours.
 *
 * Duplicated from the rating chart rather than imported: that module keeps the
 * table private alongside its own charting maths, and only the band bounds and
 * colour are needed here.
 */
const RANK_TIERS = [
  { name: 'Newbie', lo: 0, hi: 1200, color: '#9aa0a6' },
  { name: 'Pupil', lo: 1200, hi: 1400, color: '#00a00a' },
  { name: 'Specialist', lo: 1400, hi: 1600, color: '#00a0c3' },
  { name: 'Expert', lo: 1600, hi: 1900, color: '#3b3bd6' },
  { name: 'Candidate Master', lo: 1900, hi: 2100, color: '#aa00aa' },
  { name: 'Master', lo: 2100, hi: 2400, color: '#ff8c00' },
  { name: 'Grandmaster', lo: 2400, hi: 4000, color: '#ff0000' }
];

function tierFor(rating: number) {
  return RANK_TIERS.find((t) => rating >= t.lo && rating < t.hi) ?? RANK_TIERS[RANK_TIERS.length - 1];
}

type Remaining = { d: number; h: number; m: number; s: number; done: boolean };

function remainingUntil(startMs: number): Remaining {
  const diff = startMs - Date.now();
  if (diff <= 0) return { d: 0, h: 0, m: 0, s: 0, done: true };
  const total = Math.floor(diff / 1000);
  return {
    d: Math.floor(total / 86_400),
    h: Math.floor((total % 86_400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
    done: false
  };
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function FlipUnit({ value, label, dim }: { value: number; label: string; dim: boolean }) {
  return (
    <div className="min-w-12 text-center">
      <div
        className={`font-mono text-3xl font-bold leading-none tracking-[-0.03em] ${
          dim ? 'text-ash' : 'text-bone'
        }`}
      >
        {pad(value)}
      </div>
      <div className="mt-1 text-[0.6rem] uppercase tracking-[0.08em] text-ash">{label}</div>
    </div>
  );
}

function Colon() {
  return (
    <span className="self-start pt-0.5 font-mono text-2xl font-light text-ash" aria-hidden="true">
      :
    </span>
  );
}

function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
      <div
        className="h-full rounded-full transition-[width] duration-1000 ease-out motion-reduce:transition-none"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  );
}

/**
 * Live countdown to the next rated Codeforces contest.
 *
 * This replaces the source design's "goal countdown", which was driven by a
 * hand-entered target and deadline. ToWin has no goal model, so rather than
 * invent one the same layout is pointed at data that genuinely exists: the
 * real contest schedule, and rating progress within the current rank tier.
 */
export function NextContestCountdown({
  contest,
  stats
}: {
  contest: UpcomingContest;
  stats: ContestCountdownStats | null;
}) {
  const startMs = contest.startTimeSeconds * 1000;
  // Left null on the server so the first client paint matches the SSR output;
  // the interval below fills it in immediately after mount.
  const [time, setTime] = useState<Remaining | null>(null);

  useEffect(() => {
    setTime(remainingUntil(startMs));
    const id = setInterval(() => setTime(remainingUntil(startMs)), 1000);
    return () => clearInterval(id);
  }, [startMs]);

  const rating = stats?.currentRating ?? null;
  const tier = rating === null ? null : tierFor(rating);
  const tierPct =
    rating === null || tier === null
      ? 0
      : Math.min(100, Math.round(((rating - tier.lo) / (tier.hi - tier.lo)) * 100));
  const nextTier = tier === null ? null : RANK_TIERS[RANK_TIERS.indexOf(tier) + 1] ?? null;

  const contests = stats?.contestCount ?? 0;
  const upPct = contests === 0 ? 0 : Math.round(((stats?.ratingUps ?? 0) / contests) * 100);
  const losing = contests > 0 && upPct < 50;

  const shown = time ?? { d: 0, h: 0, m: 0, s: 0, done: false };
  const hours = Math.floor(contest.durationSeconds / 3600);
  const minutes = Math.floor((contest.durationSeconds % 3600) / 60);

  return (
    <Card className="p-6">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-1.5">
            <span className="text-bronze">
              <TrophyIcon size={15} />
            </span>
            <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-ash">
              Next contest
            </span>
          </div>
          <h3 className="text-base font-semibold leading-snug tracking-[-0.01em] text-bone">
            {contest.name}
          </h3>
          <p className="mt-0.5 text-[0.8125rem] text-ash">
            Codeforces · {contest.type} · {minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[1.375rem] font-bold tracking-[-0.02em] text-bone">
            {rating === null ? '—' : <AnimatedNumber value={rating} />}
            {stats?.maxRating != null && (
              <span className="text-base font-normal text-ash"> / {stats.maxRating}</span>
            )}
          </div>
          <div className="text-[0.6875rem] text-ash">rating · peak</div>
        </div>
      </div>

      <div
        className="mb-5 flex items-center justify-center gap-2 rounded-[0.625rem] border bg-white/[0.03] p-4"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <FlipUnit value={shown.d} label="days" dim={shown.done} />
        <Colon />
        <FlipUnit value={shown.h} label="hrs" dim={shown.done} />
        <Colon />
        <FlipUnit value={shown.m} label="min" dim={shown.done} />
        <Colon />
        <FlipUnit value={shown.s} label="sec" dim={shown.done} />
      </div>

      {stats && (
        <div className="flex flex-col gap-2">
          <div>
            <div className="mb-1 flex justify-between text-[0.6875rem] text-ash">
              <span className="flex items-center gap-1.5">
                <TargetIcon size={12} />
                {tier && nextTier ? `${tier.name} → ${nextTier.name}` : 'Rating tier progress'}
              </span>
              <span className="font-mono" style={{ color: tier?.color ?? 'var(--color-ash)' }}>
                {tierPct}%
              </span>
            </div>
            <Bar pct={tierPct} color={tier?.color ?? '#6b6660'} />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[0.6875rem] text-ash">
              <span className="flex items-center gap-1.5">
                <CalendarIcon size={12} />
                Rating gained in {contests} rated contests
              </span>
              <span className="font-mono" style={{ color: losing ? '#ef4444' : '#84cc16' }}>
                {upPct}%
              </span>
            </div>
            <Bar pct={upPct} color={losing ? '#ef4444' : '#84cc16'} />
          </div>
        </div>
      )}

      {/* Rendered only once mounted: toLocaleString resolves against the
          viewer's locale and timezone, which the server cannot know, so
          emitting it during SSR would produce a hydration mismatch. */}
      <div className="mt-3.5 min-h-4 text-center text-xs text-ash">
        {time !== null &&
          `Starts · ${new Date(startMs).toLocaleString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })}`}
      </div>
    </Card>
  );
}
