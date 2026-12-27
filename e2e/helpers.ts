import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { type Db, MongoClient, ObjectId } from "mongodb";
import type { CloudinaryStub } from "./cloudinary-stub";
import { E2E_MONGODB_URI } from "./test-env";

export const withDb = async <Result>(work: (db: Db) => Promise<Result>) => {
  const client = new MongoClient(E2E_MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    return await work(client.db());
  } finally {
    await client.close();
  }
};

// Signs up a new user and ends on the home page. Better Auth allows 5 sign-ups per
// 10 minutes from one address, so its counters are cleared first.
export const signUp = async (page: Page, name: string) => {
  await withDb(async (db) => {
    await db.collection("rate_limits").deleteMany({});
  });
  const email = `e2e-${name.toLowerCase().replace(/\W/g, "-")}-${Date.now()}@example.com`;
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("e2e-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");
  return email;
};

// Gives an image a crop and an AI result, as the editor will: version 3 is the current one.
// Returns the name of the AI result's file.
export const seedEdits = (id: string) =>
  withDb(async (db) => {
    const images = db.collection("images");
    const image = await images.findOne({ _id: new ObjectId(id) });
    if (!image) throw new Error(`No image ${id}`);
    const publicId = `local/users/${image.ownerId}/edit-${randomUUID()}`;
    const shared = { params: {}, cost: 0, createdAt: new Date() };
    const crop = {
      n: 2,
      op: "crop",
      params: { x: 0, y: 0, width: 40, height: 30 },
      parent: 1,
      transformation: "c_crop,h_30,w_40",
    };
    const restore = { n: 3, op: "restore", parent: 2, transformation: null, publicId };
    const versions = [
      ...image.versions,
      { ...shared, ...crop, width: 40, height: 30 },
      { ...shared, ...restore, width: 40, height: 30, format: "jpg", bytes: 2048 },
    ];
    await images.updateOne({ _id: image._id }, { $set: { versions, currentVersion: 3 } });
    return publicId;
  });

// Adds images to a user's library, straight into the database: "Image 1" is the oldest.
// Each pair shares its time, so paging has ties to get right.
export const seedImages = (email: string, count: number) =>
  withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    if (!user) throw new Error(`No user ${email}`);
    const images = Array.from({ length: count }, (_, index) => {
      const _id = new ObjectId();
      const createdAt = new Date(Date.now() - (count - Math.floor(index / 2)) * 60_000);
      return {
        _id,
        ownerId: user._id,
        publicId: `local/users/${user._id}/${_id}`,
        format: "jpg",
        width: 800,
        height: 600,
        bytes: 123_456,
        title: `Image ${index + 1}`,
        tags: index < 3 ? ["beach"] : [],
        albumIds: [],
        favourite: index === 0,
        visibility: "private",
        currentVersion: 1,
        versions: [{ n: 1, op: "original", params: {}, transformation: null, cost: 0, createdAt }],
        createdAt,
      };
    });
    await db.collection("images").insertMany(images);
  });

export const imageOf = (id: string) =>
  withDb((db) => db.collection("images").findOne({ _id: new ObjectId(id) }));

// A new user with one photo of 800 × 600 on the stand-in, in the editor.
export const openEditor = async (page: Page, stub: CloudinaryStub, name: string) => {
  await stub.connect(page);
  const email = await signUp(page, name);
  await seedImages(email, 1);
  const image = await withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    return db.collection("images").findOne({ ownerId: user?._id });
  });
  if (!image) throw new Error("No image");
  const publicId = image.publicId as string;
  stub.assets.set(publicId, { public_id: publicId, asset_folder: "", format: "jpg", bytes: 1 });
  const id = image._id.toString();
  await page.goto(`/library/${id}`, { waitUntil: "networkidle" });
  return { id, userId: String(image.ownerId) };
};

// From now on, the editor's requests name another user's image instead of the user's own.
// Returns that image.
export const swapForAnothers = async (page: Page, id: string, userId: string) => {
  const other = await withDb((db) =>
    db.collection("images").findOne({ ownerId: { $ne: new ObjectId(userId) } }),
  );
  if (!other) throw new Error("No other user's image");
  await page.route(`**/library/${id}`, (route) => {
    const body = route.request().postData();
    return route.continue(body ? { postData: body.replaceAll(id, String(other._id)) } : {});
  });
  return other;
};
