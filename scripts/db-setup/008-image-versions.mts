import type { SetupStep } from "./lib.mts";
import { setValidator } from "./lib.mts";

// Lets a version have a file of its own, a size and a parent (models/image.ts), and allows
// 50 versions per image. A new validator replaces the old one, so the rest is repeated from
// 004-images. The new fields are optional: images from before this step stay valid.
export const step: SetupStep = {
  version: 8,
  name: "image-versions",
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
          maxItems: 50,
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
              parent: { bsonType: "int", minimum: 1 },
              // Only an AI result ("edit-…"), never another image's original.
              publicId: {
                bsonType: "string",
                pattern: "^(local|prod)/users/[a-f0-9]{24}/edit-[0-9a-f-]{36}$",
              },
              width: { bsonType: "int", minimum: 1 },
              height: { bsonType: "int", minimum: 1 },
              format: { enum: ["jpg", "png", "webp", "heic"] },
              bytes: { bsonType: "int", minimum: 1, maximum: 10 * 1024 * 1024 },
            },
          },
        },
        createdAt: { bsonType: "date" },
      },
    });
  },
};
