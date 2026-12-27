# Phase 2 plan: Library and upload

Planned 2026-12-13, after `v0.1.0`. Checklist and progress: `docs/PROGRESS.md`. Locked rules: `docs/LOCKED.md` (limits, security rules, features 1–2). Status: **done** (steps 1–13); open questions answered (one Cloudinary account, decision 0008; e2e stubs Cloudinary).

## Goal

A signed-in user has a private image library: upload images (drag and drop, file picker, clipboard paste, or a direct image URL) straight from the browser to Cloudinary, see them in a grid, filter them, organise them with albums, tags and favourites, select several to delete or download as a ZIP, and set an avatar. Every upload is checked on the server, and the app stops uploads before Cloudinary's or Atlas's free limits are reached.

**Done when:**

- locally and on https://photomorph-v2.vercel.app, a user can upload by all four ways, see the grid, filter, use albums/tags/favourites, multi-select delete and ZIP download, and set an avatar;
- deleting the account removes their images, in MongoDB and on Cloudinary;
- another user can never see, change or delete them (tested);
- the Cloudinary and Atlas hard stops work (tested by forcing the threshold);
- CI is green; tag `v0.2.0`.

## Scope

- **In:**
  - Cloudinary setup, with strict transformations;
  - the `images` and `albums` collections (the first Mongoose models);
  - signed uploads with a server check after each one;
  - URL import;
  - the grid with filters and pagination;
  - albums, tags, favourites;
  - multi-select delete and ZIP;
  - the avatar;
  - deleting a user's images with the account;
  - per-user rate limits;
  - the Cloudinary usage and Atlas storage hard stops, with a banner.
- **Out:**
  - editing and transforms (Phase 3); Phase 2 stores only version 1, the original;
  - credits (Phase 4);
  - sharing, visibility other than private, the community page (Phase 5).

## Facts checked on 2026-12-13

- **Cloudinary Free:** $0, no card. 25 credits per rolling 30 days, where 1 credit = 1,000 transformations, 1 GB storage or 1 GB bandwidth. An upload counts as a transformation.
  - Limits: **10 MB per image**, 25 megapixels. Exceeding them is a "soft limit" (they email you); the app's own hard stop is what protects us.
  - **The Admin API allows 500 calls an hour**; the Upload API has no limit.
  - **Free accounts can't deliver ZIP archives.**
- **Signed uploads:**
  - The server signs every upload parameter except `file`, `api_key`, `cloud_name` and `resource_type` (`cloudinary.utils.api_sign_request`). A signature is valid for **1 hour**.
  - The browser POSTs the file plus exactly those signed fields to `https://api.cloudinary.com/v1_1/<cloud>/image/upload`.
  - The browser can't change the signed `public_id`, `asset_folder` or `allowed_formats`.
- **Folders:** new accounts use **dynamic folders**. `asset_folder` only places the asset in the Console; `public_id` is set separately.
- **Formats:** HEIC is accepted. `allowed_formats` is an upload parameter, and Cloudinary rejects other formats.
- **Privacy:**
  - `type: "authenticated"` needs a signed URL for the original and every derived image. The docs suggest only _eager_ (pre-generated) derived images may be allowed, which would block the Phase 3 editor. **Step 1 tested it: signed on-the-fly edits work, so every image is `authenticated` (decision 0009).**
  - Signed delivery URLs (`sign_url`) don't expire. Expiring token auth is a paid feature.
  - Strict transformations block unsigned on-the-fly transformations.
- **Package:** `cloudinary` 2.12.1 (CommonJS with TypeScript types; server only, `import { v2 as cloudinary } from "cloudinary"`).

## Design

### Cloudinary access (`lib/cloudinary.ts`, server only)

- **Settings:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `CLOUDINARY_ROOT` (`local` or `prod`, decision 0008) in `lib/env.ts` and `.env.example`. One Cloudinary account, with a separate key pair per environment. The secret never reaches the browser; the cloud name and API key are sent to it with each signature.
- **One configured `v2` client.** Helpers:
  - `signUpload(params)`;
  - `imageUrl(publicId, transformation)`, which always uses `sign_url: true`;
  - `getAsset(publicId)`, the Admin API;
  - `deleteAsset(publicId)`, via `uploader.destroy`, which is the Upload API and so not rate-limited;
  - `deleteUserAssets(userId)`, by prefix;
  - `getUsage()`.
- **Strict transformations** are on in the Console. All delivery URLs are built and signed on the server (LOCKED security rule), so nobody can invent derived images that spend credits.
- **Storage layout** (decision 0008): `<root>` is `CLOUDINARY_ROOT`, `local` or `prod`.

  `public_id = <root>/users/<userId>/<random id>` and `asset_folder = <root>/users/<userId>`

  The server chooses the `public_id` and signs it. The user id comes from the session, so a user can only ever upload into their own folder.

