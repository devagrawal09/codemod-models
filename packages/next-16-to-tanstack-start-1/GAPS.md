# jssg gaps

- **Scripts in package.json aren't parsed as shell.** Two rewrites need a simple script: a next command in quotes is migrated up to the closing quote (`concurrently "next dev -p 3001" "vitest"`), and `corepack` goes from `corepack pnpm next start`. Simple is one line of plain words, `$NAME` and `${NAME}`, `&&`, `||`, `;`, `|` and balanced quotes, and the next command, its options and the package manager's pin must be plain text (letters, digits and `@ . _ / : = -`). Any other script comes out as 0.1.1 wrote it. That is right for `next start -p 3000 # it's prod`, but broken for:
  - a command substitution or backticks: `echo $(next build --webpack)` becomes `echo $(vite build`;
  - escaped quotes: `sh -c "sh -c \"next start -p 4000\""` becomes `sh -c "sh -c \"PORT=4000\"" node .output/server/index.mjs`;
  - parentheses: `(next start -p 4000)`, `echo "next build (slow)"`;
  - a quote in or around the command inside the quotes: `bash -c 'sh -c "next start -p 4000"'`, `echo "next dev isn't up"`;
  - a variable or other character in the command: `corepack pnpm next start -p $PORT`, `concurrently "next dev -p $PORT" "vitest"`;
  - a quoted command that isn't a word of its own: `CMD="next start -p 3000"`;
  - `corepack` or a quoted next command in a script with a comment, a redirect, a single `&` or a second line.
