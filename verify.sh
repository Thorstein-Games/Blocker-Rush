#!/usr/bin/env bash
# Everything that should pass before committing. Fast (no servers needed);
# run `pnpm test:e2e` separately for the Playwright multiplayer suite.
set -euo pipefail

pnpm -s typecheck
pnpm -s lint
pnpm -s test
pnpm -s check:megingjord
