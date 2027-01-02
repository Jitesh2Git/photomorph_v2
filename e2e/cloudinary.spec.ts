import { type Browser, expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { seedEdits, signUp, withDb } from "./helpers";

// Whole journeys through uploads and deletes, against a stand-in for Cloudinary.
const stub = new CloudinaryStub();

test.beforeAll(async () => {
  await stub.start();
  await setCloudinaryUsage(0);
});
test.afterAll(() => stub.stop());
test.beforeEach(() => stub.assets.clear());

const png = (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from("\x89PNG made up", "latin1"),
});
const gridOf = (page: Page) => page.getByRole("region", { name: "Your images" });

// A signed-in user in a browser of their own, on the library page with these images.
const openLibrary = async (browser: Browser, name: string, files: string[]) => {
  const page = await (await browser.newContext()).newPage();
  await stub.connect(page);
  const email = await signUp(page, name);
  await page.goto("/library", { waitUntil: "networkidle" });
  if (files.length > 0) {
    await page.locator('input[type="file"]').setInputFiles(files.map(png));
    await expect(page.getByText(`${files.length} of ${files.length} uploaded`)).toBeVisible();
    await expect(gridOf(page).getByRole("img")).toHaveCount(files.length);
  }
  return { page, email };
};

const imagesOf = (email: string) =>
  withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    const images = await db.collection("images").find({ ownerId: user?._id }).toArray();
    return images.map((image) => ({ id: String(image._id), title: image.title as string }));
  });

test("images are uploaded, checked, imported and deleted", async ({ browser }) => {
  const { page, email } = await openLibrary(browser, "Upload User", ["one.png", "two.png"]);
  const grid = gridOf(page);
  expect(stub.assets.size).toBe(2);

  // Says it's a PNG, but Cloudinary reports a GIF: the app deletes it.
  const fake = { ...png("fake.png"), buffer: Buffer.from("GIF89a") };
  await page.locator('input[type="file"]').setInputFiles(fake);
  await expect(page.getByText("Use a JPG, PNG, WebP or HEIC image up to 10 MB.")).toBeVisible();
  expect(stub.assets.size).toBe(2);

  const address = page.getByLabel("Import from a web address");
  await address.fill("https://example.com/missing.jpg");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("No usable image at this address.")).toBeVisible();
  await address.fill("https://example.com/three.jpg");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(grid.getByRole("button", { name: "three", exact: true })).toBeVisible();
  expect(stub.assets.size).toBe(3);

  await grid.getByRole("button", { name: "three", exact: true }).click();
  await page.getByRole("button", { name: "Delete image" }).click();
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(grid.getByText("2 images")).toBeVisible();
  expect(stub.assets.size).toBe(2);

  await grid.getByRole("button", { name: "Select images" }).click();
  await grid.getByRole("button", { name: "Select all on this page" }).click();
  await grid.getByRole("button", { name: "Delete selected" }).click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(grid.getByText("No images yet.")).toBeVisible();
  expect(stub.assets.size).toBe(0);
  expect(await imagesOf(email)).toEqual([]);
});

