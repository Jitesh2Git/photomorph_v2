import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Our own limits (lib/rate-limits.ts): `_id` is "<userId>|<action>", or "app|<action>"
// for a limit everyone shares. Better Auth's `rate_limits` is separate.
export const step: SetupStep = {
  version: 7,
  name: "user-rate-limits",
  up: async (db) => {
    await setValidator(db, "user_rate_limits", {
      bsonType: "object",
      required: ["_id", "count", "expiresAt"],
      properties: {
        _id: { bsonType: "string" },
        count: { bsonType: "number", minimum: 0 },
        expiresAt: { bsonType: "date" },
      },
    });
    // MongoDB deletes a counter shortly after its window ends.
    await db
      .collection("user_rate_limits")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  },
};
