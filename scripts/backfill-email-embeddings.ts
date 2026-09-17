import { connectToDatabase, disconnectFromDatabase } from '../src/lib/db/mongodb';
import { loadEnv } from '../src/lib/env';
import { Email } from '../src/models/email';
import { indexEmails, type EmailLean } from '../src/features/rag/index-email';

/**
 * Idempotent backfill: embeds every stored email that has a body but no
 * Chroma entry yet (the indexedAt ledger), in batches of 50, grouped by
 * tenant. Safe to run anytime — already-indexed emails are skipped by the
 * query and Chroma upserts by gmailId. Note: pre-feature emails never gain
 * bodyText retroactively (the poller only fetches new mail), so they stay
 * outside the index until a historical re-fetch exists.
 */

const BATCH_SIZE = 50;

type BackfillDoc = EmailLean & { tenantId: string };

async function main() {
  loadEnv();
  await connectToDatabase();

  const pending = await Email.countDocuments({ bodyText: { $ne: '' }, indexedAt: null });
  console.log(`[rag:backfill] ${pending} unindexed emails with bodies`);

  let indexed = 0;

  // Each successful batch sets indexedAt, so the query advances naturally.
  // A batch that entirely fails would re-fetch the same documents, so we
  // stop instead of looping forever — rerun the script after fixing the
  // underlying problem.
  for (;;) {
    const batch = (await Email.find({ bodyText: { $ne: '' }, indexedAt: null })
      .sort({ receivedAt: 1 })
      .limit(BATCH_SIZE)
      .lean()) as BackfillDoc[];

    if (batch.length === 0) break;

    const byTenant = new Map<string, EmailLean[]>();
    for (const doc of batch) {
      const list = byTenant.get(doc.tenantId) ?? [];
      list.push(doc);
      byTenant.set(doc.tenantId, list);
    }

    let succeeded = 0;
    for (const [tenantId, emails] of byTenant) {
      try {
        await indexEmails(tenantId, emails);
        succeeded += emails.length;
        console.log(`[rag:backfill] tenant=${tenantId} indexed ${emails.length} emails`);
      } catch (error) {
        console.error(`[rag:backfill] tenant=${tenantId} batch failed`, error);
      }
    }
    indexed += succeeded;

    if (succeeded === 0) {
      console.error('[rag:backfill] no progress in this batch — stopping to avoid a retry loop');
      break;
    }
  }

  console.log(`[rag:backfill] done: ${indexed} indexed, ${pending - indexed} left unindexed`);
  await disconnectFromDatabase();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
