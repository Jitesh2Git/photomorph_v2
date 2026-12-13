# 0003: Vercel Hobby and hosted free services

Date: 2026-12-13 · Status: accepted (deploy timing changed by 0005 and restored by 0007; Arcjet dropped by 0006)

## Context

The budget is $0 forever and no service may ever bill. devsbucket-v2 tried to self-host on an Oracle Always Free VM and had to put production on hold (no capacity). PhotoMorph needs hosting, a database, image storage with AI transforms, payments and bot protection.

## Decision

Host on managed free tiers, with production from Phase 1:

- **Vercel Hobby** runs the Next.js app; only `main` deploys to production.
- **MongoDB Atlas M0** is the production database (decision 0002).
- **Cloudinary Free** stores, delivers and transforms the images (no card on file).
- **Stripe test mode** handles checkout: fake cards, no real money.
- **Arcjet Free** protects auth and the expensive routes.
- **Docker** only for local development (`mongodb/mongodb-atlas-local`); nothing runs in Docker in production.

Every free limit gets a hard stop in the app (`LOCKED.md`, "Free limits and hard stops").

## Why / alternatives rejected

- **Vercel Hobby is non-commercial.** That's fine: PhotoMorph is a demo, and Stripe stays in test mode, so no money is ever taken. If it ever charged real money, hosting would have to be decided again.
- **Vercel's 4.5 MB request body limit** doesn't matter: images go from the browser straight to Cloudinary with a signed upload.
- **Self-hosting (Oracle VM, Docker in prod):** no capacity in devsbucket-v2, and more to run by hand.
- **Vercel Blob for files:** another limit to watch; Cloudinary already stores the files it transforms.
- **Paid AI image APIs** (Replicate and others): they bill per call. Cloudinary's AI transforms come out of its free monthly credits.
- **Hobby limits** (bandwidth, function time) are watched; on Hobby, Vercel pauses instead of billing.
