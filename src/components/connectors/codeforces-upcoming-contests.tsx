'use client';

import { useEffect, useRef, useState } from 'react';

type CodeforcesContest = {
  id: number;
  name: string;
  type: string;
  phase: string;
  durationSeconds: number;
  startTimeSeconds: number;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

function formatStartTime(seconds: number): string {
  const d = new Date(seconds * 1000);
  return d.toLocaleString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatCountdown(secondsUntilStart: number): string {
  if (secondsUntilStart <= 0) return 'starting';
  const days = Math.floor(secondsUntilStart / 86_400);
  const hours = Math.floor((secondsUntilStart % 86_400) / 3600);
  const minutes = Math.floor((secondsUntilStart % 3600) / 60);
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  return `in ${minutes}m`;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function CodeforcesUpcomingContests() {
  const [expanded, setExpanded] = useState(false);
  const [everExpanded, setEverExpanded] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [contests, setContests] = useState<CodeforcesContest[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Re-render every minute so countdowns stay fresh.
  const [, tick] = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Expand → flip everExpanded → triggers the fetch effect.
  useEffect(() => {
    if (expanded && !everExpanded) setEverExpanded(true);
  }, [expanded, everExpanded]);

  useEffect(() => {
    if (!everExpanded) return;
    let cancelled = false;
    async function load() {
      setStatus('loading');
      try {
        const r = await fetch('/api/connectors/codeforces/contests/upcoming');
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'Fetch failed');
        if (!cancelled) {
          setContests(body.contests ?? []);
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
    return () => { cancelled = true; };
  }, [everExpanded]);

  // Tick every 60s while expanded to refresh countdowns.
  useEffect(() => {
    if (!expanded) {
      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = null;
      return;
    }
    tickRef.current = setInterval(() => tick((n) => n + 1), 60_000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = null;
    };
  }, [expanded]);

  const nowSec = Math.floor(Date.now() / 1000);

  return (
    <section
      aria-label="Codeforces upcoming contests"
      className="rounded-lg border border-[var(--border-subtle)] bg-white/[0.02]"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-sm font-medium text-bone transition-colors hover:bg-white/[0.03]"
        aria-expanded={expanded}
      >
        <span>Upcoming Codeforces contests</span>
        <span className="text-xs text-ash">
          {expanded ? '▾' : '▸'}
        </span>
      </button>
      {expanded ? (
        <div className="border-t border-[var(--border-subtle)] p-3">
          {status === 'loading' ? (
            <p className="text-xs text-ash">Loading…</p>
          ) : status === 'error' ? (
            <p role="alert" className="text-xs text-danger">{error ?? 'Failed to load'}</p>
          ) : contests.length === 0 ? (
            <p className="text-xs text-ash">No upcoming contests scheduled.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {contests.map((c) => (
                <li key={c.id} className="flex flex-col gap-0.5 text-xs">
                  <div className="font-medium text-bone">{c.name}</div>
                  <div className="text-ash">
                    {formatStartTime(c.startTimeSeconds)} · {formatDuration(c.durationSeconds)} · starts {formatCountdown(c.startTimeSeconds - nowSec)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
