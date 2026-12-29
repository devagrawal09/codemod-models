# next-to-tanstack-start

Moves a Next.js 16 App Router app to TanStack Start 1 (TanStack Router + TanStack Query), with no AI step. It rewrites pages, layouts, route handlers and compatible `pages/api` routes as TanStack Router file routes, rewrites supported links and module-level server actions, carries over supported `next.config` options, the proxy and instrumentation, and sets up Vite and Nitro. Parallel route slots (`@modal`) and the intercepting routes inside them are carried where a layout takes the slot as a prop. What it can't move, it flags.

It is a best-effort first pass, not a drop-in Next.js runtime. Read the flags, then typecheck, build and test the app's real flows before you deploy.

## Before you run it

- **Node 22 or newer**, and the Codemod CLI **2.2.0 or newer**. `npx codemod@latest` gets it. Older CLIs, including the npm `next` tag (2.1.0), refuse to load the workflow.
- **A clean git tree.** Commit or stash first, so the migration's changes are the only ones in `git diff`. Build output that git ignores (such as `.next`) is fine.
- **The app's package manager at the version its `packageManager` field pins** (`corepack enable` does it). The run checks before it installs anything.
- Run it at the app's root, or at a monorepo's root (where the lockfile is).

## Look first: read-only report

```bash
npx codemod@latest next-to-tanstack-start --param reportOnly=true
```

