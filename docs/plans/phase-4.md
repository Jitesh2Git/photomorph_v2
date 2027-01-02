# Phase 4 plan: Credits and Stripe

Planned 2027-01-02, after `v0.3.0`. Checklist and progress: `docs/PROGRESS.md`. Locked rules: `docs/LOCKED.md` (Credits, Free limits, Security rules). Status: **reviewed**, open questions answered.

## Goal

Every user has a credit balance. They start with 15 free credits, AI edits cost credits only when they succeed, and more credits can be bought with a fake card in Stripe's test mode. The balance, the price of each edit and the full history are visible. No real money, ever.

**Done when:**

- locally and on https://photomorph-v2.vercel.app, a new user has 15 credits, and so does every user from before this phase, once each;
- an AI edit that works costs its price and adds one version and one history line; one that fails costs nothing and leaves no version or file;
- the balance can never go below zero, also with several edits at once (tested);
- buying a pack with card `4242 4242 4242 4242` adds its credits once, also when Stripe sends the same event again (tested);
- a changed, unsigned or old webhook call adds nothing, and the app refuses to start with a live Stripe key (tested);
- `/credits` shows the balance, the packs and the history; deleting an account deletes its history;
- CI is green; tag `v0.4.0`.

## Scope

- **In:**
  - the balance on `users` and the `credit_ledger` collection;
  - the free credits at sign-up;
  - charging for AI edits;
  - balance and prices in the editor and the account menu;
  - Stripe test checkout and its webhook;
  - the `/credits` page: balance, packs, history.
- **Out:**
  - giving credits by hand (admin CLI), "credits spent this month" (dashboard), and paying for recipes and batches (Phase 6);
  - subscriptions, invoices, discount codes, saved cards;
  - refunds: a refund made in Stripe's dashboard doesn't take credits back.

Basic edits and exports stay free. Prices stay as locked.

## Facts checked on 2027-01-02

From Stripe's and Better Auth's docs and code, and a test on a throwaway MongoDB.

**Stripe**

- **Sandboxes** are what Stripe now recommends for test payments instead of the old test mode. One account can have five, each with its own keys, payments and webhooks. Their keys start with `sk_test_` or, with limited permissions, `rk_test_`. Live ones contain `_live_`.
- **Some countries are invite-only.** Stripe says this about India, for example. A sandbox made without an account stops after 7 days, so an account is needed.
- **Webhooks:**
  - the signature is made from the raw body, and the library refuses one older than 5 minutes;
  - the same event can arrive more than once, and events can arrive out of order;
  - in a sandbox, a failed delivery is tried again only three times over a few hours. After that it must be resent by hand.
- **After paying,** Stripe's page waits up to 10 seconds for our webhook to answer before it sends the user back. So the credits are normally there when they arrive.
- **Stripe also recommends** adding the purchase from the page the user comes back to. We don't (decision 4 below).
- **Stripe's payment page blocks automated tests,** and Stripe says to stand in for its API instead.
- `stripe` 23.4.0 has no dependencies, uses API version `2026-12-16.endive`, and can send its calls to another address (`host`, `port`, `protocol`). Its `generateTestHeaderString` signs test events.

**Better Auth 1.7.30**

- **`databaseHooks.user.create.after` runs after the sign-up is saved,** not in the same transaction. If it throws, the visitor gets an error although the account exists.
- **A `credits` field it doesn't know about is safe:** sent with sign-up or a profile update, it's ignored, and it isn't in the session sent to the browser.
- Its Stripe plugin is mainly for subscriptions, so we don't use it.

**MongoDB**, many requests at the same moment:

| Test                                 | Result                                             |
| ------------------------------------ | -------------------------------------------------- |
| Free credits given 20 times          | 15 credits, one entry                              |
| The same payment added 10 times      | Added once, nine refused as duplicates             |
| 12 edits of 2 credits with 7 credits | 3 saved and paid, 1 credit left, versions in order |

- `withTransaction` can keep retrying for 120 seconds; the driver has no setting to shorten it.

## Design

### Data

