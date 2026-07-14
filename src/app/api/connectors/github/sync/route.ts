import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { ingestGitHubIssues } from '@/connectors/github/ingest';

export async function POST() {
  try {
    const actor = await requireActor();
    const result = await ingestGitHubIssues({ tenantId: actor.tenantId, userId: actor.userId });
    if (result.errors.length > 0) {
      return NextResponse.json({ error: result.errors[0], ingested: result.ingested, unchanged: result.unchanged }, { status: 502 });
    }
    return NextResponse.json({ ingested: result.ingested, unchanged: result.unchanged });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}