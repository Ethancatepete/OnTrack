'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { cn } from '@/lib/utils';
import {
  AlertIcon,
  ArrowRightIcon,
  ClockIcon,
  FilterIcon,
  MailIcon,
  ShieldCheckIcon,
  ZapIcon
} from './icons';
import {
  BUCKET_META,
  formatReceivedAt,
  senderDisplayName,
  senderInitial,
  type EmailStats
} from './types';

const BLOOD = '#d93325';

type EmailStatsPanelProps = {
  stats: EmailStats;
  onFilterClick: () => void;
  onReviewClick: () => void;
  filterActive: boolean;
};

/**
 * Inbox dashboard — the marketing-dashboard layout retargeted at email triage.
 *
 * Two stat cards (neutral totals + blood-tinted attention), a segmented
 * breakdown bar with legend, a sender stack in place of the original avatar
 * stack, and a CTA banner that flips to a calm success state at inbox zero.
 */
export function EmailStatsPanel({
  stats,
  onFilterClick,
  onReviewClick,
  filterActive
}: EmailStatsPanelProps) {
  const reducedMotion = useReducedMotion();
  const [barsIn, setBarsIn] = useState(false);

  // Let the first paint land at width 0, then transition to the real widths.
  useEffect(() => {
    if (reducedMotion) {
      setBarsIn(true);
      return;
    }
    const id = requestAnimationFrame(() => setBarsIn(true));
    return () => cancelAnimationFrame(id);
  }, [reducedMotion]);

  const { total, buckets, topSenders } = stats;
  const needsReview = buckets.needsReview;
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl tracking-tight text-bone">Email Triage</h2>
          {stats.lastReceivedAt ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ash">
              <ClockIcon size={12} />
              Last message {formatReceivedAt(stats.lastReceivedAt)}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onFilterClick}
          aria-pressed={filterActive}
          aria-label={filterActive ? 'Show all mail' : 'Show only mail needing review'}
          title={filterActive ? 'Show all mail' : 'Show only mail needing review'}
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border',
            'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2',
            'focus-visible:outline-blood',
            filterActive
              ? 'border-blood/40 bg-blood/10 text-blood'
              : 'border-[var(--border-subtle)] text-ash hover:text-bone'
          )}
        >
          <FilterIcon size={18} />
        </button>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Card A — neutral: total processed + breakdown */}
        <Card interactive className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-ash">Processed</p>
            <span className="text-ash">
              <MailIcon size={18} />
            </span>
          </div>

          <div className="mb-4">
            <AnimatedNumber
              value={total}
              className="font-mono text-4xl font-bold tracking-tight text-bone"
            />
            <span className="ml-1.5 text-sm text-ash">emails</span>
          </div>

          {/* Segmented breakdown bar */}
          <div className="mb-3 flex h-1.5 w-full overflow-hidden rounded-full bg-white/5">
            {total === 0 ? null : (
              BUCKET_META.map((meta, i) => (
                <div
                  key={meta.key}
                  className={cn(!reducedMotion && 'transition-[width] duration-1000 ease-out')}
                  style={{
                    width: barsIn ? `${pct(buckets[meta.key])}%` : '0%',
                    background: meta.hex,
                    transitionDelay: reducedMotion ? undefined : `${300 + i * 90}ms`
                  }}
                />
              ))
            )}
          </div>

          {/* Legend */}
          <ul className="flex flex-wrap gap-x-3 gap-y-1">
            {BUCKET_META.map((meta) => (
              <li key={meta.key} className="flex items-center gap-1.5 text-xs text-ash">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ background: meta.hex }}
                />
                {meta.label}
                <span className="font-mono text-bone/70">{buckets[meta.key]}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Card B — blood-tinted: needs attention + sender stack */}
        <Card
          interactive
          className="p-5"
          style={{
            background: 'rgba(217,51,37,0.08)',
            borderColor: 'rgba(217,51,37,0.2)'
          }}
        >
          <div className="mb-4 flex items-center justify-between">
            <p className="text-sm font-medium text-blood">Needs attention</p>
            <span className="text-blood">
              <AlertIcon size={18} />
            </span>
          </div>

          <div className="mb-5">
            <AnimatedNumber
              value={needsReview}
              className="font-mono text-4xl font-bold tracking-tight text-bone"
            />
            <span className="ml-1.5 text-sm text-blood">
              {needsReview === 1 ? 'email' : 'emails'}
            </span>
          </div>

          {/* Sender stack — overlapping initial chips */}
          {topSenders.length > 0 ? (
            <div className="flex items-center">
              {topSenders.slice(0, 5).map((s, i) => (
                <div
                  key={s.sender}
                  title={`${senderDisplayName(s.sender)} · ${s.count} waiting`}
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full',
                    'bg-raised font-mono text-xs font-semibold text-bone/80',
                    'ring-2 ring-blood/25',
                    !reducedMotion && 'transition-transform duration-200 hover:-translate-y-0.5 hover:z-10'
                  )}
                  style={{ marginLeft: i === 0 ? 0 : '-0.5rem', zIndex: i }}
                >
                  {senderInitial(s.sender)}
                </div>
              ))}
              {topSenders.length > 5 ? (
                <span className="ml-2 text-xs text-ash">+{topSenders.length - 5}</span>
              ) : null}
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-xs text-ash">
              <ShieldCheckIcon size={14} />
              Nothing waiting on you
            </p>
          )}
        </Card>
      </div>

      {/* CTA banner */}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-xl p-4',
          needsReview > 0 ? 'bg-white/[0.04]' : 'bg-success/[0.07]'
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
              needsReview > 0 ? 'bg-raised text-bone' : 'bg-success/15 text-success'
            )}
          >
            {needsReview > 0 ? <ZapIcon size={18} /> : <ShieldCheckIcon size={18} />}
          </div>
          <p className="text-sm font-medium text-ash">
            {needsReview > 0
              ? `${needsReview} ${needsReview === 1 ? 'email needs' : 'emails need'} your review`
              : 'Inbox zero — everything important has been cleared'}
          </p>
        </div>
        {needsReview > 0 ? (
          <button
            type="button"
            onClick={onReviewClick}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md',
              'bg-bone px-4 py-2 text-sm font-medium text-obsidian',
              'transition-colors duration-150 hover:bg-white',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood'
            )}
          >
            Review
            <ArrowRightIcon size={16} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
