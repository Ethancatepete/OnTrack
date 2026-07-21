'use client';

import { useCallback, useEffect, useState } from 'react';

type ImportantEmail = {
  id: string;
  gmailId: string;
  sender: string;
  senderDomain: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  classificationReason: string;
};

type Status = 'idle' | 'loading' | 'loaded' | 'error';

function formatReceivedAt(iso: string): string {
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function EmailPanel() {
  const [expanded, setExpanded] = useState(true);
  const [status, setStatus] = useState<Status>('idle');
  const [connected, setConnected] = useState<boolean | null>(null);
  const [emails, setEmails] = useState<ImportantEmail[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [acknowledging, setAcknowledging] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const r = await fetch('/api/connectors/email');
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'Fetch failed');
      setConnected(Boolean(body.connected));
      setEmails(body.emails ?? []);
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

  async function acknowledge(emailId: string) {
    setAcknowledging((prev) => new Set(prev).add(emailId));
    try {
      const r = await fetch('/api/connectors/email/acknowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailId })
      });
      if (!r.ok) {
        const body = await r.json();
        throw new Error(body.error ?? 'Acknowledge failed');
      }
      setEmails((prev) => prev.filter((e) => e.id !== emailId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setAcknowledging((prev) => {
        const next = new Set(prev);
        next.delete(emailId);
        return next;
      });
    }
  }

  return (
    <section aria-label="Important emails" className="rounded border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium text-slate-800 hover:bg-slate-50"
        aria-expanded={expanded}
      >
        <span>
          Important emails{emails.length > 0 ? ` (${emails.length})` : ''}
        </span>
        <span className="text-slate-500 text-xs">{expanded ? '▾' : '▸'}</span>
      </button>
      {expanded ? (
        <div className="border-t border-slate-200 p-3">
          {status === 'loading' && emails.length === 0 ? (
            <p className="text-xs text-slate-600">Loading…</p>
          ) : status === 'error' ? (
            <p role="alert" className="text-xs text-red-700">{error ?? 'Failed to load'}</p>
          ) : connected === false ? (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-slate-600">Gmail not connected.</p>
              <a
                href="/api/connectors/email/oauth/start"
                className="inline-flex w-fit items-center rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
              >
                Connect Gmail
              </a>
            </div>
          ) : emails.length === 0 ? (
            <p className="text-xs text-slate-600">No important unread emails.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {emails.map((e) => (
                <li key={e.id} className="flex flex-col gap-1 border-b border-slate-100 pb-2 last:border-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-slate-800 truncate">{e.subject}</div>
                      <div className="text-[11px] text-slate-600">
                        {e.sender} · {formatReceivedAt(e.receivedAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => acknowledge(e.id)}
                      disabled={acknowledging.has(e.id)}
                      className="rounded border border-slate-300 px-2 py-0.5 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {acknowledging.has(e.id) ? 'Ack…' : 'Ack'}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{e.snippet}</p>
                  <p className="text-[10px] text-slate-500 italic">{e.classificationReason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
