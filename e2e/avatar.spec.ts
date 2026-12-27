import { expect, test } from "@playwright/test";
import { signUp } from "./helpers";

test("a picture can only be set by uploading one", async ({ page, request, baseURL }) => {
  const image = "https://example.com/tracker.png";
  const headers = { origin: baseURL ?? "" };
  const refused = await request.post("/api/auth/sign-up/email", {
    headers,
    data: { name: "X", email: `x-${Date.now()}@example.com`, password: "e2e-password-123", image },
  });
  expect(refused.status()).toBe(400);

  await signUp(page, "Avatar User");
  const update = await page.request.post("/api/auth/update-user", { headers, data: { image } });
  expect(update.status()).toBe(400);

  await page.goto("/profile", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: "Upload picture" })).toBeVisible();
  await page.getByLabel("Picture file").setInputFiles({
    name: "a.gif",
    mimeType: "image/gif",
    buffer: Buffer.from("GIF89a"),
  });
  await expect(page.getByText("Use a JPG, PNG, WebP or HEIC image")).toBeVisible();
});
