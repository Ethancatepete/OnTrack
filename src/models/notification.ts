import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const notificationSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    attentionItemId: { type: String, index: true },
    dedupeKey: { type: String, required: true },
    kind: { type: String, required: true, maxlength: 60 },
    message: { type: String, required: true, maxlength: 400 },
    status: {
      type: String,
      enum: ['new', 'seen', 'acknowledged', 'snoozed', 'resolved', 'expired'],
      required: true,
      default: 'new',
      index: true
    },
    snoozedUntil: { type: Date },
    seenAt: { type: Date },
    acknowledgedAt: { type: Date }
  },
  { timestamps: true }
);

notificationSchema.index({ tenantId: 1, dedupeKey: 1 }, { unique: true });
notificationSchema.index({ tenantId: 1, status: 1, createdAt: 1 });

export type NotificationDocument = InferSchemaType<typeof notificationSchema>;
export const Notification: Model<NotificationDocument> = models.Notification ?? model<NotificationDocument>('Notification', notificationSchema);