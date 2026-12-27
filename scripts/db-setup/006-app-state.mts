import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Small documents about the app itself, one per `_id` (lib/hard-stops.ts):
// - cloudinary_usage and atlas_storage: the last `value` read, when it was read
//   (`checkedAt`) and when to read it again (`nextCheckAt`);
// - admin_api: Cloudinary Admin API `calls` in the hour that began at `windowStart`.
export const step: SetupStep = {
  version: 6,
  name: "app-state",
  up: async (db) => {
    await setValidator(db, "app_state", {
      bsonType: "object",
      required: ["_id"],
      properties: {
        _id: { enum: ["cloudinary_usage", "atlas_storage", "admin_api"] },
        value: { bsonType: "number", minimum: 0 },
        checkedAt: { bsonType: "date" },
        nextCheckAt: { bsonType: "date" },
        windowStart: { bsonType: "date" },
        calls: { bsonType: "number", minimum: 0 },
      },
    });
  },
};
