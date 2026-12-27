# 0010: AI results are saved as files, and lower daily limits

Date: 2026-12-27 · Status: accepted

## Context

Phase 3 adds edits and versions. The locked AI diagram (8) opens a long Cloudinary address holding every step of an image. But Cloudinary charges an AI step again in every new address that contains it: a thumbnail, a preview and an export of a restored photo would cost 100 transformations each, and a chain of AI edits pays for all of them at every new size.

AI edits also need room in the free quota. Cloudinary's usage figure can be a day old, so one day of everything must fit in the 5 credits left at the 80% stop. Uploads (3) and ZIP downloads (2) already filled them.

`pnpm cloudinary:check --ai` tried all eight AI edits on the real account.

## Decision

- **An AI edit saves its result as a new file,** in one call: `uploader.upload(<signed source URL>, { transformation })`. Its version points to that file (`edit-<uuid>` in the user's folder).
- **A basic edit saves no file.** Its version stores the transformation on top of the last file.
- **Normal results are JPG, transparent ones WebP.** A 22-megapixel PNG was over the 10 MB limit; as WebP it was 0.6 MB.
- **A slow edit can answer `pending`.** The server then asks for the file until it's there.
- **New daily limits:** uploads 150 for everyone (was 300); downloads, now ZIP and exports together, 500 MB per user (was 1,000) and 1,000 MB for everyone (was 2,000); AI edits 300 transformations per user and 1,000 for everyone; basic edits and exports 100 per user and 200 for everyone.
- **Background removal has its own limit.** On this account it uses the old add-on's quota of 15 a month for the whole app, which stops working when it runs out.

## Why / alternatives rejected

- **Every version as one long transformation:** no extra files, but it pays for the same AI steps again and again.
- **Cloudinary's baseline transformations** (`bl_`) also avoid paying twice, but need a saved, named transformation for every edit.
- **PNG for transparent results:** no loss of quality, but large photos are refused.
- **Accepted:** AI results use storage, and deleting an image has to delete them too.
