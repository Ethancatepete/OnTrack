import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const outboxEventSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    type: { type: String, enum: ['task.created', 'task.completed', 'task.dismissed'], required: true },
    aggregateId: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['pending', 'processing', 'processed'], default: 'pending', index: true }
  },
  { timestamps: true }
);

outboxEventSchema.index({ tenantId: 1, status: 1, createdAt: 1 });

export type OutboxEventDocument = InferSchemaType<typeof outboxEventSchema>;
export const OutboxEvent: Model<OutboxEventDocument> = models.OutboxEvent ?? model<OutboxEventDocument>('OutboxEvent', outboxEventSchema);