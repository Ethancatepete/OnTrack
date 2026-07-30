import type { Severity } from '@/features/attention/derive-attention';

export type AttentionItemView = {
  _id: string;
  severity: Severity | 'streak-at-risk' | 'source-stale' | 'info';
  priority: number;
  reason: string;
  status: string;
  taskId?: string;
};

const severityLabel: Record<AttentionItemView['severity'], string> = {
  overdue: 'Overdue',
  'urgent-due': 'Due soon',
  'near-due': 'Approaching',
  'streak-at-risk': 'Streak at risk',
  'source-stale': 'Source unavailable',
  info: 'Information'
};

/**
 * Severity accent, applied as a badge tint and a left rule on the row so the
 * list is scannable by colour before it is read.
 */
const severityAccent: Record<AttentionItemView['severity'], string> = {
  overdue: '#d93325',
  'urgent-due': '#ef4444',
  'near-due': '#eab308',
  'streak-at-risk': '#ffa116',
  'source-stale': '#6b6660',
  info: '#6b6660'
};

export function AttentionList({ items }: { items: AttentionItemView[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-ash">Nothing needs attention right now.</p>;
  }
  return (
    <ul aria-label="Attention items" className="flex flex-col gap-2">
      {items.map((item) => {
        const accent = severityAccent[item.severity];
        return (
          <li
            key={item._id}
            className="rounded-lg border border-l-2 bg-white/[0.02] p-3"
            style={{ borderColor: 'var(--border-subtle)', borderLeftColor: accent }}
            data-priority={item.priority}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="rounded-full px-2 py-0.5 text-xs font-medium uppercase tracking-wide"
                style={{ background: `${accent}1f`, color: accent }}
              >
                {severityLabel[item.severity]}
              </span>
              <span className="font-mono text-xs text-ash">priority {item.priority}</span>
            </div>
            <p className="mt-2 text-sm text-bone/90">{item.reason}</p>
          </li>
        );
      })}
    </ul>
  );
}