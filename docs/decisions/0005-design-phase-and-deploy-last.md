# 0005: Design phase last, then the first production deploy

Date: 2026-12-13 · Status: accepted (changes the deploy timing in 0003); deploy timing reverted by 0007, the design phase stays

## Context

The plan had production from Phase 1 (decision 0003, Phase 1 step 13). After the auth pages (Phase 1 step 8), the user decided the app should get a real website look (its own layouts, home page, imagery, not a shadcn template with a different colour) and that this look is best designed once every page exists. v1's UI (purple gradient brand, Poppins, sidebar app layout, hero and features, pill buttons) is a source of inspiration.

## Decision

- **Phases 1–6 use a plain, functional UI** built on shadcn and its tokens.
- **Phase 7, "Design and launch"**, comes last:
  - review every page and v1's UI;
  - present 2–3 complete design directions as a clickable page;
  - the user picks one, and it's recorded in a decision note;
  - the user rebuilds the look page by page;
  - **then** the first production deploy: Atlas M0, Vercel Hobby, prod secrets, `db:setup` on `main`.
- Phase 1 step 13 (first deploy) moves to Phase 7. Everything else in decision 0003 (which services, free tiers, no billing) stays.
- Until then, three rules keep the redesign cheap:
  1. Colours only from shadcn's tokens, never literal colours.
  2. Logic (forms, data, server actions) separate from looks.
  3. Plain, consistent layouts, with no one-off styling.

## Why / alternatives rejected

- **Design step now (brand + auth split screen):** the library, editor and community pages don't exist yet, so their design would be guesswork and redone later.
- **Deploy in Phase 1 with the plain look:** production would show a starter-like UI for months; the user prefers the first public version to look finished.
- **Risk accepted:** production problems (Atlas network access, Vercel env vars, function time limits for AI calls, cold starts) show up late. Mitigation: CI already builds with production settings and runs e2e against a production build (`next build && next start`), and Phase 7 starts the deploy work before the last design pages if it turns out to be large.
