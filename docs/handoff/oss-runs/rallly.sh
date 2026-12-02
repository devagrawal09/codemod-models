REPO=${APPS:-$HOME/apps}/rallly
APP=apps/web
ENV=${RUNS:-$HOME/runs}/env/rallly.env
TEST="npx vitest run"
PAGES="/ /login /register /new /quick-create /nope"
INSTALL="pnpm install --config.engine-strict=false && pnpm db:generate"
