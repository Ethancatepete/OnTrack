import { AttentionItem } from '@/models/attention-item';
import { createNotification } from '@/features/notifications/create-notification';
import type { CodeforcesSubmission } from './client';

/**
 * If yesterday (UTC) had no accepted Codeforces submissions, upsert a streak-at-risk
 * attention item and notification. Idempotent via dedupeKey `codeforces-ac:missing-day:{YYYY-MM-DD}`.
 * Mirrors the GitHub streak-at-risk pattern.
 */
export async function deriveCodeforcesStreakAttention(
  tenantId: string,
  submissions: CodeforcesSubmission[]
): Promise<{ created: boolean; reason: string | null }> {
  const yesterdayUtc = new Date();
  yesterdayUtc.setUTCDate(yesterdayUtc.getUTCDate() - 1);
  const yesterdayKey = yesterdayUtc.toISOString().slice(0, 10);

  const hadAcYesterday = submissions.some(
    (s) => s.verdict === 'OK' &&
      new Date(s.creationTimeSeconds * 1000).toISOString().slice(0, 10) === yesterdayKey
  );
  if (hadAcYesterday) {
    return { created: false, reason: null };
  }

  const dedupeKey = `codeforces-ac:missing-day:${yesterdayKey}`;
  const reason = `No Codeforces AC yesterday (${yesterdayKey}). AC streak broken.`;

  const attention = await AttentionItem.findOneAndUpdate(
    { tenantId, dedupeKey },
    {
      $setOnInsert: {
        tenantId,
        severity: 'streak-at-risk',
        priority: 4,
        reason,
        status: 'active'
      }
    },
    { upsert: true, new: true }
  );

  const created = attention.createdAt?.getTime() === attention.updatedAt?.getTime();
  if (created) {
    await createNotification({
      tenantId,
      attentionItemId: attention._id.toString(),
      dedupeKey,
      kind: 'streak-at-risk',
      message: reason
    });
  }

  return { created, reason };
}
