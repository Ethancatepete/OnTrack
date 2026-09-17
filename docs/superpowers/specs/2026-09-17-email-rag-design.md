# ToWin Email RAG — Design Spec

Date: 2026-09-17
Status: Approved (Chroma + local Ollama embeddings)
Owner: Ethan
Depends on: AI agent chat feature (spec: 2026-09-17-ai-agent-chat-design.md) — `search_emails` registers in its tool registry

## Goal

Semantic search over full email bodies so the chat agent can answer questions
like "what did the professor say about the deadline?" — retrieving by meaning,
not keywords. Learning objective: build a real RAG pipeline (embed → vector
store → retrieve) by hand.

## Locked decisions

| Decision | Choice |
|---|---|
| Depth | Full email bodies (Gmail `format: 'full'` — same per-message quota as current `metadata` calls) |
| Embeddings | Local Ollama, model `nomic-embed-text` (~274MB one-time pull; already-running Ollama server) |
| Vector store | Chroma as a 4th docker-compose service (localhost-only port binding) |
| Tenant isolation | One Chroma collection per tenant: `towin_emails_{tenantId}` |
| Indexing sync | Inline in the existing email poller after save; `indexedAt` ledger field + idempotent backfill script |
| Chunking | None in v1 — one vector per email (document = subject + bodyText, body truncated at 15k chars for embed input) |

## Architecture

```
INGEST (background, extends existing email-poller):
  Gmail poll → messages.get(format:'full') → extractBodyText
    → Email doc gains bodyText (Mongo)
    → embedder.embed([subject + body]) via Ollama localhost
    → chroma-client.upsertEmails(tenantId, …) → set indexedAt

QUERY (agent tool, on demand):
  search_emails({ query }) → embed(query) → Chroma query top-5
    → [{subject, sender, receivedAt, excerpt}] → LLM answers
```

## Infrastructure

- `compose.yaml` — new service (same pattern as mongodb/redis):
  ```yaml
  chroma:
    image: chromadb/chroma
    ports: ["127.0.0.1:8000:8000"]
    volumes: [chroma_data:/chroma/chroma]
  ```
  `127.0.0.1:` binding is deliberate — Chroma has no auth; keep it off the network.
- New volume: `chroma_data`.
- New npm dep: `chromadb` (JS client).
- Env (`src/lib/env.ts` + `.env.example`), all optional with defaults:
  `CHROMA_URL` (default `http://localhost:8000`), `OLLAMA_BASE_URL`
  (default `http://localhost:11434`), `OLLAMA_EMBED_MODEL` (default `nomic-embed-text`).
- One-time on the dev machine: `ollama pull nomic-embed-text`.

## Model change — `src/models/email.ts`

- `bodyText: { type: String, default: '', maxlength: 50000 }`
- `indexedAt: { type: Date, default: null, index: true }`
- Existing indexes untouched.

## Gmail client — `src/connectors/email/gmail-client.ts`

- Switch `format: 'metadata'` → `'full'` in the per-message `messages.get`.
- New pure exported helper `extractBodyText(payload: gmail_v1.Schema$Message['payload']): string`:
  walks the MIME parts tree depth-first, prefers first `text/plain` part,
  falls back to `text/html` with tags stripped (`replace(/<[^>]+>/g, ' ')` +
  whitespace collapse), base64 `data` decoded (Buffer.from(data, 'base64').toString('utf8')),
  returns `''` for nothing found. Cap return at 50k chars.
- `FetchedEmail` gains `bodyText: string`; populated in the existing map.

## New module — `src/features/rag/`

- **`embedder.ts`** — `embed(texts: string[]): Promise<number[][]>`:
  POST `{OLLAMA_BASE_URL}/api/embed` body `{ model, input: texts }`; returns
  `data.embeddings`. Batch (single call — Ollama accepts input arrays). Mirrors
  the raw-fetch idiom of `email/classifier.ts`. Throws on non-OK.
