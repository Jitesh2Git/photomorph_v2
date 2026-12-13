import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Better Auth's rate limiter (rateLimit.storage: "database") keeps one document
// per IP and path: key "<ip>|<path>", the count in the current window, and the
// last request time in milliseconds. Better Auth creates the unique index on
// `key` and deletes old rows itself, so this step only checks the shape.
export const step: SetupStep = {
  version: 3,
  name: "rate-limits",
  up: async (db) => {
    await setValidator(db, "rate_limits", {
      bsonType: "object",
      required: ["key", "count", "lastRequest"],
      properties: {
        key: { bsonType: "string" },
        count: { bsonType: "number", minimum: 0 },
        lastRequest: { bsonType: "number" },
      },
    });
  },
};
