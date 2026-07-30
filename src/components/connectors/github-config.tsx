'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { StatusMessage } from '@/components/ui/status-message';

type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Two independent actions share this surface: storing the PAT, and triggering a
 * sync with it. They keep separate status state because a sync failure says
 * nothing about whether the stored credential is still good, and collapsing
 * them into one machine would make a failed sync look like a lost token.
 */
export function GitHubConfig() {
  const [pat, setPat] = useState('');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  async function onSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveStatus('saving');
    try {
      const response = await fetch('/api/credentials/github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pat })
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: 'Save failed' }));
        throw new Error(body.error ?? 'Save failed');
      }
      setPat('');
      setSaveStatus('saved');
    } catch (error) {
      setSaveStatus('error');
      console.error('[github-config] save failed', error);
    }
  }

  async function onSync() {
    setSyncStatus('syncing');
    setSyncMessage(null);
    try {
      const response = await fetch('/api/connectors/github/sync', { method: 'POST' });
      const body = await response.json().catch(() => ({ error: 'Sync failed' }));
      if (!response.ok) {
        throw new Error(body.error ?? 'Sync failed');
      }
      setSyncStatus('success');
      setSyncMessage(`Ingested ${body.ingested} new, ${body.unchanged} unchanged`);
    } catch (error) {
      setSyncStatus('error');
      setSyncMessage(error instanceof Error ? error.message : 'Unknown error');
    }
  }

  return (
    <section className="flex flex-col gap-5" aria-label="GitHub connector">
      <form onSubmit={onSave} className="flex flex-col gap-3">
        <Field label="GitHub personal access token" hint="Stored encrypted at rest.">
          {({ id, 'aria-describedby': describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              name="pat"
              type="password"
              value={pat}
              onChange={(e) => setPat(e.target.value)}
              required
              aria-label="GitHub PAT"
            />
          )}
        </Field>

        <Button type="submit" size="sm" disabled={saveStatus === 'saving'} className="self-start">
          {saveStatus === 'saving' ? 'Saving…' : 'Save PAT'}
        </Button>

        {saveStatus === 'saved' ? (
          <StatusMessage tone="success">PAT saved (encrypted).</StatusMessage>
        ) : null}
        {saveStatus === 'error' ? (
          <StatusMessage tone="error">Failed to save PAT.</StatusMessage>
        ) : null}
      </form>

      <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={onSync}
          disabled={syncStatus === 'syncing'}
          className="self-start"
        >
          {syncStatus === 'syncing' ? 'Syncing…' : 'Sync GitHub now'}
        </Button>

        {syncStatus === 'success' ? (
          <StatusMessage tone="success">{syncMessage}</StatusMessage>
        ) : null}
        {syncStatus === 'error' ? <StatusMessage tone="error">{syncMessage}</StatusMessage> : null}
      </div>
    </section>
  );
}