- **`users.credits`:** a whole number, never below 0. Missing means "hasn't had the free credits yet". Better Auth isn't told about it, and only `lib/credits.ts` changes it.
- **`credit_ledger`:** one entry per change, never edited.

| Field                       | Meaning                                                        |
| --------------------------- | -------------------------------------------------------------- |
| `userId`                    | Whose credits                                                  |
| `delta`                     | The change: `15`, `-2`, `150`. Never 0                         |
| `reason`                    | `signup`, `purchase`, `transform`, `admin` (used from Phase 6) |
| `balanceAfter`              | The balance after it                                           |
| `createdAt`                 | When                                                           |
| `imageId`, `n`, `op`        | For `transform`: the image, version and edit                   |
| `stripeSessionId`, `packId` | For `purchase`                                                 |

- **Setup step `009-credits`:**
  - adds `credits` (optional, whole, at least 0) to the `users` validator, repeating the rules from `002`;
  - creates `credit_ledger` with its validator;
  - unique index on `stripeSessionId`, only for entries that have one: a payment counts once;
  - unique index on `userId`, only for `signup` entries: free credits come once;
  - index on `userId` and newest first, for the history.
- **The step ships alone, before any code uses it.** After a merge, Vercel can be live before CI has run the setup step.

### `lib/credits.ts`

The only file that changes credits. Each change is one transaction: the balance and its ledger entry, or neither. Nothing here is a server action, so a browser can't call it.

- `giveFreeCredits(userId)`: only if `credits` is missing, sets 15 and adds the entry. Safe to call any number of times.
- `getCredits(userId)`: the balance, giving the free credits first if they're missing.
- `charge(...)`: takes the price only if the balance is high enough. Used inside the transaction that saves the version.
- `addPurchase(...)`: used by the webhook only.

### The 15 free credits

- **New users:** `databaseHooks.user.create.after` calls `giveFreeCredits`. An error is logged, not thrown, so it can't break a sign-up.
- **If that failed, and for existing users:** the first time their balance is needed, `getCredits` or `addPurchase` gives them. Nobody is left without, and no script has to run on production.
- Deleting an account and signing up again gives 15 new credits. Sign-up is open to any email anyway; the shared daily limits protect the Cloudinary quota.

### Charging for an AI edit

Each edit in `lib/transforms/ai.ts` gets a `credits` price next to its Cloudinary `cost`: fill, remove, recolor and upscale 1; restore and background remove 2; object replace 3; background replace 5. The browser only shows it; the server reads it again.

1. Session, Zod, the owner's image, as now.
2. Hard stop.
3. **Enough credits?** If not, refuse. This comes before the daily limits, so a refusal uses none of them.
4. Daily limits, as now.
5. Cloudinary makes the file and it's checked, as now.
6. **One transaction:** add the version with `cost` set to the price, take the credits, add the ledger entry. All three or none.

- **`addVersion` takes the database session** and runs inside that transaction. Basic edits keep using it without one.
- **The balance was spent while the edit ran** (a second tab): step 6 finds too few credits. Nothing is saved, the file is deleted, nothing is charged, and the message says why. Cloudinary's cost is lost, but it was already counted in the daily limits.
- **The image was deleted meanwhile,** or has 50 versions: the same, no charge.
- **Deleting the file on an error needs more care.** Today `applyAiEdit` deletes it on any failure. But if the connection breaks during the commit, the edit may have been saved and paid. So after an error in step 6, the app first looks for a version with that file:
  - no version: delete the file;
  - a version: keep it and answer as a success;
  - can't tell: keep the file. An unused file is better than a paid edit with no picture. It goes when the account is deleted.
- Versions from Phase 3 keep `cost: 0`.

### Daily limits and credits

They protect different things, so both stay and both must allow an edit. Credits are the user's; the daily limits keep Cloudinary inside its free quota.

|               | Credits       | Daily limits                                       |
| ------------- | ------------- | -------------------------------------------------- |
| Counted in    | Credits       | Cloudinary transformations                         |
| A failed edit | Costs nothing | Still counts, because Cloudinary may charge for it |
| Can be bought | Yes           | No                                                 |

