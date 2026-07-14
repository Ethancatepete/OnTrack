import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const attentionItemSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    taskId: { type: String, index: true },
    dedupeKey: { type: String, required: true },
    severity: { type: String, enum: ['overdue', 'urgent-due', 'near-due', 'streak-at-risk', 'source-stale', 'info'], required: true },
    priority: { type: Number, required: true, min: 1, max: 6 },
    reason: { type: String, required: true, maxlength: 400 },
    status: { type: String, enum: ['active', 'resolved', 'expired'], required: true, default: 'active' }
  },
  { timestamps: true }
);

attentionItemSchema.index({ tenantId: 1, dedupeKey: 1 }, { unique: true });
attentionItemSchema.index({ tenantId: 1, status: 1, priority: 1 });

export type AttentionItemDocument = InferSchemaType<typeof attentionItemSchema>;
export const AttentionItem: Model<AttentionItemDocument> = models.AttentionItem ?? model<AttentionItemDocument>('AttentionItem', attentionItemSchema);