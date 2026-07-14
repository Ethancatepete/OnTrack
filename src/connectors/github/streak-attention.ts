import { AttentionItem } from '@/models/attention-item';
import { createNotification } from '@/features/notifications/create-notification';
import type { ContributionCalendar } from './contributions';

/**
 * If yesterday (UTC) had 0 contributions, upsert a streak-at-risk attention item
 * and notification. Idempotent via dedupeKey `github-streak:missing-day:{YYYY-MM-DD}`.
 * Returns the attention item if one was upserted, null otherwise.
 */
export async function deriveStreakAttention(
  tenantId: string,
  calendar: ContributionCalendar
): Promise<{ created: boolean; reason: string | null }> {
  const yesterdayUtc = new Date();
  yesterdayUtc.setUTCDate(yesterdayUtc.getUTCDate() - 1);
  const yesterdayKey = yesterdayUtc.toISOString().slice(0, 10);

  const yesterday = calendar.days.find((d) => d.date === yesterdayKey);
  if (!yesterday || yesterday.count > 0) {
    return { created: false, reason: null };
  }

  const dedupeKey = `github-streak:missing-day:${yesterdayKey}`;
  const reason = `No GitHub contributions yesterday (${yesterdayKey}). Streak broken.`;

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

  // created === true only if this is a brand-new document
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
