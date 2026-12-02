# Handoff: jssg framework models (codemod-models)

Written Dec 2, 2026 by the framework-models thread, when Dev asked every thread to stop and hand off.
A copy is committed as `HANDOFF.md` at the root of codemod-models `main`.

## Goal

Build jssg framework models as community packages, not built into jssg: Dev's words were
"no models build into jssg. always community". A model is a plain npm package that knows one
major version of one framework. It finds that framework's routes, components, state and stores
in a file, and it offers edit helpers that return changes for `commitChanges()`. Models use only
public jssg APIs. The first scope was Dev's list (Solid, Solid Router, React, Next.js, React
Router/Remix, TanStack Router/Start, Zustand). After that came every library with a real API that
codemod-app uses (about 50).

Dev's design rules:

- "split all by major. duplication in api is fine, they can always share the underlying logic whenever its identical"
- "solid 1 and 2 should be separate models, they shouldnt know about each other, and migrating from 1 to 2 should be a separate workflow that uses both"
- "separate packages ... in an ideal world framework models are maintained and provided by the framework authors or their community, not by me"
- "also codemod-models not jssg-models": the npm scope is `@codemod-models`.
- "Yes, nest them": one folder per framework, holding its majors and the migrations between them.

## Where it lives

| What | Where |
| --- | --- |
| Repo (public, Dev's account) | https://github.com/devagrawal09/codemod-models, branch `main`. No other branches. No PRs. |
| Conventions every model follows | `/mnt/project-files/framework-models/CONVENTIONS.md` (the source of truth for layout, versions, tests, gaps) |
| This thread's working notes | `/mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2RUqBZgmH9VJQuUAnKhKtRRL/working-notes.md` |
| Old per-model bundles | `/mnt/project-files/framework-models/<name>/*.bundle`. These are **stale**, because everything was imported into the monorepo with its history, and the monorepo is newer. Don't import them again. |
| Express run diffs (Express thread) | `/mnt/project-files/framework-models/express-runs/` |
| Each package's jssg gaps | `packages/<fw>/<major>/GAPS.md` in the repo |
| Other threads' handoff docs (per library) | `docs/handoff/` in the repo, and `/mnt/project-files/handoff/` |

## What's done

Every commit is authored as Dev Agrawal, with no Claude attribution. `main` was at `7de5d6e`
when this was written, and this doc's commit sits on top of it.

This thread's own commits on `main`:

- The first 6 models (Solid, Solid Router, React, Next.js, React Router, TanStack Router), imported with their history.
- `0a96b39`: the split by major. That made 15 models and 5 migrations, with scope `@codemod-models`.
- `fdf1373`: TanStack Query 4 and 5, nuqs 1 and 2, and nuqs 1-to-2. That brought the repo to 548 specs, all passing.
- `d078a4a`: the nested layout `packages/<fw>/<major>`. Package names didn't change, and the 548 specs passed before and after.

Other threads (Hono, oRPC, Drizzle, better-auth, Zod, Express, Vue, Pydantic, SQLAlchemy, Axum,
and the Next.js to TanStack Start codemod) then pushed their packages into the same layout.

Packages on `main` now:

```
axum/0.7 axum/0.8 axum/0.7-to-0.8
better-auth/1
drizzle/0 drizzle/1 drizzle/0-to-1
express/4 express/5 express/4-to-5
hono/3 hono/4 hono/3-to-4
next/15 next/16 next/15-to-16 next/16-to-tanstack-start-1
nuqs/1 nuqs/2 nuqs/1-to-2
orpc/1 orpc/2 orpc/1-to-2
pydantic/1 pydantic/2 pydantic/1-to-2
react/18 react/19 react/18-to-19
react-router/6 react-router/7
remix/2
solid/1 solid/2 solid/1-to-2
solid-router/1 solid-router/2 solid-router/1-to-2
sqlalchemy/1 sqlalchemy/2 sqlalchemy/1-to-2
tanstack-query/4 tanstack-query/5
tanstack-router/1 tanstack-start/1
vue/2 vue/3 vue/2-to-3
vue-router/3 vue-router/4 vue-router/3-to-4
vuex/3 vuex/4 vuex/3-to-4
zod/3 zod/4 zod/3-to-4
zustand/4 zustand/5 zustand/4-to-5
```

The last spec count this thread checked was 548, at `d078a4a`, all passing, with every package
typechecking. That was before the other threads' packages landed. The specs for those packages
are their threads' to report.

## Layout and shape (short version; CONVENTIONS.md has the rest)

- `@codemod-models/<fw>-<major>` lives in `packages/<fw>/<major>/`. A migration within one framework lives in `packages/<fw>/<a>-to-<b>/`. A migration to another framework lives in the source framework's folder, as `packages/<from>/<a>-to-<to>-<b>/` (for example `next/16-to-tanstack-start-1`). The workspace glob is `packages/*/*`.
- The factory is named after the framework, without the major: `solid()`, `react()`, `next()`, `tanstackRouter()`, and so on. The only option is `{ checkVersion?: boolean }`, and unknown keys throw.
- The version check runs the first time a helper is called on a file. It reads the nearest package.json that declares the framework and throws, naming the file and the declared range, when the major is different. `{ checkVersion: false }` skips it; migrations need this while they write new-major code into a file whose manifest still says the old major.
- A migration is a codemod package (`codemod.yaml`, `workflow.ts`). Its `src/` exports the migrate helpers, and it imports both majors under aliases:

```ts
import { solid as solid1 } from "@codemod-models/solid-1";
import { solid as solid2 } from "@codemod-models/solid-2";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const { findEffects } = solid1();              // checks the file is on Solid 1
    const { ensureSolidImport } = solid2({ checkVersion: false });
    // read with solid1, write with solid2, commitChanges(...)
  }));
}
```

- Call the factory inside the `forEachFile` callback. Callbacks run in their own isolate, and a
  local variable of the workflow function must be JSON to cross into one, which a model object
  isn't. The docs say module-level constants are copied in, but that hasn't been tested with a
  model.

## What's not done

1. **Publishing.** Nothing is on npm. The `@codemod-models` scope hasn't been claimed. Every package `peerDepends` on `codemod >=2.1.0-0`, and jssg 2.1 is still unreleased: it's draft PR #2533 on branch `engine/2.1` in codemod/codemod.
2. **The rest of codemod-app's libraries.** Covered so far: next, react, zod, drizzle-orm, hono, oRPC, better-auth, TanStack Query, nuqs. These codemod-app dependencies with real APIs have no model yet: `ai` and `@ai-sdk/*`, `@opentelemetry/*`, `ioredis`, `stripe`, `react-hook-form`, `framer-motion`/`motion`, `@tanstack/react-table`, `octokit`, `superjson`, `neverthrow`, `date-fns`, `@t3-oss/env-nextjs`, `recharts`, `next-themes`, `vitest`, `tailwindcss`, `@modelcontextprotocol/*`, `workflow`, `bullmq`, `@radix-ui/*`, `dockerode`, `shiki`. To get a fresh list, run the dependency scan under "Resume" below.
3. **No React Router 6-to-7 migration and no TanStack Router 2 model.** The old combined model had no cross-major helpers. Solid's TanStack Router 2.x adapter was still a release candidate.
4. **The SMA / React-to-Solid rewrite on top of the models** is a separate task that was waiting on the models. It hasn't started.
5. **jssg gaps** the models work around are listed in each package's GAPS.md. The ones that come up most belong to the 2.1 thread: `import type` writing, `insertAfter` dropping the comma on a one-item list, `moveFile` not fixing imports, and the caller walk (TanStack Router/Start GAPS.md).

## Decisions still waiting on Dev

These were reported to Dev and applied, but Dev never confirmed them in words. My pick is to keep each one as it is.

| Decision | Options | Pick |
| --- | --- | --- |
| The factory keeps the framework name in both majors (`solid` in solid-1 and solid-2) | the same name, plus an alias on import (current), or a versioned name (`solid2()`) | the same name: the package name already carries the major |
| What happens when package.json declares another major | throw on the first helper call per file (current), warn, or ignore | throw, with `{checkVersion:false}` to skip |
| Next.js pages-to-app route move | in both next-15 and next-16 (current), or only in a migration | both, because it's a refactor within one major |
| React Router 7 also reads `react-router-dom` 7 apps | yes (current) or no | yes, because real v7 apps still import it |
| nuqs-1-to-2 imports only nuqs-1 and writes nuqs 2 code itself | the current way, or import nuqs-2 for the write side | the current way, which is how the nuqs thread built it; adding the nuqs-2 import is a small change if Dev wants every migration to look the same |
| Publish scope and timing | publish after jssg 2.1 ships, or now as prereleases | after 2.1 ships, because the packages can't run on 2.0 |

## Resume

```bash
# 1. jssg 2.1 CLI, which the models need (unpublished)
git clone -b engine/2.1 https://github.com/codemod/codemod ../codemod
(cd ../codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd ../codemod && cargo build --release -p codemod --bin codemod)

# 2. The models
git clone https://github.com/devagrawal09/codemod-models && cd codemod-models
npm install           # links codemod -> ../codemod/crates/cli/npm and the workspaces
CODEMOD_BINARY=../codemod/target/release/codemod npm test
CODEMOD_BINARY=../codemod/target/release/codemod npm test --workspace packages/solid/2   # one package
npm run typecheck

# If npm test prints odd output, run one package directly:
cd packages/solid/2 && CODEMOD_BINARY=../../../../codemod/target/release/codemod \
  node --experimental-strip-types --no-warnings --test "tests/**/*.test.ts"

# 3. A new model: copy the shape of a neighbour (for example packages/zustand/5), then
#    read CONVENTIONS.md (Shape, Versions, Tests, Gaps, Folders). The new folder needs no config change.

# 4. Fresh list of codemod-app libraries (run in a codemod-app checkout)
git ls-files '*package.json' | xargs -I{} node -e 'const p=require("./{}");for(const k of ["dependencies","devDependencies"])for(const d in p[k]||{})console.log(d)' \
  | grep -vE '^@codemod\.com/|^@types/' | sort | uniq -c | sort -rn
```

Commit as Dev, with no Claude attribution:
`git -c user.name="Dev Agrawal" -c user.email="devagrawal09@gmail.com" commit ...`.
Pull with rebase before pushing, because several threads push to `main`.

## Known issues

- An example spec (`examples/*/node_modules/@codemod-models/*`) writes absolute symlinks, which are gitignored. After a folder move they dangle and one spec fails with EEXIST. Delete them with `find packages -path '*/node_modules/*' -type l ! -exec test -e {} \; -delete`.
- Don't run `npm install` inside a single package. It relinks `codemod` to the 2.0 build. Install at the root.
- The bundles in `/mnt/project-files/framework-models/` are older than the repo.
- Workers sometimes leaned on other packages' tests for coverage. solid-1 and zustand-4 were fixed to have standalone specs, so check that any new package does too.
