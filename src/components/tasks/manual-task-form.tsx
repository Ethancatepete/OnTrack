'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';

type FormStatus = 'idle' | 'submitting' | 'error' | 'success';

/**
 * `dueAt` is held as the raw `datetime-local` string and only converted on
 * submit. Round-tripping it through a Date on every keystroke would rewrite
 * the input's value mid-edit and fight the user's cursor.
 */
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
    <form onSubmit={onSubmit} aria-label="Create manual task" className="flex flex-col gap-4">
      <Field label="Title">
        {({ id, 'aria-describedby': describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
          />
        )}
      </Field>

      <Field label="Due at">
        {({ id, 'aria-describedby': describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            name="dueAt"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
            required
          />
        )}
      </Field>

      <Field label="Source URL (optional)">
        {({ id, 'aria-describedby': describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            name="sourceUrl"
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://"
          />
        )}
      </Field>

      <Button type="submit" disabled={status === 'submitting'}>
        {status === 'submitting' ? 'Adding…' : 'Add task'}
      </Button>

      {status === 'success' ? <StatusMessage tone="success">Task added.</StatusMessage> : null}
      {status === 'error' ? <StatusMessage tone="error">{errorMessage}</StatusMessage> : null}
    </form>
  );
}
