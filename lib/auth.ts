import "server-only";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins/username";
import type { MongoClient } from "mongodb";
import { deleteUserData } from "@/lib/account-cleanup";
import { deleteCreditHistory, giveFreeCredits } from "@/lib/credits";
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
      deleteUser: {
        enabled: true,
        // Runs after the password check. If it throws, the account isn't deleted.
        beforeDelete: async (user) => {
          try {
            await deleteUserData(user.id);
          } catch {
            // Not the original error: Cloudinary's can hold the API secret.
            console.error("Account clean-up failed; the account was kept");
            throw new APIError("SERVICE_UNAVAILABLE", { code: "ACCOUNT_CLEANUP_FAILED" });
          }
        },
        // Again, for credits that changed between the clean-up and now.
        afterDelete: async (user) => {
          await deleteCreditHistory(user.id).catch(() => {
            console.error("Could not delete the last credit history of a deleted account");
          });
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          // Runs once the account is saved, so an error here would only tell the visitor
          // that a sign-up that worked has failed. getCredits() gives them later instead.
          after: async (user) => {
            await giveFreeCredits(user.id).catch(() => {
              console.error("Could not give a new user the free credits yet");
            });
          },
        },
      },
    },
    hooks: {
      // Better Auth would let anyone set their picture to any address, at sign-up or later.
      // Only lib/avatars.ts sets it, after checking the uploaded file.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.body && typeof ctx.body === "object" && "image" in ctx.body) {
          throw new APIError("BAD_REQUEST", { message: "The picture can't be set this way" });
        }
      }),
    },
    // Limits requests per IP and path, counted in MongoDB (rate_limits) so every
    // server instance shares the count. Better Auth only turns it on in
    // production by default; on everywhere so it's tested the same way.
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "rate_limit",
      // Other auth calls: 100 per 10 seconds (Better Auth's default).
      // Password-checking calls: 5 per 10 minutes, against password guessing.
      customRules: {
        "/sign-in/email": { window: 600, max: 5 },
        "/sign-up/email": { window: 600, max: 5 },
        "/change-password": { window: 600, max: 5 },
        "/delete-user": { window: 600, max: 5 },
      },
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
