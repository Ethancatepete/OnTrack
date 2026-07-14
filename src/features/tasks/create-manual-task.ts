import { inTransaction } from '@/lib/db/transaction';
import { Task } from '@/models/task';
import { AuditEvent } from '@/models/audit-event';
import { OutboxEvent } from '@/models/outbox-event';
import { enqueueOutboxEvent } from '@/queues/outbox-queue';
import type { CreateManualTaskInput } from './task-schema';

export type Actor = { tenantId: string; userId: string };

export async function createManualTask(actor: Actor, input: CreateManualTaskInput) {
  const { task, outboxEventId } = await inTransaction(async (session) => {
    const [created] = await Task.create(
      [
        {
          tenantId: actor.tenantId,
          externalId: crypto.randomUUID(),
          title: input.title,
          dueAt: new Date(input.dueAt),
          status: 'open',
          source: 'manual',
          sourceUrl: input.sourceUrl,
          notes: input.notes,
          createdByUserId: actor.userId
        }
      ],
      { session }
    );
    await AuditEvent.create(
      [
        {
          tenantId: actor.tenantId,
          actorUserId: actor.userId,
          action: 'task.created',
          entityId: created._id.toString(),
          entityType: 'task',
          payload: { title: input.title, dueAt: input.dueAt }
        }
      ],
      { session }
    );
    const [outboxEvent] = await OutboxEvent.create(
      [
        {
          tenantId: actor.tenantId,
          type: 'task.created',
          aggregateId: created._id.toString(),
          payload: { taskId: created._id.toString() }
        }
      ],
      { session }
    );
    return { task: created, outboxEventId: outboxEvent._id.toString() };
  });
  await enqueueOutboxEvent(outboxEventId).catch((error) => {
    console.error('[createManualTask] failed to enqueue outbox event', error);
  });
  return task;
}