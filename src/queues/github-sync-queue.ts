import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const githubSyncQueue = new Queue('github-sync', { connection: redisConnection });

export async function registerGitHubSyncSchedule(): Promise<void> {
  await githubSyncQueue.add(
    'sync',
    {},
    {
      repeat: { every: 10 * 60 * 1000 },
      jobId: 'github-sync-recurring'
    }
  );
}