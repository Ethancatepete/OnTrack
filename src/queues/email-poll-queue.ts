import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const emailPollQueue = new Queue('email-poll', { connection: redisConnection });

export async function registerEmailPollSchedule(): Promise<void> {
  await emailPollQueue.add(
    'poll',
    {},
    {
      repeat: { every: 60 * 1000 }, // 1 minute
      jobId: 'email-poll-recurring'
    }
  );
}
