# Progress

Tick a step only after Claude has verified it. Add a note under a step for anything surprising (a bug, a workaround, a version quirk).

## Phase 1: Foundation and first deploy

Plan: `docs/plans/phase-1.md`.

**Done when:** `pnpm docker:up` + `pnpm dev` gives working sign-up, sign-in, sign-out and profile pages; the same works on the production URL; CI is green on a PR; `main` only changes through PRs.

- [x] 0. **Docs and repo:** `docs/` (LOCKED, decisions 0001–0003, diagrams, phase 1 plan, this file), `CLAUDE.md`, step skills, `README.md`, `.gitignore`; `git init`, first commit on `main`, pushed to `Jitesh2Git/photomorph_v2`
  - Note: done by Claude on 2026-12-13, as the user asked. No SSH key on this Mac, so `origin` uses HTTPS (`https://github.com/Jitesh2Git/photomorph_v2.git`) with the keychain credential.
  - Note: versions on 2026-12-13: Next 16.5.1, React 19.3.1, Better Auth 1.7.30 (MongoDB adapter is `better-auth/adapters/mongodb`), Mongoose 9.13.4 (8.24.13 still maintained), `mongodb` driver 7.10, Biome 2.6.11, Vitest 5.1.2, Playwright 1.66.0, shadcn 4.24.1, Tailwind 4.3.5, Zod 4.6.7, `@arcjet/next` 1.17.0, TypeScript 7.0.2 (create-next-app still installs 5.x), pnpm 12.29.0 (corepack's default outside a project is 10.28.1). `mongodb/mongodb-atlas-local` tags: `9.0.9` and `7.0.8`.
- [x] 1. **Next.js app:** create-next-app at the root (TypeScript, App Router, Tailwind, no ESLint, pnpm), `.nvmrc` (24), `packageManager`; `pnpm dev` and `pnpm build` work
  - Note: create-next-app 16.5.1 with `--ts --tailwind --app --use-pnpm --disable-git --yes --skip-install`: Next.js 16.5.1, React 19.3.1, Tailwind 4.3.3 (via `@tailwindcss/turbopack` in `next.config.ts`, no PostCSS config), TypeScript 5, Cache Components and Partial Prefetching on (the defaults), no linter.
  - Note: pnpm 12.29.0 pinned with `corepack use pnpm@12.29.0` (writes `packageManager` and installs). `@types/node` bumped from `^20` to `^24` to match `.nvmrc`. `pnpm-workspace.yaml` (from create-next-app) lists `sharp` and `unrs-resolver` under `ignoredBuiltDependencies`; pnpm 12 accepts it.
  - Note: `AGENTS.md` is Next.js's own agent guide; `next dev` rewrites its managed blocks, so it's committed as is. It only ever touches `AGENTS.md`, never `CLAUDE.md`.
  - Gotcha: create-next-app refuses a folder that has `CLAUDE.md` or `README.md` ("contains files that could conflict"), and it overwrites `.gitignore`. Moved all three to `/tmp/pm-hold` and back around the scaffold.
- [x] 2. **Biome:** config, `lint` / `lint:fix` / `format` / `typecheck` scripts, editor settings
  - Note: Biome 2.6.10, pinned exactly (`-E`). 2.6.11 was under a day old, so pnpm's release-age guard picked 2.6.10. `biome.json`: recommended preset plus the `next` and `react` domains, import sorting, 2 spaces, 100 columns, double quotes, semicolons, Tailwind directives in CSS, Git ignore file respected, `public` and `.claude` excluded. `$schema` points to `node_modules`, so it follows the installed version.
  - Note: `typecheck` is `next typegen && tsc --noEmit`, because a clean checkout (CI) has no generated route types like `LayoutProps` yet.
  - Note: `.vscode/settings.json` formats with Biome on save (Markdown too); `.vscode/extensions.json` recommends the Biome extension.
  - Gotcha: Biome formats Markdown, so the first `lint:fix` re-aligned the tables in `docs/LOCKED.md` and `docs/plans/phase-1.md`, and joined the `<html>` tag in `app/layout.tsx` onto one line. Whitespace only. Run `pnpm lint:fix` after editing docs by hand.
- [x] 3. **UI shell:** shadcn/ui, base layout and header, light/dark toggle
  - Note: shadcn 4.24.1, `init -t next -b radix -p nova --no-monorepo --no-rtl -y` → style `radix-nova`, neutral base colour, lucide icons. `lib/utils.ts` re-exports `cn` from the `cn` package; `shadcn` is a runtime dependency because `globals.css` imports `shadcn/tailwind.css`. Without `-p`, init stops at an interactive preset prompt.
  - Note: next-themes 0.4.6 (`attribute="class"`, system default, `disableTransitionOnChange`), `suppressHydrationWarning` on `<html>`. `ModeToggle` swaps the sun/moon icons with CSS (`dark:hidden`), so server and client render the same markup. Checked in the browser: toggles, survives a reload, no console errors.
  - Note: `components/site-header.tsx` (server) holds the logo link and the toggle; the layout wraps pages in `<main className="flex-1">`. Our components use arrow functions + default exports; `components/ui/` keeps shadcn's style.
  - Gotcha: shadcn's `globals.css` expects the page font on `--font-sans`; the starter's `--font-geist-sans` silently falls back to the default font. Geist is loaded with `variable: "--font-sans"`.
  - Gotcha: shadcn writes its own style (no semicolons, unsorted imports, value imports for types), which fails `pnpm lint`. Run `pnpm lint:fix` after every `shadcn init`/`add`. Biome's linter is off for `components/ui/**` (formatting stays on).
- [x] 4. **Docker MongoDB:** `compose.yaml` with `mongodb/mongodb-atlas-local`, healthcheck, `docker:*` scripts
  - Note: image `mongodb/mongodb-atlas-local:8.0.34`. Atlas docs (2026-12-13): "Atlas uses MongoDB 8.0 for Free clusters", upgraded by Atlas and not selectable, so local is pinned to 8.0 (the image's `latest` is 9.0). Bump it when Atlas moves M0 to a new major.
  - Note: Compose project `photomorph`, service `mongo` (container `photomorph-mongo-1`), `hostname: mongodb` (required by the image's replica set, set name `mongodb`), port bound to `127.0.0.1:27017` only, no auth locally, `DO_NOT_TRACK=1`. Volumes `photomorph_db`, `photomorph_configdb`, `photomorph_mongot` (Atlas Search indexes).
  - Note: no healthcheck block: the image has one built in, and `docker compose up -d --wait` (`pnpm docker:up`) waits for it (healthy in about 10 s; first pull of the 2 GB image took about 75 s).
  - Note: tested in scratch: transactions commit, `createSearchIndex` works, data survives `down`/`up`, the port isn't reachable from the LAN. `mongosh` isn't installed on the Mac; use the container's (`docker compose exec mongo mongosh …`). Connection strings need `?directConnection=true`, because the replica set advertises the hostname `mongodb`, which the Mac can't resolve.
  - Gotcha: Biome also formats YAML and wants a final newline; a pasted `compose.yaml` without one fails `pnpm lint`. `pnpm lint:fix` adds it.
- [x] 5. **Database connection:** Zod-checked env, cached Mongoose connection, Mongoose 8 or 9 decided
  - Decision 0004: **Mongoose 9.13.4** + `mongodb` 7.9.1, both pinned exactly (bump them together so there's one driver copy), one shared `MongoClient` for Mongoose and (step 7) Better Auth. Mongoose 9's breaking changes don't affect a new project: async hooks without `next()`, no callbacks, `QueryFilter` type-checks filters, `returnDocument: "after"` instead of `new: true`, update pipelines need an opt-in.
  - Note: `lib/env.ts` checks `MONGODB_URI` with Zod (`server-only`). `lib/db.ts`: `getClient()` caches the connect **promise** on `globalThis` (hot reload reuses it), attaches Mongoose with `mongoose.connection.setClient(client)` after it connects, and `getDb()` returns the URI's database. `GET /api/health` pings MongoDB: `200 {"ok":true,"database":"up"}` or `503 … "down"`. `.env.example` committed, `.env.local` ignored.
  - Gotcha: `mongoose.connection.setClient()` refuses a client that hasn't connected ("Cannot call `setClient()` with a MongoClient that you have not called `connect()` on yet"). Calling it at import time broke `pnpm build`.
  - Gotcha: if MongoDB is down on the first connection, both `mongoose.connect()` and the driver's connect-on-first-use close their client for good (`MongoTopologyClosedError`) until a restart. Fix: drop the failed promise so the next call retries with a new client. Tested in scratch: 503 while down, 200 after `docker up` with no restart; a Mongoose model and a driver write committed in one transaction on the shared client.
  - Note: nothing connects at build time, so `pnpm build` passes without a database, but it does need `MONGODB_URI` set (in `.env.local` or the environment): Next loads `/api/health` while collecting page data, which runs the Zod check in `lib/env.ts` (found in step 6's scratch copy, which had no `.env.local`). CI and Vercel must provide it at build time.
- [x] 6. **Setup script:** `pnpm db:setup` with versioned steps, `$jsonSchema` validators and indexes for Better Auth's collections
  - Note: `scripts/db-setup.mts` runs the steps in `scripts/db-setup/` in order and records each in `schema_versions` (unique `version`), so a step runs once per database; re-runs print `skip`. Refuses any database not named `photomorph` or `photomorph_test`. Reads `.env.local` itself (`process.loadEnvFile`; a `MONGODB_URI` in the shell wins). `setValidator` (`lib.mts`) creates the collection or `collMod`s an existing one, strict level, action `error`.
  - Note: `001-auth`: validators for `users`, `sessions`, `accounts`, `verifications` (required fields and BSON types from Better Auth 1.7.30's real documents; other fields allowed, for plugins; emails must be lowercase) and TTL indexes (`expireAfterSeconds: 0`) on `sessions.expiresAt` and `verifications.expiresAt`.
  - Gotcha: Better Auth 1.7's MongoDB adapter creates its own indexes on startup (`users_email_uidx` unique, `sessions_token_uidx` unique, `sessions_userId_idx`, `accounts_userId_idx`, `verifications_identifier_idx`) and logs an error if another index on the same field has different options. So setup steps never index those fields; the `username` index moves to step 9.
  - Note: tested in scratch in both orders (setup then sign-up; Better Auth's collections first, then setup) and with bad documents (missing fields, uppercase email, wrong type → `DocumentValidationFailure`).
  - Note: the scripts are `.mts` and run by Node 24 directly (no build). `.ts` made Node print `MODULE_TYPELESS_PACKAGE_JSON` on every run. Relative imports carry the extension, hence `allowImportingTsExtensions` in `tsconfig.json`. They can't import the app's `@/` paths or `server-only` (which throws outside Next).
- [x] 7. **Better Auth:** MongoDB adapter, route handler, auth client, email + password
  - Note: better-auth 1.7.30, pinned exactly. `lib/auth.ts`: `betterAuth` from `better-auth/minimal` (leaves out Kysely, Better Auth's SQL toolkit), `mongodbAdapter(client.db(), { client, usePlural: true })` on the shared client (with `client`, the adapter's multi-step writes, user + account on sign-up, run in a transaction), email + password (min 8), `nextCookies()` last. `lib/auth-client.ts`: `createAuthClient()` from `better-auth/react`. `BETTER_AUTH_SECRET` (min 32) and `BETTER_AUTH_URL` added to `lib/env.ts` and `.env.example`.
  - Note: the adapter needs a connected `Db` when it's created, so `getAuth()` creates Better Auth after `getClient()` resolves and caches the promise in module scope (a hot reload picks up config edits; a failure is forgotten and retried). The catch-all route `app/api/auth/[...all]/route.ts` awaits `getAuth()` and calls `auth.handler(request)` instead of `toNextJsHandler(auth)`. Server code uses `(await getAuth()).api…`.
  - Note: tested in scratch and by the user with curl: `/api/auth/ok` → `{"ok":true}`; sign-up lowercases the email and stores a `credential` account (passes the 001 validators); `get-session` with the cookie returns the session; duplicate email 422, wrong password 401, password under 8 400; sign-out deletes the session. MongoDB down at start → 500, then 200 once it's up, no restart. No index errors from Better Auth next to `001-auth`.
  - Note: no email verification (`emailVerified` stays false): no email service, and any email is allowed (LOCKED.md). Locally the session's `ipAddress` is all zeros (no proxy header); on Vercel it's the visitor's IP from `x-forwarded-for`, which the rate limiter (step 10) also uses.
  - Gotcha: a POST from curl needs an `Origin` header matching `BETTER_AUTH_URL` (Better Auth's CSRF check); browsers send it themselves.
- [x] 8. **Auth pages:** sign-up, sign-in, sign-out, `proxy.ts`, header user menu
  - [x] 8a. Form foundation: react-hook-form 7.93.0, @hookform/resolvers 7.0.14, shadcn `card`, `field`, `input`, `label`, `dropdown-menu`, `avatar` (+ `separator`), Zod schemas in `lib/validation/auth.ts`, Better Auth error codes → messages in `lib/auth-errors.ts`, `components/password-input.tsx` (show/hide)
  - Note: `shadcn add … -y` left `components/ui/button.tsx` unchanged (no overwrite prompt). `lint:fix` afterwards, as always.
  - [x] 8b. Sign-up and sign-in pages
  - Note: `app/(auth)/sign-up` and `app/(auth)/sign-in` (a route group: no `/auth` in the URL) render client forms in `components/auth/`: react-hook-form + `zodResolver`, shadcn `Controller` + `Field` pattern, server errors from Better Auth's codes in the form's `root` error, `noValidate`, `autoComplete` hints, everything disabled while busy. Success does a full page load (`window.location.assign("/")`) instead of `router.push`, so no form state (the password) survives in Next's hidden `<Activity>` pages and the header reads the new session (a devsbucket lesson).
  - [x] 8c. `proxy.ts`, header user menu, sign out
  - Note: `proxy.ts` (Next 16's middleware, repo root, named export `proxy`) checks the real session with `auth.api.getSession({ headers: request.headers })` for `matcher: ["/sign-in", "/sign-up"]` only, and redirects signed-in visitors to `/`; if MongoDB is unreachable it lets the page through. Not a cookie-only check: a stale cookie would bounce people off `/sign-in` forever (devsbucket). Importing `lib/auth.ts` (and `server-only`) in the proxy works: it runs on the Node runtime.
  - Note: header: `UserMenu` (server) reads the session with `headers()` inside `<Suspense fallback={<div className="size-8" />}>`, so `/`, `/sign-in`, `/sign-up` build as ◐ Partial Prerender (static shell, menu streamed per request). Signed out: a "Sign in" link. Signed in: `UserMenuDropdown` (client; gets only name and email) with initials avatar, name, email and Sign out (`authClient.signOut()` then a full page load).
  - Note: tested in scratch in the browser: empty submit → field errors; sign-up → `/` with avatar; signed-in `/sign-in` → `/`; menu → Sign out → "Sign in"; wrong password → "Wrong email or password."; show/hide; right password → signed in. The only console error is the expected 401 from the wrong password.
- [x] 9. **Profile:** name, username, change password, delete account
  - [x] 9a. Profile and username: Better Auth `username` plugin (`displayUsername: false`), `usernameClient()`, setup step `002-username`, `/profile` page, `proxy.ts` guards `/profile`, "Account" in the user menu
  - Note: the username plugin won over our own field: it validates (3–30 of letters, digits, `_`, `.`), stores lowercase, refuses taken names (`USERNAME_IS_ALREADY_TAKEN`), and its MongoDB adapter creates `users_username_uidx` itself as a **partial** unique index (`{username: {$gte: ""}}`), so users without one don't clash. `002-username` only adds the field's shape (`^[a-z0-9_.]{3,30}$`) to the `users` validator; `collMod` replaces the whole validator, so it repeats 001's user rules.
  - Note: the profile form saves with `authClient.updateUser()` then `router.refresh()` (no passwords in it, so no full reload needed); the header initials update. The page checks the session itself inside `<Suspense>`; the proxy only redirects early.
  - [x] 9b. Change password: shadcn `checkbox`, `components/profile/change-password-form.tsx`
  - Note: `authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions })`; "Sign out my other devices" is on by default and keeps this device signed in (new token). The confirm field is checked by Zod only. Fields are cleared after a change.
  - [x] 9c. Delete account: shadcn `alert-dialog`, `components/profile/delete-account.tsx`, `user.deleteUser.enabled` (in 9a)
  - Note: `authClient.deleteUser({ password })` deletes the user, accounts and sessions (checked: no orphans). The submit is a plain `Button`, not `AlertDialogAction` (which closes the dialog before the password is checked); the dialog can't close while deleting and clears on close. Later phases clean up their own data (images, ledger) in `deleteUser.beforeDelete`.
  - Gotcha: `shadcn add alert-dialog` (and sometimes `checkbox`) asks to overwrite `components/ui/button.tsx`: answer N. With `-y` and no terminal it hangs on that prompt.
- [x] 10. **Rate limits:** Better Auth's limiter in MongoDB on sign-in, sign-up, change password and delete account (Arcjet dropped, decision 0006)
  - Note: Arcjet was built and tested first (fail-open worked; its bot check runs locally and blocks curl), then dropped: its pricing page shows only paid plans with a 15-day trial, the free plan (10,000 requests/month, hard stop) is only in the FAQ (decision 0006).
  - Note: `rateLimit: { enabled: true, storage: "database", modelName: "rate_limit", customRules }` in `lib/auth.ts`. Better Auth's defaults are production-only and memory storage (useless across Vercel instances). Keys are `<ip>|<path>`; the IP comes from `x-forwarded-for` (a single value, as Vercel sends it), `127.0.0.1`/all-zeros locally. Better Auth creates `rate_limits_key_uidx` and prunes old rows itself; setup step `003-rate-limits` adds the validator.
  - Note: tested on the running app: 6 wrong sign-ins → `401 ×5`, then `429` with `X-Retry-After: 600`; the form says "Too many attempts. Try again in a few minutes." Unlock while testing: `db.rate_limits.deleteMany({})` in mongosh.
  - Gotcha: the limiter only runs for HTTP calls to `/api/auth/*`; server-side `auth.api.*` calls (proxy, pages) aren't counted.
- [x] 11. **Tests:** Vitest unit tests, Playwright smoke test on `photomorph_test`
  - [x] 11a. Vitest 5.1.2 (`vitest.config.mts`, Node environment, `*.test.ts` next to the code): 11 tests for the auth and profile schemas and `authErrorMessage`
  - Note: no React plugin, jsdom or Testing Library (Next's guide installs them for component tests; pages are covered by Playwright). No `vite-tsconfig-paths`: Vite 8 resolves `@/…` itself with `resolve.tsconfigPaths: true`. A flipped expectation fails as it should.
  - [x] 11b. Playwright 1.66.0: `playwright.config.ts`, `e2e/test-env.ts`, `e2e/global-setup.ts`, `e2e/auth.spec.ts` (sign up → username → sign out → sign in; wrong password; `/profile` needs a session)
  - Note: the web server is a production build (`pnpm build && pnpm start -p 3100`) with `MONGODB_URI` → `photomorph_test` and `BETTER_AUTH_URL` → `:3100`; the secret still comes from `.env.local`. Global setup drops `photomorph_test` (refuses any other name) and runs `pnpm db:setup`. One worker. It runs next to `pnpm dev`: Next 16 keeps dev output in `.next/dev`, so the planned `NEXT_DIST_DIR=.next-e2e` wasn't needed.
  - Gotcha: Playwright 1.66 needs Chromium build 1259; an older cached build gives "Executable doesn't exist": `pnpm exec playwright install chromium` (~600 MB in `~/Library/Caches/ms-playwright`). Locators use labels and roles; `getByLabel("Password", { exact: true })` because the eye button is "Show password".
- [x] 12. **CI:** GitHub Actions (lint, typecheck, unit, e2e with a Mongo service), `main` ruleset
  - [x] 12a. `.github/workflows/ci.yml`: one job ("Lint, typecheck and tests") on PRs and pushes to `main`: frozen install, lint, typecheck, Vitest, Playwright Chromium, e2e; `mongodb/mongodb-atlas-local:8.0.34` as a service container on 27017 (the default in `e2e/test-env.ts`); CI-only env values, no secrets; Node from `.nvmrc`, pnpm from `packageManager` (`pnpm/action-setup@v6`, `actions/setup-node@v7` with the pnpm cache); read-only permissions; superseded runs cancelled; Playwright report uploaded on failure
  - Note: the repo is public, so Actions minutes and rulesets are free. Run on PR #13: green in under 2 minutes, e2e included. Built and run by Claude (the user said "you do it").
  - [x] 12b. Repository ruleset `main` (Settings → Rules → Rulesets): active, no bypass, default branch; restrict deletions, block force pushes, PR required (0 approvals: GitHub never lets you approve your own PR), merge commits only, required check "Lint, typecheck and tests" (GitHub Actions), not "up to date" strict
  - Gotcha: the required check must match the job's `name:` exactly (without one, it's the job id `checks`); a name that never reports blocks every PR. Read the ruleset back with `curl -s https://api.github.com/repos/Jitesh2Git/photomorph_v2/rules/branches/main` (public repo, no token).
- [x] 13. **First deploy:** Atlas M0, Vercel Hobby, prod secrets, `db:setup` on `main`, sign-up works in production (moved to Phase 7 by decision 0005, back by decision 0007)
  - [x] 13a. Atlas M0 (user): project and cluster `photomorph` on AWS us-east-1 (next to Vercel's `iad1`), no sample data; user `photomorph-app` with `readWrite` + `dbAdmin` on `photomorph` only; IP access list `0.0.0.0/0`; GitHub repository secret `PROD_MONGODB_URI` (`mongodb+srv://…mongodb.net/photomorph`)
  - Gotcha: `dbAdmin` is needed because `readWrite` can't run `collMod` (setup steps that change a validator). The database name must be added after `.net/`, or the app uses `test` and `db:setup` refuses it. Atlas's menu is now Security → Database & Network Access → IP Access List.
  - [x] 13b. Deploy code (Claude, "you do it"): `vercel.json` (`regions: ["iad1"]`, only `main` deploys: `deploymentEnabled { main: true, "**": false }`), `engines.node: "24.x"` (Vercel defaults to Node 26), `@vercel/functions` 4.0.0 `attachDatabasePool(client)` + `maxIdleTimeMS: 5000` in `lib/db.ts` (a no-op off Vercel), CI job `db-setup-prod` after `checks` on pushes to `main`; runs on `main` are never cancelled
  - Note: PR #14. After the merge, "Production database setup" connected to Atlas and applied 001–003 on `photomorph`: the first proof that the secret, user, roles and network access were right.
  - [x] 13c. Vercel project (user): import the repo, env vars, `ENABLE_EXPERIMENTAL_COREPACK=1` (so Vercel uses pnpm 12.29.0 from `packageManager`), first deploy, sign-up on the production URL
  - Note: live at https://photomorph-v2.vercel.app (Hobby, GitHub app limited to this repo). Env vars: `MONGODB_URI` (Atlas), a new `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL=https://photomorph-v2.vercel.app`, `ENABLE_EXPERIMENTAL_COREPACK=1`. Checked: `/api/health` → database up; `/api/auth/ok`; sign-up, sign-out, sign-in and username in the browser; a foreign Origin gets `INVALID_ORIGIN`; signed-out `/profile` → `/sign-in`; HSTS header; `rate_limits` keys carry the visitor's real IP (Vercel's `x-forwarded-for`), not `no-trusted-ip`.
  - Gotcha: the first sign-up gave `INVALID_ORIGIN`: `BETTER_AUTH_URL` didn't exactly match the production domain. It must be the exact origin (`https`, no trailing `/`, the production domain, not a per-deployment URL), and Vercel only reads env vars at deploy time: change them, then Redeploy. To test it without creating data: a sign-in for a non-existent email from the real Origin returns 401, a wrong origin 403 (sign-up checks the body before the origin, so it can mislead).
  - Gotcha: from now on every merge to `main` deploys to production.
- [x] 14. **Phase review:** CLAUDE.md and PROGRESS updated, tag `v0.1.0`
  - Note: Phase 1 done on 2026-12-13. Every "done when" holds: sign-up, sign-in, sign-out and profile work locally and on https://photomorph-v2.vercel.app; CI is green on PRs and runs production setup after merges; `main` only changes through PRs (ruleset). PRs #1–#16.
  - Note: changes to the plan along the way: Mongoose 9 (0004); Arcjet dropped for Better Auth's MongoDB rate limiter (0006); the first deploy moved to Phase 7 (0005) and back to step 13 (0007), with the redesign still in Phase 7; e2e needed no separate `.next-e2e` folder (Next 16 keeps dev output in `.next/dev`).

## Phase 2: Library and upload

Plan: `docs/plans/phase-2.md` (reviewed 2026-12-13; decision 0008: one Cloudinary account).

**Done when:** all four upload ways, the grid, filters, albums/tags/favourites, multi-select delete and ZIP, and the avatar work locally and on production; account deletion removes the user's images; other users can never reach them; the hard stops work; CI green; tag `v0.2.0`.

- [x] 0. **Plan:** `docs/plans/phase-2.md` reviewed, open questions answered
- [x] 1. **Cloudinary:** account, strict transformations, env vars, `lib/cloudinary.ts`, delivery-type spike (decision 0009)
  - Note: written by Claude (the user asked it to make the changes from here on). The user kept an existing Free account (dynamic folders) and removed the old projects' folders, API keys and upload presets (three were unsigned). Strict transformations on; a key pair per environment, `photomorph-local` and `photomorph-prod`. Cloudinary's own sample images are still there.
  - Note: `cloudinary` 2.12.1, pinned. `lib/cloudinary.ts`: `userFolder`, `newPublicId`, `signUpload`, `imageUrl`, `getAsset`, `deleteAsset`, `deleteUserAssets`, `getUsage`. `lib/env.ts` requires `CLOUDINARY_ROOT=prod` exactly when Vercel's `VERCEL_ENV` is `production`. CI and e2e use fake keys, so they can't reach the account.
  - Note: `pnpm cloudinary:check` tests the real account with two tiny images and deletes them: `authenticated` images accept signed on-the-fly edits and refuse everything unsigned. All images use that type (decision 0009). Run it after changing keys or account settings, not routinely (shared credits).
  - Note: `usage()` on the Free plan returns `credits: { usage, limit, used_percent }`: step 3's hard stop reads `credits.used_percent`. `last_updated` was the day before, so the figure can lag.
  - Gotcha: `usage()` also lists `cloudinary_ai: { limit: 15 }`. Find out in Phase 3 which AI edits count towards it before building on them.
  - Gotcha: strict transformations refuse unsigned originals of `upload` images too, not only edits.
- [x] 2. **Image models:** `images`, `albums`, setup steps `004`, `005`
  - Note: `models/image.ts` (`ImageModel`, versions embedded, version 1 is the original) and `models/album.ts` (`AlbumModel`). Shared limits in `lib/image-limits.ts`, usable in the browser too. `autoCreate` and `autoIndex` are off: `pnpm db:setup` creates collections and indexes.
  - Note: checked on a throwaway MongoDB: model writes pass the validators, 17 bad documents sent straight to the driver are refused, and the grid and each filter use an index without sorting in memory.
  - Note: the filter indexes also hold `createdAt` and `_id`, for sorted pages that never skip or repeat an image. Album names are unique per owner ignoring case ("Cats" = "cats"). Only `private` is allowed until Phase 5 adds a setup step for sharing.
  - Gotcha: Mongoose drops empty objects by default, so the original's `params: {}` needs `minimize: false`. `validateSync()` is deprecated: use `await doc.validate()`.
- [x] 3. **Hard stops:** `app_state`, Cloudinary usage, Atlas storage, Admin API budget, banner
  - Note: `getHardStop()` (`lib/hard-stops.ts`) returns why uploads and AI must stop (`cloudinary` at 80% of credits, `storage` at 450 MB, `unknown` when no reading is under a day old), or null. The rules and messages are in `lib/hard-stop-rules.ts`. Upload signing (4a), URL import (6) and AI edits (Phase 3) must call it first. `HardStopBanner` in the layout shows the first two to everyone.
  - Note: readings live in `app_state` (setup step `006`) and refresh at most every 10 minutes; one request does the work while others use the last value. A failed check retries after a minute.
  - Note: `takeAdminCall(limit)` counts Cloudinary Admin API calls per clock hour: 400 for uploads, 480 for upkeep (500 is the free limit). Call it before every Admin API call. Local and production count separately but share the 500.
  - Note: instead of the planned `HARD_STOP_TEST_PERCENT` setting, e2e writes the reading into `photomorph_test` (`e2e/app-state.ts`), so production code has no test switch. Checked on a throwaway MongoDB: 30 requests at once make one Cloudinary call, and the call budget is exact.
  - Gotcha: Cloudinary's usage figure can be a day old, so the 20% margin has to cover a day of use. Phase 3 should count its own AI edits as well.
  - Gotcha: Cloudinary errors are plain objects that can include the API secret: log only the message.
- [x] 4. **Upload signing and account clean-up** (both before uploads go live in step 5)
  - [x] 4a. Upload signing: `user_rate_limits`, `requestUpload`, `completeUpload`
  - Note: server actions `requestUpload({ fileName, size, type })` and `completeUpload({ publicId, fileName })` in `app/library/actions.ts` check the session (`getUserId()`, `lib/session.ts`) and the input; the work is in `lib/uploads.ts`. Nothing calls them until 4b is live and step 5 adds the page.
  - Note: `takeFromLimit(who, action)` (`lib/rate-limits.ts`, setup step `007`): 30 uploads per 10 minutes and 100 a day per user, 300 a day for everyone. The daily limits were added to the plan because Cloudinary's usage figure can be a day old: 300 files of 10 MB are at most 3 credits, inside the 20% margin.
  - Note: tested on the real account with tiny images: PNG and HEIC work; a GIF is refused by Cloudinary, and deleted by `completeUpload` if it gets in another way; changing any signed field gives "Invalid Signature"; `overwrite: false` (signed) means a signature can't replace an image that was already checked; finishing twice at once saves one image.
  - Note: left for later: a file uploaded but never completed (tab closed) stays on Cloudinary, unseen, until the account is deleted.
  - [x] 4b. Account clean-up: Cloudinary images, `images`, `albums` and rate limits deleted with the account (moved from step 11)
  - Note: `deleteUserData()` (`lib/account-cleanup.ts`) runs in Better Auth's `user.deleteUser.beforeDelete`, after the password check. Cloudinary goes first, by folder, so uploads that were never completed are deleted too. If anything fails, the account is kept, the user sees why (`ACCOUNT_CLEANUP_FAILED`), and deleting again finishes the job.
  - Note: tested with real images and two users on a throwaway MongoDB: a wrong password or a failing Cloudinary deletes nothing; a real deletion leaves no files or records of that user, and the other user keeps everything.
  - Note: left for later: a signed form lasts an hour, so an upload already started when the account is deleted can still leave a file. Cloudinary also keeps the user's empty folder.
- [x] 5. **Upload UI:** `/library`, drag and drop, picker, paste, progress
  - Note: the queue (`components/library/use-uploads.ts`) is apart from its looks (`uploader.tsx`, `upload-list.tsx`): 3 files at a time, each signed, sent with `lib/post-file.ts` (XMLHttpRequest, for progress) and checked. Until step 7 adds the grid, the page only shows how many images there are.
  - Note: a retry after the file reached Cloudinary only repeats the check, so a file is never sent twice. Closing the tab during uploads asks first.
  - Note: tried in Chromium with real uploads: picker (PNG, HEIC, JPG), drop, paste, a refused GIF, a lost connection and its retry; deleting the account then removed every file. E2E answers the browser's Cloudinary request itself, so it covers failures only; successful uploads need the server stub planned for step 12.
  - Gotcha: Next.js runs a browser's server actions one at a time, so signing and checking queue up; only the file transfers run in parallel.
- [x] 6. **URL import**
  - Note: `importImage({ url })` → `importFromUrl()` (`lib/uploads.ts`): the same hard stops and limits as an upload, then Cloudinary fetches the address itself (30-second limit) and its answer goes through the same check. Our server never downloads the file.
  - Note: tried with real addresses: an image is saved under its file name; a web page, a missing image and an internal address are refused with one clear message.
  - Gotcha: given text that isn't a web address, Cloudinary's library reads that file from our own server's disk and uploads it. So `importUrlSchema` and `uploadFromUrl` both accept only `http(s)`.
  - Gotcha: a wrong production Cloudinary secret shows up as "Uploads are unavailable right now" and, in the Vercel logs, `Hard stop check "cloudinary_usage" failed: api_secret mismatch` (it happened at step 5). Fix it in Vercel, then redeploy.
- [x] 7. **Library grid:** thumbnails, pagination, details, filters
  - Note: `getLibraryPage()` (`lib/images.ts`) returns 40 images a page with signed thumbnail and preview URLs. Filters, order and page are in the address (`lib/validation/library.ts`), so they survive a reload; values that make no sense are ignored. The page has sort links; the controls for album, tag and favourite come with step 8.
  - Note: the details dialog shows the original's format, size and date, and can rename or delete one image (Cloudinary first, then MongoDB). Every query filters by owner, and someone else's image answers "Image not found".
  - Note: checked on a throwaway MongoDB: 95 images with shared times page without gaps or repeats, both ways. In a browser with real files: a HEIC shows (`f_auto`), and a deleted image is gone from Cloudinary.
  - Gotcha: a Playwright script that uses a page right after loading it can act before React is ready, and nothing happens. Wait for `networkidle` first.
- [x] 8. **Organise:** albums, tags, favourites
  - Note: the actions are in `app/library/organise-actions.ts`, all through one `run()` helper (session, Zod check, work, refresh). Albums are in `lib/albums.ts`; adding an image to an album checks that the user owns both.
  - Note: tags are typed with commas and saved lowercase, each once. Up to 50 albums per user (`MAX_ALBUMS`), checked only in the app. Deleting an album keeps its images.
  - Note: `ConfirmDelete` replaces step 7's `DeleteImage`, so images and albums share one "are you sure?" dialog. The grid's first five thumbnails load at once (Next.js's LCP warning).
  - Gotcha: Playwright matches names by part: "Image 1" also finds "Favourite Image 1". Use `exact: true`.
- [x] 9. **Multi-select:** delete, ZIP in the browser
  - Note: only images on the current page can be selected, so nobody deletes one they can't see. Bulk delete is one Admin API call for up to 100 files (`deleteAssets`), counted in the hourly budget; if Cloudinary deletes only some, only those leave MongoDB.
  - Note: the ZIP is made in the browser (`lib/zip.ts`, `client-zip`) from signed originals, up to 20 images. Downloads use Cloudinary credits, so they have the hard stop and daily limits: 1,000 MB per user and 2,000 MB for everyone (`takeFromLimit` can now count an amount).
  - Note: checked with real files: PNG, JPG and HEIC come out of the ZIP byte for byte the same, and a bulk delete leaves nothing on Cloudinary.
  - Note: the e2e `signUp` helper clears Better Auth's rate limits first, so any number of tests can sign up.
- [x] 10. **Avatar**
  - Note: `lib/avatars.ts`; the same signed upload and check as library images. `users.image` holds the file's Cloudinary name, not an address, and `avatarUrl()` signs it only if it's one of that user's own pictures.
  - Note: changed from the plan: each picture gets a new name (`avatar-<uuid>`) and the old file is deleted, instead of overwriting `avatar`. A signed form lasts an hour, so overwriting would let someone swap in a file after the check.
  - Gotcha: Better Auth accepts any `image` address at sign-up and in `update-user`. A `before` hook in `lib/auth.ts` refuses it; only `lib/avatars.ts` sets the picture, through Better Auth's internal adapter.
- 11. **Account clean-up:** moved to step 4b
- [x] 12. **Library e2e**
  - Note: `e2e/cloudinary-stub.ts` stands in for Cloudinary, in memory: it checks upload signatures and API keys like the real one. `e2e/cloudinary.spec.ts` uses it for whole journeys: upload, a disguised file, import, delete, bulk delete, picture, account deletion, and a user who sends another user's image id (always refused).
  - Note: the app has no test code for it. Cloudinary's own library reads `CLOUDINARY_URL` and sends its calls there; `lib/env.ts` refuses that setting (and `CLOUDINARY_API_PROXY`) unless the cloud name is the tests' fake one, because it would also send the real secret there.
  - Gotcha: pressing Escape while a confirmation is still closing doesn't reach the dialog behind it. Wait until it's hidden, then use "Close".
- [x] 13. **Phase review:** tag `v0.2.0`
  - Note: diagrams, LOCKED (the limits added on the way: uploads, ZIP, albums) and the plan match what was built. Before the tag, the user tries every feature on the live site.
  - Note: changes to the plan along the way: account clean-up moved from step 11 to 4b; daily limits for uploads and ZIP downloads; each profile picture gets a new name instead of overwriting; the Cloudinary stand-in needs no switch in the app.
  - Note: left for later: a file uploaded but never finished (the tab closed in between) stays on Cloudinary until the account is deleted, and empty folders stay behind. Both are small; look again if storage grows.
  - Note: for Phase 3: find out what counts towards `cloudinary_ai: { limit: 15 }` in `usage()` before building AI edits.

## Phase 3: Editor, transforms and versions

Plan: `docs/plans/phase-3.md` (reviewed 2026-12-27).

**Done when:** every basic and AI edit works on a real photo, locally and on production; the timeline, going back, before/after and export work; failed AI edits leave nothing behind; other users can never reach an image; the limits and hard stop refuse edits; deletes remove AI files too; CI green; tag `v0.3.0`.

- [x] 0. **Plan:** `docs/plans/phase-3.md` reviewed, open questions answered
  - Note: AI results are saved as their own files, because Cloudinary charges an AI step again in every new URL that contains it. Daily limits for uploads and downloads go down to make room for AI edits. ZIP keeps the originals.
  - Note: tested on the real account with one small photo: upscale, fill and background removal saved as new files in 2 to 5 seconds, and `explicit` with `eager` checks a basic edit.
  - Note: `cloudinary_ai: { limit: 15 }` is the old Background Removal add-on's quota, separate from credits. It showed 0 used right after one background removal, and 1 half an hour later: see step 1.
  - Gotcha: background removal of a JPG gives a JPG without transparency unless PNG is asked for.
  - Gotcha: Cloudinary's library takes a `transformation` string as the name of a saved one. Use `raw_transformation`.
- [x] 1. **AI check on the real account:** all eight edits, large and unusual images, `cloudinary_ai`; decision 0010
  - Note: `pnpm cloudinary:check --ai` (`scripts/cloudinary-ai-check.mts`) runs them all for about 1.1 credits; `--ai upscale fill` runs only those. It saves the results in a temporary folder to look at and deletes its files from Cloudinary. All eight edits work on `authenticated` images.
  - Note: background removal uses the add-on's 15 edits a month, shared by local and production. Step 6 gives it its own stop.
  - Note: the new daily limits are in LOCKED.md; the code still has the old ones until step 3.
  - Note: what each edit really cost is in step 10, read once the usage figure had settled.
  - Gotcha: a slow edit answers `pending` without a size (an object replace did, after 30 seconds). Look the file up until it's there.
  - Gotcha: an address must end in `.webp` to reuse the preview `explicit` made; without it Cloudinary makes and counts it again.
  - Gotcha: remove with an object that isn't in the photo answers with the unchanged photo, not an error.
- [x] 2. **Image versions:** setup step `008`, going back, deletes remove every file
  - Note: `lib/versions.ts`: `currentVersionOf()` gives the file, edits and size to show, and `filesOf()` every file to delete. The grid and details use the current version; the file size is left out for a basic edit, because it isn't known until export. ZIP keeps the originals.
  - Note: the new version fields are optional, so existing images need no change. A version's `publicId` must be an AI result (`edit-<uuid>`), which `completeUpload` refuses as an upload.
  - Note: an image that was never edited is deleted as before. One with AI results, and every bulk delete, goes through the Admin API with up to 100 files a call, and leaves MongoDB only when all its files are gone.
  - Note: `goToVersion()` (`lib/images.ts`) is ready; its server action comes with the button in step 4.
  - Note: checked on a throwaway MongoDB: an image from before step `008` can still be changed, bad versions are refused, and nobody can move another user's image to another version.
  - Note: for step 6: an AI edit that finishes while its image is being deleted must delete its own file.
- [x] 3. **Transforms:** the server table, saving basic edits, limits
  - Note: `lib/transforms/basic.ts` has each basic edit's Zod schema and how it becomes a Cloudinary transformation, with the new size. `applyBasicEdit()` (`lib/edits.ts`) checks the owner, hard stop and limits, has Cloudinary make the preview, then adds the version. `addVersion()` is for AI edits too.
  - Note: its server action, and `explicit` in the e2e stand-in, come with the panels in step 5: nothing calls it before.
  - Note: previews (`previewUrl`, also in the library's details) are now WebP at a fixed quality, so each is made and counted once.
  - Note: live from this step: 150 uploads and 1,000 MB of downloads a day for everyone, 500 MB per user; 100 basic edits per user, 200 for everyone.
  - Note: checked with real edits on Cloudinary and a throwaway MongoDB: seven edits in a row on one photo, a phone photo that has to be turned upright, and 50 versions saved at once.
  - Gotcha: the real check found what the unit tests missed: flip and filters copied the old version's whole record, so its old edits replaced the new one. Look at the pictures, not only at "200 OK".
  - Gotcha: `f_webp` with `q_auto` can send a JPEG. Cloudinary's sepia turns a photo yellow at low levels, so it's only on (80) or off.
- [x] 4. **Editor page:** before/after slider, timeline
  - Note: `/library/[id]`, opened with "Open in editor" in an image's details. Someone else's image, a deleted one and a wrong address all show the same "Image not found" page.
  - Note: the slider is a normal range input over the picture, so dragging, touch and the arrow keys all work. "Compare" picks the "before" version; "Go to this version" changes the current one and keeps the newer versions.
  - Note: `describeEdit()` (`lib/transforms/describe.ts`) puts an edit in words. An edit it doesn't know shows its name, so steps 6 and 7 add theirs there.
  - Note: `runAction()` (`lib/run-action.ts`) holds the session and input checks that the library's and the editor's actions share.
  - Gotcha: `proxy.ts` matched only `/library` itself; it now needs `/library/:path*`.
  - Gotcha: the server doesn't know the visitor's time zone, so `LocalTime` fills dates in in the browser.
- [x] 5. **Basic edits:** crop, rotate, flip, resize, filters
  - Note: one panel per edit in `components/editor/` (`crop-tool`, `resize-tool`, `filters-tool`), all built on `Panel` and `PictureFrame`; rotate and flip save with one click. Step 6 adds its panels the same way.
  - Note: `saveBasicEditAction` takes `{ id, from, edit }` (`lib/validation/editor.ts`) and calls `applyBasicEdit()`. Moving a box or a slider sends nothing; only saving does.
  - Note: the crop box's maths is in `lib/transforms/crop-box.ts`. No new package. The fields under the shapes do the same as dragging, for the keyboard.
  - Note: the filter preview is CSS (`lib/transforms/css-filter.ts`), compared with Cloudinary's results on a real photo: contrast and greyscale are the same, brightness, saturation and sepia are close.
  - Note: `e2e/cloudinary-stub.ts` now answers `explicit`, keeps the transformations it was asked for (`previews`), and can fail (`failPreviews`).
  - Note: each edit was tried once on a real photo locally.
  - Gotcha: Next keeps the page you left hidden in memory, so in e2e look inside a region, or an image is found twice.
  - Gotcha: lucide's old `FlipHorizontal2` icon means a horizontal axis, so it shows a vertical flip.
- [x] 6. **AI edits:** restore, upscale, background remove, AI limits
  - Note: `lib/transforms/ai.ts` is the table of AI edits (schema, transformation, cost, what can't work); the editor uses it too, to switch buttons off with the reason. `applyAiEdit()` (`lib/ai-edits.ts`) checks, runs the edit, and saves the result as a version with its own file, or deletes the file. Step 7 adds its edits to the table.
  - Note: limits count Cloudinary's cost: 300 transformations a day per user, 1,000 for everyone. A failed edit isn't given back. Background removal: 3 a day for everyone, and it stops at 12 of the add-on's 15 a month.
  - Note: the call gets 70 seconds; after a timeout or `pending`, the server asks for the file every 5 seconds, up to 100 seconds in all. A file that comes even later stays on Cloudinary, unused, until the account is deleted.
  - Note: upscale makes both sides 4 times longer, so it only takes images up to 1.5 megapixels (25 after it).
  - Note: tried on a real phone photo stored sideways: upscale, restore, turn and background removal, looking at every picture except restore's.
  - Gotcha: upscale fills see-through parts with white, so AI edits are off once the background is removed. An uploaded PNG with see-through parts isn't recognised: upscale makes it white, restore refuses it.
  - Gotcha: with `allowed_formats`, Cloudinary keeps the source's format if it's in the list and ignores `format`. Cut-outs were saved as JPG, with a background again, until only the wanted format was allowed. The stand-in now does the same.
- [x] 7. **AI edits with a prompt:** fill, remove, recolor, object replace, background replace
  - Note: built and tested against the stand-in on 2026-12-27. The test on real photos was put off to step 10.
  - Note: the five edits are in the table in `lib/transforms/ai.ts`; one panel, `components/editor/ai-tool.tsx`, serves them all. It uses the server's own checks to show problems.
  - Note: prompts take letters of any language, digits, spaces, hyphens and apostrophes, up to 100 characters. Everything that means something in a transformation is refused, tested sign by sign.
  - Note: fill keeps the picture's size and adds to two sides, up to 25 megapixels in all. Replacing the background also works on a cut-out, and makes it a normal picture again.
  - Note: tried on a real photo on 2026-12-27 (remove, twice): the dog went completely; asked for "orange ball", the AI removed the yellow-green one. The other four are in step 10.
  - Gotcha: AI edits seemed to change nothing on a dev server started before step 2. Hot reload kept the old Mongoose model, which silently dropped the new fields (file, size, parent), so the editor showed the original. The models now replace the old one (`overwriteModels`). `deleteModel` would be wrong: it also drops the collection's connection.
  - Gotcha: remove and recolor answer with the unchanged photo when they don't find the object, so the panel says so beforehand. Object replace refuses, and says which word wasn't found.
- [x] 8. **Export:** format, quality, size
  - Note: tested in the app with real Cloudinary on 2026-12-27: a sideways phone photo, as it was and turned, as JPG, PNG and a smaller WebP. About a second each, upright, with the right sizes. See-through parts turn white in a JPG by themselves.
  - Note: an export counts as an edit (100 a day), and its size counts as a download (500 MB a day, shared with ZIPs; the checks for both are in `lib/downloads.ts`). The size is only known once the file is made, so an export over the limit is made but its address isn't given out.
  - Note: exports can make a version smaller, not larger (that's what Resize is for). PNG has no quality setting: with one, Cloudinary would reduce its colours.
  - Note: exported files stay on Cloudinary with the image and use storage until the image is deleted.
- [x] 9. **Editor e2e**
  - Note: most journeys came with their own step. Added: the whole way through (edit, go back, edit on, export, delete), exporting another user's image, and an image deleted while an AI edit runs.
  - Note: the long journey checks that the picture on the page is the version's own file. Tried with that broken on purpose, as on the old dev server in step 7: the test fails.
  - Note: `openEditor`, `imageOf` and `swapForAnothers` (sends another user's image id) are shared in `e2e/helpers.ts`.
- [x] 10. **Phase review:** tag `v0.3.0`
  - Note: before the tag, the user tries the editor on the live site: a basic edit, an AI edit and an export.
  - Note: the review found and fixed: a user past their own AI limit could use up everyone's background removals by clicking on (the user's limit now goes first, and what's refused is given back); an export over the download limit stayed on Cloudinary (now deleted); an export over 25 megapixels only said "try again" (now it says why).
  - Note: the last four AI edits ran in the app on a real photo on 2026-12-27, each from the original: fill to 1:1 (5 s), recolor (7 s), object replace (21 s), background replace (12 s). All four look right. Recolor also colours a flower's yellow centre, and background replace invented a second bee.
  - Note: usage read again on 2027-01-02. All of 2026-12-27 settled at 2,043 transformations, fewer than the 3,266 shown that evening, and nothing was used after it. Per type (`transformations.breakdown` in `usage()`) it adds up exactly with the documented costs of the generative edits.
  - Note: background removal costs only the add-on quota (7 of 15), no transformations. Background replace costs its 230 and doesn't use the add-on, so it no longer counts towards the limits for removals. A refused object replace isn't charged; a remove that finds nothing is.
  - Note: the user tried the editor on the live site on 2027-01-02 and it worked. `v0.3.0` is tagged on `d589e3f`.
  - Gotcha: the usage figure of the same day can be far too high, not only late. Compare costs a few days later.

## Phase 4: Credits and Stripe

Plan: `docs/plans/phase-4.md` (reviewed 2027-01-02).

**Done when:** every user gets 15 credits once; AI edits cost credits only when they succeed, and the balance never goes below zero; a pack bought with a test card adds its credits once, locally and on production; live Stripe keys and unsigned webhook calls are refused; `/credits` shows the balance, packs and history; deleting an account removes its history; CI green; tag `v0.4.0`.

- [x] 0. **Plan:** `docs/plans/phase-4.md` reviewed, open questions answered
  - Note: existing users get the 15 free credits too; only the webhook adds bought credits; the daily AI limits stay the same for buyers.
  - Note: tried on a throwaway MongoDB with many requests at once: free credits and a payment are added once, and the balance never goes below zero.
  - Gotcha: Better Auth's `user.create.after` hook runs after the sign-up is saved, and an error in it reaches the visitor. Log it, don't throw.
- [x] 1. **Credit ledger:** setup step `009`, `credit_ledger` model; decision 0011
  - Note: nothing uses it yet. Before merging step 2, check that "Production database setup" is green for this merge: Vercel can be live before CI has changed the database.
  - Note: the database itself refuses a balance below zero, free credits twice, the same payment twice, and a live Stripe payment (`cs_live_…`). Each reason must have its own fields, e.g. an edit its image and version.
  - Note: checked on a throwaway MongoDB, with a user from before this step: they can still be changed, and can be given credits.
- [x] 2. **Credits:** `lib/credits.ts`, free credits for new and existing users, balance in the account menu, account deletion
  - Note: `lib/credits.ts` is the only file that changes credits. A new user gets the 15 at sign-up; an older user, or one whose sign-up couldn't give them, the first time their balance is read, which the header does on every page.
  - Note: `charge` and `addPurchase` come with the steps that use them (3 and 5). The balance in the menu becomes a link in step 4, when `/credits` exists.
  - Note: Better Auth doesn't know about `credits`: sending it with a sign-up or a profile update does nothing, and it isn't in the session (tested).
  - Note: the delete dialog says how many credits are lost. The history is deleted before the account, and once more after it, for a change in between.
- [x] 3. **Charging:** AI edits cost credits, in one transaction with the version; balance and prices in the editor
  - Note: prices are in the table in `lib/transforms/ai.ts` (`priceOf`), next to the Cloudinary cost. The balance is checked before the daily limits, so a refusal for too few credits uses none of them.
  - Note: `saveAndCharge()` (`lib/ai-edits.ts`) saves the version, the charge and the history entry in one transaction. If the credits were spent meanwhile, it undoes the version and the file is deleted.
  - Note: after a database error at the very end, the app first looks whether the version was saved after all. If so, it keeps the file; if nobody can tell, it keeps it too.
  - Note: tested with six edits at the same moment and 3 credits: exactly three are saved and paid. Nothing ran on real Cloudinary in this step; the user tries one edit after the merge.
- [ ] 4. **Credit history:** the `/credits` page
- [ ] 5. **Stripe webhook:** sandboxes and keys (user), settings, packs, signed webhook, e2e stand-in
- [ ] 6. **Stripe checkout:** buying a pack, coming back from Stripe
- [ ] 7. **Credits e2e**
- [ ] 8. **Phase review:** tag `v0.4.0`

## Phase 5: Sharing and community

Rough scope: private / unlisted / public, share links, community page with search, likes, `/u/<username>`, "use this recipe".

## Phase 6: Extras

Rough scope: recipes, batch (up to 10), dashboard, admin CLI, polish.

## Phase 7: Design and launch

Decisions 0005 and 0007. Rough scope: review every page and v1's UI, 2–3 complete design directions as a clickable page, one chosen and locked, the look rebuilt page by page (each PR live on production when merged), tag.
