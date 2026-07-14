import { expect, test } from 'vitest';
import { decryptSecret, encryptSecret } from '@/lib/crypto/secrets';

const key = Buffer.alloc(32, 7).toString('base64');

test('encrypts a secret without retaining plaintext and decrypts it with the same key', () => {
  const encrypted = encryptSecret('canvas-token', key);
  expect(encrypted.ciphertext).not.toContain('canvas-token');
  expect(decryptSecret(encrypted, key)).toBe('canvas-token');
});

test('decryption fails with a tampered ciphertext', () => {
  const encrypted = encryptSecret('canvas-token', key);
  const tampered = { ...encrypted, ciphertext: Buffer.alloc(12, 1).toString('base64') };
  expect(() => decryptSecret(tampered, key)).toThrow();
});