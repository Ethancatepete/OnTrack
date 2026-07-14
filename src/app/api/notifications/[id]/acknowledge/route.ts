import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { Notification } from '@/models/notification';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await context.params;
    const updated = await Notification.findOneAndUpdate(
      { _id: id, tenantId: actor.tenantId, status: { $in: ['new', 'seen'] } },
      { $set: { status: 'acknowledged', acknowledgedAt: new Date() } },
      { new: true }
    );
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ id: updated._id.toString(), status: updated.status });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}