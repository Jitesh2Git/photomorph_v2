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
  await expect(ai(page).getByText("Most AI edits need the background.")).toBeVisible();
  for (const name of ["Restore", "Upscale", "Remove background", "Fill", "Recolour"]) {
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

test("AI edits with words", async ({ page }) => {
  const { id } = await openEditor(page, "Prompt User");
  const main = page.getByRole("main");
  const panel = (name: string) => page.getByRole("form", { name });

  await run(page, "Fill");
  const fill = panel("Fill");
  await expect(fill.getByRole("button", { name: "Fill the picture" })).toBeDisabled();
  await fill.getByRole("button", { name: "4:3" }).click();
  await expect(fill.getByText("The image already has this shape.")).toBeVisible();
  await fill.getByRole("button", { name: "16:9" }).click();
  await fill.getByLabel("What to add (optional)").fill("a sandy beach");
  await fill.getByRole("button", { name: "Fill the picture" }).click();
  await expect(newest(page)).toContainText("Fill to 16:9 with “a sandy beach”");
  await expect(fill).toBeHidden();

  await run(page, "Remove object");
  const remove = panel("Remove object");
  await remove.getByRole("button", { name: "Remove it" }).click();
  await expect(remove.getByText("Type a word or two.")).toBeVisible();
  await remove.getByLabel("What to remove").fill("car/e_upscale");
  await expect(remove.getByText(/^Use only letters/)).toBeVisible();
  await remove.getByLabel("What to remove").fill("red car");
  await remove.getByLabel("Every one in the picture").click();
  await remove.getByRole("button", { name: "Remove it" }).click();
  await expect(newest(page)).toContainText("Remove every “red car”");

  await run(page, "Recolour");
  await panel("Recolour").getByLabel("What to recolour").fill("hat");
  await panel("Recolour").getByLabel("New colour").fill("#ff8800");
  await panel("Recolour").getByRole("button", { name: "Recolour it" }).click();
  await expect(newest(page)).toContainText("Recolour “hat” to #ff8800");

  // Something that isn't in the picture: the words stay, to try others.
  await run(page, "Replace object");
  const replace = panel("Replace object");
  await replace.getByLabel("What to replace").fill("unicorn");
  await replace.getByLabel("With what").fill("horse");
  await replace.getByRole("button", { name: "Replace it" }).click();
  await expect(main.getByText("The AI couldn't find “unicorn” in the picture.")).toBeVisible();
  await expect(replace.getByLabel("With what")).toHaveValue("horse");
  // These five edits together are over the 300 a day.
  await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
  await replace.getByLabel("What to replace").fill("dog");
  await replace.getByRole("button", { name: "Replace it" }).click();
  await expect(newest(page)).toContainText("Replace “dog” with “horse”");

  expect(stub.aiEdits).toEqual([
    "b_gen_fill:prompt_a sandy beach,c_pad,h_600,w_1067",
    "e_gen_remove:prompt_red car;multiple_true",
    "e_gen_recolor:prompt_hat;to-color_ff8800",
    "e_gen_replace:from_unicorn;to_horse",
    "e_gen_replace:from_dog;to_horse",
  ]);
  const image = await imageOf(id);
  expect(image?.versions).toHaveLength(5);
  // The original and four results: the refused edit left nothing.
  expect(stub.assets.size).toBe(5);
});

test("a cut-out gets a new background", async ({ page }) => {
  await openEditor(page, "Background User");
  await run(page, "Remove background");
  await expect(newest(page)).toContainText("Remove background");
  await run(page, "Replace background");
  const panel = page.getByRole("form", { name: "Replace background" });
  await panel.getByLabel("New background (optional)").fill("a snowy mountain");
  await panel.getByRole("button", { name: "Replace the background" }).click();
  // 75 and 230 are over the 300 a day.
  await expect(page.getByText("You've reached today's limit for AI edits.")).toBeVisible();
  await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
  await panel.getByRole("button", { name: "Replace the background" }).click();
  await expect(newest(page)).toContainText("Replace background with “a snowy mountain”");
  // It has a background again.
  await expect(ai(page).getByRole("button", { name: "Restore" })).toBeEnabled();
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
  await expect(main.getByText("The app has used this month's background edits.")).toBeVisible();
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
