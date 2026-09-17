import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireActor } from '@/lib/auth/authorization';
import { ChatMessage } from '@/models/chat-message';
import { runAgentTurn } from '@/features/agent/agent-loop';

export type ChatMessageView = {
  id: string;
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolName?: string;
  createdAt: string;
};

const chatInputSchema = z.object({
  message: z.string().trim().min(1).max(4000)
});

export async function GET() {
  try {
    const actor = await requireActor();
    // Last 200 messages, oldest first. Same-millisecond writes keep
    // insertion order via the _id tiebreak.
    const recent = await ChatMessage.find({ tenantId: actor.tenantId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(200)
      .lean();
    recent.reverse();
    // Assistant rows with empty content are pure tool-call requests — the
    // tool result rows are the user-visible trace of what the agent did.
    const messages: ChatMessageView[] = recent
      .filter((doc) => doc.role !== 'assistant' || doc.content !== '')
      .map((doc) => ({
        id: doc._id.toString(),
        role: doc.role,
        content: doc.content,
        ...(doc.role === 'tool' ? { toolName: doc.toolName ?? undefined } : {}),
        createdAt: doc.createdAt.toISOString()
      }));
    return NextResponse.json({ messages });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor();
    const body = await request.json();
    const { message } = chatInputSchema.parse(body);
    // Tool errors are recovered from inside the loop; a successful POST only
    // fails as 400 (bad body) or 401 (no session) — never a 500 for a chat turn.
    const { reply, toolCalls } = await runAgentTurn(actor, message);
    return NextResponse.json({ reply, toolCalls });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHENTICATED') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    return NextResponse.json({ error: 'Invalid message' }, { status: 400 });
  }
}
