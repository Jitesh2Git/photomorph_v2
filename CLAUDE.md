# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

PhotoMorph is an AI image editor that runs on credits. Users can:

- upload images to a private library (albums, tags, favourites),
- edit them with basic edits and Cloudinary AI transforms (restore, fill, remove, recolor, background remove/replace, upscale, object replace), with a version history,
- save chains of steps as recipes and run them on up to 10 images,
- buy credit packs with Stripe in test mode,
- share images (private, unlisted, public) on a community page.

It's a from-scratch rebuild of PhotoMorph v1, which had serious security holes; see `docs/decisions/0001-rebuild.md`. **The budget is $0, permanently:** no service may ever bill, and every free limit has a hard stop in the app.

**Source of truth:** `docs/LOCKED.md` holds the stack, free limits, credits, features, security rules and environments. `docs/diagrams.md` holds the architecture diagrams. `docs/plans/phase-N.md` holds the detailed plan for the current phase (design, step table); `docs/PROGRESS.md` tracks the steps. Never change a locked decision silently. Propose it, and once agreed, add a note in `docs/decisions/` and update `LOCKED.md`.

## Working mode: LEARNING MODE (read this first)

**Paused since 2026-12-27:** the user asked Claude to write the code itself until they say they want to copy and paste again. Claude makes the changes, runs the checks and explains them; account, dashboard and secret steps, commits, pushes and PRs stay with the user. The rules below apply again once they say so.

The user is building this **by hand to learn**. Unless the user explicitly says "you do it" (or similar) for a specific step:

