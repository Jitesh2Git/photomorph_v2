import { expect, test } from "@playwright/test";
import { setCloudinaryUsage } from "./app-state";

test.afterEach(async () => {
  await setCloudinaryUsage(0);
});

test("a banner shows once 80% of the Cloudinary quota is used", async ({ page }) => {
  const banner = page.getByText("Uploads and AI edits are paused");

  // "Sign in" streams in from the server like the banner does, so once it's there an
  // absent banner means there is none, not that it's still on its way.
  await setCloudinaryUsage(79);
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(banner).toBeHidden();

  await setCloudinaryUsage(80);
  await page.reload();
  await expect(banner).toBeVisible();
});
