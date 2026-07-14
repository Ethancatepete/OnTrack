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

export function AttentionList({ items }: { items: AttentionItemView[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-slate-600">Nothing needs attention right now.</p>;
  }
  return (
    <ul aria-label="Attention items" className="flex flex-col gap-2">
      {items.map((item) => (
        <li
          key={item._id}
          className="rounded border border-slate-200 bg-white p-3 shadow-sm"
          data-priority={item.priority}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-slate-700">
              {severityLabel[item.severity]}
            </span>
            <span className="text-xs text-slate-500">priority {item.priority}</span>
          </div>
          <p className="mt-2 text-sm text-slate-900">{item.reason}</p>
        </li>
      ))}
    </ul>
  );
}