- **A package can't export a step.** `step()` and `forEachFile()` callbacks are only extracted from the workflow file; the build copies the module-level functions a callback uses into its isolate, which is how one `workflow.ts` holds all the mapping.
- **A step's values are JSON.** A model object or a parsed file can't cross from one step to the next, so every step builds its models again (`next()`, `tanstackStart()`), and readers hand writers plain facts. Edits from `codemod/ast-edit` and file changes are JSON and do cross: the writers return them, and one step commits them all.
- **`dependencies()` edits and committed edits can't share a file in one step.** The app's package.json (dependencies and scripts) is written as one edit with the other committed changes, from its own text with its indentation, line endings and final newline kept; `dependencies()` only raises catalog entries, which live in another file.
- **Edits don't say which file they change.** A writer returns the paths it creates or edits beside its changes (`written`), which is how the format step knows what the migration wrote.
- **A workflow sees only its target.** Files outside `-t` can't be read or written, so a monorepo whose shared packages need edits has to run at its root with `--param app=...`.
- **pnpm catalogs.** On an app's directory, `next: "catalog:"` points at a pnpm-workspace.yaml outside the target, so the version reads as unknown; `next().getAppRouterApp()` accepts 16 or unknown.
- **No dependency on an unpublished package.** Until the models are on npm, a workflow in another repo links this package with `"file:"` in its package.json and an `npm install`.
- **No whole-file replace.** A Dockerfile has no parser, so its new text can't be an edit; `docker().rewrite()` returns `deleteFile` + `createFile` of the same path, which `createFile`'s docs allow in one commit but CLI 2.2.1 refuses ("is created and also created, moved or deleted in the same commit"; fixed in 2.3.0). The workflow parses the Dockerfile with a lenient grammar (YAML), widens the root's edit to every byte, and replaces it in the write step.
- **Published CLI 2.2 lacks these APIs.** `packageFiles` (codemod/files), `languageServer` (codemod/semantic), `dependencies().install()` and a package's `scripts`/`setScript` aren't in 2.1.2, 2.2.0 or 2.2.1, with or without `engine: "2.2"`: the stand-ins are embedded, installs and the formatter run through `shell()`, and package.json is written as one edit.
- **File discovery and Git ignores.** CLI 2.2.1's `files.list` walks ignored paths; CLI 2.3.0 skips them unless `includeIgnored` is set. Exact `files.exists` and `files.read` still see ignored files on both. The migration reads `tsconfig.json` and `next.config.*` by exact paths. It does not use `.env.example` as configuration or copy it into the runtime asset bundle.
- **Dependency inventory still has an engine ignore boundary.** Both CLIs omit Git-ignored root lockfiles from `dependencies()` and `dependencyGraph()`, even with an explicit `lockfiles` glob. The boundary scan reads npm lockfiles directly. If neither the lockfile scan nor the installed dependencies can settle a browser boundary's imports, the migration keeps Start's default boundary and flags the missing or unreadable input. The migration also flags omitted lockfiles for installed Next version and peer discovery, even without a browser-boundary import. `dependencies().packages()` also omits ignored root/workspace manifests. The migration stops before writing if the root or explicitly selected app manifest is omitted, and flags other omitted package manifests; keep them engine-visible for workspace resolution and catalog edits. Ignoring `pnpm-workspace.yaml` itself did not affect enumeration or catalog ranges with visible manifests.
- **No Dockerfile parser.** The Dockerfile step works on lines, with backslash continuations joined.
- **A workflow can't import its own templates.** The stand-ins are embedded as strings in `stand-ins.generated.ts` (`npm run embed`), and two small rules they share with the workflow (how a font's classes are named) are written in both, with the fonts tests holding them together.
- **`types()` needs the target's TypeScript.** In a target without dependencies installed the checker gives no types, so every route param the workflow writes goes inside `String()`; `symbols().imports` likewise can't follow a tsconfig path whose base config is an uninstalled package.
- **`symbols().imports` misses some relative imports** (a path with `[[...slug]]` in it, a type-position `import("./x")`), and throws on a module no analysis handles (a CSS module) instead of giving no edges, so `crawl()` can't walk it. The workflow follows imports by hand and resolves the relative ones the lookup missed.
- **`files.exists()` throws on a symlink that leaves the target** (a package manager's store), so "is this package installed" is a `try`.
- **The CLI prints a run's output as one line of JSON, cut at 200 characters.** The native/kept table (`summary` in the output) is text with newlines, so in a text run it shows as `"summary":"next/link, next/navigation  native  kept\n…` and the rest is in `codemod workflow status --format json`. Wanted in the engine: when the output has a string `summary`, `output_summary` in `crates/cli/src/workflow_exec.rs` prints it as it is (then the `Output:` line for the rest), and `workflow status` the same.
- **The clean-tree check is the CLI's, before the workflow starts.** Its message is `You have uncommitted changes in <path>. Use --allow-dirty to proceed anyway.` (`crates/cli/src/dirty_git_check.rs`), which reads as "pass a flag". Wanted in the engine: `<path> has uncommitted changes. Commit or stash them first, so the migration's changes are the only ones in git diff (or pass --allow-dirty to run anyway).` and, for an untracked target, `<path> isn't in a git repository. Run it in one (git init && git add -A && git commit), so you can review and undo the changes (or pass --allow-dirty).` A workflow can't change it: the check runs before `workflow.ts`.
- **`choose()` in an unattended run takes the first option.** With several Next.js apps, `--no-interactive` (CI) migrates the first one sorted, not an error; the output's `app` says which. Wanted: a way to make `choose()` fail unattended when there is no `default` (or a `ctx.interactive` to check), so the workflow can say "pass --param app=<dir>" instead.
- **`codemod/ast-edit`'s `ensureImport` can't take over a name being removed.** It sees the file as it was, where `Link` is still bound to `next/link`, and hands back a fresh name; the workflow writes the `@tanstack/react-router` import as text.
- **Styled JSX beyond the Vite SWC pass needs review.** The pass compiles ordinary scoped/global JSX and static `styled-jsx/css` imports; it does not replace Next's custom server style registry, compile JSX inside MDX, or add the plugin to Jest. A different Babel setup, disabled or indeterminate Next compiler, or conflicting SWC pair retains a style diagnostic. Layout markup relocated into a different document still needs a timing test; enabling the Vite transform does not prove the relocated style's scope.
- **Google font delivery is local after the build, not byte-for-byte Next font CSS.** Size-adjusted fallback faces and isolated classes for calls with overlapping options aren't reproduced. Preload selection is limited to literal subsets on the single emitted document layout: fonts declared elsewhere still load from the app, but route-specific preloads and independent document roots aren't carried. The remaining remote Geist replacement is flagged at its import. The built browser control uses fixed stylesheet and WOFF2 responses; it does not guarantee availability or every stylesheet shape from the live CDN.

### Build output ignores

When an existing ignore list names the whole `.next` tree, the migration
adds the matching `.output` pattern beside it. This covers root/app line
ignore files and owned literal ESLint, Biome and Oxlint lists. It does not
guess from variable names, rule configuration, positive include patterns,
subpaths, exceptions, or computed lists. A config that relies on
`eslint-config-next` alone gets a review flag, since that preset doesn't
ignore `.output`.

No source directory is added to the project's ignore policy. In particular,
the migration doesn't add an ignore for `src/start/`, `src/routes/`, or the
generated `src/routeTree.gen.ts`. Keep checking generated TypeScript and
the app's authored files; decide whether to check in `routeTree.gen.ts`
according to your project's policy.

### Next configuration

The migration uses exact-name Turbopack aliases with evaluated string targets
in Vite. Other Turbopack options, wildcard names, lists and per-condition
targets are not equivalent. Vite picks only the first list item or a string
`default`; the report names the affected entries. An authored alias cannot
override the migration's Next substitutions or server/client module markers.
Recheck targets that depended on a custom Turbopack project root or condition.

Relative ESM imports of an app-owned, moved `next.config` now follow it to
`app.config.ts`. The report names reads of non-carried options and uncertain
uses (e.g. destructuring rest, indirect access, ambiguous paths and `require`).
An alias through `paths` isn't rewritten by name alone. A local module with
the same name in a different directory is not the app config.

Spreads inside carried `headers`, `redirects`, `rewrites` and
`allowedDevOrigins` expressions still evaluate. The migration only prunes
their generic spread/computed warnings, not rule validation, static inventory
warnings, or request-boundary checks.

### Vitest configuration

An app that declares Vitest and relies on its defaults gets a separate
`vitest.config.mts` with the migrated aliases, so Vitest won't load the
application's Start and Nitro plugins. An explicit config/root/workspace
switch or a local project list prevents this default. A discovered parent
config is flagged rather than replaced with defaults: preserve its test
setup, coverage include patterns, and thresholds when wiring the aliases.

### Default and global 404 pages

Without a usable authored boundary, the root uses the Next-style 404 page inside
the existing document shell. An authored title in the router's head wins over
the fallback title. This only changes the fallback UI: status, request checks,
and the existing streaming-status limitations are unchanged. Experimental
`global-not-found` files at the selected App Router root are flagged, not
converted into a separate document.

### Multiple documents: fixture boundary and implementation contract

The workflow still refuses multiple root documents before writing. Do not treat
Next's route group name as a URL prefix or flatten the documents into one
shared shell: Next does a new document navigation across different roots.

A future backend should first assign each routable page to exactly one
physical document layout, even when that layout uses a proved imported body
component. A route handler, static asset, or server-function endpoint is not a
page and should not select an HTML document. Before emitting anything, reject
missing/duplicate owners, overlapping match patterns with unproved precedence,
and rewrites or guards whose routing or policy cannot be represented. Resolve
the final document from the effective route after the existing request-policy
pipeline; don't skip app proxy, cookie, header or redirect handling. Each
document needs a separate server/client route tree and hydration entry point.
Within one document, retain SPA navigation; on an ownership change use a
normal document navigation, including for imperative links (not merely a
fresh render inside the old shell). Keep the visible URL and server-render
result matched; never fetch a protected destination just to discover its
document owner.

Start with a synthetic app containing two disjoint roots, distinguishable
shells, a login redirect, a parameterized route, an API route, and a shared
asset. Check both deployed outputs: direct requests, hard and soft navigations
(including back), one document request across roots and zero within a root,
matching metadata, cookie/redirect/header behavior on protected routes,
matching 404s and no hydration errors. Negative cases must prove no files are
written, including when dynamic ownership, parent protection, or a root shell
cannot be accounted for. The current regression fixture checks that latter
pre-write boundary; it does not claim multi-document support.

### Request-time rendering

`connection()` checks Start's current server request, not Next's render phase.
On Next 16.2.0 and Start 1.170.0 a server page, layout, server action, ordinary proxy,
route handler and a handler's `after` callback resolve. A browser call and a
call outside a request throw. A bare continuation released after the response
also resolves on both. Two deliberate differences: Next rejects `connection()`
in a page or layout's `after` callback and in a delayed sibling continuation once the
route's `after` phase has begun. Start still has the request in those tasks,
so it resolves. Start does not implement Next's prerender, static generation,
cache restrictions, or response lifetime. Calls outside direct route handlers
remain flagged for review; the warning does not mean they all fail.

A proxy matched on a **public file** runs before Start's server entry in Nitro.
Unlike Next, `connection()`, `headers()` and `cookies()` throw there. Read the
passed request instead. The workflow warns on direct request API imports with
potentially matching public files; it does not follow arbitrary helper imports.
Wrapping this path with `createServerEntry` changed a thrown proxy error from an
empty 500 to a JSON response. Preserve error behavior before changing that path.

Run `CHROME=/path/to/chromium node tests/tools/connection-parity.mjs` for
production HTTP, overlapping requests and direct and same-document navigation.
`tests/stand-ins.test.ts` checks Start request identity and no-request rejection.

### next-intl convention limits

Only verified, installed stable releases and the literal-string plugin factory
can establish `pageExtensions` ownership. All 32 surveyed betas and 4.13.7
(the nested SWC 1.15 loader case) still refuse this proof. So do unlisted
versions, changed verified files, config functions, and ambiguous resolution.
See `../next-intl/4/README.md` for the sweep, prerequisites and assumptions.

### Open metadata differences

`node tests/tools/fixture-parity.mjs metadata-segments next` checks the stock
Next 16.4.6 oracle. Omit `next` to report differences on a migrated copy.
The fixture documents a separate async viewport build failure. Neither
successful UI fallback nor status parity would prove inheritance of head tags.

### Canonical spelling redirects

The target may canonicalize an encoded URL with a local 308 where Next
returns 404. The redirect now carries the header rules for the incoming
spelling, not the destination. This does not fix slash ordering or preserve
Next's implicit cache policy on error responses. See
`node tests/tools/canonical-headers.mjs` for both hops.

### Wrapped style configuration

For compiler selection through `next-intl`, only the verified 4.14.9 string
overload has a separate Lightning CSS preservation check. A release that is
verified only for `pageExtensions` still gets style diagnostics. Run
`CHROME=/path/to/chromium npm run test:scoped-styles -- --wrapped` to test
an unrelated header spread through both builds and an ordinary CSS edit.

### Config methods that read projected options

Copied methods may observe a different `this` when a Next-only option is
removed. An evaluated-option spread loses its review flag only under the
independent data proof. See `tests/config-carryover.test.ts` for a `headers`
method reading `this.productionBrowserSourceMaps`: the warning returns, but
the migration does not restore the dropped value or guarantee the header.
Compare the evaluated response policy before deploying. An alias naming the
moved config is diagnosed, not automatically retargeted. New build ignores
are scoped to the selected app, not a recursive copy for nested projects.

## Canonical slash ordering

Next.js can return a 308 slash redirect before running middleware. In the migrated app the slash redirect may instead be a 307 with middleware headers. The next hop can still run middleware and reach the same final page. See [the slash-order fixture](tests/fixtures/default-slash-order) for the two-hop case.
