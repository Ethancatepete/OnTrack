import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const userSchema = new Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true }
  },
  { timestamps: true }
);

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User: Model<UserDocument> = models.User ?? model<UserDocument>('User', userSchema);