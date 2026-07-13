# ToWin Foundation and Attention MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a private, single-user-first but SaaS-ready web dashboard with tenant-scoped manual tasks, an explainable attention queue, a canonical notification inbox, and a dependable MongoDB/Redis development deployment.

**Architecture:** A Next.js application owns authenticated request handling and tenant-scoped UI/API routes. MongoDB is the canonical state store and Redis/BullMQ runs a separate worker that converts durable outbox records into derived attention items and notifications. The initial vertical slice uses manual tasks only, so external connectors and agent runners can be added behind the same tenant, outbox, and audit boundaries in later plans.

**Tech Stack:** TypeScript, Next.js App Router, React, Tailwind CSS, MongoDB replica set, Mongoose, Redis, BullMQ, Zod, NextAuth/Auth.js credentials provider, Vitest, Playwright, Docker Compose.

---

## File structure

| Path | Responsibility |
|---|---|
| `package.json` | Application scripts and pinned runtime/development dependencies. |
| `compose.yaml` | Local MongoDB replica set and Redis services with persistent volumes. |
| `.env.example` | Names and safe development defaults for required environment variables. |
| `src/lib/env.ts` | Validates required environment variables once at process startup. |
| `src/lib/db/mongodb.ts` | Reuses a single Mongoose connection in development and creates request-safe connections in production. |
| `src/lib/db/transaction.ts` | Runs a MongoDB transaction and writes its matching outbox record atomically. |
| `src/lib/auth.ts` | Auth.js configuration and session callbacks that carry `userId`, `tenantId`, and role. |
| `src/lib/auth/authorization.ts` | Validates the server-side session and returns a tenant-scoped actor. |
| `src/lib/crypto/secrets.ts` | Encrypts future integration secrets with AES-256-GCM using a dedicated environment key. |
| `src/models/*.ts` | Tenant-aware Mongoose schemas and indexes. |
| `src/features/tasks/task-schema.ts` | Zod validation and types for creating a manual task. |
| `src/features/tasks/create-manual-task.ts` | Creates a task, audit event, and outbox event atomically. |
| `src/features/attention/derive-attention.ts` | Pure priority derivation from active manual tasks. |
| `src/features/notifications/create-notification.ts` | Idempotently persists the canonical inbox entry for an attention item. |
| `src/queues/connection.ts` | Redis connection used by BullMQ producer/worker. |
| `src/queues/outbox-queue.ts` | Enqueues deterministic outbox job IDs. |
| `src/workers/outbox-worker.ts` | Claims outbox events and derives attention/notifications. |
| `src/app/api/tasks/route.ts` | Authenticated task-create endpoint. |
| `src/app/api/notifications/[id]/acknowledge/route.ts` | Authenticated notification acknowledgement endpoint. |
| `src/app/(dashboard)/layout.tsx` | Server-side authenticated dashboard shell. |
| `src/app/(dashboard)/page.tsx` | Tenant-scoped attention view. |
| `src/app/(dashboard)/inbox/page.tsx` | Tenant-scoped canonical notification inbox. |
| `src/components/tasks/manual-task-form.tsx` | Accessible client form for creating manual tasks. |
| `src/components/attention/attention-list.tsx` | Renders priority, source, due state, and explanation. |
| `src/components/notifications/notification-list.tsx` | Renders and acknowledges inbox notifications. |
| `tests/unit/**/*.test.ts` | Fast pure-logic, schema, and crypto tests. |
| `tests/integration/**/*.test.ts` | MongoDB/Redis-backed tenant-boundary, transaction, worker, and API tests. |
| `tests/e2e/**/*.spec.ts` | Browser coverage for the manual-task-to-inbox vertical slice. |

## Task 1: Scaffold the application and test harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `postcss.config.mjs`
- Create: `tailwind.config.ts`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`
- Create: `src/app/globals.css`
- Create: `tests/unit/app-shell.test.tsx`
- Create: `.gitignore`

- [ ] **Step 1: Write the failing application-shell test**

```tsx
// tests/unit/app-shell.test.tsx
import { render, screen } from '@testing-library/react';
import HomePage from '@/app/page';

