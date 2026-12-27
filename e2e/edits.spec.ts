import { expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { seedImages, signUp, withDb } from "./helpers";

// Basic edits, from the panels to the saved version, against a stand-in for Cloudinary.
const stub = new CloudinaryStub();

test.beforeAll(() => stub.start());
test.afterAll(() => stub.stop());
test.beforeEach(async () => {
  stub.assets.clear();
  stub.previews.length = 0;
  stub.failPreviews = false;
  await setCloudinaryUsage(0);
});

const imageOf = (id: string) =>
  withDb((db) => db.collection("images").findOne({ _id: new ObjectId(id) }));

// A new user with one image of 800 × 600, in the editor.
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
const tool = (page: Page, name: string) =>
  page.getByRole("region", { name: "Edits" }).getByRole("button", { name });

test("basic edits are saved one on top of the other", async ({ page }) => {
  const { id } = await openEditor(page, "Edits User");

  await tool(page, "Rotate right").click();
  await expect(newest(page)).toContainText("Rotate 90°");
  await expect(newest(page)).toContainText("600 × 800");
  await tool(page, "Flip horizontally").click();
  await expect(newest(page)).toContainText("Flip horizontally");

  // Crop: a shape, then a side, then dragging the box and a corner.
  await tool(page, "Crop").click();
  const crop = page.getByRole("form", { name: "Crop" });
  await expect(crop.getByLabel("Width")).toHaveValue("480");
  await crop.getByRole("button", { name: "1:1" }).click();
  await expect(crop.getByLabel("Width")).toHaveValue("600");
  await crop.getByLabel("Width").fill("300");
  await crop.getByLabel("Width").press("Enter");
  await expect(crop.getByLabel("Height")).toHaveValue("300");
  const drag = async (name: string, dx: number, dy: number) => {
    await page.getByTestId(name).scrollIntoViewIfNeeded();
    const box = await page.getByTestId(name).boundingBox();
    if (!box) throw new Error(`${name} isn't on the page`);
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 4 });
    await page.mouse.up();
  };
  // Far past the edge: it stops there.
  await drag("crop-box", 2000, 2000);
  await expect(crop.getByLabel("From the left")).toHaveValue("300");
  await expect(crop.getByLabel("From the top")).toHaveValue("500");
  await crop.getByRole("button", { name: "Free" }).click();
  await drag("crop-nw", -2000, 0);
  await expect(crop.getByLabel("From the left")).toHaveValue("0");
  await expect(crop.getByLabel("Width")).toHaveValue("600");
  // Saving right after typing uses what was typed.
  await crop.getByLabel("From the top").fill("400");
  await crop.getByRole("button", { name: "Save crop" }).click();
  await expect(newest(page)).toContainText("Crop to 600 × 300");
  await expect(crop).toBeHidden();

  await tool(page, "Resize").click();
  const resize = page.getByRole("form", { name: "Resize" });
  await resize.getByLabel("Height").fill("99999");
  await expect(resize.getByText("That's too large.")).toBeVisible();
  await expect(resize.getByRole("button", { name: "Save size" })).toBeDisabled();
  await resize.getByLabel("Height").fill("150");
  await expect(resize.getByLabel("Width")).toHaveValue("300");
  await resize.getByRole("button", { name: "Save size" }).click();
  await expect(newest(page)).toContainText("Resize to 150 px high");
  await expect(newest(page)).toContainText("300 × 150");

  // Filters show before they're saved, without asking Cloudinary.
  await tool(page, "Filters").click();
  const filters = page.getByRole("form", { name: "Filters" });
  await expect(filters.getByRole("button", { name: "Save filters" })).toBeDisabled();
  await filters.getByLabel("Contrast").fill("30");
  await filters.getByLabel("Sepia").click();
  const picture = page.getByRole("img", { name: "Image 1", exact: true });
  await expect(picture).toHaveCSS("filter", /^contrast\(1\.3\) .*sepia\(/);
  expect(stub.previews).toHaveLength(4);
  await filters.getByRole("button", { name: "Save filters" }).click();
  await expect(newest(page)).toContainText("Filters: contrast +30, sepia");
  await expect(picture).toHaveCSS("filter", "none");

  const chain =
    "a_90/a_hflip/c_crop,g_north_west,h_300,w_600,x_0,y_400/c_scale,h_150,w_300/e_contrast:level_130;type_linear/e_sepia:80";
  expect(stub.previews.at(-1)).toBe(`${chain}/c_limit,h_1200,w_1200/f_webp,q_80`);
  const image = await imageOf(id);
  expect(image?.currentVersion).toBe(6);
  expect(image?.versions.at(-1)).toMatchObject({ transformation: chain, parent: 5 });

  // The library shows the edited image.
  await page.getByRole("link", { name: "Back to library" }).click();
  const grid = page.getByRole("region", { name: "Your images" });
  await expect(grid.getByRole("img", { name: "Image 1" })).toHaveAttribute("src", /\/a_90\//);
});

test("an edit of an older version keeps the newer ones", async ({ page }) => {
  const { id } = await openEditor(page, "Branch User");
  await tool(page, "Rotate right").click();
  await expect(newest(page)).toContainText("Version 2");
  await page.getByRole("button", { name: "Go to this version (1)" }).click();
  await expect(page.getByRole("listitem").nth(1)).toContainText("Current");
  await tool(page, "Flip vertically").click();
  await expect(newest(page)).toContainText("Version 3, made from version 1");
  const image = await imageOf(id);
  expect(image?.versions).toHaveLength(3);
  expect(image?.versions.at(-1)).toMatchObject({ transformation: "a_vflip", parent: 1 });
});

test("refused edits save nothing and say why", async ({ page }) => {
  const { id, userId } = await openEditor(page, "Refused User");
  const main = page.getByRole("main");

  stub.failPreviews = true;
  await tool(page, "Filters").click();
  const filters = page.getByRole("form", { name: "Filters" });
  await filters.getByLabel("Greyscale").click();
  await filters.getByRole("button", { name: "Save filters" }).click();
  await expect(main.getByText("The edit couldn't be made. Try again.")).toBeVisible();
  // The settings are still there to try again.
  await expect(filters.getByLabel("Greyscale")).toBeChecked();
  await filters.getByRole("button", { name: "Cancel" }).click();
  stub.failPreviews = false;

  // Another user's image: the browser sends its id instead of the user's own.
  const other = await withDb((db) =>
    db.collection("images").findOne({ ownerId: { $ne: new ObjectId(userId) } }),
  );
  if (!other) throw new Error("No other user's image");
  const otherId = other._id.toString();
  const swap = `**/library/${id}`;
  await page.route(swap, (route) => {
    const body = route.request().postData();
    return route.continue(body ? { postData: body.replaceAll(id, otherId) } : {});
  });
  await tool(page, "Rotate right").click();
  await expect(main.getByText("Image not found.")).toBeVisible();
  expect((await imageOf(otherId))?.versions).toHaveLength(other.versions.length);
  await page.unroute(swap);

  const limit = { count: 100, expiresAt: new Date(Date.now() + 60_000) };
  await withDb((db) =>
    db
      .collection<{ _id: string }>("user_rate_limits")
      .updateOne({ _id: `${userId}|edit-day` }, { $set: limit }),
  );
  await tool(page, "Rotate right").click();
  await expect(main.getByText("You've reached today's limit for edits and exports.")).toBeVisible();

  await setCloudinaryUsage(80);
  await tool(page, "Rotate right").click();
  await expect(main.getByText(/^Uploads and edits are paused/)).toBeVisible();

  expect(stub.previews).toEqual([]);
  expect((await imageOf(id))?.versions).toHaveLength(1);
});
