import { expect, type Page, test } from "@playwright/test";
import { signUp, withDb } from "./helpers";

// What the database says about a user's credits.
const creditsOf = (email: string) =>
  withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    const entries = await db.collection("credit_ledger").find({ userId: user?._id }).toArray();
    return {
      credits: user?.credits as number | undefined,
      entries: entries.map(({ delta, reason, balanceAfter }) => ({ delta, reason, balanceAfter })),
    };
  });

const FREE = { credits: 15, entries: [{ delta: 15, reason: "signup", balanceAfter: 15 }] };

const expectInMenu = async (page: Page, text: string) => {
  await page.getByRole("button", { name: "Account menu" }).click();
  await expect(page.getByRole("menu")).toContainText(text);
  await page.keyboard.press("Escape");
};

test("a new user gets 15 credits, once", async ({ page }) => {
  const email = await signUp(page, "New Credits");
  expect(await creditsOf(email)).toEqual(FREE);
  await expectInMenu(page, "15 credits");
  await page.reload();
  await expectInMenu(page, "15 credits");
  expect(await creditsOf(email)).toEqual(FREE);
});

test("a user from before credits gets them once, also with many pages at the same moment", async ({
  page,
}) => {
  const email = await signUp(page, "Old User");
  // As if they had signed up before Phase 4.
  await withDb(async (db) => {
    const user = await db.collection("users").findOne({ email });
    await db.collection("users").updateOne({ email }, { $unset: { credits: 1 } });
    await db.collection("credit_ledger").deleteMany({ userId: user?._id });
  });
  const pages = await Promise.all(Array.from({ length: 8 }, () => page.request.get("/profile")));
  expect(pages.every((response) => response.ok())).toBe(true);
  expect(await creditsOf(email)).toEqual(FREE);

  // Spent credits don't come back.
  await withDb((db) => db.collection("users").updateOne({ email }, { $set: { credits: 0 } }));
  await page.reload();
  await expectInMenu(page, "0 credits");
  expect((await creditsOf(email)).credits).toBe(0);
});

test("the browser can't see or set credits through the account's own requests", async ({
  page,
  baseURL,
}) => {
  const email = await signUp(page, "Cheater");
  const headers = { origin: baseURL ?? "" };
  const update = await page.request.post("/api/auth/update-user", {
    headers,
    data: { name: "Cheater 2", credits: 9999 },
  });
  expect(update.ok()).toBe(true);
  expect((await creditsOf(email)).credits).toBe(15);
  const session = await (await page.request.get("/api/auth/get-session")).json();
  expect(session.user.name).toBe("Cheater 2");
  expect(session.user).not.toHaveProperty("credits");

  const other = `e2e-rich-${Date.now()}@example.com`;
  const signUpRich = await page.request.post("/api/auth/sign-up/email", {
    headers,
    data: { name: "Rich", email: other, password: "e2e-password-123", credits: 9999 },
  });
  expect(signUpRich.ok()).toBe(true);
  expect(await creditsOf(other)).toEqual(FREE);
});