1. **Explain the next step:** what it is, why it matters, and the exact command or code to write. Keep it short. Check current docs, `npm view` or `--help` for flags and versions rather than assuming them, because tools change. Put "📍 where to run it" above every block of commands (the repo root by default: this is a single app, so there's no `--filter`). Give config and source files whole, ready to paste, rather than placeholders or fragments to merge. Explanations go in the chat, never in a separate guide file.
2. **Wait** for the user to run it or write it themselves.
3. **Verify:** read the files they created and run read-only checks (`git status`, `cat`, `pnpm typecheck`, `pnpm lint`, `docker compose ps`, curl a local URL, and so on). Report clearly whether it passed.
4. **If something is wrong:** explain the problem and the fix, and let the user apply it. Only make the change yourself if they ask.
5. **When it passes:** tick the step in `docs/PROGRESS.md` (with Note:/Gotcha: lines), then give the commit message, PR title and full PR description (What / Changes / How to test / Checklist) for the user to commit, push and open the PR. Then explain the next step.

**Don't** install packages, scaffold, write app code or commit unless asked. Updating `docs/PROGRESS.md`, `CLAUDE.md` and drafting decision notes the user agrees to is fine, and expected without being asked.

When the user says "you do it", do that step fully, then go back to learning mode. When the user says "merged", run `git switch main && git pull` yourself and check the merge commit is there.

Project skills for this loop (`.claude/skills/`, excluded from Biome so it can't reformat their frontmatter): `step-scratch` (build and test the next step in a throwaway copy with its own MongoDB container, before explaining it) and `step-verify` (verify the user's work, run `.claude/skills/step-verify/check.sh [--e2e]`, tick PROGRESS.md, give the commit, PR title and full PR description).

## Machine (as of 2026-12-13)

- Installed: Node 24.21 LTS (nvm; other versions are installed too, so check `node -v` and run `nvm use` against `.nvmrc`), pnpm via corepack (10.28.1 outside a project; the project pins 12.29.0 with `packageManager` in `package.json`), Docker 29.10 (Docker Desktop must be running for Compose).
- pnpm refuses package versions published less than a day ago (its supply-chain protection), so a fresh release installs the next day; don't add `minimumReleaseAgeExclude` entries just to update sooner.
- Playwright's Chromium (build 1259, for Playwright 1.66) is in `~/Library/Caches/ms-playwright`.
- Not installed: GitHub CLI (`gh`). The user creates repos and PRs on github.com. No SSH key: `origin` is HTTPS with the keychain credential.

## Conventions

- **Repo layout:** one Next.js app at the repo root (no monorepo): `app/`, `components/` (`ui/` = shadcn), `lib/`, `models/`, `scripts/`, `e2e/`, `compose.yaml`, `docs/`. See `docs/plans/phase-1.md`.
- **Commits:** conventional commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`), one small commit per step. **No attribution or co-author lines** in commits or PR descriptions (the user's standing choice).
- **Branches:** never commit to `main` directly (from Phase 1 step 13, merging to `main` deploys to production). One branch per step, named `<type>/<short-name>`. Push it, open a PR on github.com with a conventional-commit title and a Markdown description (What / Changes / How to test / Checklist), merge with "Create a merge commit" (the `main` ruleset allows only that, and requires the CI check "Lint, typecheck and tests": renaming that job means updating the ruleset too). Branches are kept, locally and on GitHub. Release tags (`v0.1.0`, …) are annotated and pushed after the phase's last PR is merged.
- **React components:** arrow functions with a default export at the bottom (`const ModeToggle = () => { ... };` then `export default ModeToggle;`). Pages and layouts follow the same style. Exception: shadcn-generated files in `components/ui/` keep shadcn's own style.
- **Look (decisions 0005, 0007):** a plain, functional UI until Phase 7 (Design and launch), which designs a real website look once every page exists. Production runs from Phase 1 step 13 with the plain look. Until then: colours only from shadcn's tokens (`bg-background`, `text-muted-foreground`, `bg-primary`, …), never literal colours; logic (forms, data, server actions) kept apart from looks; plain, consistent layouts with no one-off styling. Light and dark only, through next-themes (`dark` class on `<html>`). Headings use `font-heading`.
- **Security (LOCKED.md "Security rules"):** the acting user's id always comes from the session; prices, costs and credit amounts from server tables; every action checks ownership; credits change only in server code (sign-up bonus, verified webhook, successful transform, admin CLI); transform URLs are built and signed on the server.
- **Database access:** always through `getClient()` / `getDb()` from `lib/db.ts` (one shared `MongoClient`, retried if the first connection failed); never call `mongoose.connect()` or create another `MongoClient`. Mongoose models are used after `await getClient()` so Mongoose is attached. Transactions: `client.startSession()` + `withTransaction`, passing `{ session }` to both Mongoose and driver calls. Server settings are read from `env` (`lib/env.ts`, Zod-checked), never `process.env` directly; a new setting goes in its schema and in `.env.example`. `mongoose` and `mongodb` are pinned exactly and bumped together (decision 0004).
- **Models:** define them with `overwriteModels: true`, as in `models/image.ts`. Otherwise hot reload keeps the old model, which silently drops new fields.
- **Auth UI:** forms are client components with react-hook-form + `zodResolver` and shadcn's `Controller` + `Field` pattern; schemas live in `lib/validation/`; Better Auth errors become text through `authErrorMessage` (`lib/auth-errors.ts`), never raw server messages. After sign-in, sign-up or sign-out, do a full page load (`window.location.assign`), not `router.push`: Cache Components keeps left pages alive in hidden `<Activity>`, so form state (passwords) would survive. Anything that reads the session in a shared layout goes inside `<Suspense>`. `proxy.ts` redirects signed-in users away from `/sign-in` and `/sign-up` and signed-out users from `/profile` and `/library` to `/sign-in` (add new signed-in-only pages to its matcher); pages that need a user check the session themselves too (the proxy is a convenience, not the guard).
- **Auth:** Better Auth lives in `lib/auth.ts`; server code gets it with `const auth = await getAuth()` (never import a module-level `auth`: it's created after the database connects) and reads the session with `auth.api.getSession({ headers: await headers() })`. Browser code uses `authClient` from `lib/auth-client.ts`. Its collections (`users`, `sessions`, `accounts`, `verifications`) are Better Auth's: change them through its config or plugins, plus a setup step for validators. `better-auth` is pinned exactly; upgrade on purpose. Usernames come from Better Auth's `username` plugin (lowercase, unique). Auth rate limits are Better Auth's own, stored in MongoDB (`rate_limits`, decision 0006): 5 per 10 minutes per IP for sign-in, sign-up, change password and delete account. No Arcjet. A collection that holds a user's data must be cleaned up in `user.deleteUser.beforeDelete` when it's added.
- **Database:** collections are plural snake_case (`users`, `credit_ledger`), fields camelCase. Every collection's rules (validator, indexes) come from a numbered step in `scripts/db-setup/` (`NNN-name.mts`, exporting `step`, added to the `steps` list in `scripts/db-setup.mts`); never edit an applied step, add a new one. Better Auth creates its own indexes on startup (`users.email`, `users.username`, `sessions.token`, the `userId` and `identifier` lookups, `rate_limits.key`): never add another index on those fields. Validators allow extra fields, so Better Auth plugins can add some.
- **Secrets:** never commit `.env*` files. Only `.env.example` with placeholder values is committed.
- **Environments:** exactly two, local (Docker MongoDB on the Mac) and prod (Vercel + Atlas M0, set up in Phase 1 step 13). They never share data or secrets. Tests use `photomorph_test`. Cloudinary (from Phase 2) is the exception: one free account for both, root folders `local/` and `prod/` (`CLOUDINARY_ROOT`), a key pair per environment, shared credits, so keep local testing light (decision 0008). The production Atlas URI lives only in the GitHub secret `PROD_MONGODB_URI` and Vercel's env vars, never in a local file; production setup steps run from CI after each merge (`db-setup-prod`).
- **Cloudinary:** only through `lib/cloudinary.ts` (server only). Images are `authenticated` (decision 0009): build every URL with `imageUrl`, which signs it. The user id passed in comes from the session. CI and e2e use fake keys.
- **Editor (decision 0010):** an AI edit saves its result as its own file (`edit-<uuid>`); a basic edit is a transformation on the last file. Read a version only through `lib/versions.ts` (`findVersion`, `currentVersionOf`, `filesOf`). The browser sends an edit's name and params; the tables in `lib/transforms/` check them and build the transformation. Text in a prompt must pass the `prompt` schema in `lib/transforms/ai.ts`. A new edit goes in its table, in `describe.ts` and in the tests.
- **Free limits:** every free limit (Cloudinary, Atlas, Vercel) has a hard stop in the app before it's reached (LOCKED.md). Anything that uploads, imports or runs AI calls `getHardStop()` first, and every Cloudinary Admin API call takes one from the hourly budget with `takeAdminCall()` (both in `lib/hard-stops.ts`).
- **Server actions:** public endpoints. Each one gets the user from `getUserId()` or `getUser()` (`lib/session.ts`), checks its input with Zod, and passes the user id to a `lib/` function whose every query filters by owner. Someone else's image or album answers "not found".
- **Our own limits:** per-user and daily limits go through `takeFromLimit()` (`lib/rate-limits.ts`). Image downloads through the app (the ZIP) spend Cloudinary credits, so they count too.
- **Profile picture:** `users.image` holds a Cloudinary name, not an address, and only `lib/avatars.ts` sets it. `lib/auth.ts` refuses Better Auth requests that contain `image`.
- **E2E:** `e2e/helpers.ts` signs up users and seeds images. `e2e/cloudinary-stub.ts` stands in for Cloudinary; the app has no test switch, and `lib/env.ts` refuses `CLOUDINARY_URL` with real keys.
- **Bugs and ideas:** tracked as GitHub Issues. Progress is tracked in `docs/PROGRESS.md`.

## Commands

Kept current as phases add commands. Run from the repo root.

- `pnpm install`: install dependencies (never use npm).
- `pnpm dev`: the dev server on http://localhost:3000.
- `pnpm build`: production build (`pnpm start` serves it).
- `pnpm lint`: Biome lint + format check + import sorting over the whole repo (Markdown included), without changing files (what CI runs).
- `pnpm lint:fix`: the same, and applies safe fixes and formatting. `pnpm format`: formatting only.
- `pnpm typecheck`: `next typegen && tsc --noEmit`.
- `pnpm test`: Vitest unit tests (`*.test.ts` next to the code); `pnpm test:watch` reruns on save.
- `pnpm test:e2e`: Playwright. Drops and sets up `photomorph_test`, builds the app and serves it on port 3100 (fine next to `pnpm dev`), then runs `e2e/*.spec.ts` in Chromium. Needs Docker MongoDB up. `--headed` shows the browser; `pnpm exec playwright test --ui` steps through. After a Playwright upgrade: `pnpm exec playwright install chromium`.
- `pnpm dlx shadcn@<version> add <component>`: add a shadcn component, then run `pnpm lint:fix` (shadcn's own style fails `pnpm lint` until Biome reformats it).

Web app settings: `.env.local`, copied from `.env.example` (`MONGODB_URI`, `BETTER_AUTH_SECRET` from `openssl rand -base64 32`, `BETTER_AUTH_URL=http://localhost:3000`, and the four `CLOUDINARY_*` settings with the `photomorph-local` key pair); restart `pnpm dev` after changing it. `pnpm build` needs them too (the Zod check runs while Next collects page data), though it never connects.

Local MongoDB (Docker Desktop must be running; `compose.yaml`, image `mongodb/mongodb-atlas-local:8.0.34` to match Atlas M0's MongoDB 8.0):

- `pnpm docker:up`: start MongoDB on `127.0.0.1:27017` (no auth, local only) and wait until it's healthy.
- `pnpm docker:ps`, `pnpm docker:logs`: status and logs.
- `pnpm docker:down`: stop and remove the container; data stays in the named volumes (`docker compose down -v` deletes it).
- `curl http://localhost:3000/api/health`: `{"ok":true,"database":"up"}` when the app can reach MongoDB (503 otherwise).
- `curl -s http://localhost:3000/api/auth/ok`: Better Auth answers `{"ok":true}`. A sign-up by hand: `curl -s -c /tmp/pm-cookies.txt -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' -d '{"name":"Test User","email":"test@example.com","password":"correct-horse-1"}' http://localhost:3000/api/auth/sign-up/email` (POSTs need the `Origin` header), then `curl -s -b /tmp/pm-cookies.txt http://localhost:3000/api/auth/get-session`.
- Locked out by the auth rate limit while testing (5 tries per 10 minutes): `docker compose exec mongo mongosh "mongodb://localhost:27017/photomorph?directConnection=true" --quiet --eval 'db.rate_limits.deleteMany({})'`.
- `pnpm db:setup`: apply the setup steps (validators, indexes) that haven't run on the database in `MONGODB_URI` yet (`.env.local`, or set it in the shell: `MONGODB_URI=… pnpm db:setup`). Safe to re-run; refuses databases other than `photomorph` and `photomorph_test`.
- `pnpm cloudinary:check`: tests the real Cloudinary account with the keys in `.env.local` (folder mode, which URLs work, usage), then deletes its two tiny images. Run it after changing keys or account settings, not routinely: it spends shared credits.
- `pnpm cloudinary:check --ai [names]`: runs the real AI edits on a small photo (all eight cost about 1.1 credits; `--ai upscale fill` runs only those). Only when an AI edit changes: it spends shared credits.
- `docker compose exec mongo mongosh "mongodb://localhost:27017/photomorph?directConnection=true"`: a mongosh shell (mongosh isn't installed on the Mac). Every local connection string needs `directConnection=true`.

Production and CI:

- Production: https://photomorph-v2.vercel.app (Vercel Hobby, region `iad1`; Atlas M0 in AWS us-east-1). Every merge to `main` deploys; other branches never do (`vercel.json`). Settings and env vars live in the Vercel project: changing one needs a Redeploy. `curl -s https://photomorph-v2.vercel.app/api/health` → `{"ok":true,"database":"up"}`.
- CI (`.github/workflows/ci.yml`): "Lint, typecheck and tests" on every PR and on `main`; after a merge, "Production database setup" runs `pnpm db:setup` on Atlas with the `PROD_MONGODB_URI` secret. Read a run without a token: `curl -s https://api.github.com/repos/Jitesh2Git/photomorph_v2/commits/<sha>/check-runs`.

Next.js 16.5 docs ship inside the package: `AGENTS.md` (kept up to date by `next dev`) points to `node_modules/next/dist/docs/`. Read the relevant guide there before writing Next.js code, since APIs changed in 16.x.
