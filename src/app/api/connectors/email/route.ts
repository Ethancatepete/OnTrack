import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { connectToDatabase } from '@/lib/db/mongodb';
import { Email } from '@/models/email';
import { IntegrationCredential } from '@/models/integration-credential';

export async function GET() {
  try {
    const actor = await requireActor();
    await connectToDatabase();

    const connected = await IntegrationCredential.exists({ tenantId: actor.tenantId, provider: 'google' });

    const emails = await Email.find({
      tenantId: actor.tenantId,
      classification: 'IMPORTANT',
      acknowledgedAt: null
    })
      .sort({ receivedAt: -1 })
      .limit(20)
      .lean();

    return NextResponse.json({
      connected: Boolean(connected),
      emails: emails.map((e) => ({
        id: e._id.toString(),
        gmailId: e.gmailId,
        sender: e.sender,
        senderDomain: e.senderDomain,
        subject: e.subject,
        snippet: e.snippet,
        receivedAt: e.receivedAt,
        classificationReason: e.classificationReason
      }))
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
