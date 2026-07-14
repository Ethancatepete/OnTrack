import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const auditEventSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    actorUserId: { type: String },
    action: { type: String, required: true },
    entityId: { type: String, required: true },
    entityType: { type: String, required: true },
    payload: { type: Schema.Types.Mixed }
  },
  { timestamps: true }
);

auditEventSchema.index({ tenantId: 1, entityId: 1, occurredAt: 1 });
auditEventSchema.index({ tenantId: 1, action: 1, createdAt: -1 });

export type AuditEventDocument = InferSchemaType<typeof auditEventSchema>;
export const AuditEvent: Model<AuditEventDocument> = models.AuditEvent ?? model<AuditEventDocument>('AuditEvent', auditEventSchema);