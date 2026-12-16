# @codemod-models/next-16-to-tanstack-start-1

Moves a Next.js 16 app router app to TanStack Start 1 (Router + Query), with no AI step. The package is one `workflow.ts` and a `stand-ins/` folder of modules it copies into the app.

The models it imports each know one framework: `@codemod-models/next-16` reads the app, `@codemod-models/tanstack-react-router-1` and `@codemod-models/tanstack-react-start-1` (the React adapters of the Router and Start models, which take every `@tanstack/react-*` package name from them) know how routes, server functions and the build are written, `@codemod-models/docker-1` reads and rewrites Dockerfiles. Everything that maps Next.js onto Start is in `workflow.ts`: the steps first, then the mapping they call, top to bottom.

The goal is a best-effort first pass that installs, typechecks, builds and boots, not an exhaustive one: see [What it leaves](#what-it-leaves).

## Run it on a Mac

You need git, Node 22+, pnpm, and the `codemod` CLI 2.2 or newer (`package.json` asks for `codemod >=2.2.0-0`), which is on npm. This package isn't published yet, so run it from a checkout of this repo:

```bash
npm install -g codemod@latest   # 2.2.1 or newer; `codemod --version` to check
mkdir -p ~/src && cd ~/src
git clone https://github.com/devagrawal09/codemod-models
(cd codemod-models && npm install)
```

Then, on a clean checkout of your app (commit or stash first; build output that git ignores, such as Workflow SDK's generated `app/.well-known/workflow`, would be read as routes):

```bash
# An app that is its own repository (its package.json and lockfile at the root):
time codemod workflow run -w ~/src/codemod-models/packages/next-16-to-tanstack-start-1 -t path/to/app
# A monorepo: run at the workspace root, where the lockfile, the catalog and the shared packages are.
# With one Next.js app it finds it; with several it asks (--param app=apps/web picks one):
time codemod workflow run -w ~/src/codemod-models/packages/next-16-to-tanstack-start-1 -t .

cd path/to/app
# The app's typecheck script (whatever it's called) now runs `tsr generate` first, which writes
# src/routeTree.gen.ts; without one: npx tsr generate && npx tsc --noEmit
time pnpm run type-check
time pnpm test                 # the app's own tests
time npx vite build
node .output/server/index.mjs  # http://localhost:3000 (PORT=… to change it)
npx vite dev                   # or the dev server
```

**Reading the result.** The run prints its steps, then one shortened line of its output: the summary's headline, such as `Moved the target to TanStack Start (30 routes): 11 flags to review, 1 install script not run.` The rest is in the whole output, which the line below it gives the command for (`codemod workflow status --id <run id> --format json`):

- `flagged`: each file (and line) that needs a look, and why. These are the to-do list: a Dockerfile it couldn't rewrite, a script that still runs the Next.js CLI, an import it couldn't replace.
- `lifecycleScriptsSkipped`: the install scripts it didn't run (see below); run the ones you need.
- `skipped`: routes it left out, with the reason. `unknown`: next.config options it doesn't know, left out. `dropped`: options that have no Vite equivalent, with what replaces them.
- `summary`: the headline, then how many links and navigation calls became TanStack Router's own and why the others kept the `next/*` stand-ins.

**If a run stops partway** (Ctrl-C, a failed install): before anything is written, nothing has changed; run it again. After the write, `codemod workflow resume --id <run id>` (the CLI prints it) finishes the same run. A new `codemod workflow run` on that tree needs `--allow-dirty`, since the tree now holds the migration's changes; it sees the marker and only finalizes (see [The migration marker](#before-and-after-the-migration)).

On codemod-app (82 routes, a pnpm monorepo with two Next.js apps, so pass `--param app=apps/nextjs` or the unattended run takes the first, sorted) on an Apple silicon Mac with CLI 2.2.1, December 16: the codemod takes about 5 minutes at the monorepo root (3¼ of them rewriting links and navigation, 40 seconds in its three installs), `tsc` under 10 seconds (TypeScript 7), `vite build` about 50 seconds, and the server boots in about a second.

### Before and after the migration

By default the run installs dependencies before it reads the app, and finalizes after it, so its result is ready to commit. Run it on a clean git checkout at the workspace root.

**Checked before anything is installed or written** (step "Check where the dependencies install, and with which package manager"):

- **A package of a workspace, run on its own directory:** when the target's package.json (or the app's) uses `catalog:` or `workspace:` ranges and the target's root declares no workspace (no `workspaces`, no pnpm-workspace.yaml), the run stops: the catalog and the other packages are outside what the workflow can see, and installing from there would pick the wrong package manager. Run at the workspace root with `--param app=<dir>`.
- **The package manager's version:** when the root package.json pins one (`"packageManager": "pnpm@9.15.0"`), the run asks the one on the PATH for its version (`pnpm --version`) and stops if it differs: enable Corepack (`corepack enable`) or install that version. With `--param install=false --param finalize=false` nothing is installed and the version isn't checked.

**Lifecycle scripts** (`--param lifecycleScripts=true` runs them): every install the run makes skips `preinstall`, `install`, `postinstall`, `prepublish` and `prepare` with its `pre` and `post` (`--ignore-scripts`; Yarn 2+, told by its pin, `.yarnrc.yml` or its lockfile, `--mode=skip-build`), since they can write files or reach a database before the migration is written. The output's `lifecycleScriptsSkipped` lists the ones defined by the root and by every package of the workspace, with their commands, so you can run the ones you need. Some apps need their code generators for a clean typecheck afterwards: a `postinstall` of `prisma generate` writes the Prisma client the app imports. Run the generator alone, not a database migration that shares the script (`prisma migrate deploy && prisma generate`). If a test imports what it generates, the run also can't tell which links tests load, and keeps them on the stand-ins; the flag says so, and redoing that needs a new migration from the Next.js app (generate first and pass `--param install=false`, or pass `--param lifecycleScripts=true`), not the finalize-only rerun.

**The migration marker:** the write step also writes `src/start/migration.json` in the app; commit it with the migration. It records the app (its directory from the target root the run was given), whether finalizing finished, the files the migration `changed` (or deleted) and the ones it `created`, and a fingerprint (not the text) of each package manager config file from before the run's first install. The format step formats it with the rest, and finalizing flips only its `"finalized"` value.

A second run reads it. Finalized: it says there is nothing to do (and names any other Next.js app, with the `--param app=` that moves it). Not finalized (an install, the format step or a check failed): it only finalizes, after checking, before it installs or formats anything, that

- the marker is this workflow's, of this version, and valid JSON, and records the app at the directory this run finds it in (a run with `-t` at the app's directory, when the migration ran at the workspace root, is refused, with the `-t` and `--param app` to use);
- every file it lists is inside the app or a root file the migration edits (package.json, pnpm-workspace.yaml, turbo.json, Dockerfiles), and every file it created is still there;
- only one migration is pending, or `--param app` names one;
- the preflight passes as on a first run (the package manager's version, the workspace root);
- the package manager's config matches the fingerprint taken before the first install, unless `--param acceptConfigChanges=true`: a config change the first run stopped on stays a stop until it's accepted or reverted.

A marker that is missing (with the stand-ins still there), corrupt, of another version or otherwise wrong stops the run with how to repair it. A TanStack Start app without the marker or the stand-ins isn't taken for a migrated one.

**When finalizing fails** the run says what is written already (and where it's listed), where it stopped, and:

- **To finish:** fix it, then run again on the tree with `--allow-dirty` (the tree now holds the migration's changes, and the CLI refuses a dirty tree without it), or `codemod workflow resume --id <run id>`, which the CLI prints. Add `--param acceptConfigChanges=true` when the config change it reports is wanted.
- **To undo only the migration:** `git checkout --` the files it changed and the lockfile, and delete the files it created; the message names them (the first few, and the marker has the full lists), and nothing else in the tree is touched.

A formatter that stopped partway leaves its edits; running again formats again.

**Install first** (`--param install=false` skips it): the repo's package manager (from `dependencies().packageManager`: the `packageManager` field, the lockfile, pnpm-workspace.yaml) installs what the lockfile already says (`pnpm install --frozen-lockfile`, `npm ci`, `yarn install --immutable` or `--frozen-lockfile`, `bun install --frozen-lockfile`), run with `shell()` at the target's root, before the app is read, and the package manager's config is checked as after the other installs. Without a lockfile nothing is installed first. What tests load is found by following imports from every test file, and an import of a package that isn't installed makes that unknown (see [Native navigation](#native-navigation)).

**Finalize** (`--param finalize=false` skips it):

1. **Install dependencies to refresh the lockfile:** the package manager the repo uses installs at the target's root, where the lockfile is (`pnpm install --no-frozen-lockfile`, `npm install`, `yarn install`, `bun install`). The repo's own settings apply. **Check the install left the package manager's config as it was** then compares pnpm-workspace.yaml, .npmrc, .yarnrc.yml and bunfig.toml with their text before the install (pnpm adds a release newer than `minimumReleaseAge` to `minimumReleaseAgeExclude`) and fails, naming them, so the change is reviewed rather than slipped in; `--param acceptConfigChanges=true` keeps such changes.
2. **Format the files the migration wrote:** if the project declares ESLint and `eslint-plugin-simple-import-sort`, apply only its configured import-sort fixes, and only to written code files. Then the formatter the root sets up (`oxfmt`, `prettier` or `biome`: declared in the root package.json, with its config at the root and its bin in `node_modules/.bin`) runs on the code and JSON files the steps wrote, and only those. With none, or more than one, none of those formatters runs and the result says why.
3. **Check the refreshed lockfile passes a frozen install:** the frozen install CI runs has to pass, and leave the config as it was.
4. **Record in the migration marker that the migration is finalized.**

The CLI 2.2 the package runs on has no `dependencies().install()` or `languageServer().format()` (the engine build this workflow was first written on did), so these steps run the commands through `shell()` from `codemod/workflow`.

In a dry run the install steps and the format step are skipped by the engine and say so. The result's `finalize` holds what each finalize step returned.

The route tree (`src/routeTree.gen.ts`) isn't generated by the workflow: Start's Vite plugin writes it on `vite dev` and `vite build`, and the app's `tsc` script runs `tsr generate` first (the migration adds `@tanstack/router-cli` for that), so a typecheck before the first build still finds it.

## What it does

The workflow reads the app once, lets each piece say what it would change, and applies everything in one step. Nothing is written before the step that writes every planned change, so every reader and writer sees the app as it was, and a clash between two pieces fails there with nothing written.

1. **Find the app that uses Next.js's app router:** `--param app=<dir>`, else the target's only Next.js 16 app router app; with several, the run asks which (an unattended run takes the first, sorted, and says which in `app`). Then **install dependencies from the lockfile** (see [Before and after the migration](#before-and-after-the-migration)).
2. **List packages that declare next as a peer dependency**, **inventory the Next.js app: routes, config, fonts, assets:** the Next.js model's readers, each a plain fact: the app's own modules, app router files and what each route module exports, fonts (with those of the workspace packages it uses), next.config's object, the proxy and instrumentation files, asset reads Next.js traced.
3. **Map each app router file to a TanStack Router route file:** each `app/` file gets a TanStack Start file route under `src/routes/` (route groups become pathless layouts, `[id]` becomes `$id`, `[...slug]` becomes `$`). Parallel route slots are skipped, and each `@slot` folder is flagged in the output. The segment spellings and route ids are the Router model's (`routeSegment`, `routeFilePath`, `routeIdOfFolders`). **Map each pages API route to a TanStack Start server route at the same URL** does the same for `pages/api/**` (read by the Next.js model's `pagesApiRoutes(app)`); its step result lists the routes it plans and, for each one it leaves out or flags, the reason, without writing anything.
4. **Rewrite each page, layout and route handler as a TanStack Router file route:** pages and layouts become `createFileRoute` routes; async server components keep rendering on the server through Start's RSC support; `loading`, `error` and `not-found` become the route's boundaries; route handlers become `server.handlers`; the root layout becomes `__root.tsx` with a QueryClient context. Stand-ins for `next/link`, `next/image`, `next/navigation`, `next/headers`, `next/server`, `next/dynamic` and friends are written to `src/start/`; `next/og` becomes `@vercel/og`. A link rendered outside a router (a component test) is a plain `<a>`. Route statements and server functions are written through the Router and Start models (`fileRouteStatement`, `serverFnExpression`, `serverHandlersOption`).

   **Pages API routes:** each `pages/api/**` route becomes a server route at the same URL (`pages/api/users/[id].ts` serves `/api/users/[id]` from `src/routes/api/users/$id/route.ts`; index, dynamic, catch-all and optional catch-all routes, under `pages/` or `src/pages/`). The handler stays where it is, unchanged: the route calls it with Node request and response objects through `src/start/pages-api.ts`, which builds them with srvx (pinned to the 1.0.8 Nitro runs on, added to the app's dependencies, with `@types/node` when the app has TypeScript without it) and turns what the handler writes into the route's Response. So next.config headers and proxy.ts still apply, and a body written over time streams. It adds what Next.js's API resolver did: `req.query` (search params and route params), `req.cookies`, the body parser with `config.api.bodyParser` (`false`, `sizeLimit`), `res.status/json/send/redirect` with Next.js's ETags, and every method reaching the handler (a 405 is the handler's). `NextApiRequest`, `NextApiResponse`, `NextApiHandler` and `PageConfig` from `next` come from the stand-in. Routes it can't keep are left out and flagged: edge runtime routes, a default export that isn't a function, a path another route serves (an app router route at the same URL, `x.ts` beside `x/index.ts`, an optional catch-all beside its index), and segments TanStack's file routes read otherwise (`_lib`, `(x)`). Kept routes are flagged for config it ignores (`maxDuration`, unknown keys, a config it can't read) and for `res.revalidate()`, preview and draft mode, and `res.socket.server`, which throw or fail here. An app without pages API routes gets neither the stand-in nor srvx. `npm run parity:pages-api` (`tests/tools/pages-api-parity.mjs`) serves `tests/fixtures/pages-api` with Next.js 16 and, as the workflow writes it, with Start, and compares the answers.
5. **Rewrite tests that mount Next.js's router contexts to render under TanStack Router:** a component test whose Testing Library `render()` mounts Next.js's private `AppRouterContext`, `PathnameContext` and `SearchParamsContext` (from `next/dist/shared/lib/*`) renders its own UI under a loaded TanStack Router at the same path and search instead (`src/start/next/test-router.tsx`), on the browser's history when the test's `push`/`replace` went to `window.history` or it reads `window.location`. The function around `render()` becomes async and its calls in the file are awaited. A router mock the test checks (`push: vi.fn()`), a context read with `useContext`, or a helper it can't follow is flagged and the file left as it is.
6. **List the modules tests load, and which load them with next/navigation or next/link mocked**, **rewrite links, navigation, notFound and redirect for TanStack Router where proven, repoint other next/\* imports at the stand-ins, and turn server actions into server functions**, **find modules outside the app that import next/link or next/navigation**, **add stand-in modules for the next/\* imports the app keeps:** call sites of `next/link` and `next/navigation` use TanStack Router's own API where that is shown to do the same (see [Native navigation](#native-navigation)); every other `next/*` import points at a stand-in, `"use server"` modules become `createServerFn` server functions, `React.cache` becomes a per-request cache, `instrumentation.ts` becomes a Nitro plugin.
7. **Write vite.config, app.config, server.ts and router.tsx from next.config**, **alias next/\* to the stand-ins in tsconfig.json and the vitest config:** `next.config` becomes `vite.config.ts` (`vite.config.mts` in a package that isn't `"type": "module"`; Start, Nitro, React, server externals, `transpilePackages`, public env, `.env` files loaded the way Next.js loads them, for the build and again when the built server starts, aliases for `next/*` with or without `.js` and for `turbopack.resolveAlias` (next-intl's plugin puts `next-intl/config` there), tsconfig paths longest prefix first, rewrites/redirects/headers in `src/server.ts`, and `src/start/dev-server.ts`'s plugins, which run the server's dependencies in `vite dev` as the build does: CommonJS-only packages that don't use React or Next.js load with Node, since plugin-rsc's CommonJS shim breaks on require cycles) and `app.config.ts` (a next.config that exports a function of the phase stays a function, which app.config.ts calls: vite.config.ts is then Vite's config callback, which records the phase from Vite's command, `build` as `PHASE_PRODUCTION_BUILD`, `serve` as `PHASE_DEVELOPMENT_SERVER` and `vite preview` as `PHASE_PRODUCTION_SERVER`, before it imports app.config.ts; the built server calls it with `PHASE_PRODUCTION_SERVER`); package.json and tsconfig.json move to Vite and Start (React and its types to 19, which Start's server components need); `next` and its ESLint config are removed. Turborepo `outputs` that cache `.next` cache `.output/**`: in place of the `.next` globs in the app's own `turbo.json` and the root's `<app>#task` entries, beside them in the root's shared tasks, which other Next.js apps may still use. An existing `vitest.config` gets the same `next/*` aliases, and the dependencies the lockfile shows listing `next` as a peer (such as nuqs) are inlined, so tests don't load Next.js either. Fonts and images a server module reads with `readFile(join(process.cwd(), "..."))` or from its own directory (`dirname(fileURLToPath(import.meta.url))`), in the app or a workspace package it uses, are inlined into the server build, since Vite bakes source paths in and a deploy has no source tree. Other asset reads are flagged with their line.
8. **Plan package.json: Next.js's dependencies and scripts replaced with TanStack Start's:** `next`, `eslint-config-next` and the SWC and webpack-only plugins go; Start, Router, Query, Vite, Nitro and the plugins the config needs are declared. A range or catalog ref another package of the repository already has for one of them is reused, so the repository keeps one copy, and a catalog entry on the same major that is too old is raised. Scripts that ran the Next.js CLI run Vite and Nitro's server.
9. **Rewrite Dockerfiles to copy and start Nitro's .output instead of Next.js's standalone server:** in a Dockerfile that copies `<app>/.next/standalone` (Next.js's documented recipe), the stage that copies it copies `<app>/.output` instead, with the same `COPY` flags (`--from`, `--chown`, ...), drops the `.next/static` copy, the `next` symlink, the image cache directory (a `RUN` that only `mkdir`s and `chown`s the app's `.next` or `.next/cache` where the standalone copy puts it, compared as whole paths in the image with relative ones resolved against their `WORKDIR`, its commands joined with `&&` or not; one that also does something else, names another path, or whose path or `WORKDIR` a variable decides is kept and flagged) and `NEXT_TELEMETRY_DISABLED`, and runs `.output/server/index.mjs` from the app's directory, as Next.js's `server.js` did. Other stages are left as they are. There's no Dockerfile parser, so it works on whole instructions; any line still naming `.next`, `next start` or `server.js`, a stage that copies the standalone build twice, and Dockerfiles that use another recipe, are flagged with their line.
10. **Write every planned change and update package.json's dependencies and scripts:** one `commitChanges()` of everything steps 4 to 9 returned, with the app's package.json (dependencies and scripts) as one edit; catalog entries to raise go through `dependencies().bump()` from `codemod/deps`.

## Native navigation

A call site of `next/link` or `next/navigation` is written with TanStack Router's own API when the code shows that it does the same. Each call site is decided on its own; the ones that aren't proven keep the stand-in, in the same module if need be.

- **`<Link href>` becomes `<Link to params>`** when the URL names one of the app's page routes: an absolute path with no query or hash, each `${...}` a whole segment, matching the page Next.js would pick. `href={`/automations/${rule.id}`}` becomes `to="/automations/$ruleId" params={{ ruleId: rule.id }}`. A param that the TypeScript checker doesn't type as a string goes inside `String()`, and an `encodeURIComponent()` around it goes, since the router encodes params. `scroll` becomes `resetScroll`, `prefetch={false}` becomes `preload={false}`. Links that stay are renamed `NextLink` in a module that has both.
- **URLs are followed with dataflow.** A URL read through a `const` becomes `to` and `params` when every read of that `const` does, and the `const` is removed. A URL that is a prop goes to the component's callers through the call graph: when every caller passes a page route without params and the prop is read nowhere else, the link becomes `to={href}` and the prop's `string` type narrows to those routes.
- **`useRouter()` becomes `useNavigate()`** when dataflow shows the router is only used for `push` and `replace` (and in hook dependency lists). `router.push(url)` becomes `navigate({ to, params })` for a page route and `navigate({ href: url })` for any other URL, which is what the stand-in did. A router that also calls `refresh()` or `back()` becomes TanStack Router's `useRouter()`, with `router.invalidate()` and `router.history.back()`. A router passed on as a value keeps the stand-in.
- **`notFound()`, `redirect()` and `permanentRedirect()` become `throw notFound()` and `throw redirect({ ... })`** where the call is a statement or is returned, and the name is the one imported from `next/navigation` (checked with `symbols`). A call inside an expression keeps the stand-in for that name in the module.
- **Tests keep working.** A module that a test loads with `next/navigation` or `next/link` mocked keeps its imports of that module, so the mock still replaces them (the mock's specifier is repointed with them). A module any test loads keeps the stand-in link, which renders a plain `<a>` outside a router where TanStack Router's `<Link>` throws. What tests load is found by following imports from every test file, which is why the run installs dependencies first: an import that resolves to no file and no installed package makes the answer unknown, every such call site keeps its stand-in, and the run flags it.
- **Server action modules keep the stand-ins,** since their exports are rewritten whole as server functions.
- **A stand-in is written only while something imports it.** `next/link` and `next/navigation` are left out, with their aliases in `vite.config`, `tsconfig.json` and the vitest config, when no module of the app, no package of the repository and no dependency with a `next` peer imports them.

The run's output starts with `summary`, a text table of native and kept call sites per API and why the kept ones stayed, and counts each API under `navigation`: `link`, `useRouter`, `notFound` and `redirect` as `{ native, standIn }`, `navigate` (`router.push` and `router.replace`) as `{ typed, href, standIn }`, and `kept` gives each reason call sites stayed with how many.

Not followed yet: URLs built by a helper function (`groupHref(id)`), URLs with a query or hash on a link, catch-all routes, and callers that pass a prop a route with params.

## The stand-ins

`stand-ins/` holds the modules the workflow copies to `src/start/` in the app (embedded in `stand-ins.generated.ts` by `npm run embed`, which `npm test` checks is current, since CLI 2.2 has no `packageFiles` to read a workflow's own files): `next/link`, `next/navigation`, `next/headers` and friends on TanStack Router and Start, the metadata and server action helpers, and what `vite.config` needs. They are emitted output, not workflow code (`codemod-models-check.json` says so), and `tests/stand-ins.test.ts` runs them as the app would.

`standInModules(app, fonts, { only: ["next/link", "metadata"] })` in `workflow.ts` copies only the stand-ins named, with the ones they import: a workflow that rewrites every use of an API natively (say `next/link` to Router's `<Link>`) leaves that stand-in out.

## What it leaves

Grouped by what you do about it. Most of these are also in the run's output, under `flagged` (each with its file and line), `skipped`, `unknown` or `dropped`; see [Reading the result](#run-it-on-a-mac).

### Review before you commit

- Dockerfiles that don't use Next.js's standalone recipe (a custom entrypoint), and any line still naming `.next`, `next start` or `server.js`; package.json scripts that still run the Next.js CLI, use `.next` output, run Next.js's standalone `server.js`, or patch Next.js; imports with no stand-in (`next/dist/*`, `next/router`), which still resolve to Next.js until replaced.
- Static export (`output: "export"`) and `generateStaticParams` are flagged, not converted to Start's prerender configuration. The migration writes a Nitro server. Configure prerendering and verify which paths and assets it emits before deploying to a static-only host.
- Start uses a default boundary instead when `loading`, `error` or `not-found` cannot run in the browser (an async component or a detected server-only dependency). The flag names the affected routes. Other bare package imports in browser boundaries are flagged as unverified, not removed. A server `not-found` can still render for a `notFound()` thrown in a supported page loader; unmatched URLs, other boundaries and failures outside that loader still need a client-safe UI.
- Vite static image imports are URL strings, not Next.js `StaticImageData` objects. The run flags type imports and `.src`, `.width`, `.height` and `.blurDataURL` reads on image imports; use a URL directly or supply the dimensions and other image metadata yourself.
- `next/root-params` works for named dynamic segments of a single nested root layout during page/layout server rendering. It is only available in Server Components; imports in Client Components or Route Handlers are flagged. Multiple roots, root catch-alls and shadowed params aren't converted. Next's build-time `generateStaticParams` and cache tracking aren't reproduced.
- An opaque `next.config` spread isn't evaluated. If it can override explicit options emitted by the migration, the flag names them; check the values in `app.config.ts`.
- `styled-jsx` `<style jsx>` scoping is flagged, not converted. Move those rules to CSS Modules or a stylesheet before removing `jsx`.
- JSX in `.js`, `.mjs` and `.cjs` has a Vite transform, but Vite's dev dependency scan can still reject those extensions. If the CLI's semantic parser also rejects them, the workflow lists the files and keeps navigation stand-ins instead of aborting.
- Files a server module reads at runtime other than the two inlined shapes (Next's `outputFileTracingIncludes`): flagged, and a deploy has to ship them.
- If upgrading from React 18's type definitions, the run flags the React 19 `RefObject<T>` change: add `| null` to `T` where a ref prop may be empty. Start server functions also require serializable arguments and results; give opaque payloads a serializable type before returning them.
- `after()` from `next/server` is flagged: the stand-in schedules work asynchronously but does not guarantee it happens after response completion or survives the request on a serverless deployment. Move work that needs those guarantees to the deployment's background-task API or a durable job.
- `useServerInsertedHTML` is flagged and its compatibility hook does not insert HTML. Move critical styles and theme bootstrap scripts into the root document.
- Next-specific ESLint dependencies still referenced by an ESLint config are kept and flagged. Review those rules without discarding the rest of the lint config.
- Server route loaders can fail before Start sends HTML. Checked server routes that have loading/error components, dynamic metadata or redirect guards are flagged: exercise the failure path and confirm whether an HTTP 500/3xx is acceptable where Next.js would have streamed a 200 shell.

### Run yourself afterwards

- Install lifecycle scripts don't run unless `--param lifecycleScripts=true` (see [Before and after the migration](#before-and-after-the-migration)); `lifecycleScriptsSkipped` lists them. Run the code generators among them (`npx prisma generate`), not database migrations that share the script.
- With `--param finalize=false` its output isn't run through your formatter: run it (`oxfmt`, `prettier --write`, `biome format`) before committing. On codemod-app that reformatted 255 of the 302 files.
- Your typecheck (its script now runs `tsr generate` first), tests and lint; the flags above are where to look first.

### Not converted: do it by hand

- Pages router pages (`pages/**` other than `pages/api`), `_app` and `_document` aren't migrated.
- Parallel route slots and intercepting routes are skipped and flagged separately, including intercepts inside slots. The flag names the intercepted URL: keep or add a normal page at that URL and implement modal navigation in a page or layout.
- `next-ws`'s `UPGRADE` route exports are flagged and are not wired into Start's server. Ordinary HTTP handlers in the same file are still migrated. Review any Next.js patching lifecycle scripts before installing.
- Static metadata files under dynamic segments, intercepts or slots, nested dynamic sitemap modules, and modules with `generateSitemaps` or `generateImageMetadata` need a manual route.
- Tests that mount Next.js internals other than the router contexts step 6 converts (or in a shape it flags) keep failing: render them under a TanStack `RouterProvider` instead.
- Conventional `next/jest` import or `require` factories with `dir: "./"` become Jest configurations with SWC, CSS/image/server-only mocks, `.env` loading and local tsconfig/jsconfig resolution. Finalize the resulting config and inline projects after any app overrides so Jest can still transform Start's ESM dependencies. External project configs, custom Next SWC options and unsupported wrapper shapes are flagged for review. The setup supplies only missing Web APIs needed by Start under jsdom. Unsupported `next/dist/*` imports are flagged; replace those uses of private APIs in your tests.
- `nuqs` stays on its compat adapter. Links and navigation use TanStack Router's own `<Link to params>` and `useNavigate()` only where [Native navigation](#native-navigation) proves it; the rest keep string hrefs on the stand-ins.

### Behaves differently

- Root `robots`, `sitemap` and `manifest` metadata, nested static `sitemap.xml`, root `favicon.ico`, and static `opengraph-image`, `twitter-image`, `icon` and `apple-icon` in static segments become server routes. Static images and social alt text are named in route heads without Next's generated query hash or image dimensions. GIFs deliberately use `image/gif`, not the `text/plain` that Next 16.4.6 serves, so crawlers can recognize them as images.
- In the built server, apps with `basePath` honor `trailingSlash` and `skipTrailingSlashRedirect` on incoming URLs. Start still represents the mount's home route internally with a slash; client-generated links can reflect that. The Vite dev server can mount unprefixed URLs itself; check wrong-prefix behavior on the built server.
- `next/font/google`, `next/font/local` and `geist/font`: each call hands back class names derived from its family and options, and `src/start/next/fonts.css` (written from the font calls of the app and of the workspace packages it uses, directly or through another of them) declares them and the local fonts' `@font-face` rules, with each file resolved from the module that makes the call. A local font file that isn't there or isn't a relative path, `declarations`, and a `next/font/local` import that isn't a default import are flagged; Google fonts load from Google Fonts, linked from the root route. `geist/font` is served from the geist package's own variable fonts (vite.config.ts aliases their directory) when the app declares geist on a 1.x range from 1.1; on any other range it loads from Google Fonts and is flagged, since a Content-Security-Policy has to allow that. A call whose options aren't literals is flagged. There is no size-adjusted fallback font, so text can shift as a font loads.
- Pages API routes: Next.js's own error pages (a 404 for `[...slug]` without a segment, a 400 for a path it can't decode) are plain responses, and `/api/x/` isn't redirected to `/api/x` (`trailingSlash`), which the request pipeline doesn't do for any route yet. Nitro's Node server doesn't compress, where `next start` gzips.
- When `instrumentation.ts`'s `register()` rejects, the built server answers every request with a 500 and keeps running, as `next start` does, and names the hook in the error the same way. The Nitro plugin doesn't reject: Nitro's async-plugin gate (3.0.261103-rc, `runtime/internal/async-plugins.mjs`) leaves a bare `ready.then()` whose rejection nobody handles, so a rejecting plugin also logs `[unhandledRejection]`. The plugin logs the error once instead and wraps `h3.config.onRequest` before it awaits `register()`, so the requests Nitro holds until then, and every one after, fail with it. The error's 500 body is Nitro's JSON error, not Next.js's error page.
- pnpm still installs `next` as an auto-installed peer of packages that declare it (nuqs, workflow); nothing imports it.
- `next/image` is a plain `<img>`: there is no image optimizer. Nitro's Node server doesn't compress, where `next start` gzips.

[GAPS.md](GAPS.md) lists the jssg gaps it works around.