test("edited images show their current version, and are deleted with every file", async ({
  browser,
}) => {
  const { page, email } = await openLibrary(browser, "Versions User", ["a.png", "b.png", "c.png"]);
  const grid = gridOf(page);
  for (const { id } of await imagesOf(email)) {
    const publicId = await seedEdits(id);
    stub.assets.set(publicId, { public_id: publicId, asset_folder: "", format: "jpg", bytes: 1 });
  }
  expect(stub.assets.size).toBe(6);
  await page.goto("/library", { waitUntil: "networkidle" });
  await expect(grid.getByRole("img", { name: "a", exact: true })).toHaveAttribute("src", /\/edit-/);

  // Back to the crop: the original file with the crop on it, and no file size to show.
  await withDb((db) =>
    db.collection("images").updateMany({ "versions.n": 2 }, { $set: { currentVersion: 2 } }),
  );
  await page.reload({ waitUntil: "networkidle" });
  const thumbnail = grid.getByRole("img", { name: "a", exact: true });
  await expect(thumbnail).toHaveAttribute("src", /\/c_crop,h_30,w_40\/c_fill,/);
  await expect(thumbnail).not.toHaveAttribute("src", /\/edit-/);
  await grid.getByRole("button", { name: "a", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("PNG · 40 × 30 · Added")).toBeVisible();

  await page.getByRole("button", { name: "Delete image" }).click();
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(grid.getByText("2 images")).toBeVisible();
  expect(stub.assets.size).toBe(4);

  await grid.getByRole("button", { name: "Select images" }).click();
  await grid.getByRole("button", { name: "Select all on this page" }).click();
  await grid.getByRole("button", { name: "Delete selected" }).click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(grid.getByText("No images yet.")).toBeVisible();
  expect(stub.assets.size).toBe(0);
});

test("one user can't see, change or delete another's images", async ({ browser }) => {
  const ann = await openLibrary(browser, "Ann", ["private.png"]);
  const [target] = await imagesOf(ann.email);
  if (!target) throw new Error("Ann has no image");
  const albumId = new ObjectId();
  await withDb((db) =>
    db
      .collection("images")
      .updateOne(
        { _id: new ObjectId(target.id) },
        { $set: { albumIds: [albumId], tags: ["secret"], favourite: true } },
      ),
  );

  const { page, email } = await openLibrary(browser, "Bob", ["mine.png"]);
  const grid = gridOf(page);
  for (const filter of [`album=${albumId}`, "tag=secret", "fav=1"]) {
    await page.goto(`/library?${filter}`);
    await expect(grid.getByText("No images match these filters.")).toBeVisible();
  }
  await page.goto("/library", { waitUntil: "networkidle" });
  await expect(grid.getByText("1 image", { exact: true })).toBeVisible();

  // Bob's browser sends Ann's image id instead of his own.
  const [own] = await imagesOf(email);
  let swapped = 0;
  await page.route("**/library", (route) => {
    const body = route.request().postData();
    if (!body || !own || !body.includes(own.id)) return route.continue();
    swapped += 1;
    return route.continue({ postData: body.replaceAll(own.id, target.id) });
  });
  await grid.getByRole("button", { name: "mine", exact: true }).click();
  const details = page.getByRole("dialog");
  await details.getByLabel("Title").fill("stolen");
  await details.getByRole("button", { name: "Save title" }).click();
  await expect(details.getByText("Image not found.")).toBeVisible();
  await page.getByRole("button", { name: "Delete image" }).click();
  const question = page.getByRole("alertdialog");
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(question.getByText("Image not found.")).toBeVisible();
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toBeHidden();
  await details.getByRole("button", { name: "Close" }).click();

  await grid.getByRole("button", { name: "Select images" }).click();
  await grid.getByRole("button", { name: "Select all on this page" }).click();
  await grid.getByRole("button", { name: "Download ZIP" }).click();
  await expect(grid.getByText("Images not found.")).toBeVisible();
  await grid.getByRole("button", { name: "Delete selected" }).click();
  await question.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(question.getByText("Images not found.")).toBeVisible();

  expect(swapped).toBe(4);
  expect(await imagesOf(ann.email)).toEqual([{ id: target.id, title: "private" }]);
  expect(stub.assets.size).toBe(2);
});

test("deleting an account deletes its images and picture, and nobody else's", async ({
  browser,
}) => {
  await openLibrary(browser, "Stays", ["keep.png"]);
  const { page, email } = await openLibrary(browser, "Leaves", ["a.png", "b.png"]);

  await page.goto("/profile", { waitUntil: "networkidle" });
  await page.getByLabel("Picture file").setInputFiles(png("me.png"));
  await expect(page.getByRole("button", { name: "Change picture" })).toBeVisible();
  expect(stub.assets.size).toBe(4);
  // The new picture replaces the old one's file.
  await page.getByLabel("Picture file").setInputFiles(png("me2.png"));
  await expect(page.getByRole("button", { name: "Uploading…" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change picture" })).toBeVisible();
  expect(stub.assets.size).toBe(4);

  await page.getByRole("button", { name: "Delete account" }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toContainText("You also lose your 15 credits.");
  const user = await withDb((db) => db.collection("users").findOne({ email }));
  const entries = () =>
    withDb((db) => db.collection("credit_ledger").countDocuments({ userId: user?._id }));
  expect(await entries()).toBe(1);
  await question.getByLabel("Password", { exact: true }).fill("e2e-password-123");
  await question.getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL("/");
  expect(stub.assets.size).toBe(1);
  expect(await withDb((db) => db.collection("users").countDocuments({ email }))).toBe(0);
  expect(await entries()).toBe(0);
  // The other user keeps theirs.
  expect(await withDb((db) => db.collection("credit_ledger").countDocuments())).toBeGreaterThan(0);
});
