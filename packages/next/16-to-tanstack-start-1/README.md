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

Then, on a clean checkout of your app (build output that git ignores, such as Workflow SDK's generated `app/.well-known/workflow`, would be read as routes):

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
npx vite dev                   # or the dev server
```

On codemod-app (82 routes, a pnpm monorepo) on a Linux VM: the codemod takes about 20 seconds at the monorepo root, `pnpm install` 6 seconds warm, `tsc` 20 seconds, `vite build` about 2 minutes, and the server boots in about 3 seconds.

### Finalize

`--param finalize=true` also runs, after the migration, the commands above that a commit needs. Without it the migration runs no command; in a `--dry-run` it runs none either (the output says `finalize: { skipped: "dry run..." }`). Run it on a clean git checkout at the workspace root:

```bash
codemod workflow run -w ~/src/codemod-models/packages/next/16-to-tanstack-start-1 -t . --param app=apps/web --param finalize=true
```

1. **Lockfile:** the package manager the repo uses (`packageManager` in the root package.json, else its lockfile) installs at the target's root, where the lockfile is: `pnpm install --no-frozen-lockfile`, `npm install`, `yarn install --no-immutable` (`--no-frozen-lockfile` on Yarn 1) or `bun install`. When package.json declares a version, `<pm> --version` has to print the same one, or nothing is installed. A target without a lockfile at its root (an app's directory inside a workspace) is reported: run at the workspace root. The repo's own settings apply; if the install changes the package manager's config (pnpm adds a release newer than `minimumReleaseAge` to `minimumReleaseAgeExclude` in pnpm-workspace.yaml), the run fails with the lines it added, so the change is reviewed rather than slipped in. `--param acceptConfigChanges=true` keeps such changes without failing.
2. **Route tree:** the app's own `tsr` (`node_modules/.bin/tsr` of `@tanstack/router-cli`, which the migration adds) runs `tsr generate` in the app's directory: the app's own `node_modules/.bin/tsr`, else the root's. Nothing is downloaded. The bins (here and the formatter's) are found with a shell `test -x`, since pnpm links `.bin` entries as symlinks.
3. **Formatting:** the files the migration wrote (git's view before and after it; files that already had changes are left out) go to the formatter the root sets up: `oxfmt`, `prettier --write --ignore-unknown` or `biome format --write`, each when the root package.json declares it, its config file is at the root and its bin is installed. With none, or more than one, nothing is formatted and the output says so; `--param formatScript=<script>` runs that root package.json script with the package manager instead (it formats what the script formats).
4. **Frozen install:** last, the install CI runs (`pnpm install --frozen-lockfile`, `npm ci`, `yarn install --immutable`, `bun install --frozen-lockfile`) has to pass.

The result's `finalize` says what each step did, or why it didn't run; a step that couldn't do its part fails the run, with that in the message. The commands are fixed per package manager and formatter, and the only values in them are paths the run found and the script name, each quoted as one word.

## What it does

1. **Find the Next.js app:** `--param app=<dir>`, else the target's only Next.js 16 app router app.
2. **Plan routes:** maps each `app/` file to a TanStack Start file route under `src/routes/` (route groups become pathless layouts, `[id]` becomes `$id`, `[...slug]` becomes `$`). Parallel route slots are skipped, and each `@slot` folder is flagged in the output.
3. **Write route files:** pages and layouts become `createFileRoute` routes; async server components keep rendering on the server through Start's RSC support; `loading`, `error` and `not-found` become the route's boundaries; route handlers become `server.handlers`; the root layout becomes `__root.tsx` with a QueryClient context. Stand-ins for `next/link`, `next/image`, `next/navigation`, `next/headers`, `next/server`, `next/dynamic` and friends are written to `src/start/`; `next/og` becomes `@vercel/og`. A link rendered outside a router (a component test) is a plain `<a>`.
4. **Rewrite app code:** `next/*` imports point at the stand-ins, `"use server"` modules become `createServerFn` server functions, `React.cache` becomes a per-request cache, `instrumentation.ts` becomes a Nitro plugin.
5. **Rewrite app config:** `next.config` becomes `vite.config.ts` (`vite.config.mts` in a package that isn't `"type": "module"`; Start, Nitro, React, server externals, `transpilePackages`, public env, `.env` files loaded the way Next.js loads them, for the build and again when the built server starts, aliases for `next/*` with or without `.js` and for `turbopack.resolveAlias` (next-intl's plugin puts `next-intl/config` there), tsconfig paths longest prefix first, rewrites/redirects/headers in `src/server.ts`, and `src/start/dev-server.ts`'s plugins, which run the server's dependencies in `vite dev` as the build does: CommonJS-only packages that don't use React or Next.js load with Node, since plugin-rsc's CommonJS shim breaks on require cycles) and `app.config.ts`; package.json and tsconfig.json move to Vite and Start (React and its types to 19, which Start's server components need); `next` and its ESLint config are removed. An existing `vitest.config` gets the same `next/*` aliases, and the dependencies the lockfile shows listing `next` as a peer (such as nuqs) are inlined, so tests don't load Next.js either. Fonts and images a server module reads with `readFile(join(process.cwd(), "..."))` or from its own directory (`dirname(fileURLToPath(import.meta.url))`), in the app or a workspace package it uses, are inlined into the server build, since Vite bakes source paths in and a deploy has no source tree. Other asset reads are flagged with their line.
6. **Rewrite router tests:** a component test whose Testing Library `render()` mounts Next.js's private `AppRouterContext`, `PathnameContext` and `SearchParamsContext` (from `next/dist/shared/lib/*`) renders its own UI under a loaded TanStack Router at the same path and search instead (`src/start/next/test-router.tsx`), on the browser's history when the test's `push`/`replace` went to `window.history` or it reads `window.location`. The function around `render()` becomes async and its calls in the file are awaited. A router mock the test checks (`push: vi.fn()`), a context read with `useContext`, or a helper it can't follow is flagged and the file left as it is.
7. **Rewrite Dockerfiles:** in a Dockerfile that copies `<app>/.next/standalone` (Next.js's documented recipe), the stage that copies it copies `<app>/.output` instead, with the same `COPY` flags (`--from`, `--chown`, ...), drops the `.next/static` copy, the `next` symlink, the image cache directory and `NEXT_TELEMETRY_DISABLED`, and runs `.output/server/index.mjs` from the app's directory, as Next.js's `server.js` did. Other stages are left as they are. There's no Dockerfile parser, so it works on whole instructions; any line still naming `.next`, `next start` or `server.js`, a stage that copies the standalone build twice, and Dockerfiles that use another recipe, are flagged with their line.

## Compose it

The helpers are plain functions: call them inside your workflow's `step(() => ...)`. `migrateFromNextToStart` runs steps 1 to 6 in one; Dockerfiles are a separate `migrateDockerfileAt(path, text, appDir)`, which `workflow.ts` runs in a `forEachFile` step:

```ts
import { step } from "codemod/workflow";
import { migrateFromNextToStart } from "@codemod-models/next-16-to-tanstack-start-1";

export default async function main() {
  await step("Our own prep", () => prep());
  await step("Next.js to TanStack Start", () => migrateFromNextToStart({ app: "apps/web" }));
  await step("Our own cleanup", () => cleanup());
}
```

For finer control: `findStartApp`, `planStartRoutes`, `writeStartRoutes`, `rewriteAppCode`, `rewriteRouterTests`, `rewriteAppConfig`, `migrateDockerfileAt` (see `workflow.ts`), and the transforms they use (`planRoutes`, `emitRoute`, `migrateRoot`, `migrateUseServer`, `migrateNextConfig`, ...).

## What it leaves

- `next/font/google`, `next/font/local` and `geist/font`: each call hands back class names derived from its family and options, and `src/start/next/fonts.css` (written from the font calls of the app and of the workspace packages it uses, directly or through another of them) declares them and the local fonts' `@font-face` rules, with each file resolved from the module that makes the call. A local font file that isn't there or isn't a relative path, `declarations`, and a `next/font/local` import that isn't a default import are flagged; Google fonts load from Google Fonts, linked from the root route. `geist/font` is served from the geist package's own variable fonts (vite.config.ts aliases their directory) when the app declares geist on a 1.x range from 1.1; on any other range it loads from Google Fonts and is flagged, since a Content-Security-Policy has to allow that. A call whose options aren't literals is flagged. There is no size-adjusted fallback font, so text can shift as a font loads.
- `robots.ts`, `sitemap.ts` and `manifest.ts` at the app root become server routes; one with `generateSitemaps`, image metadata files (`opengraph-image`, `icon`) and metadata files in nested folders aren't converted.
- Files a server module reads at runtime other than the two inlined shapes (Next's `outputFileTracingIncludes`): flagged, and a deploy has to ship them.
- `nuqs` stays on its compat adapter; typed links (`<Link to>`) aren't generated yet, so hrefs stay strings.
- Parallel route slots (`@modal`, flagged) and intercepting routes.
- Tests that mount Next.js internals other than the router contexts step 6 converts (or in a shape it flags) keep failing: render them under a TanStack `RouterProvider` instead.
- pnpm still installs `next` as an auto-installed peer of packages that declare it (nuqs, workflow); nothing imports it.
- Without `--param finalize=true` its output isn't run through your formatter: run it (`oxfmt`, `prettier --write`, `biome format`) before committing. On codemod-app that reformatted 255 of the 302 files.

[GAPS.md](GAPS.md) lists the jssg gaps it works around.
