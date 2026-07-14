import { inTransaction } from '@/lib/db/transaction';
import { loadEnv } from '@/lib/env';
import { decryptSecret, type EncryptedSecret } from '@/lib/crypto/secrets';
import { Task } from '@/models/task';
import { OutboxEvent } from '@/models/outbox-event';
import { IntegrationCredential } from '@/models/integration-credential';
import { enqueueOutboxEvent } from '@/queues/outbox-queue';
import { fetchInvolvedIssues, fetchAuthenticatedUserLogin, type GitHubIssue } from './client';

export type IngestResult = { ingested: number; unchanged: number; errors: string[] };

export type CreateGitHubTaskInput = {
  externalId: string;
  title: string;
  dueAt: Date | null;
  sourceUrl: string;
};

export function deriveTaskInput(issue: GitHubIssue): CreateGitHubTaskInput {
  const prefix = issue.kind === 'pr' ? '[PR] ' : '';
  return {
    externalId: `${issue.repoFullName}#${issue.number}`,
    title: `${prefix}${issue.title}`,
    dueAt: issue.milestoneDueAt,
    sourceUrl: issue.url
  };
}

async function loadDecryptedPat(tenantId: string): Promise<string | null> {
  const cred = await IntegrationCredential.findOne({ tenantId, provider: 'github' }).lean();
  if (!cred) return null;
  return decryptSecret(
    { ciphertext: cred.ciphertext, iv: cred.iv, tag: cred.tag } satisfies EncryptedSecret,
    loadEnv().ENCRYPTION_KEY
  );
}

export async function ingestGitHubIssues(actor: { tenantId: string; userId: string }): Promise<IngestResult> {
  const token = await loadDecryptedPat(actor.tenantId);
  if (!token) {
    return { ingested: 0, unchanged: 0, errors: ['No GitHub credential stored for this tenant'] };
  }

  let username: string;
  let issues: GitHubIssue[];
  try {
    username = await fetchAuthenticatedUserLogin(token);
    issues = await fetchInvolvedIssues(token, username);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ingested: 0, unchanged: 0, errors: [message] };
  }

  const inputs = issues.map(deriveTaskInput);
  const newOutboxEventIds: string[] = [];

  for (const input of inputs) {
    const outboxEventId = await inTransaction(async (session) => {
      const existing = await Task.findOne({ tenantId: actor.tenantId, externalId: input.externalId }).session(session);
      if (existing) return null;

      const [created] = await Task.create(
        [
          {
            tenantId: actor.tenantId,
            externalId: input.externalId,
            title: input.title,
            dueAt: input.dueAt,
            status: 'open',
            source: 'github',
            sourceUrl: input.sourceUrl,
            createdByUserId: actor.userId
          }
        ],
        { session }
      );
      const [event] = await OutboxEvent.create(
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
      return event._id.toString();
    });
    if (outboxEventId) newOutboxEventIds.push(outboxEventId);
  }

  for (const eventId of newOutboxEventIds) {
    await enqueueOutboxEvent(eventId).catch((error) => {
      console.error('[ingestGitHubIssues] failed to enqueue outbox event', eventId, error);
    });
  }

  return { ingested: newOutboxEventIds.length, unchanged: inputs.length - newOutboxEventIds.length, errors: [] };
}