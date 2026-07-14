import { Notification } from '@/models/notification';

type CreateNotificationInput = {
  tenantId: string;
  attentionItemId: string;
  dedupeKey: string;
  kind: string;
  message: string;
};

export async function createNotification(input: CreateNotificationInput) {
  return Notification.findOneAndUpdate(
    { tenantId: input.tenantId, dedupeKey: input.dedupeKey },
    { $setOnInsert: { ...input, status: 'new' } },
    { upsert: true, new: true }
  );
}