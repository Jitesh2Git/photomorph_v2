# Phase 3 plan: Editor, transforms and versions

Planned 2026-12-27, after `v0.2.0`. Checklist and progress: `docs/PROGRESS.md`. Locked rules: `docs/LOCKED.md` (limits, security rules, feature 3). Status: **reviewed**, open questions answered.

## Goal

A signed-in user opens an image from the library in an editor, changes it with basic edits (crop, rotate, flip, resize, filters) and AI edits (restore, fill, remove, recolor, background remove, upscale, object replace, background replace), and compares before and after. Every saved edit is a new version: the user can go back to any version, edit on from there, and export the result. AI edits are limited per user and for the whole app until credits arrive in Phase 4.

**Done when:**

- locally and on https://photomorph-v2.vercel.app, every basic and AI edit works on a real photo, one after another on the same image;
- the version timeline shows every edit, and going back to an older version and editing from there works;
- export gives the chosen format, quality and size;
- a failed AI edit adds no version and leaves no file behind;
- another user can never see, edit or export the image (tested);
- the AI limits and the Cloudinary hard stop refuse edits (tested by forcing them);
- deleting an image or an account also deletes its AI results on Cloudinary;
- CI is green; tag `v0.3.0`.

## Scope

- **In:**
  - the editor page, before/after slider, version timeline;
  - basic edits and filters;
  - the eight AI edits;
  - per-user and app-wide limits on edits;
  - export;
  - the current version in the library grid.
- **Out:**
  - credits: charging, balance, the price on the button (Phase 4). `cost` is saved as 0 until then;
  - sharing (Phase 5);
  - recipes and batch (Phase 6). Versions already store `op` and `params`, which is what a recipe needs.

## Facts checked on 2026-12-27

From Cloudinary's and Vercel's docs, and from tests on the real account with one 400 × 267 photo (deleted afterwards).

- **`cloudinary_ai: { limit: 15 }`** is the quota of the old "Cloudinary AI Background Removal" add-on, which Cloudinary plans to retire. It's separate from credits.
  - The docs count generative edits and upscale in transformations, not against this quota.
  - One upscale, one fill and one background removal went through. **Background removal uses this quota on our account** (step 1).
- **Cost of an AI edit**, on top of the normal 1 transformation (1,000 = 1 credit):

  | Edit                      | Cloudinary parameter                          | Transformations                    |
  | ------------------------- | --------------------------------------------- | ---------------------------------- |
  | Fill, remove, recolor     | `b_gen_fill`, `e_gen_remove`, `e_gen_recolor` | 50                                 |
  | Background remove         | `e_background_removal`                        | 75                                 |
  | Restore                   | `e_gen_restore`                               | 100                                |
  | Upscale                   | `e_upscale`                                   | 10 under 0.25 MP, 100 up to 4.2 MP |
  | Object replace            | `e_gen_replace`                               | 120                                |
  | Background replace (beta) | `e_gen_background_replace`                    | 230                                |

- **An AI step is paid again in every new URL that contains it.** A thumbnail, a preview and an export of a restored image would cost 100 each, and a chain of three AI steps pays for all three at every new size. So AI results must be saved as files.
- **AI results can be saved in one call:** `uploader.upload(<signed URL of the source>, { transformation })` applies the edit and stores only the result. It worked on `authenticated` images and answered when the file was ready: background removal 1.7 s, upscale 2.5 s, fill 5.2 s.
  - It can also answer `pending`: one did in step 1.
  - **Background removal of a JPG came back as a JPG**, without transparency. The format has to be asked for.
- **Basic edits can be checked through the Upload API:** `uploader.explicit(publicId, { eager })` makes the edited image, gives its size, and reports a bad edit as `status: "failed"` with a reason. It has no hourly limit.
- **Limits of the AI edits:** no transparent images for fill, remove, recolor, restore and object replace; upscale only under 4.2 MP (in practice 1.5 MP, found in step 6: it makes both sides 4 times longer, and a result may have at most 25 MP); remove and object replace shouldn't be used on faces and hands; results can be blurred by Cloudinary's NSFW check. If object replace can't find the object, it answers 400.
- **Free plan:** 10 MB per file and 25 MP per image, which also apply to saved results.
- **Vercel Hobby:** a function may run 300 seconds. `export const maxDuration` on a page also covers the server actions used on it (Next.js docs).

