# PhotoMorph v2 rebuild: locked decisions

Locked on 2026-12-13. To change anything here, add a decision note explaining why (`decisions/`). Diagrams: `diagrams.md`, Mermaid diagrams to paste into Excalidraw one at a time (More tools → Mermaid to Excalidraw).

## Constraints

- **Budget:** $0, forever. No service may ever bill. Every free limit has a hard stop in the app, plus a warning before it's reached.
- **Build approach:** a new GitHub repo (`Jitesh2Git/photomorph_v2`), built from scratch one phase at a time. The old `photomorph` folder is reference only (decision 0001).
- **A demo:** payments are Stripe test mode only, sign-up is open to any email (even fake ones), and Vercel Hobby's non-commercial rule is fine (decision 0003).

## Stack

| Area     | Choice                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language | TypeScript, Node 24 LTS (from nvm, `.nvmrc`), pnpm via corepack                                                                                                                                                                                                                                                                                                                                                           |
| Repo     | One Next.js app at the repo root. No monorepo, no Turborepo.                                                                                                                                                                                                                                                                                                                                                              |
| Web      | Next.js 16 App Router, Tailwind 4, shadcn/ui, react-hook-form + Zod                                                                                                                                                                                                                                                                                                                                                       |
| Auth     | Better Auth: email + password only (no Google or GitHub), open sign-up, its MongoDB adapter                                                                                                                                                                                                                                                                                                                               |
| Database | MongoDB (decision 0002). Prod: Atlas M0 (MongoDB 8.0, upgraded by Atlas). Local: Docker `mongodb/mongodb-atlas-local` pinned to the same major, `8.0.x` (a replica set, so transactions work; Atlas Search works locally too). Mongoose 9 with `InferSchemaType` and the `mongodb` 7 driver, one shared client for Mongoose and Better Auth (decision 0004).                                                              |
| Schema   | Database-level `$jsonSchema` validators, indexes (unique, TTL) and collection options are created by a versioned setup script (`pnpm db:setup`) that runs in CI. It plays the role migrations play in SQL; applied versions are recorded in the database.                                                                                                                                                                 |
| Images   | Cloudinary: storage, CDN and AI. Strict transformations (only signed or server-made derived URLs). Every image is `authenticated`: no URL works unsigned (decision 0009). Signed uploads straight from the browser. No Vercel Blob.                                                                                                                                                                                       |
| Payments | Stripe **test mode only**: fake cards, no real money                                                                                                                                                                                                                                                                                                                                                                      |
| Security | Better Auth's built-in rate limiter (decision 0006): per IP and path, stored in MongoDB (`rate_limits`), on in every environment. Sign-in, sign-up, change password and delete account: 5 per 10 minutes; other auth calls: 100 per 10 seconds. Per-user limits on AI transforms, upload signing, URL import and checkout come from our own code in MongoDB in their phases. No Arcjet. No blocking of disposable emails. |
| Hosting  | Vercel Hobby (decision 0003). Only `main` deploys to production, from Phase 1 step 13 (decision 0007).                                                                                                                                                                                                                                                                                                                    |
| Quality  | Biome, Vitest, Playwright, GitHub Actions                                                                                                                                                                                                                                                                                                                                                                                 |
| Not now  | Email sending, Google/GitHub login, a theme engine, reporting or bans, collaborative editing                                                                                                                                                                                                                                                                                                                              |

## Free limits and hard stops

| Service          | Free limit                                                                                                                       | What the app does                                                                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cloudinary Free  | 25 credits per rolling 30 days; 1 credit = 1,000 transformations or 1 GB storage or 1 GB bandwidth. No card on file, soft limit. | App-wide hard stop at about **80%** of credits used (read from the Admin `usage` API, cached), with a banner. Uploads, URL import, edits and downloads stop. |
| Atlas M0         | 512 MB storage, 100 ops/s, 500 connections, no backups, pauses after 30 idle days                                                | One cached connection per server instance with a small pool. A storage check (`dbStats`) stops new images near the limit.                                    |
| Vercel Hobby     | Non-commercial; fixed monthly limits (bandwidth, function invocations and duration); 4.5 MB request bodies                       | Files never pass through Vercel (browser → Cloudinary). An AI edit gets up to 100 seconds, inside the 120 the editor page allows.                            |
| Stripe test mode | Free, no real money                                                                                                              | Live keys are never used.                                                                                                                                    |

Transformation costs on Cloudinary (in transformations, 1,000 = 1 credit): generative fill, remove and recolor 50; restore 100; background removal counted as 75, though it only used the add-on quota when measured; upscale 10 (under 0.25 MP) or 100; generative replace 120; generative background replace 230. An AI step is charged again in every new URL that contains it, so AI results are saved as files (decision 0010). Background removal also uses an add-on quota: 15 a month for the whole app.

## Limits in the app

