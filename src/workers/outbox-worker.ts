import { Worker } from 'bullmq';
import { AttentionItem } from '@/models/attention-item';
import { OutboxEvent } from '@/models/outbox-event';
import { Task } from '@/models/task';
import { createNotification } from '@/features/notifications/create-notification';
import { deriveTaskAttention } from '@/features/attention/derive-attention';
import { redisConnection } from '@/queues/connection';
import { connectToDatabase } from '@/lib/db/mongodb';
import { loadEnv } from '@/lib/env';

loadEnv();
connectToDatabase().catch((error) => {
  console.error('[outbox-worker] failed to connect to MongoDB', error);
  process.exit(1);
});

export async function processOutboxEvent(eventId: string): Promise<void> {
  const event = await OutboxEvent.findOneAndUpdate(
    { _id: eventId, status: { $in: ['pending', 'processing'] } },
    { $set: { status: 'processing' } },
    { new: true }
  );
  if (!event || event.type !== 'task.created') return;
  const task = await Task.findOne({ _id: event.aggregateId, tenantId: event.tenantId });
  if (!task) {
    await OutboxEvent.updateOne({ _id: event._id }, { $set: { status: 'processed' } });
    return;
  }
  const derived = deriveTaskAttention(task, new Date());
  if (derived) {
    const attention = await AttentionItem.findOneAndUpdate(
      { tenantId: event.tenantId, dedupeKey: derived.dedupeKey },
      {
        $set: {
          tenantId: event.tenantId,
          taskId: task._id.toString(),
          severity: derived.severity,
          priority: derived.priority,
          reason: derived.reason,
          status: 'active'
        }
      },
      { upsert: true, new: true }
    );
    await createNotification({
      tenantId: event.tenantId,
      attentionItemId: attention._id.toString(),
      dedupeKey: derived.dedupeKey,
      kind: derived.severity,
      message: derived.reason
    });
  }
  await OutboxEvent.updateOne({ _id: event._id }, { $set: { status: 'processed' } });
}

export const outboxWorker = new Worker(
  'outbox',
  async (job) => processOutboxEvent(job.data.eventId),
  { connection: redisConnection }
);