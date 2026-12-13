# PhotoMorph v2

An AI image editor that runs on credits: upload images to a private library, edit them with basic edits and Cloudinary AI transforms, keep every version, save recipes, buy credit packs (Stripe test mode, no real money) and share results on a community page.

A from-scratch rebuild of PhotoMorph v1, built by hand one phase at a time, on free services only.

**Live:** https://photomorph-v2.vercel.app (deploys on every merge to `main`).

**Stack:** Next.js 16, TypeScript, Tailwind 4 + shadcn/ui, Better Auth, MongoDB (Atlas M0 / Docker locally) with Mongoose, Cloudinary, Stripe (test mode), Vercel Hobby, Biome, Vitest, Playwright, GitHub Actions.

## Docs

- [`docs/LOCKED.md`](docs/LOCKED.md): the locked plan (stack, free limits, credits, features, security rules)
- [`docs/diagrams.md`](docs/diagrams.md): architecture diagrams (Mermaid)
- [`docs/decisions/`](docs/decisions/): why things are the way they are
- [`docs/plans/`](docs/plans/): the plan for each phase
- [`docs/PROGRESS.md`](docs/PROGRESS.md): what's done

## Running it locally

Set up as Phase 1 goes; the commands are in [`CLAUDE.md`](CLAUDE.md) under "Commands".
