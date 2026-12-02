# @codemod-models/next-16-to-tanstack-start-1

Moves a Next.js 16 app router app to TanStack Start 1 (Router + Query), with no AI step. It is a codemod package: `workflow.ts` runs the whole migration on one app, and `src/index.ts` exports the same steps as plain helpers, so a repo's own workflow can put its extra steps around them.

The goal is a best-effort first pass that installs, typechecks, builds and boots, not an exhaustive one: see [What it leaves](#what-it-leaves).

## Run it on a Mac

You need git, Node 22+, pnpm, and Rust (`curl https://sh.rustup.rs -sSf | sh`). jssg 2.1 isn't published yet, so build the CLI from `engine/2.1` next to this repo (as in the [root README](../../../README.md#developing)):

```bash
mkdir -p ~/src && cd ~/src
git clone -b engine/2.1 https://github.com/codemod/codemod
(cd codemod/crates/cli/report-ui && pnpm install && pnpm run build)
(cd codemod && cargo build --release -p codemod --bin codemod)   # a few minutes the first time
git clone https://github.com/devagrawal09/codemod-models
(cd codemod-models && npm install)
alias codemod=~/src/codemod/target/release/codemod
```

Then, on a clean checkout of your app:

```bash
# An app at the repo root, or one app's directory:
time codemod workflow run -w ~/src/codemod-models/packages/next/16-to-tanstack-start-1 -t path/to/app
# A monorepo: run at the root, so a pnpm catalog version and shared packages are in reach:
time codemod workflow run -w ~/src/codemod-models/packages/next/16-to-tanstack-start-1 -t . --param app=apps/web

cd path/to/app
time pnpm install
time npx tsr generate          # writes src/routeTree.gen.ts
time npx tsc --noEmit
time npx vite build
node .output/server/index.mjs  # http://localhost:3000
```

On an 81-route app on a Linux VM: the codemod takes about 6 seconds on the app's directory, `pnpm install` 5 seconds warm, `vite build` about 2 minutes.

## What it does

1. **Find the Next.js app:** `--param app=<dir>`, else the target's only Next.js 16 app router app.
2. **Plan routes:** maps each `app/` file to a TanStack Start file route under `src/routes/` (route groups become pathless layouts, `[id]` becomes `$id`, `[...slug]` becomes `$`). Parallel route slots are skipped and listed in the output.
3. **Write route files:** pages and layouts become `createFileRoute` routes; async server components keep rendering on the server through Start's RSC support; `loading`, `error` and `not-found` become the route's boundaries; route handlers become `server.handlers`; the root layout becomes `__root.tsx` with a QueryClient context. Stand-ins for `next/link`, `next/image`, `next/navigation`, `next/headers`, `next/server`, `next/dynamic` and friends are written to `src/start/`; `next/og` becomes `@vercel/og`.
4. **Rewrite app code:** `next/*` imports point at the stand-ins, `"use server"` modules become `createServerFn` server functions, `React.cache` becomes a per-request cache, `instrumentation.ts` becomes a Nitro plugin.
5. **Rewrite app config:** `next.config` becomes `vite.config.ts` (Start, Nitro, React, server externals, `transpilePackages`, public env, rewrites/redirects/headers in `src/server.ts`) and `app.config.ts`; package.json and tsconfig.json move to Vite and Start; `next` and its ESLint config are removed.

## Compose it

The helpers are plain functions: call them inside your workflow's `step(() => ...)`. `migrateFromNextToStart` runs all five steps in one:

```ts
import { step } from "codemod/workflow";
import { migrateFromNextToStart } from "@codemod-models/next-16-to-tanstack-start-1";

export default async function main() {
  await step("Our own prep", () => prep());
  await step("Next.js to TanStack Start", () => migrateFromNextToStart({ app: "apps/web" }));
  await step("Our own cleanup", () => cleanup());
}
```

For finer control: `findStartApp`, `planStartRoutes`, `writeStartRoutes`, `rewriteAppCode`, `rewriteAppConfig` (see `workflow.ts`), and the transforms they use (`planRoutes`, `emitRoute`, `migrateRoot`, `migrateUseServer`, `migrateNextConfig`, ...).

## What it leaves

- `next/font/local` and `geist/font`: imports go to a stand-in that returns the font family only, so each font needs a CSS `@font-face` by hand.
- Metadata route files (`robots.ts`, `sitemap.ts`, `manifest.ts`) aren't converted yet; route handlers that serve them are.
- Files a server module reads at runtime next to its source (Next's `outputFileTracingIncludes`): the build reads them from the source tree, but a deploy has to copy them.
- `nuqs` stays on its compat adapter; typed links (`<Link to>`) aren't generated yet, so hrefs stay strings.
- Parallel route slots (`@modal`) and intercepting routes.
- The generated `vite.config.ts` can show two type errors when a monorepo has two Vite versions installed.

[GAPS.md](GAPS.md) lists the jssg gaps it works around.
