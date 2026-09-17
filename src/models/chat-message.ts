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
    // text (user/assistant) or tool result JSON (tool); '' = pure tool-call
    // request. Mongoose's default String `required` check treats '' as
    // missing, so requiredness is waived exactly for '' — null/undefined
    // still fail. (A global Schema.Types.String.checkRequired override would
    // change required semantics for every model in the app.)
    content: {
      type: String,
      required: function (this: { content?: string | null }) {
        return this.content !== '';
      }
    },
    toolName: { type: String }, // set when role === 'tool'
    toolCallId: { type: String }, // set when role === 'tool'
    // Set when an assistant message requested tool calls: [{ id, name, args }]
    toolCalls: { type: Array, default: undefined },
    createdAt: { type: Date, required: true, default: Date.now, index: true }
  },
  { timestamps: true }
);
chatMessageSchema.index({ tenantId: 1, createdAt: 1 });

// The function form of `required` above (needed to allow content: '') makes
// InferSchemaType treat content as optional — intersect it back to required
// so consumers (e.g. the loop's history replay) keep a non-optional string.
export type ChatMessageDocument = InferSchemaType<typeof chatMessageSchema> & {
  content: string;
};
export const ChatMessage: Model<ChatMessageDocument> =
  models.ChatMessage ?? model<ChatMessageDocument>('ChatMessage', chatMessageSchema);
