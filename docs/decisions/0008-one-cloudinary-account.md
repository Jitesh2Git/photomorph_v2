# 0008: One Cloudinary account for local and production

Date: 2026-12-13 · Status: accepted (an exception to "local and prod never share" in LOCKED.md, for Cloudinary only)

## Context

Phase 2 adds Cloudinary. LOCKED.md says local and production never share data or secrets: each has its own database and keys. Cloudinary's Free plan is one account with 25 credits per rolling 30 days. Keeping the environments fully apart would mean two free accounts.

## Decision

- **One free Cloudinary account** (one cloud) for both environments.
- **Separate root folders:** local assets live under `local/`, production under `prod/`. A setting, `CLOUDINARY_ROOT`, says which one a server uses. It's checked by Zod and must be `prod` only in production.
- **Separate API keys:** one key pair per environment, both created in the same Cloudinary account. The production secret lives only in Vercel; the local one only in `.env.local`. Revoking one doesn't affect the other.
- **The free limit is shared.** Local testing spends the same 25 credits as production, so the 80% hard stop sees both. Local testing stays light:
  - test with a few small images;
  - delete test uploads;
  - avoid repeated bulk runs.
- **Automated tests don't use Cloudinary at all.** E2E and CI stub it (Phase 2 plan), so CI never spends credits.

## Why / alternatives rejected

- **Two free accounts:** fully separate, but two sign-ups, two dashboards and two sets of settings (strict transformations, folder mode) to keep in step. The user preferred one account.
- **Production keys locally:** rejected. Separate keys and folders keep a local mistake from touching production's files.
- **Accepted:** credits are shared. A heavy local session could trip the production hard stop. That's a nuisance, never a bill.
