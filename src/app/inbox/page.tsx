import Link from 'next/link';
import { auth } from '@/lib/auth';
import { connectToDatabase } from '@/lib/db/mongodb';
import { Notification } from '@/models/notification';
import { NotificationList, type NotificationView } from '@/components/notifications/notification-list';
import { EmailPanel } from '@/components/connectors/email-panel';
import { DashboardHeader } from '@/components/shell/dashboard-header';
import { Reveal } from '@/components/ui/reveal';
import { buttonClasses } from '@/components/ui/button';

export const dynamic = 'force-dynamic';

export default async function InboxPage() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)?.tenantId;

  if (!tenantId) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6">
        <DashboardHeader authenticated={false} />
        <section className="py-16 text-center">
          <h1 className="font-display text-3xl tracking-tight text-bone">Sign in</h1>
          <p className="mt-2 text-sm text-ash">You must be signed in to view your inbox.</p>
          <Link href="/sign-in" className={`${buttonClasses()} mt-5`}>
            Sign in
          </Link>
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
    <div className="mx-auto max-w-4xl px-4 py-6">
      <DashboardHeader authenticated={true} />

      <div className="flex flex-col gap-10 pb-16">
        <Reveal as="section">
          <h1 className="font-display mb-4 text-3xl tracking-tight text-bone">Inbox</h1>
          <EmailPanel />
        </Reveal>

        <Reveal as="section" delay={1}>
          <h2 className="mb-3 font-display text-2xl tracking-tight text-bone">Notifications</h2>
          <NotificationList initialNotifications={view} />
        </Reveal>
      </div>
    </div>
  );
}
