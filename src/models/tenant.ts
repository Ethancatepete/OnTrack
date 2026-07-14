import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const tenantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 }
  },
  { timestamps: true }
);

export type TenantDocument = InferSchemaType<typeof tenantSchema>;
export const Tenant: Model<TenantDocument> = models.Tenant ?? model<TenantDocument>('Tenant', tenantSchema);