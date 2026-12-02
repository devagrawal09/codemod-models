#!/usr/bin/env bash
# Runs the Next.js to TanStack Start migration and its checks on each app conf in this folder.
# APPS: where the apps are cloned (default ~/apps). RUNS: where env/ and the logs go (default ~/runs).
# CODEMOD: the codemod CLI with jssg 2.1 (a debug build of codemod/codemod engine/2.1).
HERE=$(cd "$(dirname "$0")" && pwd)
PACKAGE=$HERE/../../../packages/next/16-to-tanstack-start-1
export APPS=${APPS:-$HOME/apps} RUNS=${RUNS:-$HOME/runs}
for app in ${*:-saas-starter rallly commerce taxonomy Next-js-Boilerplate precedent ai-chatbot}; do
  echo "== $app"
  LOGS=$RUNS/$app "$PACKAGE/scripts/try-on-app.sh" "$HERE/$app.sh"
done
