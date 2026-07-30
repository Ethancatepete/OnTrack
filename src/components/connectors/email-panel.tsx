'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button, buttonClasses } from '@/components/ui/button';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { cn } from '@/lib/utils';
import { EmailList } from './email/email-list';
import { EmailStatsPanel } from './email/email-stats';
import { MailIcon } from './email/icons';
import type { EmailStats, ImportantEmail, RecentEmail } from './email/types';

type Status = 'idle' | 'loading' | 'loaded' | 'error';
type View = 'review' | 'all';

const VIEW_OPTIONS = [
  { value: 'review', label: 'Needs review' },
  { value: 'all', label: 'All mail' }
] as const;

const EMPTY_STATS: EmailStats = {
  connected: false,
  total: 0,
  buckets: { needsReview: 0, cleared: 0, filtered: 0, dismissed: 0 },
  topSenders: [],
  lastReceivedAt: null,
  recent: []
};

/** The authoritative review list arrives in a slimmer shape; widen it. */
function toRecent(email: ImportantEmail): RecentEmail {
  return {
    id: email.id,
    sender: email.sender,
    senderDomain: email.senderDomain,
    subject: email.subject,
    snippet: email.snippet,
    receivedAt: email.receivedAt,
    classification: 'IMPORTANT',
    classificationReason: email.classificationReason,
    acknowledged: false
  };
}

/**
 * Inbox surface: triage dashboard on top, mail list below.
 *
 * Two endpoints feed this. `/api/connectors/email` is the authoritative list of
 * important-and-unacknowledged mail (what the review tab must never miss), and
 * `/api/connectors/email/stats` supplies aggregates plus a newest-first feed
 * across every classification for the "All mail" tab.
 */
export function EmailPanel() {
  const [status, setStatus] = useState<Status>('idle');
  const [connected, setConnected] = useState<boolean | null>(null);
  const [important, setImportant] = useState<ImportantEmail[]>([]);
  const [stats, setStats] = useState<EmailStats>(EMPTY_STATS);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>('review');
  const listRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    setStatus((prev) => (prev === 'loaded' ? prev : 'loading'));
    try {
      const [listRes, statsRes] = await Promise.all([
        fetch('/api/connectors/email'),
        fetch('/api/connectors/email/stats')
      ]);

      const listBody = await listRes.json();
      if (!listRes.ok) throw new Error(listBody.error ?? 'Fetch failed');

      setConnected(Boolean(listBody.connected));
      setImportant(listBody.emails ?? []);

      if (statsRes.ok) {
        const statsBody = await statsRes.json();
        setStats({ ...EMPTY_STATS, ...statsBody });
      }

      setError(null);
      setStatus('loaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 60_000);
    return () => clearInterval(interval);
  }, [load]);

  const acknowledge = useCallback(
    async (emailId: string) => {
      setPending((prev) => new Set(prev).add(emailId));
      try {
        const response = await fetch('/api/connectors/email/acknowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emailId })
        });
        if (!response.ok) {
          const body = await response.json();
          throw new Error(body.error ?? 'Acknowledge failed');
        }

        // Optimistic: drop from review list, flip the badge in the all-mail feed
        // and move one unit from needsReview to cleared.
        setImportant((prev) => prev.filter((e) => e.id !== emailId));
        setStats((prev) => ({
          ...prev,
          buckets: {
            ...prev.buckets,
            needsReview: Math.max(0, prev.buckets.needsReview - 1),
            cleared: prev.buckets.cleared + 1
          },
          topSenders: prev.topSenders,
          recent: prev.recent.map((e) => (e.id === emailId ? { ...e, acknowledged: true } : e))
        }));

        // Re-sync so sender stack and counts match the server.
        void load();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setPending((prev) => {
          const next = new Set(prev);
          next.delete(emailId);
          return next;
        });
      }
    },
    [load]
  );

  const reviewList = useMemo(() => important.map(toRecent), [important]);
  const visible = view === 'review' ? reviewList : stats.recent;

  const focusReview = useCallback(() => {
    setView('review');
    listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // --- Non-dashboard states -------------------------------------------------

  if (status === 'loading' && connected === null) {
    return (
      <Card className="p-8">
        <p className="text-sm text-ash">Loading inbox…</p>
      </Card>
    );
  }

  if (status === 'error' && connected === null) {
    return (
      <Card className="p-6" style={{ borderColor: 'rgba(217,51,37,0.3)' }}>
        <p role="alert" className="text-sm text-blood">
          {error ?? 'Failed to load inbox'}
        </p>
        <Button variant="secondary" size="sm" onClick={load} className="mt-3">
          Retry
        </Button>
      </Card>
    );
  }

  if (connected === false) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center">
        <span className="text-ash">
          <MailIcon size={26} />
        </span>
        <div>
          <h2 className="font-display text-2xl tracking-tight text-bone">Connect Gmail</h2>
          <p className="mt-1 max-w-sm text-sm text-ash">
            Link your inbox and ToWin will triage incoming mail, surfacing only what needs you.
          </p>
        </div>
        <a href="/api/connectors/email/oauth/start" className={cn(buttonClasses(), 'mt-1')}>
          Connect Gmail
        </a>
      </Card>
    );
  }

  // --- Dashboard ------------------------------------------------------------

  return (
    <div className="flex flex-col gap-6">
      <EmailStatsPanel
        stats={stats}
        filterActive={view === 'review'}
        onFilterClick={() => setView((v) => (v === 'review' ? 'all' : 'review'))}
        onReviewClick={focusReview}
      />

      <div ref={listRef} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SegmentedToggle
            options={VIEW_OPTIONS}
            value={view}
            onChange={setView}
            label="Filter mail"
          />
          <span className="font-mono text-xs text-ash">
            {visible.length} shown
          </span>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-blood">
            {error}
          </p>
        ) : null}

        <EmailList
          emails={visible}
          pending={pending}
          onAcknowledge={acknowledge}
          emptyMessage={
            view === 'review'
              ? 'Nothing needs your review right now.'
              : 'No mail has been ingested yet.'
          }
        />
      </div>
    </div>
  );
}