- **Images:** up to **10 MB**; JPG, PNG, WebP, HEIC. Checked on the server after upload (wrong ones are deleted).
- **Uploads and imports:** 30 per 10 minutes and 100 a day per user, 150 a day for everyone. The shared daily limits exist because Cloudinary's usage figure can be a day old.
- **Downloads:** a ZIP has up to 20 originals; ZIPs and exports together 500 MB a day per user, 1,000 MB for everyone (downloads use Cloudinary credits too).
- **AI edits:** 300 transformations a day per user, 1,000 for everyone (their Cloudinary cost, above). Removing a background: 3 a day for everyone, and it stops at 12 of the add-on's 15 a month. Upscale takes images up to 1.5 megapixels.
- **Basic edits and exports:** 100 a day per user, 200 for everyone. Results have up to 25 megapixels, the most Cloudinary makes on the Free plan.
- **Versions:** 50 per image.
- These daily limits are from decision 0010. Buying credits doesn't raise them (decision 0011).
- **Checkout:** 10 per 10 minutes per user.
- **Library:** delete up to 100 images at once; 50 albums per user; 20 tags per image.
- **Batch:** one transform or recipe on up to **10 images**.
- **Visibility:** every image is private by default.

## Credits

- **Costs** (server-side table, follow Cloudinary's cost): basic edits (crop, rotate, flip, resize, aspect presets, filters) free; fill, remove, recolor **1**; restore and background removal **2**; object replace **3**; background replace **5**; upscale **1**.
- **Charged on the server, only when the transform succeeds.** A failed transform costs nothing. The balance is changed with an atomic conditional `$inc` (never below zero), together with its ledger entry in one transaction.
- **15 free credits**, once, at sign-up. Users from before Phase 4 get them too (decision 0011).
- **Stripe test packs:** Starter 50 credits for $5, Pro 150 for $12, Max 500 for $35. Prices and credits live on the server only; the browser sends a pack id.
- **`credit_ledger`** collection: one entry per change (sign-up, purchase, transform, admin). A unique `stripeSessionId` means the webhook can never add credits twice.
- **Credit history** page for the user.
- **Batch:** credits for the whole batch are checked first; failed images aren't charged.

## Features

1. **Accounts:** email + password, profile (name, username, avatar), change password, delete account (also deletes the user's Cloudinary assets).
2. **Library:**
   - upload by drag and drop, file picker, clipboard paste, or import from a direct image URL (Cloudinary fetches it)
   - grid with filters, albums, tags, favourites
   - multi-select with delete and ZIP download
3. **Editor:**
   - before/after slider
   - version history embedded in the image document; go back to any version; an activity timeline per image built from the versions
   - chaining transforms
   - basic edits (crop, rotate, flip, resize, aspect presets) and filters
   - AI: restore, fill, remove, recolor, background remove, upscale, object replace, background replace
   - recipes: a saved chain of steps, made from an image's history or built by hand, showing its total cost
   - batch: one transform or recipe on up to 10 images
   - export: format, quality, size
4. **Credits:** as above, plus the credit history page and the app-wide Cloudinary banner.
5. **Sharing:** private, unlisted or public per image; share links; a community page of public transformations (before/after, newest or most liked, search); likes; public profile `/u/<username>`; "use this recipe".
6. **Dashboard:** credits, credits spent this month, edits by transform, storage used, recent activity. **Admin CLI** for the owner: give credits, hide or delete any public image.
7. **Look:** light and dark mode only. Works on phones. Keyboard shortcuts decided later.

## Security rules (the fixes for v1, decision 0001)

- **Never trust the client** for ids of the acting user, prices, credit amounts or costs. The user id always comes from the session; costs and prices from server tables.
- **Every action checks ownership** of the image, album or recipe it touches.
- **No exported "add credits" action.** Credits change only inside server code: sign-up bonus, verified Stripe webhook, successful transform, admin CLI.
- **Transform URLs are built on the server** and signed; strict transformations are on, so nobody can invent new derived images and spend credits.
- **User text never goes into a query or search expression unescaped.** Search goes through Atlas Search or escaped regex on our own data, never Cloudinary's search API.
- **Private by default:** only public images appear on community pages; unlisted ones only by their share link.
- **Stripe webhook:** signature checked on the raw body; credits added once per checkout session.

## Phases (rough)

1. Foundation and first deploy (`docs/plans/phase-1.md`)
2. Library and upload
3. Editor, transforms and versions
4. Credits and Stripe
5. Sharing and community
6. Extras: recipes, batch, dashboard, admin CLI
7. Design and launch: a real website look for every page (directions shown first, one chosen), live on production as it's merged (decisions 0005, 0007)

Each phase gets its own plan in `docs/plans/phase-N.md` when the one before it ends, and an annotated tag (`v0.N.0`).

## Look and feel (decisions 0005, 0007)

- **Phases 1–6:** a plain, functional UI on shadcn, light and dark only.
- **Phase 7:** a real website look designed once every page exists (v1's UI is a source of inspiration), chosen from 2–3 directions, then built page by page. Still light and dark only; no theme engine.
- **Rules until then:** colours only from shadcn's tokens; logic separate from looks; plain, consistent layouts.

## Environments

Exactly two: **local** (the Mac: Docker MongoDB, `pnpm dev`) and **prod** (Vercel + Atlas M0, set up in Phase 1 step 13, decision 0007). Each has its own database, secrets and service keys (Better Auth secret, and from later phases Cloudinary and Stripe test keys). They never share data or secrets, with one exception: Cloudinary is one free account for both, with separate `local/` and `prod/` root folders and a key pair per environment (decision 0008). Only the code and the setup script are shared. E2E tests use a separate `photomorph_test` database. Prod secrets live in Vercel's and GitHub's encrypted settings, never in a file.
