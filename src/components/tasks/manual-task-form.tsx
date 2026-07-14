'use client';

import { useState } from 'react';

type FormStatus = 'idle' | 'submitting' | 'error' | 'success';

export function ManualTaskForm() {
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [status, setStatus] = useState<FormStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('submitting');
    setErrorMessage(null);
    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          dueAt: new Date(dueAt).toISOString(),
          sourceUrl: sourceUrl || undefined
        })
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(body.error ?? 'Request failed');
      }
      setTitle('');
      setDueAt('');
      setSourceUrl('');
      setStatus('success');
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Unknown error');
    }
  }

  return (
    <form onSubmit={onSubmit} aria-label="Create manual task" className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span>Title</span>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
          className="rounded border border-slate-400 px-2 py-1"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Due at</span>
        <input
          name="dueAt"
          type="datetime-local"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          required
          className="rounded border border-slate-400 px-2 py-1"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Source URL (optional)</span>
        <input
          name="sourceUrl"
          type="url"
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          className="rounded border border-slate-400 px-2 py-1"
        />
      </label>
      <button
        type="submit"
        disabled={status === 'submitting'}
        className="rounded bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {status === 'submitting' ? 'Adding…' : 'Add task'}
      </button>
      {status === 'success' ? <p role="status">Task added.</p> : null}
      {status === 'error' ? (
        <p role="alert" aria-live="assertive">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}