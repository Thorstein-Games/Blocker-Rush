# Blocker-Rush

## Before pushing

Run `pnpm install --frozen-lockfile` after cloning or pulling this change. It enables the versioned Git hook in this clone. Install Chromium once with `pnpm exec playwright install chromium`. Install dependencies in a matching `../megingjord` checkout. Pre-push browser tests use ports 3189 and 3190 for multiplayer and 3300 for the production build.

`git push` runs `pnpm check:push` locally and stops on failure. Run the same command by hand to troubleshoot. If you already manage Git hooks, add that command to your existing pre-push hook. GitHub Actions is reserved for deployment.
