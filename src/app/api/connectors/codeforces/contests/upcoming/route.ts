import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { fetchUpcomingContests, CodeforcesClientError } from '@/connectors/codeforces/client';

export async function GET() {
  try {
    await requireActor();
    const contests = await fetchUpcomingContests();
    return NextResponse.json({ contests });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error instanceof CodeforcesClientError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
