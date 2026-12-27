import { expect, type Page } from "@playwright/test";
import { type Db, MongoClient, ObjectId } from "mongodb";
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
