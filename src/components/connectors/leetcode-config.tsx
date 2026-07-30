'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Mirrors CodeforcesConfig deliberately rather than sharing an abstraction with
 * it: the two endpoints, field names, and confirmation copy already differ, and
 * a shared generic connector form would need enough props to configure those
 * that it would be longer than the duplication it removes.
 */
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
      <form onSubmit={onSave} className="flex flex-col gap-3">
        <Field label="LeetCode username">
          {({ id, 'aria-describedby': describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              name="handle"
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              required
              aria-label="LeetCode username"
              placeholder="e.g. Errichto"
            />
          )}
        </Field>

        <Button type="submit" size="sm" disabled={saveStatus === 'saving'} className="self-start">
          {saveStatus === 'saving' ? 'Saving…' : 'Save username'}
        </Button>

        {saveStatus === 'saved' ? (
          <StatusMessage tone="success">
            Username saved: <strong className="font-mono text-bone">{storedHandle}</strong>. Reload
            to see the rating chart and activity calendar.
          </StatusMessage>
        ) : null}
        {saveStatus === 'error' ? <StatusMessage tone="error">{error}</StatusMessage> : null}
      </form>
    </section>
  );
}
