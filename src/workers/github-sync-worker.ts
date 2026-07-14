import { Worker } from 'bullmq';
import { connectToDatabase } from '@/lib/db/mongodb';
import { loadEnv } from '@/lib/env';
import { redisConnection } from '@/queues/connection';
import { registerGitHubSyncSchedule } from '@/queues/github-sync-queue';
import { IntegrationCredential } from '@/models/integration-credential';
import { Membership } from '@/models/membership';
import { ingestGitHubIssues } from '@/connectors/github/ingest';

loadEnv();
connectToDatabase().catch((error) => {
  console.error('[github-sync-worker] failed to connect to MongoDB', error);
  process.exit(1);
});

async function ingestForAllTenants(): Promise<void> {
  const creds = await IntegrationCredential.find({ provider: 'github' }).lean();
  for (const cred of creds) {
    const ownerMembership = await Membership.findOne({ tenantId: cred.tenantId, role: 'owner' }).lean();
    if (!ownerMembership) continue;
    const result = await ingestGitHubIssues({ tenantId: cred.tenantId, userId: ownerMembership.userId });
    console.log(`[github-sync] tenant=${cred.tenantId} ingested=${result.ingested} unchanged=${result.unchanged} errors=${result.errors.length}`);
  }
}

export const githubSyncWorker = new Worker(
  'github-sync',
  async () => {
    await ingestForAllTenants();
  },
  { connection: redisConnection }
);

registerGitHubSyncSchedule().catch((error) => {
  console.error('[github-sync-worker] failed to register repeatable schedule', error);
});

githubSyncWorker.on('failed', (job, error) => {
  console.error('[github-sync-worker] job failed', job?.id, error);
});

console.log('[github-sync-worker] running, polling every 10 minutes');