import mongoose, { Error as MongooseError, Schema, Types } from "mongoose";
import { describe, expect, it, vi } from "vitest";
import { MAX_IMAGE_BYTES, MAX_TAGS, MAX_VERSIONS } from "@/lib/image-limits";
import { AlbumModel } from "@/models/album";
import { CreditEntryModel } from "@/models/credit-entry";
import { ImageModel } from "@/models/image";

vi.mock("server-only", () => ({}));

const ownerId = new Types.ObjectId();
const image = (changes: object = {}) =>
  new ImageModel({
    ownerId,
    publicId: `local/users/${ownerId}/photo`,
    format: "jpg",
    width: 800,
    height: 600,
    bytes: 1234,
    title: "Photo",
    ...changes,
  });

// The names of the fields that failed, or [] when the document is valid.
const invalidFields = async (doc: { validate: () => Promise<void> }) => {
  try {
    await doc.validate();
    return [];
  } catch (error) {
    if (error instanceof MongooseError.ValidationError) return Object.keys(error.errors);
    throw error;
  }
};

describe("ImageModel", () => {
  it("starts private, with the original as version 1", async () => {
    const doc = image();
    expect(await invalidFields(doc)).toEqual([]);
    expect(doc.toObject()).toMatchObject({
      tags: [],
      albumIds: [],
      favourite: false,
      visibility: "private",
      currentVersion: 1,
      versions: [{ n: 1, op: "original", params: {}, transformation: null, cost: 0 }],
    });
  });

  it("refuses what the limits don't allow", async () => {
    expect(await invalidFields(image({ format: "gif" }))).toEqual(["format"]);
    expect(await invalidFields(image({ bytes: MAX_IMAGE_BYTES + 1 }))).toEqual(["bytes"]);
    expect(await invalidFields(image({ width: 1.5 }))).toEqual(["width"]);
    expect(await invalidFields(image({ visibility: "public" }))).toEqual(["visibility"]);
    expect(await invalidFields(image({ versions: [] }))).toEqual(["versions"]);
    expect(await invalidFields(image({ ownerId: undefined }))).toEqual(["ownerId"]);
  });

  it("allows up to 50 versions", async () => {
    const versions = (count: number) =>
      Array.from({ length: count }, (_, i) => ({ n: i + 1, op: i ? "rotate" : "original" }));
    expect(await invalidFields(image({ versions: versions(MAX_VERSIONS) }))).toEqual([]);
    expect(await invalidFields(image({ versions: versions(MAX_VERSIONS + 1) }))).toEqual([
      "versions",
    ]);
  });

  it("cleans tags, and refuses too many or repeated ones", async () => {
    expect([...image({ tags: [" Beach ", "SUN"] }).tags]).toEqual(["beach", "sun"]);
    const tooMany = Array.from({ length: MAX_TAGS + 1 }, (_, i) => `tag${i}`);
    expect(await invalidFields(image({ tags: tooMany }))).toEqual(["tags"]);
    expect(await invalidFields(image({ tags: ["sun", "Sun"] }))).toEqual(["tags"]);
  });
});

describe("AlbumModel", () => {
  it("needs a name of 1 to 50 characters", async () => {
    const album = (name: string) => new AlbumModel({ ownerId, name });
    expect(await invalidFields(album(" Holidays "))).toEqual([]);
    expect(await invalidFields(album("   "))).toEqual(["name"]);
    expect(await invalidFields(album("x".repeat(51)))).toEqual(["name"]);
  });
});

describe("CreditEntryModel", () => {
  const entry = (changes: object = {}) =>
    new CreditEntryModel({
      userId: ownerId,
      delta: 15,
      reason: "signup",
      balanceAfter: 15,
      ...changes,
    });

  it("accepts credits added and spent", async () => {
    expect(await invalidFields(entry())).toEqual([]);
    expect(await invalidFields(entry({ delta: -2, reason: "transform" }))).toEqual([]);
  });

  it("refuses an empty change, parts of a credit, a debt and unknown reasons", async () => {
    expect(await invalidFields(entry({ delta: 0 }))).toEqual(["delta"]);
    expect(await invalidFields(entry({ delta: 1.5 }))).toEqual(["delta"]);
    expect(await invalidFields(entry({ balanceAfter: -1 }))).toEqual(["balanceAfter"]);
    expect(await invalidFields(entry({ reason: "gift" }))).toEqual(["reason"]);
    expect(await invalidFields(entry({ userId: undefined }))).toEqual(["userId"]);
  });
});

describe("after a hot reload", () => {
  it.each([
    ["Image", "versions", () => import("@/models/image").then((m) => m.ImageModel)],
    ["Album", "name", () => import("@/models/album").then((m) => m.AlbumModel)],
    ["CreditEntry", "delta", () => import("@/models/credit-entry").then((m) => m.CreditEntryModel)],
  ])("%s uses the new schema and the same connection", async (name, field, load) => {
    const before = mongoose.model(name).collection;
    const old = new Schema({}, { collection: before.name });
    mongoose.model(name, old, undefined, { overwriteModels: true });
    vi.resetModules();
    // The reloaded file must get this same Mongoose, as it does in `next dev`.
    vi.doMock("mongoose", () => mongoose);
    const reloaded = await load();
    expect(Object.keys(reloaded.schema.paths)).toContain(field);
    expect(mongoose.model(name)).toBe(reloaded);
    expect(reloaded.collection).toBe(before);
  });
});
