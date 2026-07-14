import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const membershipSchema = new Schema(
  {
    tenantId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    role: { type: String, enum: ['owner', 'member'], required: true }
  },
  { timestamps: true }
);

membershipSchema.index({ tenantId: 1, userId: 1 }, { unique: true });
membershipSchema.index({ userId: 1, role: 1 });

export type MembershipDocument = InferSchemaType<typeof membershipSchema>;
export const Membership: Model<MembershipDocument> = models.Membership ?? model<MembershipDocument>('Membership', membershipSchema);