# 0001: Rebuild from scratch

Date: 2026-12-13 · Status: accepted

## Context

PhotoMorph v1 is an AI image editor that runs on credits: Next.js 15.0, React 19 RC, Clerk, MongoDB/Mongoose, Cloudinary AI transforms (restore, generative fill, object remove, object recolor, background remove) and Stripe credit packs. It has no tests, no CI and no docs, and its versions are early or pre-release ones.

Reading the code turned up security holes that let anyone get credits, images or Cloudinary usage for free:

- **Free credits:** `updateCredits(userId, amount)` is an exported server action that trusts its arguments, so any browser can call it and give itself credits. Credits are also taken when you click Transform, before anything is saved, so a failed transform still costs.
- **Other people's images:** `deleteImage` has no ownership check; `addImage` and `updateImage` trust a `userId` sent by the client.
- **Pay what you like:** checkout takes the price, the number of credits and the `buyerId` from the client (pay $1 for 2,000 credits).
- **Search injection:** the search text goes straight into a Cloudinary search expression.
- **Nothing is private:** every image is listed on the public home page.
- **Free Cloudinary usage:** transform URLs are built in the browser, so anyone can make up new ones and spend the account's Cloudinary credits.

## Decision

Start a new repo (`photomorph_v2`) and rebuild phase by phase, planning first and learning by hand, the same way devsbucket-v2 was built. The old project is reference only and is not changed. The stack, limits and features are in `docs/LOCKED.md`; its "Security rules" section is the fix list for the holes above.

## Why / alternatives rejected

- **Patch v1:** every hole above sits in the core flows (credits, images, checkout), so fixing them means rewriting those flows anyway, on outdated versions (React 19 RC, Next 15.0) with no tests to catch regressions.
- **Keep Clerk:** fine, but its free plan has its own limits and lock-in; Better Auth keeps users in our own database at no cost.
- **Change the whole stack:** MongoDB and Cloudinary still fit well (decisions 0002 and 0003), so the rebuild keeps them and fixes how they're used.
