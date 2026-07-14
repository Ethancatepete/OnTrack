export type TaskAttentionInput = { title: string; status: string; dueAt: Date; _id?: { toString(): string } };

export type Severity = 'overdue' | 'urgent-due' | 'near-due';
export type DerivedAttention = {
  severity: Severity;
  priority: 1 | 2 | 3;
  reason: string;
  dedupeKey: string;
};

export function deriveTaskAttention(task: TaskAttentionInput, now: Date): DerivedAttention | null {
  if (task.status !== 'open') return null;
  const hoursUntilDue = (task.dueAt.getTime() - now.getTime()) / 3_600_000;
  const taskId = task._id?.toString() ?? task.title;
  if (hoursUntilDue < 0) {
    return { severity: 'overdue', priority: 1, reason: `${task.title} is overdue`, dedupeKey: `task:${taskId}:overdue` };
  }
  if (hoursUntilDue <= 6) {
    return { severity: 'urgent-due', priority: 2, reason: `${task.title} is due within six hours`, dedupeKey: `task:${taskId}:urgent-due` };
  }
  if (hoursUntilDue <= 72) {
    return { severity: 'near-due', priority: 3, reason: `${task.title} is due within three days`, dedupeKey: `task:${taskId}:near-due` };
  }
  return null;
}