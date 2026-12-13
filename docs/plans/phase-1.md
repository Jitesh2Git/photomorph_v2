# Phase 1 plan: Foundation and first deploy

Planned 2026-12-13, when the plan was locked. Checklist and progress: `docs/PROGRESS.md`. Decisions: `docs/decisions/0001`–`0003`.

## Goal

A Next.js 16 app at the repo root where anyone can sign up with email and password, sign in, and edit their profile, running locally against Docker MongoDB **and** in production on Vercel + Atlas M0. Biome, Vitest, Playwright and GitHub Actions guard every PR, and `main` is protected. The look stays plain until Phase 7 (decisions 0005, 0007).

**Done when:** `pnpm docker:up` + `pnpm dev` gives working sign-up, sign-in, sign-out and profile pages; the same works on the production URL; CI is green on a PR; `main` only changes through PRs; tag `v0.1.0`.

## Scope

- **In:** the app skeleton, light/dark, MongoDB (local and Atlas), the setup script, Better Auth email + password, profile (name, username, change password, delete account), rate limits on the auth routes (Better Auth, decision 0006), tests, CI, first production deploy (decision 0007).
- **Out:** anything with images (Phase 2: the avatar upload and deleting Cloudinary assets with the account wait for Cloudinary), credits and the 15 free credits (Phase 4 adds the `credits` field, the ledger and the sign-up bonus), Stripe, sharing.

## How each step is run

Learning mode (CLAUDE.md): Claude builds and tests the step in a scratch copy first (`step-scratch`), explains it with whole files and "📍 where to run it", the user types it, Claude verifies (`step-verify`). One branch and one PR per step from step 1 on, merged with a merge commit. Versions are checked with `npm view` at the time of the step (pnpm refuses releases younger than a day).

## Design

### Repo layout (single app, decision in LOCKED.md)

```
app/            routes: (auth)/sign-in, (auth)/sign-up, profile, api/auth/[...all]
components/     our components (arrow functions, default export); ui/ = shadcn's own style
lib/            env.ts (Zod-checked env), db.ts (Mongoose connection), auth.ts, auth-client.ts
models/         Mongoose schemas (from Phase 2 on; Phase 1 only has Better Auth's collections)
scripts/        db-setup.ts + db-setup/NNN-name.ts (versioned setup steps)
e2e/            Playwright specs
compose.yaml    mongodb-atlas-local for development
```

### MongoDB connection (`lib/db.ts`)

- One `MongoClient` per server process: `getClient()` caches the connect promise on `globalThis` (hot reload and warm Vercel functions reuse it; a failed connection is dropped so the next call retries). Small pool (`maxPoolSize: 10`; Atlas M0 allows 500 connections).
- Mongoose is attached to that client after it connects (`mongoose.connection.setClient`), and Better Auth gets the **same** client in step 7, so one transaction can span both. Mongoose 9.13.4 + `mongodb` 7.9.1, pinned exactly (decision 0004).
- Local URI: `mongodb://127.0.0.1:27017/photomorph?directConnection=true`. Tests: the same with `photomorph_test`.

### Setup script (`pnpm db:setup`, the "migrations")

- `scripts/db-setup.mts` runs every file in `scripts/db-setup/` in order (`001-auth.mts`, `002-…`), each exporting `step` with `version`, `name` and `up(db)`. Applied versions go into `schema_versions`; a step runs once. Node 24 runs the TypeScript directly (no build), so the files are `.mts`.
- Each `up` uses `setValidator` (`createCollection` or `collMod` with a `$jsonSchema` validator, `validationLevel: "strict"`, `validationAction: "error"`) and `createIndex`. A step never edits an older one; a change is a new step (same rule as SQL migrations).
- Phase 1 step `001-auth`: validators for `users`, `sessions`, `accounts`, `verifications` matching Better Auth's real documents, and TTL indexes on `sessions.expiresAt` and `verifications.expiresAt` (`expireAfterSeconds: 0`). Better Auth creates its own indexes on startup (unique `users.email` and `sessions.token`, `userId` and `identifier` lookups), so setup never indexes those fields. Step `002-username` adds `username` to the `users` validator; Better Auth creates its unique index.
- Refuses to run against a database not named `photomorph` or `photomorph_test` (Atlas uses `photomorph` too).
- Runs: by hand locally, in CI against the test database before e2e, and in a CI job on `main` against Atlas (from step 13).

### Better Auth

