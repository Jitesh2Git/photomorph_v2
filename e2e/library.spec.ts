import { expect, test } from "@playwright/test";
import { seedImages, signUp } from "./helpers";

test("the library needs a session", async ({ page }) => {
  await page.goto("/library");
  await expect(page).toHaveURL("/sign-in");
});

test("the upload list explains what went wrong", async ({ page }) => {
  await signUp(page, "Library User");

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Library" }).click();
  await expect(page).toHaveURL("/library");
  await expect(page.getByText("No images yet.")).toBeVisible();

  // Cloudinary is never reached: the browser's request to it gets this answer instead.
  let posts = 0;
  let answer = 500;
  await page.route("https://api.cloudinary.com/**", (route) => {
    posts += 1;
    return route.fulfill({ status: answer, json: {} });
  });
  const picker = page.locator('input[type="file"]');
  const list = page.getByRole("list", { name: "Uploads" });

  // Refused in the browser, before anything is sent.
  await picker.setInputFiles({ name: "a.gif", mimeType: "image/gif", buffer: Buffer.from("x") });
  await expect(list.getByText("Use a JPG, PNG, WebP or HEIC image")).toBeVisible();
  expect(posts).toBe(0);

  // A failed upload can be tried again; a file Cloudinary refuses can't.
  await picker.setInputFiles({ name: "b.png", mimeType: "image/png", buffer: Buffer.from("x") });
  await expect(list.getByText("The upload didn't finish.")).toBeVisible();
  answer = 400;
  await list.getByRole("button", { name: "Try again" }).click();
  await expect(list.getByText("This file can't be used.")).toBeVisible();
  await expect(list.getByRole("button", { name: "Try again" })).toBeHidden();
  expect(posts).toBe(2);

  await page.getByRole("button", { name: "Clear list" }).click();
  await expect(list).toBeHidden();

  // Not a web address: refused before the server is asked.
  await page.getByLabel("Import from a web address").fill("/etc/passwd");
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("Use a full web address, starting with https://")).toBeVisible();
});

test("the grid pages, sorts, filters and renames", async ({ page }) => {
  // Cloudinary is never reached: every image is this 1x1 GIF.
  const pixel = Buffer.from("R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==", "base64");
  await page.route("https://res.cloudinary.com/**", (route) =>
    route.fulfill({ contentType: "image/gif", body: pixel }),
  );
  await seedImages(await signUp(page, "Grid User"), 55);

  const grid = page.getByRole("region", { name: "Your images" });
  const titles = () =>
    grid.getByRole("img").evaluateAll((all) => all.map((one) => one.getAttribute("alt")));

  await page.goto("/library");
  await expect(grid.getByText("55 images")).toBeVisible();
  const first = await titles();
  expect(first).toHaveLength(40);
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(grid.getByRole("img")).toHaveCount(15);
  // Every image exactly once across the two pages.
  expect(new Set([...first, ...(await titles())]).size).toBe(55);
  await expect(page.getByRole("link", { name: "Next page" })).toBeHidden();

  await page.getByRole("link", { name: "Oldest" }).click();
  await expect(grid.getByRole("img")).toHaveCount(40);
  await expect(grid.getByRole("img").first()).toHaveAttribute("alt", "Image 1");

  await page.goto("/library?tag=beach&sort=oldest");
  await expect(grid.getByText("3 images")).toBeVisible();
  await page.reload();
  await expect(grid.getByText("3 images")).toBeVisible();

  await grid.getByRole("button", { name: "Image 1" }).click();
  const details = page.getByRole("dialog");
  await expect(details.getByText("JPG · 800 × 600 · 121 KB")).toBeVisible();
  await details.getByLabel("Title").fill("Sunset");
  await details.getByRole("button", { name: "Save" }).click();
  await expect(details.getByRole("heading", { name: "Sunset" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(grid.getByRole("button", { name: "Sunset" })).toBeVisible();
});