- **`chroma-client.ts`** — thin wrapper over `chromadb`'s `ChromaClient`:
  - `ensureCollection(tenantId)` → `getOrCreateCollection({ name: 'towin_emails_' + tenantId })`
  - `upsertEmails(tenantId, items: { id, embedding, document, metadata }[])` → `collection.upsert({ ids, embeddings, documents, metadatas })`
  - `queryEmails(tenantId, queryEmbedding: number[], k: number)` → `collection.query({ queryEmbeddings: [v], nResults: k, include: ['metadatas', 'documents'] })`, returns `{ id, metadata, document }[]`
  - metadata per email: `{ gmailId, subject, sender, receivedAt }` (ISO string); id = gmailId.
- **`index-email.ts`** — `indexEmails(tenantId: string, emails: EmailLean[]): Promise<void>`:
  builds texts = `subject + '\n\n' + bodyText.slice(0, 15000)`, skips emails with
  empty bodyText (subject-only emails still embed: text = subject), calls embed →
  upsert → `Email.updateMany({ _id: { $in } }, { indexedAt: new Date() })`.

## Poller wiring — `src/workers/email-poller.ts`

After the existing per-email save (and classification), call
`indexEmails(tenantId, [savedDoc])` **non-blocking**: `.catch()` logs a warning
and leaves `indexedAt` null — the backfill script is the recovery path. No
BullMQ queue for v1; Ollama is local and fast.

## Backfill — `scripts/backfill-email-embeddings.ts`

New npm script `rag:backfill` (`tsx --env-file=.env.local scripts/backfill-email-embeddings.ts`):
query `{ bodyText: { $ne: '' }, indexedAt: null }` in batches of 50 → `indexEmails`
per batch → prints counts. Idempotent; run anytime (also after enabling full-body
fetch so old emails gain bodies on next poll… note: old emails will NOT gain
bodyText retroactively since the poller only fetches new mail — backfill only
indexes what has bodies; a historical re-fetch is out of scope).

## Agent tool — `search_emails` in `src/features/agent/tools.ts`

- name `search_emails`, parameters JSON Schema: `{ query: string }` (required, min 1 char)
- execute: `embed([query])` → `queryEmails(tenantId, v, 5)` → map to
  `[{ subject, sender, receivedAt, excerpt }]` where excerpt = first 200 chars
  of the returned document after the subject line (trim/normalize whitespace).
- On embedder/Chroma failure: return error string result (loop handles it),
  never throw past the tool boundary.
- Zero changes to `agent-loop.ts` — the registry is the integration point.

## Tests

- **Unit (`tests/unit/rag-*.test.ts`)**: `extractBodyText` (plain part, html
  fallback, nested multipart, empty payload, 50k cap); `embedder` with mocked
  fetch; `search_emails` tool with mocked embedder+chroma.
- **Integration (`tests/integration/rag.test.ts`)**: against real Chroma
  (test collection name prefix `towin_test_`): upsert → query returns the right
  doc; `indexEmails` sets `indexedAt` in Mongo (towin-test DB).
- Skip E2E (agent-chat E2E already out of scope).

## File ownership (backend pane does all of it)

`compose.yaml`, `package.json` (dep + script), `.env.example`, `src/lib/env.ts`,
`src/models/email.ts`, `src/connectors/email/gmail-client.ts`,
`src/features/rag/*`, `src/workers/email-poller.ts`,
`scripts/backfill-email-embeddings.ts`, `src/features/agent/tools.ts` (register
tool only), `tests/unit/rag-*.test.ts`, `tests/integration/rag.test.ts`.
Frontend pane: nothing (chat UI renders tool results generically).

## Out of scope (v1)

Chunking + overlap, hybrid BM25+vector, reranking, attachments, historical
body backfill for pre-feature emails, embeddings via cloud APIs, Chroma auth.
