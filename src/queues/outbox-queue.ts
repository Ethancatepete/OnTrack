import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const outboxQueue = new Queue('outbox', { connection: redisConnection });

export async function enqueueOutboxEvent(eventId: string): Promise<void> {
  await outboxQueue.add(
    'process',
    { eventId },
    { jobId: `outbox:${eventId}`, removeOnComplete: 1000, removeOnFail: 1000 }
  );
}