import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { Notification } from '@/models/notification';
import { AttentionItem } from '@/models/attention-item';

export async function GET() {
  try {
    const actor = await requireActor();
    const notifications = await Notification.find({ tenantId: actor.tenantId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const attention = await AttentionItem.find({ tenantId: actor.tenantId, status: 'active' })
      .sort({ priority: 1, createdAt: -1 })
      .limit(50)
      .lean();
    return NextResponse.json({ notifications, attention });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}