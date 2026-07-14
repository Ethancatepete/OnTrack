'use client';

import { useState } from 'react';

type SyncStatus = 'idle' | 'syncing' | 'success' | 'error';
type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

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
    <section className="flex flex-col gap-4" aria-label="GitHub connector">
      <form onSubmit={onSave} className="flex flex-col gap-2">
        <label className="flex flex-col gap-1 text-sm">
          <span>GitHub personal access token</span>
          <input
            name="pat"
            type="password"
            value={pat}
            onChange={(e) => setPat(e.target.value)}
            required
            className="rounded border border-slate-400 px-2 py-1"
            aria-label="GitHub PAT"
          />
        </label>
        <button
          type="submit"
          disabled={saveStatus === 'saving'}
          className="self-start rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {saveStatus === 'saving' ? 'Saving…' : 'Save PAT'}
        </button>
        {saveStatus === 'saved' ? <p role="status">PAT saved (encrypted).</p> : null}
        {saveStatus === 'error' ? <p role="alert">Failed to save PAT.</p> : null}
      </form>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onSync}
          disabled={syncStatus === 'syncing'}
          className="self-start rounded border border-slate-400 px-3 py-2 text-xs font-semibold text-slate-900 disabled:opacity-50"
        >
          {syncStatus === 'syncing' ? 'Syncing…' : 'Sync GitHub now'}
        </button>
        {syncStatus === 'success' ? <p role="status">{syncMessage}</p> : null}
        {syncStatus === 'error' ? <p role="alert">{syncMessage}</p> : null}
      </div>
    </section>
  );
}