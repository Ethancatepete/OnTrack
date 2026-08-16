import { type InferSchemaType, type Model, Schema, model, models } from 'mongoose';

const userSchema = new Schema(
  {
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    name: { type: String, trim: true, maxlength: 120 },
    // Optional: OAuth-only users (Google/GitHub) never set a password.
    passwordHash: { type: String, required: false }
  },
  { timestamps: true }
);

export type UserDocument = InferSchemaType<typeof userSchema>;
export const User: Model<UserDocument> = models.User ?? model<UserDocument>('User', userSchema);