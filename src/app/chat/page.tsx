import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { ChatWindow } from '@/components/chat/chat-window';
import { DashboardHeader } from '@/components/shell/dashboard-header';

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  const session = await auth();
  const tenantId = (session?.user as { tenantId?: string } | undefined)?.tenantId;

  if (!tenantId) redirect('/welcome');

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <DashboardHeader authenticated={true} />
      <ChatWindow />
    </div>
  );
}