## Design

### Versions: basic edits are a recipe, AI edits are a file

- **A basic edit** saves no new file. Its version stores the Cloudinary transformation from the last file, e.g. `c_crop,…/a_90`.
- **An AI edit** saves its result as a new file. Its version points to that file and starts with an empty transformation. The input is the current version: its file, its basic edits and the new AI step, all in one call.
- So an AI edit is paid once, however many sizes, basic edits or exports follow. This changes diagram 8 ("GET the derived image") and gets decision note 0010 in step 1.

New optional fields on a version:

| Field                                | Meaning                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `parent`                             | The version it was made from                                              |
| `publicId`                           | The file it's built on. Missing: the original upload                      |
| `transformation` (exists)            | The basic edits on that file; `null` for none                             |
| `width`, `height`, `format`, `bytes` | The version's size in pixels; format and bytes only for a file of its own |

- **Setup step `008-image-versions`** adds these to the `images` validator, all optional, and allows at most 50 versions per image. No existing image has to change, and the live app keeps working while CI runs the step.
- **AI files are named `<root>/users/<userId>/edit-<uuid>`.** The prefix matters: with a library image's name, a user could send it to `completeUpload` and get a second image on the same file.
- **Going back** only moves `currentVersion`. Nothing is deleted. An edit from an older version is added at the end with that version as its `parent`.
- **Saving a version** is one atomic update that checks the owner and the number of versions, so two edits at once can't get the same number. If the image was deleted meanwhile, the new file is deleted too.
- **Deleting** an image, several images or an account removes the AI files as well. Bulk delete then sends files in groups of 100, one Admin API call each.

### Transforms (`lib/transforms/`)

One server table lists every edit: its Zod schema, how to build its transformation, its Cloudinary cost, and its price in credits (used from Phase 4).

- **The browser sends only `{ imageId, from, op, params }`,** where `from` is the version being edited. It never sends a transformation, a file name or a cost.
- **Text prompts** accept letters, digits, spaces, hyphens and apostrophes, up to 100 characters. Cloudinary's own separators (`, ; : / ( ) $`) are refused, so a prompt can't add a second effect.
- **Numbers** are whole and in range: a crop must lie inside the version, a resize stays under 25 MP.
- **Every URL is signed** through `imageUrl()`, which adds the display size and format after the version's own transformation.

| Edit                                | Input                                                           |
| ----------------------------------- | --------------------------------------------------------------- |
| Crop                                | A box, free or 1:1, 4:3, 3:2, 16:9, 9:16                        |
| Rotate, flip                        | 90°, 180°, 270°; horizontal, vertical                           |
| Resize                              | Width or height, same proportions                               |
| Filters                             | Brightness, contrast, saturation; greyscale and sepia on or off |
| Restore, upscale, background remove | None                                                            |
| Fill                                | New aspect ratio, optional prompt                               |
| Remove                              | What to remove, all matches or one                              |
| Recolor                             | What, and which colour                                          |
| Object replace                      | What, and with what                                             |
| Background replace                  | Optional prompt                                                 |

### Saving a basic edit

1. Session, Zod, the owner's image, hard stop, limits.
2. `explicit` with the full transformation at preview size. If Cloudinary reports a failure, nothing is saved.
3. Add the version.

While the user moves a crop box or slider, the browser shows the change with CSS and sends nothing to Cloudinary. The saved filter may look slightly different from that preview.

### Saving an AI edit (diagram 8, without credits)

1. Session, Zod, the owner's image, hard stop, limits. The limits are taken before the call and not given back on failure, because we don't know whether Cloudinary charges for failures.
2. `upload` from the signed source URL with the edit, to a new `edit-<uuid>` file. JPG for normal results, WebP for transparent ones.
3. Check the answer (folder, format, at most 10 MB), like an upload. Delete the file if it's wrong.
4. Add the version.

