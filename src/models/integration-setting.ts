import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

/**
 * Per-tenant, non-secret connector configuration. Distinct from IntegrationCredential
 * (which stores encrypted secrets). Use this for public handles, instance URLs, etc.
 * The `config` sub-document holds provider-specific fields as plain keys.
 */
const integrationSettingSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    provider: {
      type: String,
      required: true,
      enum: ['github', 'canvas', 'codeforces', 'leetcode', 'cses']
    },
    config: {
      type: { handle: String },
      required: true,
      default: {}
    }
  },
  { timestamps: true }
);

integrationSettingSchema.index({ tenantId: 1, provider: 1 }, { unique: true });

export type IntegrationSettingDocument = InferSchemaType<typeof integrationSettingSchema>;
export const IntegrationSetting: Model<IntegrationSettingDocument> =
  models.IntegrationSetting ?? model<IntegrationSettingDocument>('IntegrationSetting', integrationSettingSchema);
