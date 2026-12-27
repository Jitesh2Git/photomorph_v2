import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// A user's images (models/image.ts), with every version embedded. The limits match
// lib/image-limits.ts. Only "private" is allowed until Phase 5 adds sharing.
export const step: SetupStep = {
  version: 4,
  name: "images",
  up: async (db) => {
    await setValidator(db, "images", {
      bsonType: "object",
      required: [
        "ownerId",
        "publicId",
        "format",
        "width",
        "height",
        "bytes",
        "title",
        "tags",
        "albumIds",
        "favourite",
        "visibility",
        "currentVersion",
        "versions",
        "createdAt",
      ],
      properties: {
        ownerId: { bsonType: "objectId" },
        publicId: { bsonType: "string", pattern: "^(local|prod)/users/[a-f0-9]{24}/[^/]+$" },
        format: { enum: ["jpg", "png", "webp", "heic"] },
        width: { bsonType: "int", minimum: 1 },
        height: { bsonType: "int", minimum: 1 },
        bytes: { bsonType: "int", minimum: 1, maximum: 10 * 1024 * 1024 },
        title: { bsonType: "string", minLength: 1, maxLength: 255 },
        tags: {
          bsonType: "array",
          maxItems: 20,
          uniqueItems: true,
          items: { bsonType: "string", minLength: 1, maxLength: 30, pattern: "^[^A-Z]+$" },
        },
        albumIds: { bsonType: "array", uniqueItems: true, items: { bsonType: "objectId" } },
        favourite: { bsonType: "bool" },
        visibility: { enum: ["private"] },
        currentVersion: { bsonType: "int", minimum: 1 },
        versions: {
          bsonType: "array",
          minItems: 1,
          items: {
            bsonType: "object",
            required: ["n", "op", "params", "transformation", "cost", "createdAt"],
            properties: {
              n: { bsonType: "int", minimum: 1 },
              op: { bsonType: "string", minLength: 1 },
              params: { bsonType: "object" },
              transformation: { bsonType: ["string", "null"] },
              cost: { bsonType: "int", minimum: 0 },
              createdAt: { bsonType: "date" },
            },
          },
        },
        createdAt: { bsonType: "date" },
      },
    });

    const images = db.collection("images");
    await images.createIndex({ publicId: 1 }, { unique: true });
    // The grid and its filters, all sorted by date. `_id` breaks ties between images
    // saved in the same millisecond, so paging never skips or repeats one.
    await images.createIndex({ ownerId: 1, createdAt: -1, _id: -1 });
    await images.createIndex({ ownerId: 1, tags: 1, createdAt: -1, _id: -1 });
    await images.createIndex({ ownerId: 1, albumIds: 1, createdAt: -1, _id: -1 });
    await images.createIndex({ ownerId: 1, favourite: 1, createdAt: -1, _id: -1 });
  },
};
