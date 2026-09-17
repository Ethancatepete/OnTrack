import { Worker } from 'bullmq';
import { connectToDatabase } from '@/lib/db/mongodb';
import { loadEnv } from '@/lib/env';
import { redisConnection } from '@/queues/connection';
import { registerEmailPollSchedule } from '@/queues/email-poll-queue';
import { IntegrationCredential } from '@/models/integration-credential';
import { Email } from '@/models/email';
import { AttentionItem } from '@/models/attention-item';
import { fetchUnreadEmailsSince, GmailClientError } from '@/connectors/email/gmail-client';
import { classifyEmail } from '@/connectors/email/classifier';
import { indexEmails } from '@/features/rag/index-email';

loadEnv();
connectToDatabase().catch((error) => {
  console.error('[email-poller] failed to connect to MongoDB', error);
  process.exit(1);
});

const POLL_LOOKBACK_MS = 24 * 60 * 60 * 1000; // 24 hours (temporarily extended for testing)
const STALE_UNACK_MS = 2 * 60 * 60 * 1000;

async function pollForTenant(tenantId: string): Promise<{ ingested: number; errors: number }> {
  const since = Date.now() - POLL_LOOKBACK_MS;
  console.log(`[email-poller] tenant=${tenantId} polling for emails since ${new Date(since).toISOString()}`);
  let fetched;
  try {
    fetched = await fetchUnreadEmailsSince(tenantId, since);
  } catch (error) {
    if (error instanceof GmailClientError) {
      console.warn(`[email-poller] tenant=${tenantId} skipped: ${error.message}`);
      return { ingested: 0, errors: 0 };
    }
    throw error;
  }

  console.log(`[email-poller] tenant=${tenantId} fetched ${fetched.length} emails, classifying...`);

  let ingested = 0;
  let errors = 0;

  for (const email of fetched) {
    try {
      const existing = await Email.findOne({ tenantId, gmailId: email.gmailId }).lean();
      if (existing) continue;

      const classification = await classifyEmail(email);

      const saved = await Email.create({
        tenantId,
        gmailId: email.gmailId,
        threadId: email.threadId,
        sender: email.sender,
        senderDomain: email.senderDomain,
        subject: email.subject.slice(0, 500),
        snippet: email.snippet.slice(0, 1000),
        bodyText: email.bodyText.slice(0, 50000),
        receivedAt: email.receivedAt,
        classification: classification.label,
        classificationReason: classification.reason,
        acknowledgedAt: null
      });
      ingested += 1;

      // Embed into the tenant's Chroma collection — non-blocking: an
      // Ollama/Chroma failure must never fail the poll. indexedAt stays
      // null and rag:backfill is the recovery path.
      void indexEmails(tenantId, [saved]).catch((error) => {
        console.warn(
          `[email-poller] tenant=${tenantId} gmailId=${email.gmailId} embedding deferred to rag:backfill`,
          error
        );
      });
    } catch (error) {
      errors += 1;
      console.error(`[email-poller] tenant=${tenantId} gmailId=${email.gmailId} error`, error);
    }
  }

  return { ingested, errors };
}

async function flagStaleUnacknowledged(): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_UNACK_MS);
  const stale = await Email.find({
    classification: 'IMPORTANT',
    acknowledgedAt: null,
    receivedAt: { $lt: cutoff }
  }).lean();

  for (const email of stale) {
    const dedupeKey = `email:unacknowledged:${email.gmailId}`;
    // Bound reason to schema maxlength (400 chars) to prevent validation errors on future save().
    const boundedSender = email.sender.slice(0, 200);
    const boundedSubject = email.subject.slice(0, 100);
    const reason = `Unread important email from ${boundedSender}: "${boundedSubject}"`.slice(0, 400);
    await AttentionItem.findOneAndUpdate(
      { tenantId: email.tenantId, dedupeKey },
      {
        $set: {
          severity: 'info',
          priority: 5,
          reason,
          status: 'active'
        }
      },
      { upsert: true }
    );
  }
}

async function pollAllTenants(): Promise<void> {
  const creds = await IntegrationCredential.find({ provider: 'google' }).lean();
  for (const cred of creds) {
    try {
      const result = await pollForTenant(cred.tenantId);
      console.log(`[email-poller] tenant=${cred.tenantId} ingested=${result.ingested} errors=${result.errors}`);
    } catch (error) {
      // Isolate tenant failures: log and continue to next tenant.
      // Crypto decrypt errors, Gmail API errors, etc. should not abort the entire poll.
      console.error(`[email-poller] tenant=${cred.tenantId} FAILED, skipping`, error);
    }
  }
  await flagStaleUnacknowledged();
}

export const emailPollerWorker = new Worker(
  'email-poll',
  async () => {
    await pollAllTenants();
  },
  { connection: redisConnection }
);

registerEmailPollSchedule().catch((error) => {
  console.error('[email-poller] failed to register repeatable schedule', error);
});

emailPollerWorker.on('failed', (job, error) => {
  console.error('[email-poller] job failed', job?.id, error);
});

console.log('[email-poller] running, polling every 1 minute');
