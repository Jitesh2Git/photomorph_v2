import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { MongoClient } from "mongodb";
import mongoose from "mongoose";
import { env } from "@/lib/env";

// One MongoClient per server process, shared by Mongoose (our models) and,
// from step 7, Better Auth, so they share one pool and can share transactions.
// The promise is kept on globalThis so hot reload in `next dev` reuses it.
const globalForDb = globalThis as typeof globalThis & { mongoClient?: Promise<MongoClient> };

const connect = async () => {
  const client = new MongoClient(env.MONGODB_URI, {
    maxPoolSize: 10, // Atlas M0 allows 500 connections across all server instances
    maxIdleTimeMS: 5000, // close idle connections soon, so paused instances don't hold them
    serverSelectionTimeoutMS: 5000,
  });
  // On Vercel, keeps a function alive just long enough to close idle
  // connections before it's suspended. Does nothing anywhere else.
  attachDatabasePool(client);
  await client.connect();
  // Mongoose needs a connected client; attach it once.
  if (mongoose.connection.readyState === 0) {
    mongoose.connection.setClient(client);
  }
  return client;
};

export const getClient = () => {
  if (!globalForDb.mongoClient) {
    globalForDb.mongoClient = connect().catch((error) => {
      // A client whose first connection failed stays closed for good,
      // so forget it: the next call tries again with a new one.
      globalForDb.mongoClient = undefined;
      throw error;
    });
  }
  return globalForDb.mongoClient;
};

// The database named in the URI (`photomorph` locally).
export const getDb = async () => (await getClient()).db();
