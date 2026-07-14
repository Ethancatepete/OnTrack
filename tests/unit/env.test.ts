import { describe, expect, test } from 'vitest';
import { parseEnv } from '@/lib/env';

const validEnv = {
  MONGODB_URI: 'mongodb://localhost:27017/towin?replicaSet=rs0',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'a'.repeat(32),
  ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
  AUTH_TRUST_HOST: 'true'
};

describe('parseEnv', () => {
  test('accepts valid local infrastructure configuration', () => {
    expect(parseEnv(validEnv)).toMatchObject({
      MONGODB_URI: validEnv.MONGODB_URI,
      REDIS_URL: validEnv.REDIS_URL,
      AUTH_SECRET: validEnv.AUTH_SECRET,
      ENCRYPTION_KEY: validEnv.ENCRYPTION_KEY
    });
  });

  test('rejects a missing encryption key', () => {
    expect(() => parseEnv({ ...validEnv, ENCRYPTION_KEY: undefined })).toThrow('ENCRYPTION_KEY');
  });

  test('rejects a short auth secret', () => {
    expect(() => parseEnv({ ...validEnv, AUTH_SECRET: 'short' })).toThrow('AUTH_SECRET');
  });
});