### Data model (Mongoose models in `models/`, setup steps from `004` on)

- **`images`:**
  - `ownerId`;
  - `publicId` (unique);
  - `format`, `width`, `height`, `bytes`;
  - `title` (the file name);
  - `tags` (lowercase strings, at most 20);
  - `albumIds`;
  - `favourite`;
  - `visibility` (always `"private"` in Phase 2);
  - `currentVersion` (1);
  - `versions`, which holds only the original;
  - `createdAt`.

  Indexes: `{ ownerId: 1, createdAt: -1, _id: -1 }` for the grid, the same with `tags`, `albumIds` or `favourite` after `ownerId` for each filter, and a unique `publicId`. Validator in `004-images`.
- **`albums`:** `ownerId`, `name` (1–50 characters, unique per owner, ignoring case), `createdAt`. Validator and index in `005-albums`.
- **`app_state`:**
  - `{ _id: "cloudinary_usage", value, checkedAt, nextCheckAt }`, `value` in percent;
  - `{ _id: "atlas_storage", value, checkedAt, nextCheckAt }`, `value` in bytes;
  - `{ _id: "admin_api", windowStart, calls }`.

  Setup step `006-app-state`.
- **`user_rate_limits`:** our own per-user counters (decision 0006), `key = "<userId>|<action>"`, with a TTL index on `expiresAt`. Better Auth's `rate_limits` stays Better Auth's: its clean-up deletes rows older than its own windows. Setup step `007-user-rate-limits`.
- **Every query filters by `ownerId` from the session.** A missing image and someone else's image give the same 404.

### Upload flow (diagram 7 in `docs/diagrams.md`)

1. **`requestUpload(fileName, size, type)`, a server action:**
   - session;
   - size of 10 MB or less, and type in JPG/PNG/WebP/HEIC: an early, friendly check;
   - rate limits: 30 uploads per 10 minutes and 100 a day per user, 300 a day for everyone;
   - hard stops (Cloudinary under 80 %, Atlas storage OK).

   It returns `{ cloudName, apiKey, timestamp, signature, public_id, asset_folder, allowed_formats }`.
2. **The browser POSTs the file straight to Cloudinary** (XHR, for a progress bar). Files never pass through Vercel, whose request limit is 4.5 MB.
3. **`completeUpload(publicId)`, a server action:**
   - checks that the `publicId` is under this user's prefix;
   - reads the asset through the Admin API and never trusts the browser's numbers;
   - checks the format, that it's 10 MB or less, and the folder;
   - inserts the image.

   If anything is wrong, it deletes the asset. It's idempotent: completing the same upload twice gives the same image.
4. **Admin API budget:** a shared counter in `app_state` refuses new uploads above about 400 Admin calls an hour, leaving room for deletes and usage checks. Every free limit gets a hard stop.
5. **Upload sources:**
   - drag and drop, the file picker and clipboard paste all feed the same queue (several files, uploaded a few at a time);
   - **URL import:** `importFromUrl(url)` runs on the server: `https`/`http` URLs only, the same rate limit and hard stops, then `uploader.upload(url, signedParams)`. Cloudinary fetches the file; our server never downloads it. Then the same checks as `completeUpload`.

### Library page (`/library`, signed-in only, added to the proxy matcher)

- **Grid:**
  - newest first;
  - cursor pagination, 40 a page;
  - thumbnails are signed Cloudinary URLs (`c_fill,w_400,h_400,f_auto,q_auto`), shown with `next/image` `unoptimized`, since Cloudinary already resizes and Vercel's own image optimisation has its own free limit.
- **Filters in the URL (`?album=…&tag=…&fav=1`):** album, tag, favourites, newest or oldest. The server reads them, and Zod checks them.
- **Image details (sheet or dialog):**
  - title and tags (edit);
  - albums (add/remove);
  - favourite toggle;
  - delete;
  - the original's size and format.
- **Multi-select:**
  - checkbox mode;
  - **delete selected** (at most 100 at once; Cloudinary destroy, then MongoDB);
  - **ZIP selected** (at most 20 images): built **in the browser** with `client-zip` from signed original URLs, because Cloudinary's Free plan blocks archive delivery.
- **Avatar:** the profile page uploads to `<root>/users/<userId>/avatar-<uuid>` through the same signed flow; the old file is deleted afterwards (not overwritten: a signed form lasts an hour, so the file could be swapped after the check). `users.image` is set on the server after the check.
- **Account deletion:** Better Auth's `user.deleteUser.beforeDelete` deletes the user's Cloudinary assets by prefix, then their `images`, `albums` and `user_rate_limits` (CLAUDE.md rule).

