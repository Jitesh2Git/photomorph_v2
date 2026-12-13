import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Better Auth's collections (MongoDB adapter, usePlural). Better Auth creates its
// own indexes (unique users.email and sessions.token, userId and identifier
// lookups) when it starts, so this step only adds what it doesn't: validators
// for the fields it writes, and TTL indexes that delete expired documents.
const optionalString = { bsonType: ["string", "null"] };

export const step: SetupStep = {
  version: 1,
  name: "auth",
  up: async (db) => {
    await setValidator(db, "users", {
      bsonType: "object",
      required: ["name", "email", "emailVerified", "createdAt", "updatedAt"],
      properties: {
        name: { bsonType: "string" },
        email: { bsonType: "string", pattern: "^[^A-Z]+@[^A-Z]+$" },
        emailVerified: { bsonType: "bool" },
        image: optionalString,
        createdAt: { bsonType: "date" },
        updatedAt: { bsonType: "date" },
      },
    });

    await setValidator(db, "sessions", {
      bsonType: "object",
      required: ["token", "userId", "expiresAt", "createdAt", "updatedAt"],
      properties: {
        token: { bsonType: "string" },
        userId: { bsonType: "objectId" },
        expiresAt: { bsonType: "date" },
        ipAddress: optionalString,
        userAgent: optionalString,
        createdAt: { bsonType: "date" },
        updatedAt: { bsonType: "date" },
      },
    });

    await setValidator(db, "accounts", {
      bsonType: "object",
      required: ["accountId", "providerId", "userId", "createdAt", "updatedAt"],
      properties: {
        accountId: { bsonType: "string" },
        providerId: { bsonType: "string" },
        userId: { bsonType: "objectId" },
        password: optionalString,
        createdAt: { bsonType: "date" },
        updatedAt: { bsonType: "date" },
      },
    });

    await setValidator(db, "verifications", {
      bsonType: "object",
      required: ["identifier", "value", "expiresAt"],
      properties: {
        identifier: { bsonType: "string" },
        value: { bsonType: "string" },
        expiresAt: { bsonType: "date" },
      },
    });

    // MongoDB deletes a document shortly after its expiresAt (expireAfterSeconds: 0).
    await db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await db.collection("verifications").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  },
};
