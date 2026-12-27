import { expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { seedImages, signUp, withDb } from "./helpers";

// AI edits, from the button to the saved file, against a stand-in for Cloudinary.
const stub = new CloudinaryStub();

test.beforeAll(() => stub.start());
test.afterAll(() => stub.stop());
test.beforeEach(async () => {
  stub.assets.clear();
  stub.aiEdits.length = 0;
  stub.aiAnswer = "done";
  stub.backgroundRemovals = 0;
  await setCloudinaryUsage(0);
  await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
});

const imageOf = (id: string) =>
  withDb((db) => db.collection("images").findOne({ _id: new ObjectId(id) }));

// A new user with one photo of 800 × 600, in the editor.
const openEditor = async (page: Page, name: string) => {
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

const newest = (page: Page) =>
  page.getByRole("region", { name: "Versions" }).getByRole("listitem").first();
const ai = (page: Page) => page.getByRole("region", { name: "AI edits" });
const run = (page: Page, name: string) => ai(page).getByRole("button", { name }).click();

test("AI edits are saved as files, and basic edits go on top", async ({ page }) => {
  const { id } = await openEditor(page, "AI User");

  await page.getByRole("button", { name: "Rotate right" }).click();
  await expect(newest(page)).toContainText("Rotate 90°");
  // A turned photo of 600 × 800; the stand-in answers with 80 × 60.
  await run(page, "Upscale");
  await expect(newest(page)).toContainText("Upscale");
  await expect(newest(page)).toContainText("80 × 60");
  await page.getByRole("button", { name: "Flip vertically" }).click();
  await expect(newest(page)).toContainText("Flip vertically");
  await run(page, "Remove background");
  await expect(newest(page)).toContainText("Remove background");
  expect(stub.aiEdits).toEqual(["e_upscale", "e_background_removal"]);

  const image = await imageOf(id);
  const [, , upscaled, flipped, cutOut] = image?.versions ?? [];
  expect(upscaled).toMatchObject({ transformation: null, parent: 2, format: "jpg" });
  expect(flipped).toMatchObject({ transformation: "a_vflip", publicId: upscaled.publicId });
  expect(cutOut).toMatchObject({ transformation: null, parent: 4, format: "webp" });
  expect(stub.assets.has(cutOut.publicId) && stub.assets.has(upscaled.publicId)).toBe(true);

  // The picture is see-through now, which the AI edits can't work with; basic edits can.
  await expect(ai(page).getByText("These edits need the background.")).toBeVisible();
  for (const name of ["Restore", "Upscale", "Remove background"]) {
    await expect(ai(page).getByRole("button", { name })).toBeDisabled();
  }
  await page.getByRole("button", { name: "Rotate left" }).click();
  await expect(newest(page)).toContainText("Rotate 270°");
  await expect(ai(page).getByRole("button", { name: "Restore" })).toBeDisabled();

  // Deleting the image deletes the results too.
  await page.goto("/library", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Image 1", exact: true }).click();
  await page.getByRole("button", { name: "Delete image" }).click();
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No images yet.")).toBeVisible();
  expect(stub.assets.size).toBe(0);
});

test("a slow AI edit is waited for", async ({ page }) => {
  await openEditor(page, "Slow User");
  stub.aiAnswer = "pending";
  await run(page, "Restore");
  await expect(ai(page).getByRole("status")).toContainText("The AI is working on it.");
  await expect(page.getByRole("button", { name: "Rotate right" })).toBeDisabled();
  await expect(newest(page)).toContainText("Restore", { timeout: 15_000 });
  await expect(ai(page).getByRole("status")).toBeHidden();
});

test("failed and refused AI edits save nothing and leave no file", async ({ page }) => {
  const { id, userId } = await openEditor(page, "AI Refused");
  const main = page.getByRole("main");

  stub.aiAnswer = "refused";
  await run(page, "Restore");
  await expect(main.getByText("This edit doesn't work on this image.")).toBeVisible();
  stub.aiAnswer = "broken";
  await run(page, "Restore");
  await expect(main.getByText("The edit couldn't be made. Try again later.")).toBeVisible();
  expect(stub.aiEdits).toHaveLength(2);
  expect(stub.assets.size).toBe(1);
  stub.aiAnswer = "done";

  // 200 of the 300 are used, although both failed: a third restore still fits, no more.
  stub.backgroundRemovals = 12;
  await run(page, "Remove background");
  await expect(main.getByText("The app has used this month's background removals.")).toBeVisible();
  await withDb((db) =>
    db
      .collection<{ _id: string }>("user_rate_limits")
      .updateOne({ _id: `${userId}|ai-day` }, { $inc: { count: 1 } }),
  );
  await run(page, "Restore");
  await expect(main.getByText("You've reached today's limit for AI edits.")).toBeVisible();

  await setCloudinaryUsage(80);
  await run(page, "Restore");
  await expect(main.getByText(/^Uploads and edits are paused/)).toBeVisible();

  // Another user's image: the browser sends its id instead of the user's own.
  await setCloudinaryUsage(0);
  const other = await withDb((db) =>
    db.collection("images").findOne({ ownerId: { $ne: new ObjectId(userId) } }),
  );
  if (!other) throw new Error("No other user's image");
  await page.route(`**/library/${id}`, (route) => {
    const body = route.request().postData();
    return route.continue(body ? { postData: body.replaceAll(id, String(other._id)) } : {});
  });
  await run(page, "Restore");
  await expect(main.getByText("Image not found.")).toBeVisible();

  expect(stub.aiEdits).toHaveLength(2);
  expect(stub.assets.size).toBe(1);
  expect((await imageOf(id))?.versions).toHaveLength(1);
});
