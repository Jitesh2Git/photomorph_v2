# 0006: No Arcjet; Better Auth's rate limiter in MongoDB

Date: 2026-12-13 · Status: accepted (replaces Arcjet in 0003 and LOCKED.md)

## Context

Arcjet was planned for Shield, bot detection and rate limits (decision 0003). At Phase 1 step 10, its pricing page showed only paid plans with a 15-day trial; the free plan (10,000 requests a month, hard stop, never billed) is only mentioned in the FAQ, as what an account falls back to after the trial. The user didn't want a security layer whose free tier is that easy to miss or could quietly change, and chose to drop it.

## Decision

- **No Arcjet** anywhere: no package, no `ARCJET_KEY`, no account.
- **Better Auth's built-in rate limiter** protects the auth routes:
  - `rateLimit.enabled: true` in every environment (Better Auth's default is production only), so local and tests behave like production.
  - `storage: "database"`: counts live in MongoDB (`rate_limits`), shared by every Vercel instance. Memory storage would reset per instance.
  - Per IP and path: sign-in, sign-up, change password and delete account allow 5 requests per 10 minutes; other auth calls 100 per 10 seconds (Better Auth's default).
  - The client IP comes from `x-forwarded-for` (set by Vercel; `127.0.0.1` in development).
  - Better Auth creates the unique index on `key` and deletes old rows itself; setup step `003-rate-limits` only adds a validator.
- **Later phases** (AI transforms, upload signing, URL import, checkout) get per-user limits from our own code in MongoDB, designed in their phase plans, on top of credits, which already cap AI use.

## Why / alternatives rejected

- **Keep Arcjet (fail-open):** free and safe as coded, but it adds an outside account and a key per environment for protection the app can mostly do itself.
- **Our own limiter for auth too:** Better Auth already has an atomic, database-backed one that runs before its handlers.
- **Accepted loss:** no bot detection and no Shield (WAF). Mitigations:
  - the per-IP limits above;
  - Zod validation and the Mongoose/driver APIs (no string-built queries);
  - Vercel's own platform protections in production;
  - every free limit's hard stop in the app (LOCKED.md).
- **Sign-up bonus abuse:** someone could create many accounts for free credits. That's limited to 5 sign-ups per IP per 10 minutes, and the Cloudinary hard stop still holds. Revisit in Phase 3 (credits) if needed.
