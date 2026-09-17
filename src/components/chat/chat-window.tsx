'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * Wire types for the /api/chat contract — see
 * docs/superpowers/specs/2026-09-17-ai-agent-chat-design.md §3.
 *
 * `ok` is not part of the wire format: POST returns it on toolCalls so live
 * turns can render ✓/✕. History from GET has no ok flag, so those chips stay
 * neutral — the result JSON is still in the `title` tooltip either way.
 */
type ChatMessageView = {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  createdAt: string;
};

type ToolCallView = { name: string; args: Record<string, unknown>; ok: boolean };

type ChatMessage = ChatMessageView & { ok?: boolean };

/** Mirrors the POST body's zod schema (1–4000 chars) so the UI fails the same sends the API would. */
const MAX_MESSAGE_LENGTH = 4000;

export function ChatWindow() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [awaiting, setAwaiting] = useState(false);
  const [input, setInput] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [stubbed, setStubbed] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/chat');
        // TODO(stub): while the backend agent hasn't landed GET/POST /api/chat,
        // a 404 here means "route missing" — fall back to local stub data so
        // the UI stays developable. Delete this branch (and stubChatReply /
        // STUB_HISTORY below) once the real route exists.
        if (response.status === 404) {
          if (!cancelled) {
            setStubbed(true);
            setMessages(STUB_HISTORY);
            setPhase('ready');
          }
          return;
        }
        if (!response.ok) throw new Error(`History load failed (${response.status})`);
        const body = (await response.json()) as { messages?: ChatMessage[] };
        if (!cancelled) {
          setMessages(body.messages ?? []);
          setPhase('ready');
        }
      } catch {
        if (!cancelled) setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Keep the newest message in view — instant, not smooth, so it can't lag behind rapid turns. */
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, awaiting]);

  /** Disabled controls can drop focus in some browsers; restore it after each turn. */
  useEffect(() => {
    if (!awaiting) inputRef.current?.focus();
  }, [awaiting]);

  async function send() {
    const text = input.trim();
    if (!text || awaiting) return;

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', content: text, createdAt: new Date().toISOString() }
    ]);
    setInput('');
    setSendError(null);
    setAwaiting(true);

    try {
      let reply: string;
      let toolCalls: ToolCallView[];
      if (stubbed) {
        ({ reply, toolCalls } = await stubChatReply(text));
      } else {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text })
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({ error: 'Request failed' }));
          throw new Error(body.error ?? `Request failed (${response.status})`);
        }
        ({ reply, toolCalls = [] } = (await response.json()) as {
          reply: string;
          toolCalls?: ToolCallView[];
        });
      }

      const createdAt = new Date().toISOString();
      const toolMessages: ChatMessage[] = toolCalls.map((call) => ({
        id: crypto.randomUUID(),
        role: 'tool',
        content: JSON.stringify(call.args),
        toolName: call.name,
        ok: call.ok,
        createdAt
      }));
      setMessages((prev) => [
        ...prev,
        ...toolMessages,
        { id: crypto.randomUUID(), role: 'assistant', content: reply, createdAt }
      ]);
    } catch (error) {
      // The optimistic user message stays in the list on purpose — losing the
      // typed text is worse than a possible duplicate on retry.
      setSendError(error instanceof Error ? error.message : 'Unknown error');
    } finally {
      setAwaiting(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing guard: Enter during IME composition is a commit, not a send.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[26rem] flex-col">
      <h2 className="mb-3 text-[0.6875rem] font-semibold tracking-[0.06em] text-ash uppercase">Agent</h2>
      <Card className="flex min-h-0 flex-1 flex-col">
        <div
          ref={listRef}
          role="log"
          aria-live="polite"
          aria-busy={awaiting || undefined}
          aria-label="Conversation"
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5"
        >
          {phase === 'error' ? (
            <p className="m-auto text-sm text-danger">
              Couldn&apos;t load the conversation. Refresh the page to retry.
            </p>
          ) : null}

          {phase === 'loading' ? <p className="m-auto text-sm text-ash">Loading conversation…</p> : null}

          {phase === 'ready' && messages.length === 0 && !awaiting ? (
            <p className="m-auto max-w-sm text-center text-sm text-ash">
              No messages yet. Ask about your open tasks, attention items, coding stats or important
              email — the agent can act, not just chat.
            </p>
          ) : null}

          {messages.map((message) =>
            message.role === 'tool' ? (
              <ToolChip key={message.id} name={message.toolName ?? 'tool'} title={message.content} ok={message.ok} />
            ) : (
              <MessageBubble key={message.id} message={message} />
            )
          )}

          {awaiting ? (
            <div className="flex items-center gap-2 text-sm text-ash" aria-label="Thinking">
              <span className="chat-dot h-1.5 w-1.5 rounded-full bg-bone/60" />
              <span className="chat-dot h-1.5 w-1.5 rounded-full bg-bone/60" />
              <span className="chat-dot h-1.5 w-1.5 rounded-full bg-bone/60" />
              Thinking…
            </div>
          ) : null}
        </div>

        {sendError ? <p className="px-5 pb-2 text-sm text-danger">{sendError}</p> : null}

        {stubbed ? (
          <p className="border-t border-[var(--border-subtle)] px-5 py-2 text-xs text-warn">
            Backend /api/chat not detected — responses are stubbed locally until it lands.
          </p>
        ) : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
          aria-label="Send a message"
          className="flex items-end gap-3 border-t border-[var(--border-subtle)] p-4"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            maxLength={MAX_MESSAGE_LENGTH}
            disabled={awaiting}
            aria-label="Message"
            placeholder="Ask about tasks, stats, or email…"
            // Mirrors the Input primitive's style — kept inline rather than
            // extracting a shared Textarea until a second call site exists.
            className="max-h-32 min-h-[2.75rem] flex-1 resize-none rounded-md border bg-white/[0.03] px-3 py-2 text-sm text-bone [color-scheme:dark] transition-colors duration-150 placeholder:text-ash focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blood disabled:cursor-not-allowed disabled:opacity-50 border-[var(--border-subtle)] hover:border-[var(--border-hover)]"
          />
          <Button type="submit" disabled={awaiting || !input.trim()}>
            Send
          </Button>
        </form>
      </Card>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const mine = message.role === 'user';
  return (
    <div className={cn('flex flex-col gap-1', mine ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm break-words whitespace-pre-wrap',
          mine ? 'bg-bone text-obsidian' : 'border border-[var(--border-subtle)] bg-raised text-bone'
        )}
      >
        {message.content}
      </div>
      <time className="font-mono text-[0.625rem] text-ash/70" dateTime={message.createdAt}>
        {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </time>
    </div>
  );
}

/** The user's window into what the agent did: collapsed, with the payload in a `title` tooltip. */
function ToolChip({ name, title, ok }: { name: string; title: string; ok?: boolean }) {
  return (
    <span
      title={title}
      className="inline-flex w-fit cursor-help items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-1 font-mono text-[0.6875rem] text-ash"
    >
      <span aria-hidden>⚙</span>
      {name}
      {ok === true ? <span className="text-success">✓</span> : null}
      {ok === false ? <span className="text-danger">✕</span> : null}
    </span>
  );
}

// TODO(stub): everything below exists only until the backend agent lands
// GET/POST /api/chat — delete together with the 404 branch in the mount effect.

const STUB_HISTORY: ChatMessage[] = [
  {
    id: 'stub-greeting',
    role: 'assistant',
    content:
      "I'm your ToWin agent. Ask me about your open tasks, attention items, coding stats or important email — I can also create or complete tasks for you.",
    createdAt: new Date('2026-09-17T09:00:00Z').toISOString()
  }
];

async function stubChatReply(message: string): Promise<{ reply: string; toolCalls: ToolCallView[] }> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  const asksAboutTasks = /\btask/i.test(message);
  return {
    reply: asksAboutTasks
      ? '(stub) You have 2 open tasks — "Ship the pricing page" (due tomorrow) and "Review PR #42" (overdue). Want me to complete one?'
      : `(stub) I received: "${message}". The real agent will answer once the backend lands /api/chat.`,
    toolCalls: asksAboutTasks ? [{ name: 'list_tasks', args: { status: 'open' }, ok: true }] : []
  };
}