- **Time:** our call gives up after 100 seconds and the page sets `maxDuration = 120`. After a timeout the file is deleted in case it arrived late.
- **`pending`:** look the file up with `getAsset()` every 5 seconds, within the same 100 seconds (each lookup takes from the Admin API budget).
- **Errors** become plain messages ("Couldn't find that object in the image"). Cloudinary's own error is never logged whole, because it can hold the secret.

### Limits until Phase 4

Cloudinary's usage figure can be a day old, so one day of everything must fit in the 5 credits left at the 80% stop. Uploads (3) and ZIPs (2) already fill them, so adding AI means lowering both. **Agreed changes to LOCKED.md** (written there in step 1, in the code in step 3):

| Per day                      | Per user           | Everyone             | Credits at most |
| ---------------------------- | ------------------ | -------------------- | --------------- |
| Uploads and imports          | 100 (same)         | 150 (was 300)        | 2.0             |
| ZIP downloads and exports    | 500 MB (was 1,000) | 1,000 MB (was 2,000) | 1.0             |
| AI edits, in transformations | 300                | 1,000                | 1.2             |
| Basic edits and exports      | 100                | 200                  | 0.6             |
| **Total**                    |                    |                      | **4.8**         |

- 300 transformations a day are 5 fills, or 2 restores, or 1 background replace. Together, all users get about 19 fills or 9 restores a day.
- The amounts include the thumbnail and preview of each new image, and storing the AI files.
- `takeFromLimit` can already count an amount, so AI edits take their real cost: new limits `ai-day`, `ai-day-everyone`, `edit-day`, `edit-day-everyone`.
- Background removal uses the 15 add-on edits a month, so it also gets its own app-wide stop: at 12, read from `cloudinary_ai` in `usage()`, and 3 a day for everyone.
- Local and production count separately but share the credits (decision 0008), so local AI testing stays light.
- If the worst case ever happens anyway, Cloudinary pauses the account or emails us. There's no card, so never a bill.

Phase 4 adds credits on top; these limits stay.

### Editor page (`/library/[id]`, signed-in only)

- Opened from the image details. A missing image and someone else's image both give a 404. `proxy.ts` matches `/library` only, so it needs `/library/:path*` too.
- **Before/after slider:** two signed previews and a range input, so it works with the keyboard. "Before" is the original by default, or any version picked in the timeline.
- **Tools:** one panel per edit. AI edits show that they're working, and the buttons are off meanwhile.
- **Timeline:** every version with its edit, inputs and time, the current one marked, and "Go back to this version".
- **Transparent versions:** AI edits that refuse transparency are off, with the reason.
- **Export:** JPG, PNG or WebP; quality; longest side. The server makes the file with `explicit`, counts its size against the download limit, and returns a signed download link.
- **Library:** the grid and details show the current version. ZIP keeps downloading the originals.
- Plain look, shadcn tokens only (decision 0005).

### Tests

- **Vitest:** every builder's exact transformation; prompts and numbers that must be refused; crop and rotate sizes; version numbering, parents and going back; which files a delete removes.
- **Playwright,** with `e2e/cloudinary-stub.ts` extended. The app still has no test switch:
  - `upload` with a `transformation`: checks the signature of the request and of the source URL, that the source exists, and saves the result;
  - `explicit` with `eager`: answers with a size, or `failed`;
  - chosen words in the prompt make it fail or answer slowly;
  - it records the transformations, so tests can check what was asked for.
- **Journeys:** basic edit, AI edit, both chained, going back and editing on, export, a failed AI edit, a reached limit, the hard stop, another user's image, and deletes that leave no files.
- **Real AI edits:** by hand, once per edit in the step that adds it.

## Steps

Each merge deploys, so the limits land in the same step as the edits they protect, and deleting AI files lands before anything can make one.

