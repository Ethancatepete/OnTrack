import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

/**
 * One message in the tenant's single ongoing agent-chat thread.
 * Every role is persisted: user text, assistant text (including pure
 * tool-call requests), and tool results. Together these rows are the
 * audit trail AND the model's working memory across turns — history is
 * replayed from them, so tool results must be reconstructable into a
 * valid message list (tool result preceded by its assistant request).
 */
const chatMessageSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant', 'tool'], required: true },
    content: { type: String, required: true }, // text (user/assistant) or tool result JSON (tool)
    toolName: { type: String }, // set when role === 'tool'
    toolCallId: { type: String }, // set when role === 'tool'
    // Set when an assistant message requested tool calls: [{ id, name, args }]
    toolCalls: { type: Array, default: undefined },
    createdAt: { type: Date, required: true, default: Date.now, index: true }
  },
  { timestamps: true }
);
chatMessageSchema.index({ tenantId: 1, createdAt: 1 });

export type ChatMessageDocument = InferSchemaType<typeof chatMessageSchema>;
export const ChatMessage: Model<ChatMessageDocument> =
  models.ChatMessage ?? model<ChatMessageDocument>('ChatMessage', chatMessageSchema);
