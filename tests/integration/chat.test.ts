import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { connectToDatabase, disconnectFromDatabase } from '@/lib/db/mongodb';
import { setEnvForTesting } from '@/lib/env';
import type { Actor } from '@/lib/auth/authorization';
import { ChatMessage } from '@/models/chat-message';
import { GET, POST } from '@/app/api/chat/route';

/**
 * Integration tests for the chat backend: message persistence and tenant
 * isolation, against the real towin-test MongoDB. Only the true edges are
 * faked — the auth session (requireActor) and OpenRouter (global fetch).
 * The route handlers, the agent loop, and the ChatMessage model all run
 * for real, so every assertion is backed by documents in the database.
 *
 * The tenant ids 'chat-tenant-a'/'chat-tenant-b' are exclusive to this
 * file (other integration files run in parallel against the same DB), and
 * only this file's own rows are cleaned between tests.
 */

const { requireActorMock } = vi.hoisted(() => ({ requireActorMock: vi.fn() }));

// The real module drags next-auth into the vitest ESM graph (which cannot
// resolve it), and every runtime importer in the graph — the chat route
// included — uses only requireActor, so a bare factory is the safe seam.
vi.mock('@/lib/auth/authorization', () => ({ requireActor: requireActorMock }));

const actorA: Actor = { userId: 'user-a', tenantId: 'chat-tenant-a', role: 'owner' };
const actorB: Actor = { userId: 'user-b', tenantId: 'chat-tenant-b', role: 'owner' };
const TENANTS = ['chat-tenant-a', 'chat-tenant-b'];

/** A POST body as the route consumes it — only request.json() is used. */
function chatRequest(body: unknown): Request {
  return { json: async () => body } as unknown as Request;
}

function jsonResponse(payload: unknown) {
  return {
    ok: true,
    json: async () => payload,
    text: async () => JSON.stringify(payload)
  };
}

/** OpenRouter-style completion where the model requests one tool call. */
function toolCallResponse(id: string, name: string, args: Record<string, unknown>) {
  return jsonResponse({
    choices: [
      {
        message: {
          role: 'assistant',
          content: null,
          tool_calls: [
            { id, type: 'function', function: { name, arguments: JSON.stringify(args) } }
          ]
        }
      }
    ]
  });
}

function textResponse(text: string) {
  return jsonResponse({ choices: [{ message: { role: 'assistant', content: text } }] });
}

const fetchMock = vi.fn();

beforeAll(async () => {
  await connectToDatabase();
});

afterAll(disconnectFromDatabase);

