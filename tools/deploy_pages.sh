#!/usr/bin/env bash
# Manual GitHub Pages deploy: build the game and force-push dist/ to the gh-pages branch.
#
# This is the fallback for when the GitHub Actions workflow (.github/workflows/deploy.yml)
# is not active — pushing that workflow file needs a token with the `workflow` scope
# (`gh auth refresh -h github.com -s workflow`). Once the workflow is on `main`, every
# push auto-deploys and this script is just a manual escape hatch.
#
# Usage: bash tools/deploy_pages.sh
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

echo "[deploy] building…"
npm run build

echo "[deploy] publishing dist/ to gh-pages…"
cd dist
touch .nojekyll                       # tell Pages not to run Jekyll on our assets
git init -q -b gh-pages
git add -A
git -c user.email="noreply@anthropic.com" -c user.name="Lemetz Deploy" \
    commit -qm "deploy $(git -C "$REPO_ROOT" rev-parse --short HEAD 2>/dev/null || echo manual)"
git push --force "$(git -C "$REPO_ROOT" remote get-url origin)" gh-pages
rm -rf .git
cd "$REPO_ROOT"

echo "[deploy] done → https://eliktz.github.io/lemetz-quest/ (allow ~1 min to propagate)"
