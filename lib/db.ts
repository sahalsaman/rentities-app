import mongoose from "mongoose";
import { env } from "@/environment";

type MongoCache = { connection: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalForMongo = globalThis as typeof globalThis & { __rentitiesMongo?: MongoCache };
const cache = globalForMongo.__rentitiesMongo ?? { connection: null, promise: null };
globalForMongo.__rentitiesMongo = cache;

/** Reuses one MongoDB connection across route invocations and development reloads. */
export default async function connectMongoDB(): Promise<typeof mongoose> {
  if (cache.connection) return cache.connection;

  const uri = process.env.MONGODB_URI || (env.DB_USER_NAME && env.DB_PASSWORD
    ? `mongodb+srv://${env.DB_USER_NAME}:${env.DB_PASSWORD}@cluster0.fbngfbs.mongodb.net/?retryWrites=true&w=majority`
    : "");
  if (!uri) throw new Error("MONGODB_URI is not configured.");

  cache.promise ??= mongoose.connect(uri, env.DB_NAME ? { dbName: env.DB_NAME } : undefined);
  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}