- `lib/auth.ts`: `betterAuth` from `better-auth/minimal`, `mongodbAdapter(client.db(), { client, usePlural: true })` on the shared client, `emailAndPassword: { enabled: true, minPasswordLength: 8 }` (no email verification: no email service), `nextCookies()` plugin last so server actions can set cookies. Created lazily by `getAuth()` once the client has connected. Route handler `app/api/auth/[...all]/route.ts` calls `(await getAuth()).handler(request)`.
- **Username:** Better Auth's `username` plugin (`displayUsername: false`): lowercase, 3–30 of `a-z0-9_.`, unique through its own partial index; setup step `002-username` adds the field to the `users` validator.
- **Profile page** (`/profile`, signed-in only): name, username, change password (with "sign out other devices"), delete account (`deleteUser`, asks for the password). Avatar: initials for now; upload in Phase 2.
- `proxy.ts` (Next 16's middleware) sends signed-out visitors away from `/profile` and signed-in ones away from `/sign-in` / `/sign-up`; pages still check the session themselves.

### Rate limits (step 10, decision 0006)

- Better Auth's built-in limiter in `lib/auth.ts`: `rateLimit: { enabled: true, storage: "database", modelName: "rate_limit", customRules }` (collection `rate_limits`).
- 5 per 10 minutes per IP for `/sign-in/email`, `/sign-up/email`, `/change-password`, `/delete-user`; 100 per 10 seconds for other auth calls. A blocked call gets 429 with `X-Retry-After`; the forms say "Too many attempts. Try again in a few minutes."
- Setup step `003-rate-limits`: validator only (Better Auth creates the unique `key` index and prunes old rows).
- E2E (step 11): the limiter stays on; tests either stay under the limits or clear `rate_limits` between runs (decided at step 11).

### Tests

- Vitest: unit tests next to the code (`*.test.ts`), first ones for the Zod schemas (sign-up, username).
- Playwright: `e2e/auth.spec.ts` signs up, signs out, signs in, changes the username. `pnpm test:e2e` drops and re-runs `db:setup` on `photomorph_test`, then starts its own production server on port 3100 (`pnpm build && pnpm start`), which runs next to `pnpm dev` because Next 16 keeps dev output in `.next/dev`.

### CI (step 12)

- `.github/workflows/ci.yml` on PRs and pushes to `main`: install (frozen lockfile), `pnpm lint`, `pnpm typecheck`, `pnpm test`, then e2e with `mongodb/mongodb-atlas-local` as a service container and a production build. CI-only values for the throwaway database; no real secrets.
- Repository ruleset `main`: PR required, the CI check required, no force pushes or deletion, merge commits only.

### Production (step 13, decision 0007)

- **Atlas M0:** the user creates the free cluster (no card needed), a database user with access to `photomorph` only, network access `0.0.0.0/0` (Vercel and GitHub runners have no fixed IPs; the strong password is the guard).
- **Vercel Hobby:** import the GitHub repo, production branch `main`, env vars (`MONGODB_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`). Preview deployments turned off (they would need a database; two environments only).
- **Setup on prod:** CI job `db-setup-prod` runs `pnpm db:setup` after `checks` on pushes to `main`, with the Atlas URI from the repository secret `PROD_MONGODB_URI`. The Atlas user has `readWrite` + `dbAdmin` on `photomorph` (`collMod` needs `dbAdmin`).
- **Vercel config in the repo:** `vercel.json` (region `iad1`, next to Atlas us-east-1; only `main` deploys), `engines.node: "24.x"`, `attachDatabasePool` from `@vercel/functions` in `lib/db.ts`; `ENABLE_EXPERIMENTAL_COREPACK=1` in the Vercel project so it uses our pnpm version.
- Smoke check: sign up on the production URL.

## Steps

| #   | Branch                   | What                                                                                                                  | Checked by                                                   |
| --- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 0   | `main`                   | Docs, `.gitignore`, first commit and push (Claude)                                                                    | `git log`, GitHub shows the docs                             |
| 1   | `chore/next-app`         | create-next-app at the root (TypeScript, App Router, Tailwind, no ESLint, pnpm), `.nvmrc`, `packageManager`           | `pnpm dev` shows the starter page, `pnpm build` passes       |
| 2   | `chore/biome`            | Biome config, `lint` / `lint:fix` / `format` / `typecheck` scripts, `.vscode/settings.json`                           | `pnpm lint`, `pnpm typecheck`                                |
| 3   | `feat/ui-shell`          | shadcn init, base layout with header, light/dark toggle (next-themes)                                                 | Toggle works, no hydration warning, lint passes              |
| 4   | `chore/docker-mongo`     | `compose.yaml` with `mongodb/mongodb-atlas-local` (pinned tag, volume, healthcheck, `127.0.0.1` only), docker scripts | `pnpm docker:up` healthy, `mongosh` ping                     |
| 5   | `feat/db`                | `lib/env.ts` (Zod), `lib/db.ts` cached connection, Mongoose 9 (decision 0004), `.env.example`                         | A health route reads from Mongo                              |
| 6   | `feat/db-setup`          | `pnpm db:setup` runner + `001-auth` validators and indexes, `schema_versions`                                         | Re-run is a no-op; a bad insert is rejected by the validator |
| 7   | `feat/auth`              | Better Auth with the MongoDB adapter, route handler, auth client, `BETTER_AUTH_*` env                                 | `/api/auth/ok`, a sign-up with curl writes `users`           |
| 8   | `feat/auth-pages`        | Sign-up and sign-in pages (react-hook-form + Zod), `proxy.ts`, header user menu, sign out                             | Sign up, sign out, sign in in the browser                    |
| 9   | `feat/profile`           | `/profile`: name, username, change password, delete account                                                           | Each action in the browser; username clash shows an error    |
| 10  | `feat/auth-rate-limit`   | Better Auth rate limiter in MongoDB on sign-in, sign-up, change password, delete account                              | Sixth quick sign-in attempt gets 429; a row in `rate_limits` |
| 11  | `test/vitest-playwright` | Vitest unit tests, Playwright smoke test on `photomorph_test`, `pnpm test` / `pnpm test:e2e`                          | Both pass; a flipped expectation fails                       |
| 12  | `ci/github-actions`      | CI workflow with the Mongo service, then the `main` ruleset                                                           | Green run on the PR; a direct push to `main` is refused      |
| 13  | `chore/deploy`           | Atlas M0, Vercel project, prod env, `db:setup` job on `main`, first deploy                                            | Sign up on the production URL                                |
| 14  | `chore/phase-1-review`   | CLAUDE.md commands and conventions, PROGRESS notes, tag `v0.1.0`                                                      | Tag pushed on the merge commit                               |
