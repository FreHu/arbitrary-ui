#!/bin/sh
# Runs in the container (scripts/ui-tests.ts --docker): copies the repo from its read-only mount, without what is built
# or belongs to Windows, installs, runs the UI tests named and copies the pictures of failed ones back.
set -e
rsync -a --delete --exclude=node_modules --exclude=.git --exclude=.vscode-test --exclude=.scratch \
	--exclude=screenshots --exclude=/apps/*/build --exclude=.svelte-kit --exclude='*.vsix' /src/ /work/
# VS Code and Chromium, once downloaded, stay in a volume.
mkdir -p /cache/vscode-test
ln -sfn /cache/vscode-test .vscode-test
npm ci --no-audit --no-fund --prefer-offline >/results/npm.log 2>&1 || {
	cat /results/npm.log
	exit 1
}
# Opens the pages the export tests save.
export PLAYWRIGHT_BROWSERS_PATH=/cache/ms-playwright
npx playwright install chromium-headless-shell >>/results/npm.log 2>&1
code=0
xvfb-run -a -s '-screen 0 1600x1000x24' node scripts/ui-tests.ts "$@" || code=$?
[ -d screenshots/vscode-ui-tests ] && cp -r screenshots/vscode-ui-tests/. /results/
exit $code