This writes nothing, installs nothing and runs no commands, so it needs no approvals. It checks the app and prints what blocks the migration or needs review (the full findings: see [What it prints](#what-it-prints)). Add `--param report=next-to-start.json` to also save them as a new JSON file in the target.

## Migrate

```bash
npx codemod@latest next-to-tanstack-start
```

In a monorepo with several Next.js apps, pick one with `--param app=apps/web`. Without it, an interactive run asks and an unattended run takes the first app, sorted.

The workflow runs some commands through the CLI's `shell` steps, so the CLI asks before each one:

- `node -e` scripts that list the app's convention files and read installed package metadata (read-only).
- The app's package manager: `<pm> --version`, and the installs: from the lockfile before the migration, a lockfile refresh after it, then a frozen install as a check. Lifecycle scripts (`postinstall` and the rest) are skipped unless you pass `--param lifecycleScripts=true`, and the output lists the skipped ones.
- The app's own formatter and import-sort setup on the files the migration wrote.

To approve those up front, or to run without a terminal (CI), add `--approve=shell --no-interactive`.

## What it prints

On success the run ends with one line of output, such as:

```
Output: {"summary":"Report: src/start/report.json and src/start/REPORT.md.\nMoved the target to TanStack Start (29 routes): 26 flags to review, 1 install script not run. …
  The whole output: codemod workflow status --id <run id> --format json, …
```

In the app's directory it writes `src/start/report.json` and `src/start/REPORT.md` (what was moved, what was flagged and how to check it) and `src/start/migration.json`, the migration's record of the files it changed and created. Commit them with the migration. The output's `flagged`, `skipped`, `lifecycleScriptsSkipped`, `unknown` and `dropped` lists are in `npx codemod@latest workflow status --id <run id> --format json`.

When the app isn't one it can move, the run **refuses before writing anything** and exits with code 2. It prints one error line, such as `No Next.js 16 app router app in the target: …`, and a shortened `Output: {"report":{… "status":"refused", …` line. The run id is on the last line, so you can get the full report:

```bash
npx codemod@latest workflow status --id <run id> --format json
```

Its `output.report.issues` lists each finding: `id`, `bucket`, `severity`, `locations`, `options` (what to change in the app, a parameter to pass, or where the workflow would need to change, with tradeoffs), how to `verify`, and when to `rerun`.

If a later step fails (an install, say), the run says what is written already, where it stopped, how to finish (fix it, then run again on the tree with `--allow-dirty`, or `workflow resume --id <run id>`), and how to undo only the migration.

Exit codes: `0` done; `2` refused, or stopped (an uncommitted change in the tree, a failed install), with what was written and what to do next in the message; `1` the run didn't start (for example a CLI older than 2.2.0).

## After the migration

```bash
npx tsr generate && npx tsc --noEmit   # or the app's typecheck script, which now runs tsr generate first
npx vite build
node .output/server/index.mjs          # http://localhost:3000
npx vite dev
```

Run the app's tests and its real flows (sign-in, forms, writes) in dev and from `.output` alone.

## Parameters

| Parameter | Default | |
|---|---|---|
| `app` | the only Next.js app | The app's directory, relative to the target, in a monorepo. |
| `reportOnly` | `false` | Only the read-only checks: no source or package-manager writes. |
| `report` | none | Also write the findings to this new target-relative JSON file (never overwrites). |
| `install` | `true` | Install from the lockfile before planning, so what tests import resolves. |
| `finalize` | `true` | Refresh the lockfile, format what was written, and check a frozen install. |
| `lifecycleScripts` | `false` | Run install lifecycle scripts. |
| `sortImports` | `true` | Apply the project's configured import-sort rule to written files. |
| `acceptConfigChanges` | `false` | On a finalize-only rerun, accept package-manager config changes made since the write. |

`install=false finalize=false` skips the installs and formatting, but on an app it can move, it **still writes the migration**. Use `reportOnly=true` to look without writing.

## Known gaps

- **A workspace check for one version per dependency can fail after the migration.** The app gets the versions the generated files need (`srvx` at Nitro's, for one). If another package in the workspace declares a different one, such a check fails, and so does `install` when an install script runs it. The report's first finding, `workspace-dependency-versions`, names each such dependency, both versions and the other package; ignore that dependency in the check or align the other package.
- **Request boundaries.** Server actions don't enforce Next's request body limit (set one at your proxy), and production action error text can reach the browser. Start's same-origin check stays on, but headerless and reverse-proxy cases don't all match Next. Keep session checks inside server functions and actions.
- **No-JS form submits aren't equivalent.** A native Server Action form submit doesn't run the action before hydration.
- **Pages Router pages aren't moved.** Only compatible `pages/api` routes are. Other `pages/` files stay as they are, and the report may not mention them.
- **Parallel route slots** are carried only in the common shape: a layout takes the slot as a prop, and the slot holds pages, intercepting routes, `loading` files and Client Component layouts. A slot with an `error`, `not-found`, `template` or route handler file, a Server Component layout or a nested slot is left out, and the layout gets nothing for it; each is flagged with the file.
- **Metadata** tags aren't fully equivalent (composed layout/page tags, order and deduplication). A page that ends in `notFound()` keeps its own title and tags on the 404 in the browser (the 404's HTML has the layouts', as Next.js sends it), and so does a page under a `loading` file that fails. Behind a layout that itself calls `notFound()`, only a page's static `metadata` is kept; its `generateMetadata` doesn't run.
- **Routes a library's Vite plugin serves** (a config wrapper replaced by the package's own plugin) get `next.config` `headers()` like every other response, but `proxy.ts`, `redirects()` and `rewrites()` don't run for them, and they answer every method themselves where Next.js answered 405 or an automatic `OPTIONS`. Flagged, with the plugin's name.
- **The window's `load` event fires before the page is interactive.** Next.js lists a page's scripts in the document; here the entry script imports them, and the browser doesn't hold `load` for that. A person sees no difference. A browser test that types or clicks straight after `page.goto()` can act before the form is ready and lose the input: wait for something the hydrated page does.
- **With JavaScript off**, a section inside a Client Component's `<Suspense>` that suspends only for an instant is hidden, where Next.js shows it.
- **Static serving and rewrites**: compression, some `ETag`s, `fallback` rewrites, and `beforeFiles` rewrites or redirects over public files differ.
- **Dev isn't production**: some header rules and public-file handling differ in `vite dev`, and a cold `vite dev` start is slower than `next dev` on a large app. A cold start no longer reloads the page for a package imported only for its types; a dependency Vite's scan can't see (a computed `import()`) can still cause one reload, and listing it in `optimizeDeps.include` in `vite.config.ts` stops it.
- **Shell syntax in package.json scripts.** A `next dev`, `build` or `start` command in quotes, or behind `corepack`, is only migrated right in a simple script: one line, no escapes, comments, parentheses, `$(…)`, backticks or redirects, and the command itself in plain text without variables or quotes. `echo $(next build --webpack)`, `sh -c "sh -c \"next start -p 4000\""`, `(next start -p 4000)`, `corepack pnpm next start -p $PORT` and `concurrently "next dev -p $PORT" "vitest"` come out broken. Check those scripts by hand; `GAPS.md` has the full list.

These are not all flagged at run time; test the app.

**Lint and format.** The files the migration writes pass ESLint's recommended rules, typescript-eslint's `recommended` and `strict`, `eslint-plugin-promise` and `eslint-plugin-react-hooks` at their defaults (the type-checked rule sets are not covered), and the report and JSON files pass Prettier's defaults. Generated TypeScript is formatted by the app's own formatter in the finalize step; without one it is left as written.

The report's workflow options point at `EXTENDING.md` and `migration/*.ts` in this package (see the package's Source tab). `GAPS.md` lists the Codemod engine limits the workflow works around.

## Licence

Apache-2.0.
