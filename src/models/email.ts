import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const emailSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    gmailId: { type: String, required: true },
    threadId: { type: String, required: true },
    sender: { type: String, required: true },
    senderDomain: { type: String, required: true },
    subject: { type: String, required: true, maxlength: 500 },
    snippet: { type: String, required: true, maxlength: 1000 },
    receivedAt: { type: Date, required: true, index: true },
    classification: { type: String, enum: ['IMPORTANT', 'SPAM'], required: true, index: true },
    classificationReason: { type: String, required: true, maxlength: 400 },
    acknowledgedAt: { type: Date, default: null, index: true },
    // Email RAG: extracted plain-text body (semantically searchable) and the
    // sync ledger for the Chroma index — null = not yet embedded.
    bodyText: { type: String, default: '', maxlength: 50000 },
    indexedAt: { type: Date, default: null, index: true }
  },
  { timestamps: true }
);

emailSchema.index({ tenantId: 1, gmailId: 1 }, { unique: true });
emailSchema.index({ tenantId: 1, classification: 1, acknowledgedAt: 1, receivedAt: -1 });

export type EmailDocument = InferSchemaType<typeof emailSchema>;
export const Email: Model<EmailDocument> = models.Email ?? model<EmailDocument>('Email', emailSchema);
