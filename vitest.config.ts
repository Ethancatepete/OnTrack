import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    env: {
      MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
      REDIS_URL: 'redis://localhost:6379',
      AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
      ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64')
    }
  }
});