import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { createManualTask } from '@/features/tasks/create-manual-task';
import { AuditEvent } from '@/models/audit-event';
import { OutboxEvent } from '@/models/outbox-event';
import { Task } from '@/models/task';

beforeAll(async () => {
  await connectToDatabase();
  await Task.deleteMany({});
  await AuditEvent.deleteMany({});
  await OutboxEvent.deleteMany({});
});
afterAll(disconnectFromDatabase);

describe('createManualTask', () => {
  test('creates the task, audit record, and outbox event for the same tenant', async () => {
    const task = await createManualTask(
      { tenantId: 'tenant-a', userId: 'user-a' },
      { title: 'Read chapter', dueAt: '2030-01-15T12:00:00.000Z' }
    );
    expect(task.tenantId).toBe('tenant-a');
    expect(task.source).toBe('manual');
    await expect(
      AuditEvent.exists({ tenantId: 'tenant-a', entityId: task._id.toString(), action: 'task.created' })
    ).resolves.toBeTruthy();
    await expect(
      OutboxEvent.exists({ tenantId: 'tenant-a', aggregateId: task._id.toString(), type: 'task.created' })
    ).resolves.toBeTruthy();
  });
});