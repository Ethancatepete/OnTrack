import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { IntegrationSetting } from '@/models/integration-setting';
import {
  fetchUserInfo,
  fetchRatingHistory,
  fetchSubmissions,
  CodeforcesClientError
} from '@/connectors/codeforces/client';
import { computeStats, toRatingPoints, type RatingPoint } from '@/connectors/codeforces/stats';
import { deriveCodeforcesStreakAttention } from '@/connectors/codeforces/streak-attention';

export async function GET() {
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

    // Submissions are fetched here only to compute aggregate stats (solved count,
    // rating ups/downs, AC streaks). Activity calendar is served by /activity route.
    const [userInfo, history, submissions] = await Promise.all([
      fetchUserInfo(handle),
      fetchRatingHistory(handle),
      fetchSubmissions(handle, 1000)
    ]);

    const points: RatingPoint[] = toRatingPoints(history);
    const stats = computeStats(history, submissions);
    stats.rank = userInfo.rank ?? null;
    if (userInfo.maxRating !== undefined) stats.maxRating = userInfo.maxRating;
    if (userInfo.rating !== undefined) stats.currentRating = userInfo.rating;

    // Derive streak-at-risk attention if yesterday had 0 ACs. Non-blocking.
    await deriveCodeforcesStreakAttention(actor.tenantId, submissions).catch((error) => {
      console.error('[codeforces] failed to derive streak attention', error);
    });

    return NextResponse.json({
      handle,
      userInfo: {
        handle: userInfo.handle,
        organization: userInfo.organization,
        country: userInfo.country,
        contribution: userInfo.contribution
      },
      points,
      stats
    });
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
