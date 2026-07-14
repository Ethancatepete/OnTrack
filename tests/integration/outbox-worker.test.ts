import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { Task } from '@/models/task';
import { OutboxEvent } from '@/models/outbox-event';
import { AttentionItem } from '@/models/attention-item';
import { Notification } from '@/models/notification';
import { processOutboxEvent } from '@/workers/outbox-worker';

const tenantId = 'tenant-worker-test';

beforeAll(async () => {
  await connectToDatabase();
  await Task.deleteMany({ tenantId });
  await OutboxEvent.deleteMany({ tenantId });
  await AttentionItem.deleteMany({ tenantId });
  await Notification.deleteMany({ tenantId });
});
afterAll(disconnectFromDatabase);

async function seedTaskCreatedOutboxEvent(overrides: { dueAt: Date }) {
  const task = await Task.create({
    tenantId,
    externalId: `ext-${Math.random()}`,
    title: 'Overdue homework',
    dueAt: overrides.dueAt,
    status: 'open',
    source: 'manual',
    createdByUserId: 'user-test'
  });
  const event = await OutboxEvent.create({
    tenantId,
    type: 'task.created',
    aggregateId: task._id.toString(),
    payload: { taskId: task._id.toString() },
    status: 'pending'
  });
  return { task, event };
}

describe('processOutboxEvent', () => {
  test('reprocessing one task-created event creates one attention item and one notification', async () => {
    const past = new Date(Date.now() - 60 * 60 * 1000);
    const { event } = await seedTaskCreatedOutboxEvent({ dueAt: past });
    const eventId = event._id.toString();

    await processOutboxEvent(eventId);
    await processOutboxEvent(eventId);

    expect(await AttentionItem.countDocuments({ tenantId })).toBe(1);
    expect(await Notification.countDocuments({ tenantId })).toBe(1);
  });
});