test('renders the ToWin product name', () => {
  render(<HomePage />);
  expect(screen.getByRole('heading', { name: 'ToWin' })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the test to verify it fails because the app files and test configuration do not exist**

Run: `npm test -- --run tests/unit/app-shell.test.tsx`

Expected: FAIL with a missing package script, Vitest configuration, or module error.

- [ ] **Step 3: Create the Next.js, TypeScript, Tailwind, Vitest, and Playwright configuration**

```json
// package.json
{
  "name": "towin",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "eslint .",
    "test": "vitest",
    "test:run": "vitest run",
    "test:e2e": "playwright test",
    "worker": "tsx src/workers/outbox-worker.ts"
  },
  "dependencies": {
    "@auth/mongodb-adapter": "^3.7.0",
    "@bull-board/api": "^6.10.0",
    "@bull-board/express": "^6.10.0",
    "@hookform/resolvers": "^5.1.1",
    "bcryptjs": "^3.0.2",
    "bullmq": "^5.58.5",
    "mongoose": "^8.18.0",
    "next": "^15.5.0",
    "next-auth": "^5.0.0-beta.29",
    "react": "^19.1.1",
    "react-dom": "^19.1.1",
    "react-hook-form": "^7.62.0",
    "zod": "^4.1.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.55.0",
    "@tailwindcss/postcss": "^4.1.12",
    "@testing-library/jest-dom": "^6.8.0",
    "@testing-library/react": "^16.3.0",
    "@types/node": "^22.17.0",
    "@types/react": "^19.1.10",
    "@types/react-dom": "^19.1.7",
    "@vitejs/plugin-react": "^5.0.0",
    "eslint": "^9.33.0",
    "eslint-config-next": "^15.5.0",
    "jsdom": "^26.1.0",
    "tsx": "^4.20.0",
    "typescript": "^5.9.0",
    "vitest": "^3.2.0"
  }
}
```

```ts
// vitest.config.ts
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}']
  }
});
```

```ts
// src/app/page.tsx
export default function HomePage() {
  return <h1>ToWin</h1>;
}
```

```tsx
// src/app/layout.tsx
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ToWin',
  description: 'Personal activity and agent dashboard'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
```

```ts
// tests/setup.ts
import '@testing-library/jest-dom/vitest';
```

```gitignore
# .gitignore
node_modules/
.next/
coverage/
playwright-report/
test-results/
.env
.env.local
```

- [ ] **Step 4: Install dependencies and run the test**

Run: `npm install && npm test -- --run tests/unit/app-shell.test.tsx`

Expected: PASS with one passing test.

- [ ] **Step 5: Run the production build**

Run: `npm run build`

Expected: Next.js finishes successfully.

- [ ] **Step 6: Commit the scaffold**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs tailwind.config.ts vitest.config.ts playwright.config.ts .gitignore src tests
git commit -m "chore: scaffold ToWin application"
```

## Task 2: Add local MongoDB replica set and Redis infrastructure

**Files:**
- Create: `compose.yaml`
- Create: `docker/mongo-init-replica.sh`
- Create: `.env.example`
- Create: `src/lib/env.ts`
- Create: `tests/unit/env.test.ts`

- [ ] **Step 1: Write failing environment validation tests**

```ts
// tests/unit/env.test.ts
import { describe, expect, test } from 'vitest';
import { parseEnv } from '@/lib/env';

const validEnv = {
  MONGODB_URI: 'mongodb://localhost:27017/towin?replicaSet=rs0',
  REDIS_URL: 'redis://localhost:6379',
  AUTH_SECRET: 'a'.repeat(32),
  ENCRYPTION_KEY: Buffer.alloc(32).toString('base64')
};

describe('parseEnv', () => {
  test('accepts valid local infrastructure configuration', () => {
    expect(parseEnv(validEnv)).toMatchObject(validEnv);
  });

  test('rejects a missing encryption key', () => {
    expect(() => parseEnv({ ...validEnv, ENCRYPTION_KEY: undefined })).toThrow('ENCRYPTION_KEY');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- --run tests/unit/env.test.ts`

Expected: FAIL because `@/lib/env` does not exist.

- [ ] **Step 3: Implement infrastructure configuration and strict environment parsing**

```yaml
# compose.yaml
services:
  mongodb:
    image: mongo:8.0
    command: ["mongod", "--replSet", "rs0", "--bind_ip_all"]
    ports: ["27017:27017"]
    volumes:
      - mongodb_data:/data/db
      - ./docker/mongo-init-replica.sh:/docker-entrypoint-initdb.d/mongo-init-replica.sh:ro
    healthcheck:
      test: ["CMD-SHELL", "mongosh --quiet --eval 'db.adminCommand({ ping: 1 }).ok' | grep 1"]
      interval: 5s
      timeout: 5s
      retries: 20
  redis:
    image: redis:7.4-alpine
    command: ["redis-server", "--appendonly", "yes"]
    ports: ["6379:6379"]
    volumes: ["redis_data:/data"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 20
volumes:
  mongodb_data:
  redis_data:
```

```sh
# docker/mongo-init-replica.sh
#!/bin/sh
mongosh --host localhost:27017 --eval '
  try {
    rs.status()
  } catch (error) {
    rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "mongodb:27017" }] })
  }
'
```

```dotenv
# .env.example
MONGODB_URI=mongodb://localhost:27017/towin?replicaSet=rs0
REDIS_URL=redis://localhost:6379
AUTH_SECRET=replace-with-a-32-character-minimum-secret
ENCRYPTION_KEY=replace-with-a-base64-encoded-32-byte-key
AUTH_TRUST_HOST=true
```

```ts
// src/lib/env.ts
import { z } from 'zod';

const envSchema = z.object({
  MONGODB_URI: z.string().url(),
  REDIS_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32),
  ENCRYPTION_KEY: z.string().refine(
    (value) => Buffer.from(value, 'base64').length === 32,
    'ENCRYPTION_KEY must decode to exactly 32 bytes'
  )
});

export function parseEnv(input: Record<string, string | undefined>) {
  return envSchema.parse(input);
}

export const env = parseEnv(process.env);
```

- [ ] **Step 4: Run unit tests and bring up local infrastructure**

Run: `npm test -- --run tests/unit/env.test.ts && cp .env.example .env.local && docker compose up -d`

Expected: unit tests pass; both `mongodb` and `redis` become healthy.

- [ ] **Step 5: Verify replica-set transaction prerequisites**

Run: `docker compose exec mongodb mongosh --quiet --eval 'db.hello().setName' && docker compose exec redis redis-cli ping`

Expected: `rs0` and `PONG`.

- [ ] **Step 6: Commit local infrastructure**

```bash
git add compose.yaml docker/mongo-init-replica.sh .env.example src/lib/env.ts tests/unit/env.test.ts
git commit -m "chore: add local MongoDB and Redis services"
```

## Task 3: Establish tenant-scoped models, database connection, and encrypted secret storage

**Files:**
- Create: `src/lib/db/mongodb.ts`
- Create: `src/lib/db/transaction.ts`
- Create: `src/lib/crypto/secrets.ts`
- Create: `src/models/tenant.ts`
- Create: `src/models/user.ts`
- Create: `src/models/membership.ts`
- Create: `src/models/task.ts`
- Create: `src/models/outbox-event.ts`
- Create: `src/models/audit-event.ts`
- Create: `src/models/attention-item.ts`
- Create: `src/models/notification.ts`
- Create: `tests/unit/secrets.test.ts`
- Create: `tests/integration/tenant-models.test.ts`

- [ ] **Step 1: Write failing encryption and tenant-index tests**

```ts
// tests/unit/secrets.test.ts
import { expect, test } from 'vitest';
import { decryptSecret, encryptSecret } from '@/lib/crypto/secrets';

const key = Buffer.alloc(32, 7).toString('base64');

test('encrypts a secret without retaining plaintext and decrypts it with the same key', () => {
  const encrypted = encryptSecret('canvas-token', key);
  expect(encrypted.ciphertext).not.toContain('canvas-token');
  expect(decryptSecret(encrypted, key)).toBe('canvas-token');
});
```

```ts
// tests/integration/tenant-models.test.ts
import { afterAll, beforeAll, expect, test } from 'vitest';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { Task } from '@/models/task';

beforeAll(connectToDatabase);
afterAll(disconnectFromDatabase);

test('allows equal external IDs only in different tenants', async () => {
  await Task.create([
    { tenantId: 'tenant-a', externalId: 'same-id', title: 'A', dueAt: new Date(), status: 'open', source: 'manual' },
    { tenantId: 'tenant-b', externalId: 'same-id', title: 'B', dueAt: new Date(), status: 'open', source: 'manual' }
  ]);
  await expect(Task.create({ tenantId: 'tenant-a', externalId: 'same-id', title: 'Duplicate', dueAt: new Date(), status: 'open', source: 'manual' })).rejects.toThrow();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run tests/unit/secrets.test.ts tests/integration/tenant-models.test.ts`

Expected: FAIL because database, model, and secret modules do not exist.

- [ ] **Step 3: Implement the connection, secret envelope, and baseline schemas**

```ts
// src/lib/crypto/secrets.ts
import crypto from 'node:crypto';

export type EncryptedSecret = { ciphertext: string; iv: string; tag: string };

export function encryptSecret(plaintext: string, base64Key: string): EncryptedSecret {
  const key = Buffer.from(base64Key, 'base64');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return { ciphertext: ciphertext.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64') };
}

export function decryptSecret(secret: EncryptedSecret, base64Key: string) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(base64Key, 'base64'), Buffer.from(secret.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(secret.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(secret.ciphertext, 'base64')), decipher.final()]).toString('utf8');
}
```

```ts
// src/lib/db/mongodb.ts
import mongoose from 'mongoose';
import { env } from '@/lib/env';

const globalForMongo = globalThis as typeof globalThis & { mongooseConnection?: Promise<typeof mongoose> };

export function connectToDatabase() {
  globalForMongo.mongooseConnection ??= mongoose.connect(env.MONGODB_URI);
  return globalForMongo.mongooseConnection;
}

export async function disconnectFromDatabase() {
  await mongoose.disconnect();
  globalForMongo.mongooseConnection = undefined;
}
```

```ts
// src/models/task.ts
import { InferSchemaType, Model, Schema, model, models } from 'mongoose';

const taskSchema = new Schema({
  tenantId: { type: String, required: true, index: true },
  externalId: { type: String, required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  dueAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ['open', 'completed', 'dismissed'], required: true, default: 'open' },
  source: { type: String, enum: ['manual', 'canvas'], required: true },
  sourceUrl: { type: String },
  createdByUserId: { type: String, required: true }
}, { timestamps: true });

taskSchema.index({ tenantId: 1, externalId: 1 }, { unique: true });
taskSchema.index({ tenantId: 1, status: 1, dueAt: 1 });

export type TaskDocument = InferSchemaType<typeof taskSchema>;
export const Task: Model<TaskDocument> = models.Task ?? model<TaskDocument>('Task', taskSchema);
```

```ts
// src/models/outbox-event.ts
import { InferSchemaType, Model, Schema, model, models } from 'mongoose';

const outboxEventSchema = new Schema({
  tenantId: { type: String, required: true, index: true },
  type: { type: String, enum: ['task.created'], required: true },
  aggregateId: { type: String, required: true },
  payload: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['pending', 'processing', 'processed'], default: 'pending', index: true }
}, { timestamps: true });
outboxEventSchema.index({ tenantId: 1, status: 1, createdAt: 1 });

export type OutboxEventDocument = InferSchemaType<typeof outboxEventSchema>;
export const OutboxEvent: Model<OutboxEventDocument> = models.OutboxEvent ?? model<OutboxEventDocument>('OutboxEvent', outboxEventSchema);
```

Implement `Tenant`, `User`, `Membership`, `AuditEvent`, `AttentionItem`, and `Notification` as separate Mongoose schemas. Each tenant-owned schema must contain `tenantId` and include a compound index beginning with `tenantId`. `Notification` must include `dedupeKey`, `kind`, `status`, `attentionItemId`, and its unique index must be `{ tenantId: 1, dedupeKey: 1 }`.

```ts
// src/lib/db/transaction.ts
import mongoose from 'mongoose';

export async function inTransaction<T>(work: (session: mongoose.ClientSession) => Promise<T>) {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => { result = await work(session); });
    return result;
  } finally {
    await session.endSession();
  }
}
```

- [ ] **Step 4: Run focused unit and integration tests**

Run: `npm test -- --run tests/unit/secrets.test.ts tests/integration/tenant-models.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit the data foundation**

```bash
git add src/lib/db src/lib/crypto src/models tests/unit/secrets.test.ts tests/integration/tenant-models.test.ts
git commit -m "feat: add tenant-scoped MongoDB data foundation"
```

## Task 4: Implement authenticated tenant context and manual task creation atomically

**Files:**
- Create: `src/lib/auth.ts`
- Create: `src/lib/auth/authorization.ts`
- Create: `src/features/tasks/task-schema.ts`
- Create: `src/features/tasks/create-manual-task.ts`
- Create: `src/app/api/tasks/route.ts`
- Create: `tests/unit/task-schema.test.ts`
- Create: `tests/integration/create-manual-task.test.ts`
- Create: `tests/integration/tasks-api.test.ts`

- [ ] **Step 1: Write failing input and transaction tests**

```ts
// tests/unit/task-schema.test.ts
import { expect, test } from 'vitest';
import { createManualTaskSchema } from '@/features/tasks/task-schema';

test('accepts a future manual task with a valid source URL', () => {
  expect(createManualTaskSchema.parse({ title: 'Algorithms homework', dueAt: '2030-01-15T12:00:00.000Z', sourceUrl: 'https://canvas.example.edu/courses/1' })).toMatchObject({ title: 'Algorithms homework' });
});

test('rejects an empty task title', () => {
  expect(() => createManualTaskSchema.parse({ title: '', dueAt: '2030-01-15T12:00:00.000Z' })).toThrow();
});
```

```ts
// tests/integration/create-manual-task.test.ts
import { expect, test } from 'vitest';
import { createManualTask } from '@/features/tasks/create-manual-task';
import { AuditEvent } from '@/models/audit-event';
import { OutboxEvent } from '@/models/outbox-event';

test('creates the task, audit record, and outbox event for the same tenant', async () => {
  const task = await createManualTask({ tenantId: 'tenant-a', userId: 'user-a' }, { title: 'Read chapter', dueAt: '2030-01-15T12:00:00.000Z' });
  expect(task.tenantId).toBe('tenant-a');
  await expect(AuditEvent.exists({ tenantId: 'tenant-a', entityId: task._id.toString(), action: 'task.created' })).resolves.toBeTruthy();
  await expect(OutboxEvent.exists({ tenantId: 'tenant-a', aggregateId: task._id.toString(), type: 'task.created' })).resolves.toBeTruthy();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run tests/unit/task-schema.test.ts tests/integration/create-manual-task.test.ts`

Expected: FAIL because task feature modules do not exist.

- [ ] **Step 3: Implement schema validation, server actor validation, task creation, and API route**

```ts
// src/features/tasks/task-schema.ts
import { z } from 'zod';

export const createManualTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime(),
  sourceUrl: z.string().url().optional()
});
export type CreateManualTaskInput = z.infer<typeof createManualTaskSchema>;
```

```ts
// src/features/tasks/create-manual-task.ts
import { inTransaction } from '@/lib/db/transaction';
import { Task } from '@/models/task';
import { AuditEvent } from '@/models/audit-event';
import { OutboxEvent } from '@/models/outbox-event';
import type { CreateManualTaskInput } from './task-schema';

type Actor = { tenantId: string; userId: string };

export async function createManualTask(actor: Actor, input: CreateManualTaskInput) {
  return inTransaction(async (session) => {
    const [task] = await Task.create([{
      tenantId: actor.tenantId,
      externalId: crypto.randomUUID(),
      title: input.title,
      dueAt: new Date(input.dueAt),
      status: 'open',
      source: 'manual',
      sourceUrl: input.sourceUrl,
      createdByUserId: actor.userId
    }], { session });
    await AuditEvent.create([{ tenantId: actor.tenantId, actorUserId: actor.userId, action: 'task.created', entityId: task._id.toString() }], { session });
    await OutboxEvent.create([{ tenantId: actor.tenantId, type: 'task.created', aggregateId: task._id.toString(), payload: { taskId: task._id.toString() } }], { session });
    return task;
  });
}
```

```ts
// src/lib/auth/authorization.ts
import { auth } from '@/lib/auth';

export type Actor = { userId: string; tenantId: string; role: 'owner' | 'member' };

export async function requireActor(): Promise<Actor> {
  const session = await auth();
  if (!session?.user?.id || !session.user.tenantId || !session.user.role) throw new Error('UNAUTHENTICATED');
  return { userId: session.user.id, tenantId: session.user.tenantId, role: session.user.role };
}
```

```ts
// src/app/api/tasks/route.ts
import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { createManualTask } from '@/features/tasks/create-manual-task';
import { createManualTaskSchema } from '@/features/tasks/task-schema';

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const task = await createManualTask(actor, createManualTaskSchema.parse(await request.json()));
    return NextResponse.json({ id: task._id.toString() }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    return NextResponse.json({ error: 'Invalid task input' }, { status: 400 });
  }
}
```

Configure Auth.js with a credentials provider only for the private bootstrap user. Its `authorize` callback must compare the configured password hash with `bcryptjs`, resolve a MongoDB membership, and attach `id`, `tenantId`, and role to JWT/session callbacks. Do not accept `tenantId` from the login form or the task request.

- [ ] **Step 4: Run focused tests**

Run: `npm test -- --run tests/unit/task-schema.test.ts tests/integration/create-manual-task.test.ts tests/integration/tasks-api.test.ts`

Expected: PASS, including a 401 request without a session and a 201 request with a mocked valid actor.

- [ ] **Step 5: Commit authenticated task creation**

```bash
git add src/lib/auth.ts src/lib/auth src/features/tasks src/app/api/tasks tests/unit/task-schema.test.ts tests/integration/create-manual-task.test.ts tests/integration/tasks-api.test.ts
git commit -m "feat: add tenant-scoped manual task creation"
```

## Task 5: Derive explainable attention items and canonical notifications through BullMQ

**Files:**
- Create: `src/features/attention/derive-attention.ts`
- Create: `src/features/notifications/create-notification.ts`
- Create: `src/queues/connection.ts`
- Create: `src/queues/outbox-queue.ts`
- Create: `src/workers/outbox-worker.ts`
- Create: `tests/unit/derive-attention.test.ts`
- Create: `tests/integration/outbox-worker.test.ts`

- [ ] **Step 1: Write failing priority and idempotency tests**

```ts
// tests/unit/derive-attention.test.ts
import { expect, test } from 'vitest';
import { deriveTaskAttention } from '@/features/attention/derive-attention';

test('classifies an unfinished past-due task as overdue', () => {
  expect(deriveTaskAttention({ title: 'Homework', status: 'open', dueAt: new Date('2030-01-01T09:00:00Z') }, new Date('2030-01-01T10:00:00Z'))).toMatchObject({ severity: 'overdue', priority: 1 });
});

test('classifies a task due within six hours as urgent', () => {
  expect(deriveTaskAttention({ title: 'Homework', status: 'open', dueAt: new Date('2030-01-01T15:00:00Z') }, new Date('2030-01-01T10:00:00Z'))).toMatchObject({ severity: 'urgent-due', priority: 2 });
});
```

```ts
// tests/integration/outbox-worker.test.ts
import { expect, test } from 'vitest';
import { processOutboxEvent } from '@/workers/outbox-worker';
import { AttentionItem } from '@/models/attention-item';
import { Notification } from '@/models/notification';

test('reprocessing one task-created event creates one attention item and one notification', async () => {
  const event = await seedTaskCreatedOutboxEvent();
  await processOutboxEvent(event._id.toString());
  await processOutboxEvent(event._id.toString());
  expect(await AttentionItem.countDocuments({ tenantId: event.tenantId })).toBe(1);
  expect(await Notification.countDocuments({ tenantId: event.tenantId })).toBe(1);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run tests/unit/derive-attention.test.ts tests/integration/outbox-worker.test.ts`

Expected: FAIL because derivation and worker modules do not exist.

- [ ] **Step 3: Implement deterministic derivation, deduplication, queueing, and worker processing**

```ts
// src/features/attention/derive-attention.ts
export type TaskAttentionInput = { title: string; status: string; dueAt: Date };
export type DerivedAttention = { severity: 'overdue' | 'urgent-due' | 'near-due'; priority: 1 | 2 | 3; reason: string; dedupeKey: string };

export function deriveTaskAttention(task: TaskAttentionInput & { _id?: { toString(): string } }, now: Date): DerivedAttention | null {
  if (task.status !== 'open') return null;
  const hoursUntilDue = (task.dueAt.getTime() - now.getTime()) / 3_600_000;
  const taskId = task._id?.toString() ?? task.title;
  if (hoursUntilDue < 0) return { severity: 'overdue', priority: 1, reason: `${task.title} is overdue`, dedupeKey: `task:${taskId}:overdue` };
  if (hoursUntilDue <= 6) return { severity: 'urgent-due', priority: 2, reason: `${task.title} is due within six hours`, dedupeKey: `task:${taskId}:urgent-due` };
  if (hoursUntilDue <= 72) return { severity: 'near-due', priority: 3, reason: `${task.title} is due within three days`, dedupeKey: `task:${taskId}:near-due` };
  return null;
}
```

```ts
// src/features/notifications/create-notification.ts
import { Notification } from '@/models/notification';

export async function createNotification(input: { tenantId: string; attentionItemId: string; dedupeKey: string; kind: string; message: string }) {
  return Notification.findOneAndUpdate(
    { tenantId: input.tenantId, dedupeKey: input.dedupeKey },
    { $setOnInsert: { ...input, status: 'new' } },
    { upsert: true, new: true }
  );
}
```

```ts
// src/queues/connection.ts
import IORedis from 'ioredis';
import { env } from '@/lib/env';

export const redisConnection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
```

```ts
// src/queues/outbox-queue.ts
import { Queue } from 'bullmq';
import { redisConnection } from './connection';

export const outboxQueue = new Queue('outbox', { connection: redisConnection });

export async function enqueueOutboxEvent(eventId: string) {
  await outboxQueue.add('process', { eventId }, { jobId: `outbox:${eventId}`, removeOnComplete: 1000, removeOnFail: 1000 });
}
```

```ts
// src/workers/outbox-worker.ts
import { Worker } from 'bullmq';
import { AttentionItem } from '@/models/attention-item';
import { OutboxEvent } from '@/models/outbox-event';
import { Task } from '@/models/task';
import { createNotification } from '@/features/notifications/create-notification';
import { deriveTaskAttention } from '@/features/attention/derive-attention';
import { redisConnection } from '@/queues/connection';

export async function processOutboxEvent(eventId: string) {
  const event = await OutboxEvent.findOneAndUpdate({ _id: eventId, status: { $in: ['pending', 'processing'] } }, { $set: { status: 'processing' } }, { new: true });
  if (!event || event.type !== 'task.created') return;
  const task = await Task.findOne({ _id: event.aggregateId, tenantId: event.tenantId });
  if (!task) return;
  const derived = deriveTaskAttention(task, new Date());
  if (derived) {
    const attention = await AttentionItem.findOneAndUpdate(
      { tenantId: event.tenantId, dedupeKey: derived.dedupeKey },
      { $set: { tenantId: event.tenantId, taskId: task._id.toString(), ...derived, status: 'active' } },
      { upsert: true, new: true }
    );
    await createNotification({ tenantId: event.tenantId, attentionItemId: attention._id.toString(), dedupeKey: derived.dedupeKey, kind: derived.severity, message: derived.reason });
  }
  await OutboxEvent.updateOne({ _id: event._id }, { $set: { status: 'processed' } });
}

export const outboxWorker = new Worker('outbox', async (job) => processOutboxEvent(job.data.eventId), { connection: redisConnection });
```

- [ ] **Step 4: Run focused worker and derivation tests**

Run: `npm test -- --run tests/unit/derive-attention.test.ts tests/integration/outbox-worker.test.ts`

Expected: PASS; retrying a processed task event cannot create duplicate attention or notification records.

- [ ] **Step 5: Commit attention pipeline**

```bash
git add src/features/attention src/features/notifications src/queues src/workers tests/unit/derive-attention.test.ts tests/integration/outbox-worker.test.ts
git commit -m "feat: derive attention and inbox notifications from task events"
```

## Task 6: Create dashboard and inbox interfaces

**Files:**
- Create: `src/app/(dashboard)/layout.tsx`
- Create: `src/app/(dashboard)/page.tsx`
- Create: `src/app/(dashboard)/inbox/page.tsx`
- Create: `src/app/api/notifications/[id]/acknowledge/route.ts`
- Create: `src/components/tasks/manual-task-form.tsx`
- Create: `src/components/attention/attention-list.tsx`
- Create: `src/components/notifications/notification-list.tsx`
- Create: `tests/unit/attention-list.test.tsx`
- Create: `tests/unit/notification-list.test.tsx`
- Create: `tests/e2e/manual-task-attention.spec.ts`

- [ ] **Step 1: Write failing UI tests**

```tsx
// tests/unit/attention-list.test.tsx
import { render, screen } from '@testing-library/react';
import { AttentionList } from '@/components/attention/attention-list';

test('renders an overdue task before lower priority entries', () => {
  render(<AttentionList items={[
    { id: 'near', priority: 3, severity: 'near-due', reason: 'Read chapter is due within three days' },
    { id: 'overdue', priority: 1, severity: 'overdue', reason: 'Submit lab is overdue' }
  ]} />);
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Submit lab is overdue', 'Read chapter is due within three days']);
});
```

```tsx
// tests/unit/notification-list.test.tsx
import { render, screen } from '@testing-library/react';
import { NotificationList } from '@/components/notifications/notification-list';

test('labels unread notifications and exposes acknowledgement', () => {
  render(<NotificationList items={[{ id: 'n1', message: 'Submit lab is overdue', status: 'new' }]} />);
  expect(screen.getByText('New')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Acknowledge Submit lab is overdue' })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run UI tests to verify they fail**

Run: `npm test -- --run tests/unit/attention-list.test.tsx tests/unit/notification-list.test.tsx`

Expected: FAIL because the dashboard components do not exist.

- [ ] **Step 3: Implement server pages, form, sorted attention list, and acknowledgement route**

```tsx
// src/components/attention/attention-list.tsx
export type AttentionListItem = { id: string; priority: number; severity: string; reason: string };

export function AttentionList({ items }: { items: AttentionListItem[] }) {
  return <ul>{[...items].sort((a, b) => a.priority - b.priority).map((item) => <li key={item.id}>{item.reason}</li>)}</ul>;
}
```

```tsx
// src/components/notifications/notification-list.tsx
'use client';

export function NotificationList({ items }: { items: { id: string; message: string; status: string }[] }) {
  return <ul>{items.map((item) => <li key={item.id}>
    <p>{item.message}</p>
    {item.status === 'new' && <><span>New</span><button aria-label={`Acknowledge ${item.message}`} onClick={() => fetch(`/api/notifications/${item.id}/acknowledge`, { method: 'POST' })}>Acknowledge</button></>}
  </li>)}</ul>;
}
```

```ts
// src/app/api/notifications/[id]/acknowledge/route.ts
import { NextResponse } from 'next/server';
import { requireActor } from '@/lib/auth/authorization';
import { Notification } from '@/models/notification';

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireActor();
    const { id } = await params;
    const notification = await Notification.findOneAndUpdate({ _id: id, tenantId: actor.tenantId, status: { $in: ['new', 'seen'] } }, { $set: { status: 'acknowledged' } }, { new: true });
    return notification ? NextResponse.json({ status: notification.status }) : NextResponse.json({ error: 'Not found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}
```

The dashboard page must call `requireActor()` server-side, filter `AttentionItem.find({ tenantId: actor.tenantId, status: 'active' })`, and render `AttentionList` plus `ManualTaskForm`. The inbox page must likewise query notifications by server-derived `tenantId` and render `NotificationList`. The manual form posts exactly `title`, `dueAt`, and optional `sourceUrl` to `/api/tasks`; it must display API validation errors without treating the client as authorized.

- [ ] **Step 4: Write and run the end-to-end vertical-slice test**

```ts
// tests/e2e/manual-task-attention.spec.ts
import { test, expect } from '@playwright/test';

test('a signed-in owner creates an overdue task and acknowledges its inbox alert', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Task title').fill('Submit lab');
  await page.getByLabel('Due date').fill('2030-01-01T09:00');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Submit lab is overdue')).toBeVisible();
  await page.getByRole('link', { name: 'Inbox' }).click();
  await page.getByRole('button', { name: 'Acknowledge Submit lab is overdue' }).click();
  await expect(page.getByText('New')).not.toBeVisible();
});
```

Run: `npm test -- --run tests/unit/attention-list.test.tsx tests/unit/notification-list.test.tsx && npm run test:e2e -- tests/e2e/manual-task-attention.spec.ts`

Expected: all UI and browser tests pass with the test seed/bootstrap user configured only for test execution.

- [ ] **Step 5: Run the application quality gate**

Run: `npm run lint && npm run test:run && npm run build`

Expected: lint, all tests, and production build pass.

- [ ] **Step 6: Commit the vertical slice**

```bash
git add src/app src/components tests/unit/attention-list.test.tsx tests/unit/notification-list.test.tsx tests/e2e/manual-task-attention.spec.ts
git commit -m "feat: add attention dashboard and notification inbox"
```

## Task 7: Make the local deployment repeatable and document operating boundaries

**Files:**
- Create: `README.md`
- Create: `docs/operations/local-development.md`
- Create: `docs/operations/security-boundaries.md`
- Create: `scripts/seed-bootstrap-user.ts`
- Create: `tests/integration/tenant-isolation.test.ts`

- [ ] **Step 1: Write a failing cross-tenant isolation test**

```ts
// tests/integration/tenant-isolation.test.ts
import { expect, test } from 'vitest';
import { Task } from '@/models/task';

test('a tenant query cannot return another tenant task', async () => {
  await Task.create({ tenantId: 'tenant-a', externalId: 'a-1', title: 'Private A', dueAt: new Date(), status: 'open', source: 'manual', createdByUserId: 'user-a' });
  await Task.create({ tenantId: 'tenant-b', externalId: 'b-1', title: 'Private B', dueAt: new Date(), status: 'open', source: 'manual', createdByUserId: 'user-b' });
  const records = await Task.find({ tenantId: 'tenant-a' });
  expect(records.map((record) => record.title)).toEqual(['Private A']);
});
```

- [ ] **Step 2: Run the test and verify it passes using the tenant-scoped model**

Run: `npm test -- --run tests/integration/tenant-isolation.test.ts`

Expected: PASS. If the test reveals fixture persistence, add test-database cleanup in the integration setup rather than weakening tenant predicates.

- [ ] **Step 3: Add explicit operational documentation and a bootstrap seed script**

```ts
// scripts/seed-bootstrap-user.ts
import bcrypt from 'bcryptjs';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { Tenant } from '@/models/tenant';
import { User } from '@/models/user';
import { Membership } from '@/models/membership';

const [email, password] = process.argv.slice(2);
if (!email || !password) throw new Error('Usage: npm exec tsx scripts/seed-bootstrap-user.ts <email> <password>');

await connectToDatabase();
const tenant = await Tenant.findOneAndUpdate({ slug: 'personal' }, { $setOnInsert: { name: 'Personal', slug: 'personal' } }, { upsert: true, new: true });
const user = await User.findOneAndUpdate({ email }, { $set: { email, passwordHash: await bcrypt.hash(password, 12) } }, { upsert: true, new: true });
await Membership.findOneAndUpdate({ tenantId: tenant._id.toString(), userId: user._id.toString() }, { $set: { tenantId: tenant._id.toString(), userId: user._id.toString(), role: 'owner' } }, { upsert: true });
await disconnectFromDatabase();
```

Document exact setup commands:

```bash
cp .env.example .env.local
# Replace AUTH_SECRET and ENCRYPTION_KEY with generated values; do not commit .env.local.
docker compose up -d
npm install
npm exec tsx scripts/seed-bootstrap-user.ts you@example.com 'choose-a-unique-long-password'
npm run dev
npm run worker
```

Document these non-negotiable boundaries:

- The database and Redis remain private and are never published on a production host.
- Future agent runners do not receive `.env.local`, MongoDB/Redis access, Docker socket access, or integration secrets.
- Every server-side query for tenant-owned data begins with the authenticated actor's `tenantId`.
- LeetCode, CSES, and Canvas connector work is deferred until permitted collection methods are confirmed.
- This milestone does not send email or execute any agent jobs; future plans add them through the established outbox and runner interfaces.

- [ ] **Step 4: Run the complete development verification suite**

Run: `docker compose up -d && npm run lint && npm run test:run && npm run build`

Expected: services are healthy; lint, every test, and the production build pass.

- [ ] **Step 5: Commit documentation and final foundation hardening**

```bash
git add README.md docs/operations scripts/seed-bootstrap-user.ts tests/integration/tenant-isolation.test.ts
git commit -m "docs: document ToWin local operations and security boundaries"
```

## Deferred follow-on implementation plans

1. **Reliable sources and streaks:** GitHub and Codeforces adapters, source health, activity evidence, streak definitions/days, and source-safe attention updates.
2. **Agent control plane:** `agentRoutines`, `agentRuns`, runner adapters, approval profiles, sandboxing, artifacts, cancellation, and audit display.
3. **Notifications:** production email provider, quiet hours, digests, transactional outbox email delivery, and safe signed action links.
4. **Degraded-capability sources:** confirmed-permitted LeetCode and CSES collection modes.
5. **Canvas feasibility and adapter:** institutional access review, read-only API/iCalendar integration, and timezone/term-transition coverage.
6. **SaaS production hardening:** managed dependencies, public-access posture, rate limits, tenant onboarding, observability, backups, and billing only after the personal product is validated.