**What this means for a buyer:** 300 transformations a day is usually 6 to 8 credits a day, so 500 credits last about two months or more. All users together get 1,000. `/credits` says this above the packs.

### Packs and checkout

- **`lib/packs.ts`**, the only place with prices: `starter` 50 credits for $5, `pro` 150 for $12, `max` 500 for $35. If a pack ever changes, it gets a new id and the old one stays, so a payment already under way still matches.
- **`createCheckout({ packId })`:** session, Zod, a new limit of 10 per 10 minutes per user (`checkout`), then a Stripe Checkout session with:
  - the price sent from our table, so no products to set up in Stripe's dashboard;
  - cards only, so a payment is complete at once, and dollars only (Stripe's local currency feature off);
  - `userId` and `packId` in its metadata. No email or name is sent;
  - return addresses built from `BETTER_AUTH_URL`.
- The browser then goes to the address Stripe returned.

### Webhook (`/api/webhooks/stripe`)

1. Read the raw body with `request.text()` and check the signature. Wrong or old: 400.
2. Refuse an event with `livemode: true`: 400. Answer 200 to any type other than `checkout.session.completed`.
3. `payment_status` must be `paid`, and the amount and currency must match the pack. If they don't, add nothing, log it and answer 400, so it shows as failed in Stripe's dashboard.
4. One transaction: the ledger entry with its `stripeSessionId`, and the credits.
5. Answer 200. Also for a payment that was already added, or a user who no longer exists.
6. If the database fails: 500, and Stripe tries again.

- We answer after the transaction, not before, so a failure is never reported as done.
- Logs hold the event's id only, never its content or a secret.
- **If all retries fail,** you resend the event in Stripe's dashboard. It can't count twice.

### Only test mode

`lib/env.ts` gets two required settings:

- `STRIPE_SECRET_KEY` must start with `sk_test_` or `rk_test_`. A live key stops the app and the build, so it never goes live.
- `STRIPE_WEBHOOK_SECRET` must start with `whsec_`.

A third, `STRIPE_API_URL`, is only for e2e. It's refused on Vercel and with any key other than the fake `sk_test_e2e`, like `CLOUDINARY_URL` today.

### Pages

- **Editor:** the balance above the AI edits, the price on each button and on "Run" in its panel. An edit that costs more than the balance is off, with the reason and a link to `/credits`. The balance updates after each edit.
- **Timeline:** AI versions show what they cost.
- **Account menu:** the balance, linking to `/credits`.
- **`/credits`** (signed-in only, added to `proxy.ts`): balance, packs, history with the newest first, in pages. An edit links to its image if that still exists. A note says it's test mode and gives the card number.
- **Coming back from Stripe:** if the payment is in the user's own history, "150 credits added". If not yet, "Payment received, your credits are on their way", checking again for 30 seconds. The page itself never adds credits.
- Plain look, shadcn tokens only (decision 0005).

### Deleting an account

- `deleteUserData` also deletes the user's `credit_ledger` entries. It runs again in `afterDelete`, for a payment that arrives in between.
- The credits go with the user, bought ones too. The dialog says how many are lost.
- A payment or edit that finishes after the account is gone adds nothing.
- The test payment stays in Stripe's sandbox. It holds our user id and what was typed on Stripe's page.

### Tests

- **Vitest:** every price; packs; live keys and the e2e address refused; the webhook's checks with really signed events (changed, unsigned, older than 5 minutes, live, unpaid, wrong amount); what happens to the file after each kind of failure.
- **Playwright,** with a new `e2e/stripe-stub.ts` on port 3102. No call reaches Stripe, and CI needs no keys:
  - it answers "create a checkout session" and records what was asked for;
  - its own small payment page has Pay and Cancel. Pay sends the app a signed event, then goes back to the app;
  - it can send an event twice, late, or with a wrong signature.
- **Journeys:** 15 credits after sign-up; a user from before this phase; an edit paid; a failed one free; too few credits; the balance spent while an edit runs; ten edits at once; buying a pack; cancelling; the same event ten times at once; another user's payment address; deleting an account.
- `e2e/helpers.ts` gets `setCredits`, because existing AI tests need more than 15.
- **Real Stripe:** by hand, one payment locally and one on production, in step 6.

## What you do (accounts, dashboards, secrets)

Nothing for steps 1 to 4. I'll give the exact clicks when we get there. Never paste a key in the chat.

**Before step 5 is merged**

1. Open a Stripe account. Don't activate it for real payments, and give no bank details.
2. Create two sandboxes: `photomorph-local` and `photomorph-prod`. If Stripe asks you to activate the account first, stop and tell me.
3. In each, create a secret key that can only write Checkout Sessions.
4. **Local:** put the key in `.env.local`. Log the Stripe CLI (already installed) in to `photomorph-local`. Its `stripe listen` command prints the local webhook secret, which goes in `.env.local` too.
5. **Production:** in `photomorph-prod`, add the webhook `https://photomorph-v2.vercel.app/api/webhooks/stripe`, for `checkout.session.completed` only, in the "Snapshot" format.
6. Add both production values in Vercel, for Production only, **before merging**. Without them the build fails and the old version stays live.

**After step 6 is merged:** buy one pack on the live site with the test card.

GitHub needs no new secret: CI uses fake values.

## Steps

Each merge deploys, so each step works without the next one. Nobody is charged before they can see the price, and nothing can be bought before the webhook is ready.

| #   | Branch                 | What                                                                                                     | Checked by                                                                               |
| --- | ---------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 0   | `docs/phase-4-plan`    | This plan, PROGRESS                                                                                      | You review it and answer the questions                                                   |
| 1   | `feat/credit-ledger`   | Setup step `009-credits`, `models/credit-entry.ts`, decision 0011. Nothing uses them yet                 | Validators refuse bad entries; "Production database setup" is green before step 2        |
| 2   | `feat/credits`         | `lib/credits.ts`, free credits for new and existing users, balance in the account menu, account deletion | New and old user both have 15, once; deleting removes the entries                        |
| 3   | `feat/charge-ai-edits` | Prices, charging in one transaction with the version, balance and prices in the editor                   | One real edit costs its price; failed and simultaneous edits tested                      |
| 4   | `feat/credit-history`  | `/credits` with balance and history                                                                      | In the browser, light, dark and phone width                                              |
| 5   | `feat/stripe-webhook`  | `stripe`, settings, `lib/packs.ts`, the webhook, `e2e/stripe-stub.ts`                                    | Signed test events; a live key stops the app; production answers 400 to an unsigned call |
| 6   | `feat/stripe-checkout` | Packs on `/credits`, `createCheckout`, coming back from Stripe                                           | One real test payment locally, one on production                                         |
| 7   | `test/credits-e2e`     | The journeys above that the earlier steps don't cover yet                                                | CI green                                                                                 |
| 8   | `chore/phase-4-review` | CLAUDE.md (after asking you), PROGRESS, LOCKED, diagrams 5, 8, 9 and 10, tag `v0.4.0`                    | Tag on GitHub                                                                            |

Between steps 3 and 6 a user who has used all 15 credits can't get more. That's fine for a few days on a demo.

## Decisions taken at review (2027-01-02)

They go in decision note 0011 in step 1, and in LOCKED.md with the new limit of 10 checkouts per 10 minutes per user.

1. **Existing users get the 15 free credits too,** once, like new users.
2. **If the credits are spent while an edit runs, its result is thrown away** and nothing is charged. Rejected: taking credits first and giving them back on failure. That can lose a user's credits if the server stops halfway, and breaks the locked rule "charged only when the transform succeeds".
3. **The daily AI limits stay the same for buyers,** and `/credits` says so before they buy. Higher limits could use up the free Cloudinary quota for everyone.
4. **Only the webhook adds bought credits.** Rejected: also adding them when the user comes back from Stripe, a second way to get credits. If a webhook fails for good, the event is resent from Stripe's dashboard.
5. **Bought credits are lost when an account is deleted,** with a clear warning.
6. **One Stripe account, used only for its sandboxes,** one for local and one for production. It's never activated for real payments. The user opens it before step 5.
