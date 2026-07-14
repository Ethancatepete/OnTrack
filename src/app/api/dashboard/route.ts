import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { AttentionItem } from '@/models/attention-item';
import { Notification } from '@/models/notification';

export async function GET() {
  try {
    const actor = await requireActor();
    const [attention, notifications] = await Promise.all([
      AttentionItem.find({ tenantId: actor.tenantId, status: 'active' }).sort({ priority: 1, createdAt: -1 }).limit(50).lean(),
      Notification.find({ tenantId: actor.tenantId }).sort({ createdAt: -1 }).limit(100).lean()
    ]);
    return NextResponse.json({ attention, notifications });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}