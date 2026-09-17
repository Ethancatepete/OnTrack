import { loadEnv } from '@/lib/env';
import { ChatMessage } from '@/models/chat-message';
import type { Actor } from '@/lib/auth/authorization';
import { AGENT_TOOLS } from './tools';

const MODEL = 'meta-llama/llama-3.3-70b-instruct:free';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const MAX_ITERATIONS = 8; // guard against runaway tool loops
const HISTORY_LIMIT = 50;

export type ToolCallRecord = {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
};

export type AgentTurnResult = {
  reply: string;
  toolCalls: ToolCallRecord[];
};

/** A tool call as it appears on the wire (OpenAI function-call format). */
type ToolCallRequest = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

/** A tool call as we persist it (arguments already parsed into an object). */
type PersistedToolCall = {
  id: string;
  name: string;
  args: Record<string, unknown>;
};

type ChatCompletionMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCallRequest[];
  tool_call_id?: string;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { role?: string; content?: string | null; tool_calls?: ToolCallRequest[] };
  }>;
};

function buildSystemPrompt(): string {
  const today = new Date().toISOString().slice(0, 10);
  const toolList = AGENT_TOOLS.map((tool) => `- ${tool.name}: ${tool.description}`).join('\n');
  return [
    "You are ToWin's personal productivity agent. You help the user stay on top of tasks,",
    'deadlines, attention items, coding streaks, and important email.',
    '',
    `Today's date is ${today} (UTC).`,
    '',
    'You can call these tools:',
    toolList,
    '',
    'Rules:',
    '- Use tools before answering anything about the tasks, attention items, coding stats, or',
    'important emails — never guess at the user data.',
    '- Keep answers concise and concrete.',
    '- Ask for confirmation before create_task or complete_task when the request is ambiguous',
    '(unclear title, missing due date, or unclear which task).',
    '- All tools already scope data to the signed-in user; never ask who the user is.'
  ].join('\n');
}

/** Map one persisted message back into the OpenRouter wire format. */
function toApiMessage(doc: {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string | null;
  toolCalls?: unknown[] | null;
}): ChatCompletionMessage {
  if (doc.role === 'tool') {
    return { role: 'tool', content: doc.content, tool_call_id: doc.toolCallId ?? '' };
  }
  const toolCalls = (doc.toolCalls ?? []) as PersistedToolCall[];
  if (doc.role === 'assistant' && toolCalls.length > 0) {
    return {
      role: 'assistant',
      content: doc.content || null,
      tool_calls: toolCalls.map((tc) => ({
        id: tc.id,
        type: 'function' as const,
        function: { name: tc.name, arguments: JSON.stringify(tc.args ?? {}) }
      }))
    };
  }
  return { role: doc.role, content: doc.content };
}

async function callOpenRouter(messages: ChatCompletionMessage[]): Promise<{
  content: string | null;
  tool_calls?: ToolCallRequest[];
}> {
  const env = loadEnv();
  if (!env.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY is not configured');
  }
  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      tools: AGENT_TOOLS.map((tool) => ({
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters
        }
      })),
      tool_choice: 'auto'
    })
  });
  if (!response.ok) {
    throw new Error(`OpenRouter ${response.status}: ${await response.text()}`);
  }
  const data = (await response.json()) as ChatCompletionResponse;
  const message = data.choices?.[0]?.message;
  if (!message) throw new Error('OpenRouter returned no message');
  return { content: message.content ?? null, tool_calls: message.tool_calls };
}

/**
 * Run one tool call: look up the tool, parse + validate args, execute.
 * Never throws — failures come back as an error-string result so the
 * model can see them and recover.
 */
