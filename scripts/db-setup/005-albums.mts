import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// A user's albums (models/album.ts). Images point to them with `albumIds`.
export const step: SetupStep = {
  version: 5,
  name: "albums",
  up: async (db) => {
    await setValidator(db, "albums", {
      bsonType: "object",
      required: ["ownerId", "name", "createdAt"],
      properties: {
        ownerId: { bsonType: "objectId" },
        name: { bsonType: "string", minLength: 1, maxLength: 50 },
        createdAt: { bsonType: "date" },
      },
    });

    // Unique per owner. Strength 2 ignores case, so "Cats" and "cats" count as the same.
    await db
      .collection("albums")
      .createIndex(
        { ownerId: 1, name: 1 },
        { unique: true, collation: { locale: "en", strength: 2 } },
      );
  },
};
