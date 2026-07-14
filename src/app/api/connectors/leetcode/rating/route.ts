import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { IntegrationSetting } from '@/models/integration-setting';
import {
  fetchContestRanking,
  fetchContestHistory,
  fetchMatchedUser,
  parseSubmissionCalendar,
  LeetcodeClientError
} from '@/connectors/leetcode/client';
import { computeStats, toRatingPoints, type RatingPoint } from '@/connectors/leetcode/stats';
import { deriveLeetcodeStreakAttention } from '@/connectors/leetcode/streak-attention';

export async function GET() {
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

    const [ranking, history, matchedUser] = await Promise.all([
      fetchContestRanking(handle),
      fetchContestHistory(handle),
      fetchMatchedUser(handle)
    ]);

    const points: RatingPoint[] = toRatingPoints(history);
    const stats = computeStats(
      history,
      matchedUser?.submitStatsGlobal?.acSubmissionNum ?? [],
      ranking,
      matchedUser?.userCalendar?.totalActiveDays ?? null
    );

    // Derive streak-at-risk attention if yesterday had 0 submissions. Non-blocking.
    if (matchedUser?.submissionCalendar) {
      const calendar = parseSubmissionCalendar(matchedUser.submissionCalendar);
      await deriveLeetcodeStreakAttention(actor.tenantId, calendar).catch((error) => {
        console.error('[leetcode] failed to derive streak attention', error);
      });
    }

    return NextResponse.json({
      handle,
      points,
      stats
    });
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
