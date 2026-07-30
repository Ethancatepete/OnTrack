/** Shared types + display helpers for the inbox dashboard. */

export type ImportantEmail = {
  id: string;
  gmailId: string;
  sender: string;
  senderDomain: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  classificationReason: string;
};

export type RecentEmail = {
  id: string;
  sender: string;
  senderDomain: string;
  subject: string;
  snippet: string;
  receivedAt: string;
  classification: 'IMPORTANT' | 'SPAM';
  classificationReason: string;
  acknowledged: boolean;
};

export type EmailBuckets = {
  needsReview: number;
  cleared: number;
  filtered: number;
  dismissed: number;
};

export type EmailStats = {
  connected: boolean;
  total: number;
  buckets: EmailBuckets;
  topSenders: Array<{ sender: string; count: number }>;
  lastReceivedAt: string | null;
  recent: RecentEmail[];
};

/**
 * The four triage buckets, in bar order. Colours are the email accent tokens
 * from globals.css. Together these partition every stored email exactly once.
 */
export const BUCKET_META = [
  { key: 'needsReview', label: 'Needs review', hex: '#d93325' },
  { key: 'cleared', label: 'Cleared', hex: '#a67c52' },
  { key: 'filtered', label: 'Filtered', hex: '#6b6660' },
  { key: 'dismissed', label: 'Dismissed', hex: '#475569' }
] as const satisfies ReadonlyArray<{ key: keyof EmailBuckets; label: string; hex: string }>;

/**
 * Senders are stored as bare lowercase addresses (see gmail-client parseSender),
 * so the readable name is the local-part before the @.
 */
export function senderDisplayName(sender: string): string {
  const local = sender.split('@')[0] ?? sender;
  return local || sender;
}

export function senderInitial(sender: string): string {
  const name = senderDisplayName(sender).replace(/[^a-z0-9]/gi, '');
  return (name[0] ?? '?').toUpperCase();
}

export function formatReceivedAt(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const minutes = Math.floor((Date.now() - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