async function executeToolCall(
  call: ToolCallRequest,
  actor: Actor
): Promise<ToolCallRecord & { result: string }> {
  const name = call.function.name;
  const tool = AGENT_TOOLS.find((t) => t.name === name);
  if (!tool) {
    return { name, args: {}, ok: false, result: `Error: unknown tool "${name}"` };
  }

  let args: Record<string, unknown> = {};
  try {
    args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'invalid JSON';
    return { name, args: {}, ok: false, result: `Error: invalid arguments for ${name}: ${detail}` };
  }

  try {
    const output = await tool.execute(args, actor);
    return { name, args, ok: true, result: JSON.stringify(output ?? null) };
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown error';
    return { name, args, ok: false, result: `Error: ${name} failed: ${detail}` };
  }
}

/**
 * One user turn of the agent loop:
 * persist the message, replay history, then alternate OpenRouter calls with
 * tool executions until the model answers with plain text (or the iteration
 * cap trips). Every intermediate message is persisted — this is both the
 * audit trail and the model's memory for the next turn.
 */
export async function runAgentTurn(actor: Actor, userMessage: string): Promise<AgentTurnResult> {
  const toolCallRecords: ToolCallRecord[] = [];
  try {
    await ChatMessage.create({ tenantId: actor.tenantId, role: 'user', content: userMessage });

    // Last HISTORY_LIMIT messages, oldest first. The _id tiebreak keeps
    // same-millisecond writes in insertion order.
    const recent = await ChatMessage.find({ tenantId: actor.tenantId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(HISTORY_LIMIT)
      .lean();
    recent.reverse();

    const messages: ChatCompletionMessage[] = [
      { role: 'system', content: buildSystemPrompt() },
      ...recent.map(toApiMessage)
    ];

    for (let iteration = 0; iteration < MAX_ITERATIONS; iteration++) {
      const assistant = await callOpenRouter(messages);
      const requestedToolCalls = assistant.tool_calls ?? [];

      if (requestedToolCalls.length === 0) {
        const reply = assistant.content?.trim() || '(the model returned no text)';
        await ChatMessage.create({ tenantId: actor.tenantId, role: 'assistant', content: reply });
        return { reply, toolCalls: toolCallRecords };
      }

      // The model wants tools: record its request (memory + Mongo), run each
      // call, then loop — the next OpenRouter call sees the tool results.
      messages.push({ role: 'assistant', content: assistant.content ?? null, tool_calls: requestedToolCalls });
      await ChatMessage.create({
        tenantId: actor.tenantId,
        role: 'assistant',
        content: assistant.content ?? '',
        toolCalls: requestedToolCalls.map((call) => ({
          id: call.id,
          name: call.function.name,
          args: safeParseArgs(call)
        })) satisfies PersistedToolCall[]
      });

      for (const call of requestedToolCalls) {
        const { name, args, ok, result } = await executeToolCall(call, actor);
        toolCallRecords.push({ name, args, ok });
        await ChatMessage.create({
          tenantId: actor.tenantId,
          role: 'tool',
          content: result,
          toolName: name,
          toolCallId: call.id
        });
        messages.push({ role: 'tool', tool_call_id: call.id, content: result });
      }
    }

    // Iteration cap: the model kept calling tools without answering.
    const reply = `I hit my limit of ${MAX_ITERATIONS} tool rounds without a final answer — try asking for one thing at a time.`;
    await ChatMessage.create({ tenantId: actor.tenantId, role: 'assistant', content: reply });
    return { reply, toolCalls: toolCallRecords };
  } catch (error) {
    // Any OpenRouter/network error becomes a friendly persisted assistant
    // message — a chat turn should fail soft, never as a 500.
    const detail = error instanceof Error ? error.message : 'unknown error';
    const reply = `Agent error: ${detail}`;
    try {
      await ChatMessage.create({ tenantId: actor.tenantId, role: 'assistant', content: reply });
    } catch (persistError) {
      console.error('[runAgentTurn] failed to persist agent error', persistError);
    }
    return { reply, toolCalls: toolCallRecords };
  }
}

function safeParseArgs(call: ToolCallRequest): Record<string, unknown> {
  try {
    const parsed = call.function.arguments ? JSON.parse(call.function.arguments) : {};
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
