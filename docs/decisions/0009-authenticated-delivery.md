# 0009: Private images use Cloudinary's `authenticated` type

Date: 2026-12-27 · Status: accepted

## Context

Every image is private by default (LOCKED.md). Cloudinary stores an image as `upload` (public) or `authenticated` (every URL must be signed). The Phase 2 plan wasn't sure `authenticated` images could be edited on demand with a signed URL, or only through edits generated in advance, which would have blocked the Phase 3 editor. `pnpm cloudinary:check` tested both types on the real account, with strict transformations on:

| URL                | `authenticated` | `upload` |
| ------------------ | --------------- | -------- |
| original, unsigned | 401             | 401      |
| original, signed   | 200             | 200      |
| new edit, unsigned | 401             | 401      |
| new edit, signed   | 200             | 200      |

## Decision

- **Every image is uploaded as `type: "authenticated"`**, and the type is part of the signed upload fields, so the browser can't change it.
- **Every image URL is built and signed on the server** (`imageUrl` in `lib/cloudinary.ts`), originals and edits alike.

## Why / alternatives rejected

- **`upload` with strict transformations:** on this account it refused unsigned URLs too, but only because of an account setting. `authenticated` images are private by their own type, so they don't depend on that setting staying on.
- **Accepted:** a signed URL doesn't expire (expiring tokens are a paid feature), so anyone given one can keep using it until the image is deleted.
- **Not tested:** AI edits (they cost 10 to 230 transformations each). Phase 3 tests them before building the editor.
