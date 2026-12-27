import { expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { seedImages, signUp, withDb } from "./helpers";

// Exports, from the panel to the downloaded file, against a stand-in for Cloudinary.
const stub = new CloudinaryStub();

test.beforeAll(() => stub.start());
test.afterAll(() => stub.stop());
test.beforeEach(async () => {
  stub.assets.clear();
  stub.previews.length = 0;
  stub.failPreviews = false;
  stub.exportBytes = 1_500_000;
  await setCloudinaryUsage(0);
  // Background removals have a limit for everyone.
  await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
});

// A new user with one image of 800 × 600, in the editor, with the export panel open.
const openExport = async (page: Page, name: string) => {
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
  await page.getByRole("button", { name: "Export" }).click();
  return { id, userId: String(image.ownerId), panel: page.getByRole("form", { name: "Export" }) };
};

test("a version downloads in the chosen format, quality and size", async ({ page }) => {
  const { id, userId, panel } = await openExport(page, "Export User");
  const download = async () => {
    const started = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Download" }).click();
    return (await started).suggestedFilename();
  };

  expect(await download()).toBe("Image 1.jpg");
  await expect(panel.getByText("Downloaded: 80 × 60, 1.4 MB.")).toBeVisible();

  await panel.getByLabel("Longest side, in pixels").fill("900");
  await expect(panel.getByText(/^The longest side is 800 pixels/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Download" })).toBeDisabled();
  await panel.getByLabel("Longest side, in pixels").fill("400");
  await expect(panel.getByText("The file will be 400 × 300.")).toBeVisible();
  await panel.getByRole("button", { name: "WebP" }).click();
  await panel.getByLabel("Quality").fill("60");
  expect(await download()).toBe("Image 1.webp");

  await panel.getByRole("button", { name: "PNG" }).click();
  await expect(panel.getByLabel("Quality")).toBeHidden();
  await panel.getByLabel("Longest side, in pixels").fill("");
  expect(await download()).toBe("Image 1.png");

  // An edited version is exported with its edits.
  await panel.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Rotate right" }).click();
  await expect(page.getByText("Rotate 90°")).toBeVisible();
  await page.getByRole("button", { name: "Export" }).click();
  expect(await download()).toBe("Image 1.jpg");

  expect(stub.previews).toEqual([
    "f_jpg,q_90",
    "c_limit,h_400,w_400/f_webp,q_60",
    "f_png",
    expect.stringMatching(/^a_90\//),
    "a_90/f_jpg,q_90",
  ]);
  // Exporting saves no version. Each file counts as 2 MB, and as an edit.
  const image = await withDb((db) => db.collection("images").findOne({ _id: new ObjectId(id) }));
  expect(image?.versions).toHaveLength(2);
  const count = (limit: string) =>
    withDb(async (db) => {
      const limits = db.collection<{ _id: string; count: number }>("user_rate_limits");
      return (await limits.findOne({ _id: `${userId}|${limit}` }))?.count;
    });
  expect(await count("zip-mb-day")).toBe(8);
  expect(await count("edit-day")).toBe(5);
});

test("an export that isn't allowed or fails says why", async ({ page }) => {
  const { panel } = await openExport(page, "Refused Export");
  const button = panel.getByRole("button", { name: "Download" });

  stub.failPreviews = true;
  await button.click();
  await expect(panel.getByText("The file couldn't be made. Try again.")).toBeVisible();
  stub.failPreviews = false;
  stub.exportBytes = 501 * 1024 * 1024;
  await button.click();
  await expect(panel.getByText(/^That's more than you can still download today/)).toBeVisible();
  await setCloudinaryUsage(90);
  await button.click();
  await expect(panel.getByText(/^Downloads are paused/)).toBeVisible();
});

test("a cut-out is a PNG unless another format is chosen", async ({ page }) => {
  const { panel } = await openExport(page, "Cut-out Export");
  await panel.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Remove background" }).click();
  await expect(page.getByRole("region", { name: "Versions" })).toContainText("Version 2");
  await page.getByRole("button", { name: "Export" }).click();
  await expect(panel.getByRole("button", { name: "PNG" })).toHaveAttribute("aria-pressed", "true");
  await panel.getByRole("button", { name: "JPG" }).click();
  await expect(panel.getByText("The see-through parts become white.")).toBeVisible();
});
