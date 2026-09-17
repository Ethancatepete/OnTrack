import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { ChromaClient } from 'chromadb';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { setEnvForTesting } from '@/lib/env';
import { Email } from '@/models/email';
import { collectionName, queryEmails, upsertEmails } from '@/features/rag/chroma-client';
import { indexEmails } from '@/features/rag/index-email';

/**
 * Integration tests for the RAG path against the real Chroma container and
 * the towin-test Mongo database. The Ollama embedder is the single mocked
 * edge: fixed vectors keep the nearest-neighbour assertions deterministic
 * and make the suite independent of a running Ollama. Every test uses its
 * own tenant id — the per-tenant Chroma collections are the isolation
 * boundary under test — and all test collections are deleted on setup and
 * teardown, so crashed runs can't poison the next one.
 */

const { embed } = vi.hoisted(() => ({ embed: vi.fn() }));
vi.mock('@/features/rag/embedder', () => ({ embed }));

const TENANT_A = 'rag-it-a';
const TENANT_B = 'rag-it-b';
const TENANT_C = 'rag-it-c';
const TENANTS = [TENANT_A, TENANT_B, TENANT_C];

// Matches the chroma-client default (CHROMA_URL unset in tests).
const chroma = new ChromaClient({ host: 'localhost', port: 8000 });

/** Best-effort removal of the per-tenant test collections. */
async function dropTestCollections() {
  for (const tenant of TENANTS) {
    try {
      await chroma.deleteCollection({ name: collectionName(tenant) });
    } catch {
      // A collection that was never created (or already deleted) is fine.
    }
  }
}

beforeAll(async () => {
  setEnvForTesting({
    MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
    REDIS_URL: 'redis://localhost:6379',
    AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OPENROUTER_API_KEY: 'test-openrouter-key'
  });
  await dropTestCollections();
  await connectToDatabase();
  await Email.deleteMany({ tenantId: { $in: TENANTS } });
});

afterAll(async () => {
  await dropTestCollections();
  await Email.deleteMany({ tenantId: { $in: TENANTS } });
  await disconnectFromDatabase();
});

beforeEach(() => {
  embed.mockReset();
});

test('upsert then query returns the closest document for the query vector', async () => {
  await upsertEmails(TENANT_A, [
    {
      id: 'gmail-review',
      embedding: [1, 0],
      document: 'Q3 review\n\nThe deadline for the Q3 review moved to Friday.',
      metadata: {
        gmailId: 'gmail-review',
        subject: 'Q3 review',
        sender: 'boss@corp.com',
        receivedAt: '2026-09-17T08:00:00.000Z'
      }
    },
    {
      id: 'gmail-gym',
      embedding: [0, 1],
      document: 'Gym membership\n\nYour plan expires next week.',
      metadata: {
        gmailId: 'gmail-gym',
        subject: 'Gym membership',
        sender: 'gym@fit.io',
        receivedAt: '2026-09-16T08:00:00.000Z'
      }
    }
  ]);

  const matches = await queryEmails(TENANT_A, [0.9, 0.1], 1);

  expect(matches).toHaveLength(1);
  expect(matches[0].id).toBe('gmail-review');
  expect(matches[0].metadata.subject).toBe('Q3 review');
  expect(matches[0].document).toBe('Q3 review\n\nThe deadline for the Q3 review moved to Friday.');
});

test("queries never cross into another tenant's collection", async () => {
  await upsertEmails(TENANT_A, [
    {
      id: 'gmail-a1',
      embedding: [1, 0],
      document: 'Only in tenant A',
      metadata: {
        gmailId: 'gmail-a1',
        subject: 'Only in tenant A',
        sender: 'a@a.test',
        receivedAt: '2026-09-17T00:00:00.000Z'
      }
    }
  ]);

  // TENANT_B has no collection yet — queryEmails must return nothing
  // rather than falling through to another tenant's vectors.
  await expect(queryEmails(TENANT_B, [1, 0], 5)).resolves.toEqual([]);
});

test('re-upserting the same gmailId replaces the document instead of duplicating it', async () => {
  const item = {
    id: 'gmail-dupe',
    embedding: [0.6, 0.8],
    document: 'v1',
    metadata: {
      gmailId: 'gmail-dupe',
      subject: 'Dupe',
      sender: 'd@d.test',
      receivedAt: '2026-09-17T00:00:00.000Z'
    }
  };
  await upsertEmails(TENANT_A, [item]);
  await upsertEmails(TENANT_A, [{ ...item, document: 'v2' }]);

  const matches = await queryEmails(TENANT_A, [0.6, 0.8], 5);
  const dupes = matches.filter((m) => m.id === 'gmail-dupe');

  // The poller and the backfill script both upsert by gmailId — this is
  // what lets them converge instead of duplicating vectors.
  expect(dupes).toHaveLength(1);
  expect(dupes[0].document).toBe('v2');
});

test('indexEmails embeds, upserts into Chroma, and stamps indexedAt on the Mongo documents', async () => {
  const receivedAt = new Date('2026-09-17T08:00:00.000Z');
  const created = await Email.create([
    {
      tenantId: TENANT_C,
      gmailId: 'gmail-ix-1',
      threadId: 'thread-1',
      sender: 'prof@uni.edu',
      senderDomain: 'uni.edu',
      subject: 'Project deadline',
      snippet: 'The deadline moved',
      receivedAt,
      classification: 'IMPORTANT',
      classificationReason: 'direct request to the user',
      bodyText: 'The project deadline moved to Friday.'
    },
    {
      tenantId: TENANT_C,
      gmailId: 'gmail-ix-2',
      threadId: 'thread-2',
      sender: 'news@digest.io',
      senderDomain: 'digest.io',
      subject: 'Weekly digest',
      snippet: 'news',
      receivedAt,
      classification: 'SPAM',
      classificationReason: 'bulk sender',
      bodyText: ''
    }
  ]);

  embed.mockResolvedValueOnce([
    [1, 0], // Project deadline
    [0, 1] // Weekly digest
  ]);

  await indexEmails(TENANT_C, [
    {
      _id: created[0]._id,
      gmailId: 'gmail-ix-1',
      subject: 'Project deadline',
      sender: 'prof@uni.edu',
      receivedAt,
      bodyText: 'The project deadline moved to Friday.'
    },
    {
      _id: created[1]._id,
      gmailId: 'gmail-ix-2',
      subject: 'Weekly digest',
      sender: 'news@digest.io',
      receivedAt,
      bodyText: ''
    }
  ]);

  // Embed input: subject + body, or subject-only when bodyText is empty.
  expect(embed).toHaveBeenCalledWith([
    'Project deadline\n\nThe project deadline moved to Friday.',
    'Weekly digest'
  ]);

  // Chroma side: both emails are queryable and rank correctly.
  const top = await queryEmails(TENANT_C, [0.95, 0.05], 1);
  expect(top).toHaveLength(1);
  expect(top[0].id).toBe('gmail-ix-1');
  expect(top[0].metadata.subject).toBe('Project deadline');
  expect(top[0].metadata.receivedAt).toBe(receivedAt.toISOString());

  // Mongo side: the sync ledger is stamped only after the successful upsert.
  for (const doc of created) {
    const after = await Email.findById(doc._id).lean();
    expect(after?.indexedAt).toBeInstanceOf(Date);
  }
});
