# ToWin AI Agent Chat — Design Spec

Date: 2026-09-17
Status: Approved (approach B — hand-rolled agent loop, chosen for maximum learning value)
Owner: Ethan

## Goal

A new "Agent" tab at `/chat` where the user talks to an LLM that acts as an agent:
it can call tools (list/create/complete tasks, read attention items, coding stats,
recent important emails) to actually help solve problems, not just chat.

**Primary learning objective:** understand how an AI agent works by building the
agent loop by hand — no AI SDK, no LangChain. Every part (tool registry, loop,
tool-call persistence) is visible, readable code.

## Locked decisions

| Decision | Choice |
|---|---|
| Approach | Hand-rolled agent loop via raw `fetch` to OpenRouter (mirrors `src/connectors/email/classifier.ts` idiom). No new npm dependencies. |
| Model | `meta-llama/llama-3.3-70b-instruct:free` (OpenRouter, key already in `OPENROUTER_API_KEY`) |
| Tools (v1) | `list_tasks`, `create_task`, `complete_task`, `list_attention_items`, `get_coding_stats`, `list_recent_important_emails` |
| Persistence | MongoDB — new `ChatMessage` model, tenant-scoped |
| Streaming | No — v1 is request/response with a client-side thinking indicator |
| Thread model | Single ongoing thread per tenant (no conversation list) |

## Architecture

### 1. Data model — `src/models/chat-message.ts`

```ts
const chatMessageSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant', 'tool'], required: true },
    content: { type: String, required: true },          // text (user/assistant) or tool result JSON (tool)
    toolName: { type: String },                          // set when role === 'tool'
    toolCallId: { type: String },                        // set when role === 'tool'
    createdAt: { type: Date, required: true, default: Date.now, index: true }
  },
  { timestamps: true }
);
chatMessageSchema.index({ tenantId: 1, createdAt: 1 });
```

Every message of every role is persisted, including tool calls and results —
this is the audit trail and the model's working memory across turns.

### 2. Agent core — `src/features/agent/`

**`agent-types.ts`** — shared types:

```ts
export type AgentTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;   // JSON Schema object passed to the LLM API
  execute: (args: Record<string, unknown>, actor: Actor) => Promise<unknown>;
};
```

**`tools.ts`** — the tool registry (array of `AgentTool`):

| Tool | Parameters | Behavior |
|---|---|---|
| `list_tasks` | `status?: 'open'\|'completed'` (default open) | `Task.find({ tenantId, status })` → `[{id, title, dueAt, source}]`, max 20, soonest due first |
| `create_task` | `title: string`, `dueAt: string` (ISO date) | Reuses `createManualTask(actor, …)` from `src/features/tasks/` — inherits externalId/user wiring |
| `complete_task` | `taskId: string` | Sets `status: 'completed'` on the tenant's task; error string if not found |
| `list_attention_items` | — | `AttentionItem.find({ tenantId, status: 'active' })` → `[{severity, reason}]`, max 20 |
| `get_coding_stats` | — | For each connected provider (github/codeforces/leetcode, via `IntegrationCredential`), call the existing connector stats functions (`fetchContributionStats`, codeforces/leetcode `stats.ts`) with the decrypted token; return compact summary. If a provider has no credential, report `"not connected"` for it. Failures per provider are non-blocking. |
| `list_recent_important_emails` | — | `Email.find({ tenantId, classification: 'IMPORTANT', acknowledgedAt: null })` → `[{sender, subject, receivedAt}]`, max 10, newest first |

Tools never return raw documents — always mapped, compact summaries (the LLM
context is precious). All queries are tenant-scoped by the actor passed in.

**`agent-loop.ts`** — the heart. `runAgentTurn(actor, tenantId, userMessage)`:

1. Persist the user message.
2. Load history from Mongo (last 50 messages), map to OpenRouter format.
3. Call `POST https://openrouter.ai/api/v1/chat/completions` with
   `model`, `messages`, `tools` (registry mapped to OpenAI tool format),
   `tool_choice: 'auto'`.
4. If the response contains `tool_calls`: for each call, look up the tool by
   name, validate args, execute with actor, persist result as a `role: 'tool'`
   message, append to the in-memory message list, and loop back to step 3.
   Max **8 iterations** per turn (guard against runaway loops).
   Unknown tool name or thrown error → persist the error string as the tool
   result so the model can recover.
