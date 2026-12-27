import { expect, test } from "@playwright/test";

test("the library needs a session", async ({ page }) => {
  await page.goto("/library");
  await expect(page).toHaveURL("/sign-in");
});

test("the upload list explains what went wrong", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Library User");
  await page.getByLabel("Email").fill(`e2e-library-${Date.now()}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("e2e-password-123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");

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
