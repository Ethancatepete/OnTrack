import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const integrationCredentialSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    provider: { type: String, required: true, enum: ['github', 'canvas', 'codeforces', 'leetcode', 'cses', 'google'] },
    ciphertext: { type: String, required: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true }
  },
  { timestamps: true }
);

integrationCredentialSchema.index({ tenantId: 1, provider: 1 }, { unique: true });

export type IntegrationCredentialDocument = InferSchemaType<typeof integrationCredentialSchema>;
export const IntegrationCredential: Model<IntegrationCredentialDocument> =
  models.IntegrationCredential ?? model<IntegrationCredentialDocument>('IntegrationCredential', integrationCredentialSchema);