| #   | Branch                 | What                                                                                                                                                                                                    | Checked by                                                             |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 0   | `docs/phase-3-plan`    | This plan, PROGRESS (Claude)                                                                                                                                                                            | User reviews and answers the open questions                            |
| 1   | `chore/ai-check`       | `pnpm cloudinary:check --ai`: all eight edits once, a large photo, a rotated phone photo, a transparent image, a missing object, special characters; `cloudinary_ai` a day later; decision 0010, LOCKED | The output answers "Found out in step 1"; about 1 credit               |
| 2   | `feat/image-versions`  | Setup step `008-image-versions`, model fields, going back, the current version in the grid, deletes remove every file                                                                                   | Validator refuses bad versions; old images still work; no files left   |
| 3   | `feat/transforms`      | `lib/transforms/`: the table, schemas, builders; `applyEdit` for basic edits; new and changed limits                                                                                                    | Vitest; a crop saved on the real account                               |
| 4   | `feat/editor-page`     | `/library/[id]`, before/after slider, timeline, going back                                                                                                                                              | In the browser, light, dark and phone width                            |
| 5   | `feat/basic-edits`     | Crop, rotate, flip, resize and filter panels, their server action, stub `explicit`                                                                                                                      | Each edit in the browser, locally and in production                    |
| 6   | `feat/ai-edits`        | `applyAiEdit`, AI limits, stub uploads with a transformation; restore, upscale, background remove                                                                                                       | Each edit once on a real photo; a forced limit refuses                 |
| 7   | `feat/ai-prompt-edits` | Fill, remove, recolor, object replace, background replace                                                                                                                                               | Each edit once on a real photo; a missing object gives a clear message |
| 8   | `feat/export`          | Export format, quality and size                                                                                                                                                                         | The three formats open; the size counts against the download limit     |
| 9   | `test/editor-e2e`      | The journeys above that the earlier steps don't cover yet                                                                                                                                               | CI green                                                               |
| 10  | `chore/phase-3-review` | CLAUDE.md, PROGRESS, LOCKED, diagrams 5, 8 and 10, tag `v0.3.0`                                                                                                                                         | Tag on GitHub                                                          |

## Found out in step 1 (2026-12-27)

`pnpm cloudinary:check --ai` on the real account:

1. **Background removal uses the 15 add-on edits.** The quota is for the whole app and stops when it's used up. The figure lags by minutes at least. So step 6 adds a stop at 12 of 15, read from `usage()`, and at most 3 a day for everyone.
2. **Time:** most edits took 1 to 11 seconds, also on a 22 MP photo (5.8 s). **One object replace answered `pending` after 30 seconds,** without a size or format. So `pending` must be handled: look the file up every 5 seconds, 100 seconds in all.
3. **A 22 MP PNG result was refused** (15 MB, the limit is 10). As WebP it was 0.6 MB, so transparent results are WebP.
4. **A phone photo's width and height are reported upright,** as it's shown, so crop boxes need no correction.
5. **Refusals:** fill on a transparent image, a fill whose result passes 25 MP, and object replace with a missing object answer 400 with a reason. **Remove with a missing object answers with the unchanged photo,** so the editor says what to do when nothing changed. A fill's result size is checked before the call.
6. **A preview made by `explicit` counts once if its address ends in the same format** (`….webp`). Without the ending, Cloudinary makes it again.
7. **An upload that timed out here still arrived on Cloudinary,** so deleting after a timeout is needed.
8. Prompts with accents, apostrophes and hyphens work.

**Settled on 2027-01-02:** background removal costs only the add-on quota, no transformations, and a refused object replace isn't charged. The limits assumed both cost something, so they're on the safe side.

## Decisions taken at review (2026-12-27)

1. **Each AI result is saved as its own file,** so it's paid once. Rejected: every version as one long transformation, which pays for all its AI steps again at every new size. Decision note 0010 in step 1.
2. **The daily limits in the table above,** with uploads lowered to 150 and downloads to 1,000 MB a day for everyone.
3. **ZIP downloads keep the originals.** Edited images are downloaded with Export.
