import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Better Auth's username plugin adds `username` to users (lowercase, 3–30 of
// a-z, 0-9, _ and .). Better Auth creates its unique index itself (only on
// users who have one), so this step only checks the field's shape.
// collMod replaces the whole validator, so it repeats 001's users rules.
const optionalString = { bsonType: ["string", "null"] };

export const step: SetupStep = {
  version: 2,
  name: "username",
  up: async (db) => {
    await setValidator(db, "users", {
      bsonType: "object",
      required: ["name", "email", "emailVerified", "createdAt", "updatedAt"],
      properties: {
        name: { bsonType: "string" },
        email: { bsonType: "string", pattern: "^[^A-Z]+@[^A-Z]+$" },
        emailVerified: { bsonType: "bool" },
        image: optionalString,
        username: { bsonType: "string", pattern: "^[a-z0-9_.]{3,30}$" },
        createdAt: { bsonType: "date" },
        updatedAt: { bsonType: "date" },
      },
    });
  },
};
