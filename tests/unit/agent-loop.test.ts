import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { setEnvForTesting } from '@/lib/env';
import type { Actor } from '@/lib/auth/authorization';
import { runAgentTurn } from '@/features/agent/agent-loop';

/**
 * Unit tests for the hand-rolled agent loop. Everything at the edges is
 * mocked: global fetch (OpenRouter), the ChatMessage model (in-memory store),
 * and the tool registry (one controllable tool). The loop logic itself —
 * persistence order, message replay, error recovery, the iteration cap —
 * is the code under test.
 */

// vi.mock factories are hoisted above imports, so the shared handles are
// created with vi.hoisted to keep them usable inside the factories.
const { chatMessageStore, chatMessageMock } = vi.hoisted(() => {
  type StoredMessage = {
    _id: number;
    tenantId: string;
    role: string;
    content: string;
    toolName?: string;
    toolCallId?: string;
    toolCalls?: Array<{ id: string; name: string; args: Record<string, unknown> }>;
    createdAt: Date;
  };
  const store: StoredMessage[] = [];
  let nextId = 0;

  const chatMessageMock = {
    create: vi.fn(async (doc: Omit<StoredMessage, '_id' | 'createdAt'>) => {
      const stored: StoredMessage = { _id: ++nextId, createdAt: new Date(), ...doc };
      store.push(stored);
      return stored;
    }),
    // The real model returns a chainable Query; the loop uses
    // find().sort().limit().lean() and expects newest-first results
    // (it reverses them itself).
    find: vi.fn((query: { tenantId: string }) => {
      const matching = store.filter((m) => m.tenantId === query.tenantId);
      const chain = {
        sort: () => chain,
        limit: () => chain,
        lean: () => Promise.resolve([...matching].reverse())
      };
      return chain;
    })
  };
  return { chatMessageStore: store, chatMessageMock };
});

const { listTasksExecute } = vi.hoisted(() => ({ listTasksExecute: vi.fn() }));

vi.mock('@/models/chat-message', () => ({ ChatMessage: chatMessageMock }));
vi.mock('@/features/agent/tools', () => ({
  AGENT_TOOLS: [
    {
      name: 'list_tasks',
      description: 'List the tenant tasks',
      parameters: { type: 'object', properties: {} },
      execute: listTasksExecute
    }
  ]
}));

const actor: Actor = { userId: 'user-1', tenantId: 'tenant-1', role: 'owner' };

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

beforeEach(() => {
  chatMessageStore.length = 0;
  chatMessageMock.create.mockClear();
  chatMessageMock.find.mockClear();
  listTasksExecute.mockReset();
  listTasksExecute.mockResolvedValue([{ id: 'task-1', title: 'Write agent tests' }]);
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

describe('runAgentTurn', () => {
  test('executes a requested tool, feeds the result back, and returns the final reply', async () => {
    fetchMock
      .mockResolvedValueOnce(toolCallResponse('call-1', 'list_tasks', { status: 'open' }))
      .mockResolvedValueOnce(textResponse('You have 1 open task: Write agent tests'));

    const result = await runAgentTurn(actor, 'What is on my plate?');

    expect(result.reply).toBe('You have 1 open task: Write agent tests');
    expect(result.toolCalls).toEqual([{ name: 'list_tasks', args: { status: 'open' }, ok: true }]);
    expect(listTasksExecute).toHaveBeenCalledTimes(1);
    expect(listTasksExecute).toHaveBeenCalledWith({ status: 'open' }, actor);

    // Two model calls: the tool request, then the final answer.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, firstOptions] = fetchMock.mock.calls[0];
    expect(firstOptions.headers.Authorization).toBe('Bearer test-openrouter-key');

    // The second call must replay the whole exchange, including the tool result.
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    const roles = secondBody.messages.map((m: { role: string }) => m.role);
    expect(roles).toEqual(['system', 'user', 'assistant', 'tool']);
    const toolMessage = secondBody.messages[3];
    expect(toolMessage.tool_call_id).toBe('call-1');
    expect(toolMessage.content).toBe(JSON.stringify([{ id: 'task-1', title: 'Write agent tests' }]));

    // Persistence order: user, assistant tool-request, tool result, final answer.
    expect(chatMessageStore.map((m) => m.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    const toolDoc = chatMessageStore[2];
    expect(toolDoc.toolName).toBe('list_tasks');
    expect(toolDoc.toolCallId).toBe('call-1');
    expect(toolDoc.content).toBe(JSON.stringify([{ id: 'task-1', title: 'Write agent tests' }]));
  });

  test('unknown tool name becomes a persisted error result and the loop continues', async () => {
    fetchMock
      .mockResolvedValueOnce(toolCallResponse('call-9', 'delete_everything', { force: true }))
      .mockResolvedValueOnce(textResponse('That tool does not exist, but I recovered'));

    const result = await runAgentTurn(actor, 'Delete everything');

    expect(result.reply).toBe('That tool does not exist, but I recovered');
    expect(result.toolCalls).toEqual([{ name: 'delete_everything', args: {}, ok: false }]);

    const toolDoc = chatMessageStore.find((m) => m.role === 'tool');
    expect(toolDoc?.toolName).toBe('delete_everything');
    expect(toolDoc?.content).toBe('Error: unknown tool "delete_everything"');

    // The error string is what got fed back to the model on the next call.
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody.messages[3].content).toBe('Error: unknown tool "delete_everything"');

    // No real executor ever ran.
    expect(listTasksExecute).not.toHaveBeenCalled();
  });

  test('stops after 8 tool rounds and reports the cap to the user', async () => {
    let callCount = 0;
    fetchMock.mockImplementation(async () =>
      toolCallResponse(`call-${++callCount}`, 'list_tasks', {})
    );

    const result = await runAgentTurn(actor, 'Loop forever please');

    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(listTasksExecute).toHaveBeenCalledTimes(8);
    expect(result.toolCalls).toHaveLength(8);
    expect(result.toolCalls.every((c) => c.ok)).toBe(true);
    expect(result.reply).toContain('limit of 8 tool rounds');

    // The cap message is persisted as the final assistant message.
    const lastDoc = chatMessageStore[chatMessageStore.length - 1];
    expect(lastDoc.role).toBe('assistant');
    expect(lastDoc.content).toContain('limit of 8 tool rounds');
  });

  test('a failing OpenRouter call becomes a friendly persisted error message, not a throw', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'boom' });

    const result = await runAgentTurn(actor, 'Hello');

    expect(result.reply).toBe('Agent error: OpenRouter 500: boom');
    expect(result.toolCalls).toEqual([]);

    const lastDoc = chatMessageStore[chatMessageStore.length - 1];
    expect(lastDoc.role).toBe('assistant');
    expect(lastDoc.content).toBe('Agent error: OpenRouter 500: boom');
  });
});