beforeEach(async () => {
  await ChatMessage.deleteMany({ tenantId: { $in: TENANTS } });
  requireActorMock.mockReset().mockResolvedValue(actorA);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  setEnvForTesting({
    MONGODB_URI: 'mongodb://localhost:27017/towin-test?replicaSet=rs0',
    REDIS_URL: 'redis://localhost:6379',
    AUTH_SECRET: 'test-auth-secret-with-at-least-32-chars',
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    OPENROUTER_API_KEY: 'test-openrouter-key'
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/chat', () => {
  test('returns the tenant thread oldest-first and hides pure tool-call rows', async () => {
    await ChatMessage.create([
      { tenantId: 'chat-tenant-a', role: 'user', content: 'What is on my plate?' },
      {
        tenantId: 'chat-tenant-a',
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'call-1', name: 'list_tasks', args: {} }]
      },
      {
        tenantId: 'chat-tenant-a',
        role: 'tool',
        content: '[]',
        toolName: 'list_tasks',
        toolCallId: 'call-1'
      },
      { tenantId: 'chat-tenant-a', role: 'assistant', content: 'Nothing on your plate' },
      // A second tenant's row must never appear in tenant A's history.
      { tenantId: 'chat-tenant-b', role: 'user', content: 'secret tenant B message' }
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    // The empty-content assistant row (the tool request) is filtered out;
    // the tool result row is the user-visible trace of what the agent did.
    expect(body.messages.map((m: { role: string; content: string }) => [m.role, m.content])).toEqual([
      ['user', 'What is on my plate?'],
      ['tool', '[]'],
      ['assistant', 'Nothing on your plate']
    ]);
    const toolMessage = body.messages[1];
    expect(toolMessage.toolName).toBe('list_tasks');
    expect(typeof toolMessage.id).toBe('string');
    expect(typeof toolMessage.createdAt).toBe('string');
    expect(Number.isNaN(Date.parse(toolMessage.createdAt))).toBe(false);
    expect(JSON.stringify(body)).not.toContain('secret tenant B message');
  });

  test('returns 401 without a session', async () => {
    requireActorMock.mockRejectedValueOnce(new Error('UNAUTHENTICATED'));

    const response = await GET();

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('Unauthorized');
  });
});

describe('POST /api/chat', () => {
  test('persists the full tool exchange and returns the reply', async () => {
    fetchMock
      .mockResolvedValueOnce(toolCallResponse('call-1', 'list_tasks', { status: 'open' }))
      .mockResolvedValueOnce(textResponse('All clear'));

    const response = await POST(chatRequest({ message: 'What is on my plate?' }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toBe('All clear');
    expect(body.toolCalls).toEqual([{ name: 'list_tasks', args: { status: 'open' }, ok: true }]);

    // The whole exchange is persisted in the database, in insertion order:
    // the question, the (empty) tool request, the tool result, the answer.
    const docs = await ChatMessage.find({ tenantId: 'chat-tenant-a' })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    expect(docs.map((d) => d.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect(docs[0].content).toBe('What is on my plate?');
    expect(docs[1].content).toBe('');
    expect(docs[1].toolCalls).toEqual([
      { id: 'call-1', name: 'list_tasks', args: { status: 'open' } }
    ]);
    expect(docs[2].toolName).toBe('list_tasks');
    expect(docs[2].toolCallId).toBe('call-1');
    // The real list_tasks executor ran against the (empty) tenant task list.
    expect(docs[2].content).toBe('[]');
    expect(docs[3].content).toBe('All clear');
    expect(docs.every((d) => d.tenantId === 'chat-tenant-a')).toBe(true);
  });

  test('replays a persisted tool exchange into the next turn, including empty args', async () => {
    // Empty args are the awkward case: Mongoose's minimize behavior strips
    // `args: {}` from the persisted tool request, so the next turn must
    // still be able to rebuild a valid `arguments` JSON string from it.
    fetchMock
      .mockResolvedValueOnce(toolCallResponse('call-1', 'list_tasks', {}))
      .mockResolvedValueOnce(textResponse('All clear'))
      .mockResolvedValueOnce(textResponse('Second answer'));

    await POST(chatRequest({ message: 'What is on my plate?' }));
    const response = await POST(chatRequest({ message: 'And now?' }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toBe('Second answer');

    // The second turn's single model call is the third fetch overall; its
    // body replays the full persisted exchange, oldest first.
    const turnTwoBody = JSON.parse(fetchMock.mock.calls[2][1].body);
    const roles = turnTwoBody.messages.map((m: { role: string }) => m.role);
    expect(roles).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
    const toolRequest = turnTwoBody.messages[2];
    expect(toolRequest.tool_calls[0].function.name).toBe('list_tasks');
    expect(typeof toolRequest.tool_calls[0].function.arguments).toBe('string');
    expect(JSON.parse(toolRequest.tool_calls[0].function.arguments)).toEqual({});
    expect(turnTwoBody.messages[3].tool_call_id).toBe('call-1');
  });

  test('persists a plain question and answer without tool rows', async () => {
    fetchMock.mockResolvedValueOnce(textResponse('Hello!'));

    const response = await POST(chatRequest({ message: 'Hi' }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toBe('Hello!');
    expect(body.toolCalls).toEqual([]);

    const docs = await ChatMessage.find({ tenantId: 'chat-tenant-a' })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    expect(docs.map((d) => [d.role, d.content])).toEqual([
      ['user', 'Hi'],
      ['assistant', 'Hello!']
    ]);
  });

  test('keeps tenant threads isolated from each other', async () => {
    fetchMock.mockResolvedValueOnce(textResponse('Answer for A'));
    await POST(chatRequest({ message: 'Question for A' }));

    requireActorMock.mockResolvedValue(actorB);
    fetchMock.mockResolvedValueOnce(textResponse('Answer for B'));
    await POST(chatRequest({ message: 'Question for B' }));

    // Tenant B's history contains only its own turn — the thread never
    // leaks across tenants in either direction.
    const responseB = await GET();
    const bodyB = await responseB.json();
    expect(bodyB.messages.map((m: { content: string }) => m.content)).toEqual([
      'Question for B',
      'Answer for B'
    ]);

    const docsB = await ChatMessage.find({ tenantId: 'chat-tenant-b' }).lean();
    expect(docsB.map((d) => d.content)).toEqual(['Question for B', 'Answer for B']);
    expect(docsB.every((d) => d.tenantId === 'chat-tenant-b')).toBe(true);
  });

  test('answers 200 with a friendly error reply when OpenRouter fails', async () => {
    // A chat turn must never surface as a 500 — the loop converts provider
    // failures into a persisted assistant message.
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'boom' });

    const response = await POST(chatRequest({ message: 'Hello' }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toBe('Agent error: OpenRouter 500: boom');
    expect(body.toolCalls).toEqual([]);

    const docs = await ChatMessage.find({ tenantId: 'chat-tenant-a' })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    expect(docs.map((d) => d.role)).toEqual(['user', 'assistant']);
    expect(docs[1].content).toBe('Agent error: OpenRouter 500: boom');
  });

  test('returns 400 for an invalid message without calling the model', async () => {
    const empty = await POST(chatRequest({ message: '   ' }));
    expect(empty.status).toBe(400);
    expect((await empty.json()).error).toBe('Invalid message');

    const missing = await POST(chatRequest({}));
    expect(missing.status).toBe(400);

    const tooLong = await POST(chatRequest({ message: 'x'.repeat(4001) }));
    expect(tooLong.status).toBe(400);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(await ChatMessage.countDocuments({ tenantId: { $in: TENANTS } })).toBe(0);
  });

  test('returns 401 without a session', async () => {
    requireActorMock.mockRejectedValueOnce(new Error('UNAUTHENTICATED'));

    const response = await POST(chatRequest({ message: 'Hello' }));

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await ChatMessage.countDocuments({ tenantId: { $in: TENANTS } })).toBe(0);
  });
});
