# 0007: First deploy back in Phase 1; the redesign stays in Phase 7

Date: 2026-12-13 · Status: accepted (changes the deploy timing in 0005; the design phase in 0005 stays)

## Context

Decision 0005 moved the first production deploy from Phase 1 step 13 to Phase 7, after the redesign, so the first public version would look finished. At Phase 1 step 12 (CI), the user went back to the original plan from decision 0003: deploy early, then let every phase go live as it's merged.

## Decision

- **Phase 1 step 13 is the first deploy again:**
  - Atlas M0 and Vercel Hobby;
  - production secrets;
  - a CI job that runs `pnpm db:setup` on `main` against Atlas;
  - a sign-up on the production URL as the smoke test.
- **From then on, every merge to `main` deploys to production.** Each phase is tested on the real site as it lands.
- **Phase 7 stays "Design and launch":**
  - the real website look, designed once every page exists, chosen from 2–3 directions;
  - the rules until then are unchanged: colours from shadcn's tokens, logic apart from looks, plain layouts.

  "Launch" now means presenting the finished, redesigned site, not the first deploy.

## Why / alternatives rejected

- **Production problems show up while the app is small:**
  - Atlas network access;
  - Vercel's environment variables;
  - cookies over HTTPS;
  - Vercel's function time limits;
  - cold starts.

  Each later phase then ships in small, testable pieces instead of one big deploy at the end.
- **Deploy only after the redesign (0005):** rejected. Every production problem would surface at once, at the end.
- **Accepted:** the live site shows the plain look until Phase 7. That's fine for a demo.
