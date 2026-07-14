import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { IntegrationSetting } from '@/models/integration-setting';
import {
  fetchSubmissions,
  CodeforcesClientError
} from '@/connectors/codeforces/client';
import { computeActivityCalendar } from '@/connectors/codeforces/activity';
import { deriveCodeforcesStreakAttention } from '@/connectors/codeforces/streak-attention';

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    const setting = await IntegrationSetting.findOne({
      tenantId: actor.tenantId,
      provider: 'codeforces'
    }).lean();
    const handle = setting?.config?.handle;
    if (!handle) {
      return NextResponse.json({ error: 'No Codeforces handle stored' }, { status: 404 });
    }

    const url = new URL(request.url);
    const yearParam = url.searchParams.get('year');
    const year = yearParam ? Number.parseInt(yearParam, 10) : undefined;
    if (year !== undefined && (!Number.isFinite(year) || year < 2008 || year > new Date().getUTCFullYear())) {
      return NextResponse.json({ error: 'Invalid year' }, { status: 400 });
    }

    // Fetch 5000 submissions (Codeforces API max per request) — enough to cover
    // even the most active year. The activity computation filters by date window.
    const submissions = await fetchSubmissions(handle, 5000);
    const activity = computeActivityCalendar(submissions, new Date(), year);

    // Derive streak-at-risk attention only for the rolling view (no year param).
    if (year === undefined) {
      await deriveCodeforcesStreakAttention(actor.tenantId, submissions).catch((error) => {
        console.error('[codeforces-activity] failed to derive streak attention', error);
      });
    }

    return NextResponse.json({ handle, ...activity });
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
