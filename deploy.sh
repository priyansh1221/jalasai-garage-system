#!/bin/bash
set -euo pipefail

# Block the deploy if the New UI is missing anything the old UI has.
node scripts/check-ui-parity.mjs

TIMESTAMP=$(date +%s)
PROJECT_NAME="${CF_PAGES_PROJECT:-jalasai-garage}"
BRANCH_NAME="${CF_PAGES_BRANCH:-main}"

rm -rf deploy
mkdir -p deploy/newui

rsync -a index.html statement.html style.css manifest.webmanifest sw.js assets icons js deploy/
rsync -a "NEW UI/" deploy/newui/ --exclude js
cp cloudflare/pages-worker.js deploy/_worker.js
cp cloudflare/_routes.json deploy/_routes.json
if [ "${JALASAI_DEPLOY_STATIC_CONFIG:-0}" = "1" ] && [ -f config.js ]; then
  cp config.js deploy/config.js
fi

sed -i.bak -E "s/jalasai-(v[0-9]+|BUILD_TIMESTAMP)/jalasai-${TIMESTAMP}/g; s/BUILD_TIMESTAMP/${TIMESTAMP}/g" deploy/sw.js
sed -i.bak -E "s/sw\\.js\\?v=([0-9]+|BUILD_TIMESTAMP)/sw.js?v=${TIMESTAMP}/g" deploy/index.html deploy/newui/index.html
sed -i.bak -E "s#(src=\"((\\.\\./|/)?js/)[^\"]+\\.js)(\\?v=[0-9]+)?\"#\\1?v=${TIMESTAMP}\"#g; s#(href=\"(\\.\\./)?style\\.css)(\\?v=[0-9]+)?\"#\\1?v=${TIMESTAMP}\"#g" deploy/index.html deploy/newui/index.html
rm -f deploy/sw.js.bak deploy/index.html.bak deploy/newui/index.html.bak

npx wrangler pages deploy deploy --project-name "$PROJECT_NAME" --branch "$BRANCH_NAME"
echo "Deployed with cache version jalasai-${TIMESTAMP}"
