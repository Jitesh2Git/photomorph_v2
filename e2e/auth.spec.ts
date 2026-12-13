import { expect, test } from "@playwright/test";

const password = "e2e-password-123";

test("sign up, change username, sign out, sign in", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/");

  const accountMenu = page.getByRole("button", { name: "Account menu" });
  await expect(accountMenu).toHaveText("EU");

  await accountMenu.click();
  await page.getByRole("menuitem", { name: "Account" }).click();
  await expect(page).toHaveURL("/profile");
  await page.getByLabel("Username").fill("E2E.User");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await expect(page.getByLabel("Username")).toHaveValue("e2e.user");

  await accountMenu.click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/");
  await expect(accountMenu).toHaveText("EU");
});

test("a wrong password shows a message", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
});

test("the profile page needs a session", async ({ page }) => {
  await page.goto("/profile");
  await expect(page).toHaveURL("/sign-in");
});
