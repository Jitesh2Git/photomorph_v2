---
name: step-scratch
description: Build and test the next PhotoMorph step in a throwaway copy of the repo (with its own MongoDB container) before explaining it to the user in learning mode. Use at the start of every step, before writing the step's explanation.
---

# Test a step in scratch first

In learning mode (CLAUDE.md) the user writes the code, so everything Claude explains must already be proven to work. Build the step in a scratch copy, never in the user's repo.

## Set up

Use the session's scratchpad directory, a new folder per step:

```bash
S=<scratchpad>/step-<n>
rm -rf "$S" && mkdir -p "$S"
git -C <repo> archive HEAD | tar -x -C "$S"     # committed files only, no node_modules
cp <repo>/.env.local "$S/.env.local"            # only if the step needs the app's env (and it exists)
cd "$S" && git init -q && git add -A && git commit -qm base   # so `git status` shows the step's files later
pnpm install                                    # once there is a package.json
```

Check `node -v` is 24 first (`source ~/.nvm/nvm.sh && nvm use`).

A throwaway MongoDB on a spare port (never touch the user's dev or test data). Use the same image tag as `compose.yaml` once it exists:

```bash
docker run -d --rm --name pm-scratch-mongo -p 127.0.0.1:27019:27017 mongodb/mongodb-atlas-local:<tag>
until docker inspect -f '{{.State.Health.Status}}' pm-scratch-mongo | grep -q healthy; do sleep 2; done
export MONGODB_URI='mongodb://127.0.0.1:27019/photomorph?directConnection=true'
```

Environment variables set in the shell win over `.env.local` (Next.js and `process.loadEnvFile` don't override them), so `pnpm db:setup`, `pnpm dev -p 3009` and `pnpm test:e2e` use the scratch database. For e2e, port 3100 must be free (`lsof -iTCP:3100 -sTCP:LISTEN`). For a look in the browser, run `next dev -p 3009` with `NEXT_DIST_DIR=.next-scratch` and `BETTER_AUTH_URL=http://localhost:3009`.

## Build and prove it

- Check versions with `npm view <pkg> version time --json` (pnpm refuses releases younger than a day) and current docs or `--help` for flags.
- Write the step's files, then `pnpm lint:fix` (from step 2 on) and use the **formatted** files in the explanation (Biome may rewrap them).
- Run the same checks the user will: `.claude/skills/step-verify/check.sh` (add `--e2e` once e2e exists), `pnpm build` for web steps, `pnpm db:setup` twice for setup steps.
- Try the failure case where it matters (flip a test expectation and see it fail, insert a document the validator should reject, open a page signed out, hit a rate limit).
- Note anything surprising: it goes in the explanation and later in PROGRESS.md as a Gotcha.

## Then explain

Learning-mode format (CLAUDE.md): what and why in a few lines, the design choices with a real trade-off, then numbered steps with "📍 where to run it" above each command block and **whole files** ready to paste. Start with the branch (`git switch -c <type>/<name>`). Say plainly what couldn't be tested in scratch (for example anything needing the user's own accounts: Atlas, Vercel, Arcjet, GitHub settings).

## Clean up

```bash
pkill -f "next dev -p 3009"   # if started
docker rm -f pm-scratch-mongo
```

Keep the scratch folder until the user's work is verified: `step-verify` compares against it.
