import { expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { imageOf, openEditor, withDb } from "./helpers";

// The editor from start to end, against a stand-in for Cloudinary.
const stub = new CloudinaryStub();

test.beforeAll(() => stub.start());
test.afterAll(() => stub.stop());
test.beforeEach(async () => {
  stub.assets.clear();
  stub.aiAnswer = "done";
  await setCloudinaryUsage(0);
  await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
});

const click = (page: Page, name: string) => page.getByRole("button", { name }).click();

test("edit, go back, edit on, export and delete", async ({ page }) => {
  const { id } = await openEditor(page, stub, "Journey User");
  const newest = page.getByRole("region", { name: "Versions" }).getByRole("listitem").first();
  const versionOf = async (n: number) => (await imageOf(id))?.versions[n - 1];
  // The picture on the page is version `n`'s own file, not the original's.
  const expectShown = async (n: number, file: string) => {
    await expect(page.getByText(`After: version ${n}`)).toBeVisible();
    const picture = page.getByRole("img", { name: "Image 1", exact: true });
    await expect(picture).toHaveAttribute("src", new RegExp(`/${file}\\.webp$`));
  };

  await click(page, "Rotate right");
  await expect(newest).toContainText("Version 2");
  await click(page, "Upscale");
  await expect(newest).toContainText("Version 3");
  const upscaled = (await versionOf(3)).publicId;
  await expectShown(3, upscaled);
  await click(page, "Flip vertically");
  await expect(newest).toContainText("Version 4");
  await expectShown(4, upscaled);

  // Back to the turned photo, and on from there with another AI edit.
  await click(page, "Go to this version (2)");
  await expect(page.getByRole("listitem").nth(2)).toContainText("Current");
  await click(page, "Remove object");
  await page.getByLabel("What to remove").fill("car");
  await click(page, "Remove it");
  await expect(newest).toContainText("Version 5, made from version 2");
  const removed = (await versionOf(5)).publicId;
  expect(removed).not.toBe(upscaled);
  await expectShown(5, removed);
  await click(page, "Filters");
  await page.getByLabel("Greyscale").click();
  await click(page, "Save filters");
  await expect(newest).toContainText("Version 6");

  // The export is that branch: its AI result with the filter on it.
  await click(page, "Export");
  const file = page.waitForRequest((request) => request.url().includes("/f_jpg,q_90/"));
  const download = page.waitForEvent("download");
  await click(page, "Download");
  expect((await file).url()).toContain(`/e_grayscale/f_jpg,q_90/v1/${removed}.jpg`);
  expect((await download).suggestedFilename()).toBe("Image 1.jpg");

  // The library shows the last version. Deleting the image deletes both branches' files.
  expect(stub.assets.size).toBe(3);
  await page.goto("/library", { waitUntil: "networkidle" });
  const grid = page.getByRole("region", { name: "Your images" });
  await expect(grid.getByRole("img", { name: "Image 1" })).toHaveAttribute(
    "src",
    new RegExp(removed),
  );
  await page.getByRole("button", { name: "Image 1", exact: true }).click();
  await click(page, "Delete image");
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("No images yet.")).toBeVisible();
  expect(stub.assets.size).toBe(0);
});

test("an image deleted during an AI edit leaves no file", async ({ page }) => {
  const { id } = await openEditor(page, stub, "Deleting User");
  stub.aiAnswer = "pending";
  await click(page, "Restore");
  await expect.poll(() => stub.assets.size).toBe(2);
  // Deleted meanwhile, in another tab.
  const image = await imageOf(id);
  stub.assets.delete(image?.publicId);
  await withDb((db) => db.collection("images").deleteOne({ _id: new ObjectId(id) }));
  // The edit still finishes, and its file is deleted.
  await expect.poll(() => stub.assets.size, { timeout: 15_000 }).toBe(0);
});
