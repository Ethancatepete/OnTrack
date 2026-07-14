import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const taskSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    externalId: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    dueAt: { type: Date, required: true, index: true },
    status: { type: String, enum: ['open', 'completed', 'dismissed'], required: true, default: 'open' },
    source: { type: String, enum: ['manual', 'canvas', 'github', 'codeforces', 'leetcode', 'cses'], required: true },
    sourceUrl: { type: String },
    notes: { type: String, maxlength: 2000 },
    createdByUserId: { type: String, required: true }
  },
  { timestamps: true }
);

taskSchema.index({ tenantId: 1, externalId: 1 }, { unique: true });
taskSchema.index({ tenantId: 1, status: 1, dueAt: 1 });

export type TaskDocument = InferSchemaType<typeof taskSchema>;
export const Task: Model<TaskDocument> = models.Task ?? model<TaskDocument>('Task', taskSchema);