5. When the response has final text (no tool calls): persist it as an
   `assistant` message and return it.
6. Any OpenRouter/network error → return a friendly assistant message
   "Agent error: …" (persisted), never a 500 for a chat turn.

**`system prompt`** (in `agent-loop.ts`): explains the assistant is ToWin's
personal productivity agent, current date, the tools available, that it should
use tools before answering questions about tasks/attention/stats, keep answers
concise, and ask for confirmation before `create_task`/`complete_task` when
the request is ambiguous.

### 3. API — `src/app/api/chat/route.ts`

Follows the exact pattern of `src/app/api/tasks/route.ts` (`requireActor()`, try/catch, 401 on `UNAUTHENTICATED`):

- `GET /api/chat` → `{ messages: ChatMessageView[] }` — the tenant's history,
  oldest first, limit 200. `ChatMessageView = { id, role, content, toolName?, createdAt }`.
- `POST /api/chat` body `{ message: string }` (zod: trimmed, 1–4000 chars) →
  `{ reply: string, toolCalls: { name: string; args: Record<string, unknown>; ok: boolean }[] }`
  — 200 even when the agent had to recover from a tool error; 400 on invalid body;
  401 unauthenticated.

### 4. UI

- **Nav**: add `{ href: '/chat', label: 'Agent' }` to `NAV_ITEMS` in
  `src/components/shell/dashboard-header.tsx` (between Attention and Inbox).
- **`src/app/chat/page.tsx`** (server): `auth()` → tenantId guard (redirect
  `/welcome` if missing, same as `page.tsx`), renders `<ChatWindow />` inside
  the standard `mx-auto max-w-5xl` shell with `DashboardHeader`.
- **`src/components/chat/chat-window.tsx`** (client): on mount `GET /api/chat`,
  render history. Message list: user bubbles right, assistant left (existing
  Tailwind palette — `bone`, `ash`, `obsidian`, `blood` accent). **Tool messages
  render as small chips** (e.g. `⚙ list_tasks ✓`) — collapsed, `title` attr holds
  the result JSON; this is the user's window into what the agent did.
- Input bar pinned to bottom: textarea + Send button; disabled while awaiting
  response; "Thinking…" indicator with elapsed tool-call chips appearing live
  (populated from the POST response's `toolCalls` after completion — v1 does not
  stream intermediate calls).
- Enter sends, Shift+Enter newline. Auto-scroll to newest message.

### 5. Testing

- **Unit (`tests/unit/agent-loop.test.ts`)**: mock global `fetch` — (a) model
  requests a tool → executor runs → result fed back → model answers; (b) model
  requests unknown tool → error result persisted, loop continues; (c) iteration
  cap enforced. Use `setEnvForTesting` pattern from `src/lib/env.ts`.
- **Unit (`tests/unit/tools.test.ts`)**: each tool against mocked models or
  `mongodb-memory-server`-free pure logic where possible.
- **Integration (`tests/integration/chat.test.ts`)**: against `towin-test` DB —
  `GET`/`POST` persistence, tenant isolation (tenant A's history invisible to
  tenant B), `create_task` tool actually creates a task row.
- E2E left out of v1 scope (Playwright mock-server setup is disproportionate).

## File ownership (for parallel agents — no overlap)

| Backend agent owns | Frontend agent owns |
|---|---|
| `src/models/chat-message.ts` | `src/app/chat/page.tsx` |
| `src/features/agent/agent-types.ts` | `src/components/chat/chat-window.tsx` |
| `src/features/agent/tools.ts` | `src/components/shell/dashboard-header.tsx` (nav item) |
| `src/features/agent/agent-loop.ts` | chat styling in `src/app/globals.css` if needed |
| `src/app/api/chat/route.ts` | |
| `tests/unit/agent-loop.test.ts`, `tests/unit/tools.test.ts`, `tests/integration/chat.test.ts` | |

Contract between them = the API section above. Frontend may develop against a
stubbed `GET/POST` while the backend lands.

## Out of scope (v1)

Streaming responses, multiple conversations, message editing/deletion,
tool-call args display beyond `title` tooltip, E2E tests, configurable model.
