import { expect, type Page, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { seedEdits, seedImages, signUp, withDb } from "./helpers";

const PIXEL = Buffer.from("R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", "base64");

const imageOf = async (email: string) => {
  const image = await withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    return db.collection("images").findOne({ ownerId: user?._id });
  });
  if (!image) throw new Error(`No image for ${email}`);
  return { id: image._id.toString(), currentVersion: image.currentVersion as number };
};

const signUpWithImage = async (page: Page, name: string) => {
  await page.route("https://res.cloudinary.com/**", (route) =>
    route.fulfill({ contentType: "image/gif", body: PIXEL }),
  );
  const email = await signUp(page, name);
  await seedImages(email, 1);
  return { email, id: (await imageOf(email)).id };
};

test("the editor compares versions and goes back to one", async ({ page }) => {
  const { email, id } = await signUpWithImage(page, "Editor User");
  await seedEdits(id);

  await page.goto("/library", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Image 1", exact: true }).click();
  await page.getByRole("link", { name: "Open in editor" }).click();
  await expect(page).toHaveURL(`/library/${id}`);
  await expect(page.getByRole("heading", { name: "Image 1" })).toBeVisible();

  // The newest version is the current one, compared with the original.
  const versions = page.getByRole("region", { name: "Versions" }).getByRole("listitem");
  await expect(versions).toHaveCount(3);
  await expect(versions.nth(0)).toContainText("Restore");
  await expect(versions.nth(0)).toContainText("Current");
  await expect(versions.nth(1)).toContainText("Crop to 40 × 30");
  await expect(versions.nth(2)).toContainText("Original");
  await expect(page.getByText("Before: version 1")).toBeVisible();
  await expect(page.getByText("After: version 3")).toBeVisible();

  const slider = page.getByRole("slider", { name: "Compare before and after" });
  await expect(slider).toHaveValue("50");
  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(slider).toHaveValue("49");
  const box = await slider.boundingBox();
  if (!box) throw new Error("The slider isn't on the page");
  await page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
  expect(Number(await slider.inputValue())).toBeGreaterThan(80);

  await versions.nth(1).getByRole("button", { name: "Compare" }).click();
  await expect(page.getByText("Before: version 2")).toBeVisible();
  await expect(versions.nth(1).getByRole("button", { name: "Compare" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("img", { name: "Image 1, version 2" })).toHaveAttribute(
    "src",
    /\/c_crop,h_30,w_40\//,
  );

  // Going back keeps the newer version.
  await versions.nth(1).getByRole("button", { name: "Go to this version" }).click();
  await expect(versions.nth(1)).toContainText("Current");
  await expect(versions).toHaveCount(3);
  expect((await imageOf(email)).currentVersion).toBe(2);
  // Nothing to compare it with: it was the "before" too.
  await expect(slider).toBeHidden();

  await versions.nth(2).getByRole("button", { name: "Compare" }).click();
  await expect(page.getByText("Before: version 1")).toBeVisible();
  await page.reload();
  await expect(versions.nth(1)).toContainText("Current");
});

test("the editor shows only the user's own images", async ({ browser }) => {
  const ann = await signUpWithImage(await browser.newPage(), "Editor Ann");
  await seedEdits(ann.id);
  const page = await browser.newPage();
  const bob = await signUpWithImage(page, "Editor Bob");
  await seedEdits(bob.id);

  // Someone else's, one that doesn't exist and one that can't exist all look the same.
  for (const id of [ann.id, new ObjectId().toString(), "nonsense"]) {
    await page.goto(`/library/${id}`);
    await expect(page.getByRole("heading", { name: "Image not found" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Versions" })).toBeHidden();
  }

  // Bob's browser sends Ann's image id instead of his own.
  await page.goto(`/library/${bob.id}`, { waitUntil: "networkidle" });
  let swapped = 0;
  await page.route(`**/library/${bob.id}`, (route) => {
    const body = route.request().postData();
    if (!body) return route.continue();
    swapped += 1;
    return route.continue({ postData: body.replaceAll(bob.id, ann.id) });
  });
  await page.getByRole("button", { name: "Go to this version (1)" }).click();
  await expect(page.getByText("Image not found.")).toBeVisible();
  expect(swapped).toBe(1);
  expect((await imageOf(ann.email)).currentVersion).toBe(3);
});

test("the editor needs a session", async ({ page }) => {
  await page.goto(`/library/${new ObjectId()}`);
  await expect(page).toHaveURL("/sign-in");
});
