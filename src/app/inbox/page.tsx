import { auth } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db/mongodb';
import { Notification } from '@/models/notification';
import { NotificationList, type NotificationView } from '@/components/notifications/notification-list';
import { DashboardHeader } from '@/components/shell/dashboard-header';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)?.tenantId;

  if (!tenantId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <DashboardHeader authenticated={false} />
        <section>
          <h2 className="text-lg font-medium">Sign in</h2>
          <p className="mt-2 text-sm text-slate-600">You must be signed in to view your inbox.</p>
        </section>
      </div>
    );
  }

  await connectToDatabase();
  const notifications = await Notification.find({ tenantId }).sort({ createdAt: -1 }).limit(100).lean();

  const view: NotificationView[] = notifications.map((n) => ({
    _id: n._id.toString(),
    kind: n.kind,
    message: n.message,
    status: n.status,
    createdAt: n.createdAt instanceof Date ? n.createdAt.toISOString() : new Date(n.createdAt).toISOString()
  }));

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <DashboardHeader authenticated={true} />
      <section>
        <h2 className="mb-3 text-lg font-medium">Inbox</h2>
        <NotificationList initialNotifications={view} />
      </section>
    </div>
  );
}