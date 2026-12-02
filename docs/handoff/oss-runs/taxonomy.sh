REPO=${APPS:-$HOME/apps}/taxonomy
NEXT15=1
ENV=${RUNS:-$HOME/runs}/env/taxonomy.env
PREBUILD="pnpm add -D esbuild >/dev/null && NODE_ENV=production npx contentlayer build"
PAGES="/ /pricing /blog /docs /guides /login /register /dashboard /nope"