### Hard stops

- **Cloudinary:** `getUsage()` at most once every 10 minutes, cached in `app_state`. At **80 %** or more, uploads and URL import stop for everyone, and a banner shows in the layout. The Free plan returns `credits.used_percent` (checked in step 1); the figure can lag by about a day.
- **Atlas:** `dbStats` at most once every 10 minutes. Near 450 MB, new images stop.
- **Admin API:** the hourly counter above.
- **Forced in tests:** e2e writes the reading into `photomorph_test`, so the app has no test switch.

### Tests

- **Vitest:**
  - schemas (upload request, filters, tags, album names);
  - signing (all fields signed, `public_id` under the user's prefix);
  - `completeUpload`'s checks, with `getAsset` mocked;
  - the rate limiter;
  - the hard-stop arithmetic.
- **Playwright:** the library pages, with Cloudinary stubbed at our own boundary (open question 2):
  - grid and filters;
  - albums, tags, favourites;
  - two users who can't see each other's images;
  - the hard-stop banner.
- **A real upload:** checked by hand in each step that touches it, locally and on production after the merge.

## Steps

Each merge deploys. So the Cloudinary keys must be in Vercel before step 4, and the hard stops land **before** uploads can reach production. Account clean-up lands before them too (step 4b, moved from step 11), so an account deleted on the live site never leaves its images behind.

| #   | Branch                 | What                                                                                                                                                                                              | Checked by                                                           |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 0   | `docs/phase-2-plan`    | This plan, PROGRESS (Claude)                                                                                                                                                                      | User reviews and answers the open questions                          |
| 1   | `chore/cloudinary`     | Cloudinary account (user), strict transformations, env vars local + Vercel, `lib/cloudinary.ts`, a spike script: authenticated vs upload type with signed on-the-fly transforms, `usage()` fields | Spike output; decision note on the delivery type                     |
| 2   | `feat/image-models`    | `models/image.ts`, `models/album.ts`, setup steps `004-images`, `005-albums`                                                                                                                      | Validators reject bad documents; Vitest                              |
| 3   | `feat/hard-stops`      | `app_state` (`006`), Cloudinary usage, Atlas storage and Admin API guards, banner                                                                                                                 | Forced threshold shows the banner and refuses; Vitest                |
| 4a  | `feat/upload-signing`  | `user_rate_limits` (`007`), `requestUpload`, `completeUpload`                                                                                                                                     | Upload with curl + the signature; a wrong format/size is deleted     |
| 4b  | `feat/account-cleanup` | `beforeDelete`: Cloudinary prefix, images, albums, rate limits                                                                                                                                    | Delete an account with images: nothing left in Cloudinary or MongoDB |
| 5   | `feat/upload-ui`       | `/library` page shell, drag and drop, picker, paste, progress, upload queue                                                                                                                       | Upload 3 files in the browser, locally and in production             |
| 6   | `feat/url-import`      | `importFromUrl` and its form                                                                                                                                                                      | Import a public image URL; a non-image URL is refused                |
| 7   | `feat/library-grid`    | Grid, signed thumbnails, pagination, image details, filters in the URL                                                                                                                            | 50+ images page correctly; filters survive reload                    |
| 8   | `feat/organise`        | Albums, tags, favourites                                                                                                                                                                          | Create album, tag, favourite, filter by each                         |
| 9   | `feat/multi-select`    | Select mode, delete selected, ZIP selected (client-zip)                                                                                                                                           | Delete 3 (gone in Cloudinary too); ZIP opens with the originals      |
| 10  | `feat/avatar`          | Avatar upload on the profile page, header avatar                                                                                                                                                  | Avatar shows in the header; replacing it overwrites                  |
| 11  | –                      | Moved to step 4b (2026-12-27)                                                                                                                                                                     | –                                                                    |
| 12  | `test/library-e2e`     | Playwright library specs (two users, filters, banner)                                                                                                                                             | CI green                                                             |
| 13  | `chore/phase-2-review` | CLAUDE.md, PROGRESS, diagrams, tag `v0.2.0`                                                                                                                                                       | Tag on GitHub                                                        |

## Decisions taken at review (2026-12-13)

1. **One Cloudinary account** for local and production (decision 0008):
   - root folders `local/` and `prod/`;
   - a key pair per environment;
   - shared credits, so local testing stays light.
2. **E2E stubs Cloudinary.** Built differently in step 12: the app has no switch. Cloudinary's own library sends its calls to a stand-in (`CLOUDINARY_URL`), and `lib/env.ts` refuses that setting with real keys. CI never spends credits. Real uploads are checked by hand in each step, locally and on production.
