import { expect, type Page, type Request, test } from "@playwright/test";
import { ObjectId } from "mongodb";
import { setCloudinaryUsage } from "./app-state";
import { CloudinaryStub } from "./cloudinary-stub";
import { imageOf, openEditor, signUp, withDb } from "./helpers";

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

test.describe("paying for AI edits", () => {
  const stub = new CloudinaryStub();
  test.beforeAll(() => stub.start());
  test.afterAll(() => stub.stop());
  test.beforeEach(async () => {
    stub.assets.clear();
    stub.aiEdits.length = 0;
    stub.aiAnswer = "done";
    await setCloudinaryUsage(0);
    await withDb((db) => db.collection("user_rate_limits").deleteMany({}));
  });

  const ai = (page: Page) => page.getByRole("region", { name: "AI edits" });
  const button = (page: Page, name: string) => ai(page).getByRole("button", { name });
  const newest = (page: Page) =>
    page.getByRole("region", { name: "Versions" }).getByRole("listitem").first();

  // The balance and the changes after the free credits.
  const accountOf = (userId: string) =>
    withDb(async (db) => {
      const _id = new ObjectId(userId);
      const entries = db.collection("credit_ledger").find({ userId: _id, reason: "transform" });
      return {
        credits: (await db.collection("users").findOne({ _id }))?.credits as number,
        spent: await entries.sort({ n: 1 }).toArray(),
      };
    });
  const setCredits = (userId: string, credits: number) =>
    withDb((db) =>
      db.collection("users").updateOne({ _id: new ObjectId(userId) }, { $set: { credits } }),
    );

  test("an edit that works costs its price, one that fails is free", async ({ page }) => {
    const { id, userId } = await openEditor(page, stub, "Paying User");
    await expect(ai(page)).toContainText("You have 15 credits.");

    stub.aiAnswer = "broken";
    await button(page, "Restore 2 credits").click();
    await expect(page.getByText("The edit couldn't be made. Try again later.")).toBeVisible();
    expect(await accountOf(userId)).toEqual({ credits: 15, spent: [] });

    stub.aiAnswer = "done";
    await button(page, "Restore").click();
    await expect(newest(page)).toContainText("· 2 credits ·");
    await expect(ai(page)).toContainText("You have 13 credits.");
    await expectInMenu(page, "13 credits");

    // Basic edits are free.
    await page.getByRole("button", { name: "Rotate right" }).click();
    await expect(newest(page)).toContainText("Rotate 90°");
    await expect(newest(page)).not.toContainText("credit");

    await button(page, "Recolour").click();
    const panel = page.getByRole("form", { name: "Recolour" });
    await panel.getByLabel("What to recolour").fill("hat");
    await panel.getByRole("button", { name: "Recolour it (1 credit)" }).click();
    await expect(ai(page)).toContainText("You have 12 credits.");

    const { credits, spent } = await accountOf(userId);
    expect(credits).toBe(12);
    expect(spent).toMatchObject([
      { delta: -2, balanceAfter: 13, op: "restore", n: 2 },
      { delta: -1, balanceAfter: 12, op: "recolor", n: 4 },
    ]);
    expect(spent.every(({ imageId }) => String(imageId) === id)).toBe(true);
    const versions: { cost: number }[] = (await imageOf(id))?.versions;
    expect(versions.map(({ cost }) => cost)).toEqual([0, 2, 0, 1]);
  });

  test("an edit that can't be paid for isn't made", async ({ page }) => {
    const { id, userId } = await openEditor(page, stub, "Poor User");
    // Spent in another tab: this page still shows 15.
    await setCredits(userId, 1);
    await button(page, "Restore").click();
    await expect(page.getByText("This edit costs 2 credits and you have 1.")).toBeVisible();
    expect(stub.aiEdits).toEqual([]);
    expect(await withDb((db) => db.collection("user_rate_limits").countDocuments())).toBe(0);

    await page.reload({ waitUntil: "networkidle" });
    await expect(ai(page)).toContainText("You have 1 credit.");
    await expect(ai(page)).toContainText("You don't have enough credits");
    for (const name of ["Restore", "Remove background", "Replace background", "Replace object"]) {
      await expect(button(page, name)).toBeDisabled();
    }
    for (const name of ["Upscale", "Fill", "Remove object", "Recolour"]) {
      await expect(button(page, name)).toBeEnabled();
    }

    // Spent while the edit runs.
    stub.aiAnswer = "pending";
    await button(page, "Upscale").click();
    await expect.poll(() => stub.assets.size).toBe(2);
    await setCredits(userId, 0);
    await expect(page.getByText("Your credits were spent on something else")).toBeVisible({
      timeout: 15_000,
    });
    expect(await accountOf(userId)).toEqual({ credits: 0, spent: [] });
    expect((await imageOf(id))?.versions).toHaveLength(1);
    expect(stub.assets.size).toBe(1);
  });

  test("edits at the same moment can't spend more than there is", async ({ page }) => {
    const { id, userId } = await openEditor(page, stub, "Hasty User");
    await setCredits(userId, 3);
    // Catches what the editor sends for one edit, and sends it six times at once.
    let caught: Request | undefined;
    await page.route(`**/library/${id}`, (route) => {
      if (route.request().method() !== "POST") return route.continue();
      caught = route.request();
      return route.abort();
    });
    await button(page, "Fill").click();
    const panel = page.getByRole("form", { name: "Fill" });
    await panel.getByRole("button", { name: "1:1" }).click();
    await panel.getByRole("button", { name: "Fill the picture" }).click();
    await expect(page.getByText("The edit wasn't saved. Try again.")).toBeVisible();
    if (!caught) throw new Error("No edit was sent");
    const data = caught.postData() ?? "";
    const headers = await caught.allHeaders();
    for (const name of Object.keys(headers)) {
      if (name.startsWith(":") || name === "content-length") delete headers[name];
    }
    const url = caught.url();
    await Promise.all(Array.from({ length: 6 }, () => page.request.post(url, { headers, data })));

    const { credits, spent } = await accountOf(userId);
    expect(credits).toBe(0);
    expect(spent.map(({ n, balanceAfter }) => [n, balanceAfter])).toEqual([
      [2, 2],
      [3, 1],
      [4, 0],
    ]);
    const versions: { n: number }[] = (await imageOf(id))?.versions;
    expect(versions.map(({ n }) => n)).toEqual([1, 2, 3, 4]);
    // The original and the three that were paid for.
    expect(stub.assets.size).toBe(4);
  });
});
