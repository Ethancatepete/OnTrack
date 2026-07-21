import { type NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { requireActor } from '@/lib/auth/authorization';
import { connectToDatabase } from '@/lib/db/mongodb';
import { Email } from '@/models/email';
import { AttentionItem } from '@/models/attention-item';

export async function POST(request: NextRequest) {
  try {
    const actor = await requireActor();
    const body = await request.json().catch(() => ({}));
    const emailId = typeof body.emailId === 'string' ? body.emailId : null;
    if (!emailId) {
      return NextResponse.json({ error: 'Missing emailId' }, { status: 400 });
    }
    if (!Types.ObjectId.isValid(emailId)) {
      return NextResponse.json({ error: 'Invalid emailId format' }, { status: 400 });
    }

    await connectToDatabase();
    const result = await Email.findOneAndUpdate(
      { _id: emailId, tenantId: actor.tenantId },
      { $set: { acknowledgedAt: new Date() } },
      { new: true }
    );
    if (!result) {
      return NextResponse.json({ error: 'Email not found' }, { status: 404 });
    }

    await AttentionItem.findOneAndUpdate(
      { tenantId: actor.tenantId, dedupeKey: `email:unacknowledged:${result.gmailId}` },
      { $set: { status: 'resolved' } }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Don't leak internal error details to client
    console.error('[acknowledge] error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
