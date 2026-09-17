import { beforeEach, describe, expect, test, vi } from 'vitest';
import { setEnvForTesting } from '@/lib/env';
import type { Actor } from '@/lib/auth/authorization';
import { AGENT_TOOLS } from '@/features/agent/tools';

/**
 * Unit tests for the search_emails tool executor. Only the two RAG edges
 * are mocked — the Ollama embedder and the Chroma query wrapper — because
 * the code under test is the executor's own logic: zod arg validation,
 * calling the edges with the right arguments, compact result shaping, and
 * error containment (an edge failure must never throw past the tool
 * boundary; it becomes a string the model can recover from).
 */

const { embed, queryEmails } = vi.hoisted(() => ({
  embed: vi.fn(),
  queryEmails: vi.fn()
}));

vi.mock('@/features/rag/embedder', () => ({ embed }));
vi.mock('@/features/rag/chroma-client', () => ({ queryEmails }));

const actor: Actor = { userId: 'user-1', tenantId: 'tenant-1', role: 'owner' };

const searchEmails = AGENT_TOOLS.find((t) => t.name === 'search_emails');
if (!searchEmails) throw new Error('search_emails is missing from AGENT_TOOLS');

beforeEach(() => {
  embed.mockReset().mockResolvedValue([[0.1, 0.2, 0.3]]);
  queryEmails.mockReset().mockResolvedValue([]);
  setEnvForTesting({
    MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
    REDIS_URL: 'redis://localhost:6379',
    AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OPENROUTER_API_KEY: 'test-openrouter-key'
  });
});

describe('search_emails', () => {
  test('embeds the query, searches the tenant collection, and maps matches to compact summaries', async () => {
    queryEmails.mockResolvedValueOnce([
      {
        id: 'gmail-1',
        document: 'Q3 review\n\nThe   deadline for the Q3 review moved to Friday.\n\nUpdate your slides.',
        metadata: {
          gmailId: 'gmail-1',
          subject: 'Q3 review',
          sender: 'boss@corp.com',
          receivedAt: '2026-09-17T08:00:00.000Z'
        }
      },
      {
        id: 'gmail-2',
        // Subject-only email: nothing follows the "subject\n\n" prefix.
        document: 'Benefits enrollment',
        metadata: {
          gmailId: 'gmail-2',
          subject: 'Benefits enrollment',
          sender: 'hr@corp.com',
          receivedAt: '2026-09-16T08:00:00.000Z'
        }
      }
    ]);

    const result = await searchEmails.execute({ query: 'when is the Q3 review due?' }, actor);

    expect(embed).toHaveBeenCalledTimes(1);
    expect(embed).toHaveBeenCalledWith(['when is the Q3 review due?']);
    expect(queryEmails).toHaveBeenCalledTimes(1);
    expect(queryEmails).toHaveBeenCalledWith('tenant-1', [0.1, 0.2, 0.3], 5);
    expect(result).toEqual([
      {
        subject: 'Q3 review',
        sender: 'boss@corp.com',
        receivedAt: '2026-09-17T08:00:00.000Z',
        excerpt: 'The deadline for the Q3 review moved to Friday. Update your slides.'
      },
      {
        subject: 'Benefits enrollment',
        sender: 'hr@corp.com',
        receivedAt: '2026-09-16T08:00:00.000Z',
        excerpt: ''
      }
    ]);
  });

  test('returns an empty array when the tenant has no matches', async () => {
    const result = await searchEmails.execute({ query: 'anything at all' }, actor);

    expect(result).toEqual([]);
  });

  test('caps each excerpt at 200 characters of whitespace-normalized body text', async () => {
    queryEmails.mockResolvedValueOnce([
      {
        id: 'gmail-1',
        document: `Long subject\n\n${'word '.repeat(100)}`,
        metadata: {
          gmailId: 'gmail-1',
          subject: 'Long subject',
          sender: 'a@b.c',
          receivedAt: '2026-09-17T00:00:00.000Z'
        }
      }
    ]);

    const result = (await searchEmails.execute({ query: 'long emails' }, actor)) as Array<{
      excerpt: string;
    }>;

    expect(result).toHaveLength(1);
    expect(result[0].excerpt).toHaveLength(200);
    expect(result[0].excerpt).not.toMatch(/\s{2,}/);
  });

  test('rejects a missing, empty, or whitespace-only query before any edge is called', async () => {
    await expect(searchEmails.execute({}, actor)).rejects.toThrow();
    await expect(searchEmails.execute({ query: '' }, actor)).rejects.toThrow();
    await expect(searchEmails.execute({ query: '   ' }, actor)).rejects.toThrow();

    expect(embed).not.toHaveBeenCalled();
    expect(queryEmails).not.toHaveBeenCalled();
  });

  test('returns an error string instead of throwing when the embedder fails', async () => {
    embed.mockRejectedValueOnce(new Error('Ollama 500: boom'));

    const result = await searchEmails.execute({ query: 'deadline' }, actor);

    expect(result).toBe('Email search unavailable: Ollama 500: boom');
    expect(queryEmails).not.toHaveBeenCalled();
  });

  test('returns an error string instead of throwing when the Chroma query fails', async () => {
    queryEmails.mockRejectedValueOnce(new Error('connection refused'));

    const result = await searchEmails.execute({ query: 'deadline' }, actor);

    expect(result).toBe('Email search unavailable: connection refused');
  });

  test('reports non-Error rejections as unknown errors', async () => {
    embed.mockRejectedValueOnce('just a string');

    const result = await searchEmails.execute({ query: 'deadline' }, actor);

    expect(result).toBe('Email search unavailable: unknown error');
  });
});
