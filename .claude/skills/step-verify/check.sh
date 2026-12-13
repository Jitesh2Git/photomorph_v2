#!/usr/bin/env bash
# Read-only checks for a finished step. Run from anywhere in the repo:
#   .claude/skills/step-verify/check.sh          # install, lint, typecheck, unit tests
#   .claude/skills/step-verify/check.sh --e2e    # ...and Playwright (needs Docker MongoDB up)
# Prints one PASS/FAIL/SKIP line per check, and the tail of the output of any that fail.
# A check is skipped until package.json has its script (early Phase 1 steps).
set -uo pipefail

cd "$(git rev-parse --show-toplevel)" || exit 1

failed=0
run() {
  local name="$1"
  shift
  local log
  log="$(mktemp)"
  if "$@" >"$log" 2>&1; then
    echo "PASS  $name"
  else
    echo "FAIL  $name"
    tail -n 30 "$log" | sed 's/^/      /'
    failed=1
  fi
  rm -f "$log"
}

has_script() {
  [[ -f package.json ]] && node -e "process.exit(require('./package.json').scripts?.['$1'] ? 0 : 1)"
}

script() {
  local name="$1"
  if has_script "$name"; then
    run "$name" pnpm "$name"
  else
    echo "SKIP  $name (no script yet)"
  fi
}

echo "Node: $(node -v)  Branch: $(git branch --show-current)"
git status --short -uall
echo

if [[ -f package.json ]]; then
  run "lockfile (pnpm install --frozen-lockfile)" pnpm install --frozen-lockfile
else
  echo "SKIP  lockfile (no package.json yet)"
fi
script lint
script typecheck
script test

if [[ "${1:-}" == "--e2e" ]]; then
  if ! has_script test:e2e; then
    echo "SKIP  test:e2e (no script yet)"
  elif lsof -iTCP:3100 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "FAIL  e2e: port 3100 is busy (another e2e run?)"
    failed=1
  elif ! docker compose ps --status running --quiet mongo 2>/dev/null | grep -q .; then
    echo "FAIL  e2e: MongoDB isn't running (pnpm docker:up)"
    failed=1
  else
    run "e2e" pnpm test:e2e
  fi
fi

exit "$failed"
