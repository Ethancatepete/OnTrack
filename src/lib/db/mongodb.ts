import mongoose from 'mongoose';
import { loadEnv } from '@/lib/env';

const globalForMongo = globalThis as typeof globalThis & { mongooseConnection?: Promise<typeof mongoose> };

export function connectToDatabase(): Promise<typeof mongoose> {
  globalForMongo.mongooseConnection ??= mongoose.connect(loadEnv().MONGODB_URI);
  return globalForMongo.mongooseConnection;
}

export async function disconnectFromDatabase(): Promise<void> {
  await mongoose.disconnect();
  globalForMongo.mongooseConnection = undefined;
}