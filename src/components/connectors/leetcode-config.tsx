'use client';

import { useEffect, useState } from 'react';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export function LeetcodeConfig() {
  const [handle, setHandle] = useState('');
  const [storedHandle, setStoredHandle] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const r = await fetch('/api/credentials/leetcode');
        const body = await r.json();
        if (!cancelled && body.handle) {
          setStoredHandle(body.handle);
          setHandle(body.handle);
        }
      } catch {
        // ignore — only surface errors on save
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  async function onSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveStatus('saving');
    setError(null);
    try {
      const r = await fetch('/api/credentials/leetcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle })
      });
      if (!r.ok) {
        const b = await r.json().catch(() => ({ error: 'Save failed' }));
        throw new Error(b.error ?? 'Save failed');
      }
      setStoredHandle(handle);
      setSaveStatus('saved');
    } catch (err) {
      setSaveStatus('error');
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }

  return (
    <section className="flex flex-col gap-2" aria-label="LeetCode connector">
      <form onSubmit={onSave} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span>LeetCode username</span>
          <input
            name="handle"
            type="text"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            required
            className="rounded border border-slate-400 px-2 py-1"
            aria-label="LeetCode username"
            placeholder="e.g. Errichto"
          />
        </label>
        <button
          type="submit"
          disabled={saveStatus === 'saving'}
          className="self-start rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {saveStatus === 'saving' ? 'Saving…' : 'Save username'}
        </button>
        {saveStatus === 'saved' ? (
          <p role="status" className="text-xs text-slate-700">
            Username saved: <strong>{storedHandle}</strong>. Reload to see the rating chart and activity calendar.
          </p>
        ) : null}
        {saveStatus === 'error' ? <p role="alert" className="text-xs text-red-700">{error}</p> : null}
      </form>
    </section>
  );
}
