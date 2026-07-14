import { auth } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db/mongodb';
import { AttentionItem } from '@/models/attention-item';
import { Task } from '@/models/task';
import { AttentionList, type AttentionItemView } from '@/components/attention/attention-list';
import { ManualTaskForm } from '@/components/tasks/manual-task-form';
import { GitHubConfig } from '@/components/connectors/github-config';
import { ContributionGraph } from '@/components/connectors/contribution-graph';
import { CodeforcesConfig } from '@/components/connectors/codeforces-config';
import { RatingChart } from '@/components/connectors/rating-chart';
import { CodeforcesActivitySection } from '@/components/connectors/codeforces-activity';
import { CodeforcesUpcomingContests } from '@/components/connectors/codeforces-upcoming-contests';
import { LeetcodeConfig } from '@/components/connectors/leetcode-config';
import { LeetcodeRatingChart } from '@/components/connectors/leetcode-rating-chart';
import { LeetcodeActivitySection } from '@/components/connectors/leetcode-activity';
import { DashboardHeader } from '@/components/shell/dashboard-header';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)?.tenantId;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <DashboardHeader authenticated={Boolean(tenantId)} />
      {!tenantId ? (
        <section>
          <h2 className="text-lg font-medium">Sign in</h2>
          <p className="mt-2 text-sm text-slate-600">
            You must be signed in to view your attention queue.
          </p>
        </section>
      ) : (
        <DashboardBody tenantId={tenantId} />
      )}
    </div>
  );
}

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
    <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div>
        <h2 className="mb-3 text-lg font-medium">What needs attention</h2>
        <AttentionList items={attentionItems} />
        <h3 className="mt-6 mb-2 text-sm font-medium uppercase tracking-wide text-slate-500">Open tasks</h3>
        {tasks.length === 0 ? (
          <p className="text-sm text-slate-600">No open tasks.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {tasks.map((task) => (
              <li key={task._id.toString()} className="flex items-center justify-between gap-2">
                <span>{task.title}</span>
                <time className="text-xs text-slate-500" dateTime={task.dueAt.toISOString()}>
                  {task.dueAt.toLocaleString()}
                </time>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="mb-3 text-lg font-medium">Add a manual task</h2>
        <ManualTaskForm />
        <h2 className="mt-6 mb-3 text-lg font-medium">GitHub connector</h2>
        <GitHubConfig />
        <h2 className="mt-6 mb-3 text-lg font-medium">Codeforces connector</h2>
        <CodeforcesConfig />
        <h2 className="mt-6 mb-3 text-lg font-medium">LeetCode connector</h2>
        <LeetcodeConfig />
      </div>
      <div className="md:col-span-2">
        <h2 className="mb-3 text-lg font-medium">Contributions</h2>
        <ContributionGraph />
      </div>
      <div className="md:col-span-2">
        <h2 className="mb-3 text-lg font-medium">Codeforces rating</h2>
        <RatingChart />
      </div>
      <div className="md:col-span-2">
        <h2 className="mb-3 text-lg font-medium">Codeforces activity</h2>
        <CodeforcesActivitySection />
        <div className="mt-3">
          <CodeforcesUpcomingContests />
        </div>
      </div>
      <div className="md:col-span-2">
        <h2 className="mb-3 text-lg font-medium">LeetCode rating</h2>
        <LeetcodeRatingChart />
      </div>
      <div className="md:col-span-2">
        <h2 className="mb-3 text-lg font-medium">LeetCode activity</h2>
        <LeetcodeActivitySection />
      </div>
    </section>
  );
}