import { afterAll, beforeAll, expect, test } from 'vitest';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { Task } from '@/models/task';
import { Notification } from '@/models/notification';

beforeAll(async () => {
  await connectToDatabase();
  await Task.deleteMany({});
  await Notification.deleteMany({});
});
afterAll(disconnectFromDatabase);

test('allows equal external IDs only in different tenants', async () => {
  const base = { externalId: 'same-id', title: 'A', dueAt: new Date('2030-01-01T09:00:00Z'), status: 'open', source: 'manual', createdByUserId: 'user-a' } as const;
  await Task.create([
    { tenantId: 'tenant-a', ...base },
    { tenantId: 'tenant-b', ...base, title: 'B' }
  ]);
  await expect(
    Task.create({ tenantId: 'tenant-a', ...base, title: 'Duplicate' })
  ).rejects.toThrow();
});

test('enforces unique notification dedupe keys per tenant', async () => {
  const shared = { attentionItemId: 'att-1', kind: 'overdue', message: 'Task overdue', status: 'new' } as const;
  await Notification.create([
    { tenantId: 'tenant-a', dedupeKey: 'k-1', ...shared },
    { tenantId: 'tenant-b', dedupeKey: 'k-1', ...shared }
  ]);
  await expect(
    Notification.create({ tenantId: 'tenant-a', dedupeKey: 'k-1', ...shared, message: 'dup' })
  ).rejects.toThrow();
});