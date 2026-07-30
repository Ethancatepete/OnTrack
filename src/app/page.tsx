import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { connectToDatabase } from '@/lib/db/mongodb';
import { AttentionItem } from '@/models/attention-item';
import { Task } from '@/models/task';
import { AttentionList, type AttentionItemView } from '@/components/attention/attention-list';
import { ManualTaskForm } from '@/components/tasks/manual-task-form';
import { CodingTracker } from '@/components/connectors/tracker/coding-tracker';
import { PlatformDetail } from '@/components/dashboard/platform-detail';
import { DashboardHeader } from '@/components/shell/dashboard-header';
import { Card } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)?.tenantId;

  if (!tenantId) redirect('/welcome');

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <DashboardHeader authenticated={true} />
      <DashboardBody tenantId={tenantId} />
    </div>
  );
}

/** Section wrapper: uppercase eyebrow heading above a bordered surface. */
function Panel({
  title,
  children,
  className
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <h2 className="mb-3 text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase">
        {title}
      </h2>
      <Card className="p-5">{children}</Card>
    </section>
  );
}

/**
 * The dashboard reads top to bottom as: how am I doing, what do I owe, then
 * detail on demand. Platform-specific charts and connector forms all live
 * inside PlatformDetail rather than as sibling panels here, which is what keeps
 * this to roughly one screen instead of four.
 */
async function DashboardBody({ tenantId }: { tenantId: string }) {
  await connectToDatabase();
  const [attention, tasks] = await Promise.all([
    AttentionItem.find({ tenantId, status: 'active' }).sort({ priority: 1, createdAt: -1 }).limit(50).lean(),
    Task.find({ tenantId, status: 'open' }).sort({ dueAt: 1 }).limit(20).lean()
  ]);

  const attentionItems: AttentionItemView[] = attention.map((item) => ({
    _id: item._id.toString(),
    severity: item.severity,
    priority: item.priority,
    reason: item.reason,
    status: item.status,
    taskId: item.taskId?.toString()
  }));

  return (
    <div className="flex flex-col gap-10 pb-16">
      <CodingTracker />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Panel title="What needs attention">
          <AttentionList items={attentionItems} />

          <h3 className="mt-6 mb-2 text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase">
            Open tasks
          </h3>
          {tasks.length === 0 ? (
            <p className="text-sm text-ash">No open tasks.</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {tasks.map((task) => (
                <li key={task._id.toString()} className="flex items-center justify-between gap-2">
                  <span className="truncate text-bone/85">{task.title}</span>
                  <time className="shrink-0 font-mono text-xs text-ash" dateTime={task.dueAt.toISOString()}>
                    {task.dueAt.toISOString().slice(0, 16).replace('T', ' ')}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Add a manual task">
          <ManualTaskForm />
        </Panel>
      </div>

      <PlatformDetail />
    </div>
  );
}
