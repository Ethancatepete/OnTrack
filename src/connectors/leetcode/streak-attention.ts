import { AttentionItem } from '@/models/attention-item';
import { createNotification } from '@/features/notifications/create-notification';
import type { ParsedCalendar } from './client';

/**
 * If yesterday (UTC) had no LeetCode submissions, upsert a streak-at-risk
 * attention item and notification. Idempotent via dedupeKey `leetcode:missing-day:{YYYY-MM-DD}`.
 * Mirrors the GitHub/Codeforces streak-at-risk pattern.
 */
export async function deriveLeetcodeStreakAttention(
  tenantId: string,
  calendar: ParsedCalendar
): Promise<{ created: boolean; reason: string | null }> {
  const yesterdayUtc = new Date();
  yesterdayUtc.setUTCDate(yesterdayUtc.getUTCDate() - 1);
  const yesterdayKey = yesterdayUtc.toISOString().slice(0, 10);

  const yesterdayCount = calendar.get(yesterdayKey) ?? 0;
  if (yesterdayCount > 0) {
    return { created: false, reason: null };
  }

  const dedupeKey = `leetcode:missing-day:${yesterdayKey}`;
  const reason = `No LeetCode submissions yesterday (${yesterdayKey}). Streak broken.`;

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
