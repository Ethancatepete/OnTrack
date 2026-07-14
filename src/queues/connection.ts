import IORedis from 'ioredis';
import { loadEnv } from '@/lib/env';

export const redisConnection = new IORedis(loadEnv().REDIS_URL, { maxRetriesPerRequest: null });