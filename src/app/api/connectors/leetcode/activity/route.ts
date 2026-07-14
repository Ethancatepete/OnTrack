import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { IntegrationSetting } from '@/models/integration-setting';
import {
  fetchMatchedUser,
  parseSubmissionCalendar,
  LeetcodeClientError
} from '@/connectors/leetcode/client';
import { computeActivityCalendar } from '@/connectors/leetcode/activity';
import { deriveLeetcodeStreakAttention } from '@/connectors/leetcode/streak-attention';

export async function GET(request: Request) {
  try {
    const actor = await requireActor();
    const setting = await IntegrationSetting.findOne({
      tenantId: actor.tenantId,
      provider: 'leetcode'
    }).lean();
    const handle = setting?.config?.handle;
    if (!handle) {
      return NextResponse.json({ error: 'No LeetCode handle stored' }, { status: 404 });
    }

    const url = new URL(request.url);
    const yearParam = url.searchParams.get('year');
    const year = yearParam ? Number.parseInt(yearParam, 10) : undefined;
    if (year !== undefined && (!Number.isFinite(year) || year < 2008 || year > new Date().getUTCFullYear())) {
      return NextResponse.json({ error: 'Invalid year' }, { status: 400 });
    }

    const matchedUser = await fetchMatchedUser(handle);
    if (!matchedUser?.submissionCalendar) {
      return NextResponse.json({ handle, days: [], totalSubmissions: 0, currentStreak: 0, longestStreak: 0 });
    }
    const calendar = parseSubmissionCalendar(matchedUser.submissionCalendar);
    const activity = computeActivityCalendar(calendar, new Date(), year);

    // Derive streak-at-risk attention only for the rolling view.
    if (year === undefined) {
      await deriveLeetcodeStreakAttention(actor.tenantId, calendar).catch((error) => {
        console.error('[leetcode-activity] failed to derive streak attention', error);
      });
    }

    return NextResponse.json({ handle, ...activity });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (error instanceof LeetcodeClientError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
