import "server-only";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import type { MongoClient } from "mongodb";
import { getClient } from "@/lib/db";
import { env } from "@/lib/env";

// `better-auth/minimal` leaves out Better Auth's SQL toolkit (Kysely), which a
// MongoDB app never uses.
const createAuth = (client: MongoClient) =>
  betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    // Our shared client (decision 0004): with `client`, the adapter runs its
    // multi-step writes (user + account on sign-up) in a transaction.
    database: mongodbAdapter(client.db(), { client, usePlural: true }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    user: {
      // The profile page's "Delete account" (asks for the password).
      deleteUser: { enabled: true },
    },
    plugins: [
      // A unique, lowercase `username` (3–30 letters, digits, _ or .) for public
      // profiles. Better Auth checks it's free and indexes it itself.
      username({ displayUsername: false }),
      // Lets server actions set Better Auth's cookies. Must stay the last plugin.
      nextCookies(),
    ],
  });

export type Auth = ReturnType<typeof createAuth>;

// The adapter needs a connected database, so Better Auth is created once the
// shared client has connected, then reused. Like getClient(), a failure is
// forgotten so the next request tries again.
let authPromise: Promise<Auth> | undefined;

export const getAuth = () => {
  if (!authPromise) {
    authPromise = getClient()
      .then(createAuth)
      .catch((error) => {
        authPromise = undefined;
        throw error;
      });
  }
  return authPromise;
};
