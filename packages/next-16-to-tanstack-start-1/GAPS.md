# jssg gaps

- Clicking an address without a page now loads a new document, as Next.js does; 0.1.2 stayed in the current document without asking the server.

- Leaving a rewritten page for another page loads a new document and can reset local state. Keeping the old page in the router cache could briefly show private content after sign-out in another tab.

- Rewrite query values are not secrets. Next.js can send them in page data even when the address bar and `useSearchParams()` show only the original query.

- `router.refresh()` during a page's first load restarts that load up to three times. After three refresh calls in one load (from a timer, for example), signing out at that moment can briefly show the private page before login; version 0.1.2 doesn't show it there, but with a fast timer it may never finish loading the page. A full page load after signing out avoids it. With a refresh timer that is faster than the page, the first load can take up to about four times as long.

- **Query navigation.** Changing the query now requests server data even for static and revalidated pages, which can render fresh output where Next serves a cached result. Back can likewise fetch fresh data instead of restoring the previous snapshot. A fragment-only link (`#part`) makes no request in Start; Next can fetch a response and discard it. A shallow `history.pushState` does not by itself reload the page. Server-page and server-layout loaders wait for navigation rather than preloading on hover so proxy checks see the destination query. Separate layout guards and document-attribute hooks (`beforeLoad`) can still run on hover against the mounted URL, then run again with the destination query on click.

- **Deployment launchers.** A package script invoking a literal local `.sh` or `.bash` file (directly with `./` or through a common shell) gets a review flag for simple `.next/standalone` and `.next/static` assignments and Node commands. The workflow does not interpret shell control flow, arguments, further sourced files or computed paths. Check the actual startup command after building: use `node .output/server/index.mjs` from the app directory and preserve the launcher's environment, data paths and signal handling.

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

### Proxy rewrites and the browser address

A direct same-origin proxy rewrite can remove a runtime mount from a page
URL, for example `/store/catalog` to `/catalog`. For an HTML request with an
unchanged query and no configured `basePath`, the server checks the destination
page and passes the mount to that document's router. This is a routing hint,
not authorization. No shared cookie sets this mount.

One observed rewrite cannot describe every proxy decision. Check exceptions,
redirects, links from outside the mount, query changes, chained rewrites and
different path substitutions. Give ambiguous mappings real public routes or
use document navigation. Compare reload, back/forward, missing pages and
client navigation on the deployed URLs. `node tests/tools/proxy-public-mount.mjs`
checks a runtime mount and the same build without one.

### Required catch-all API parents

For a Pages API route like `pages/api/files/[...part].ts`, check the bare
`/api/files` as well as a child. The generated server may send a plain 404
instead of the app's HTML missing-page document. Don't route a missing API
parameter through the handler. Compare the response type and body with the
Next 16 production build using `tests/tools/pages-api-parity.mjs`.

### Coverage of generated support

Existing test coverage globs can include new support modules, even when the
same tests still pass. Compare the exact file lists and count moved action
implementations with the authored code. Report the original coverage gate
separately; changing thresholds or exclusions is a project decision.

### Response compression

Next's production Node server normally negotiates gzip. Nitro 3's
`compressPublicAssets` precompresses files, not dynamic HTML. The migration
doesn't buffer or recompress application streams. See `response-compression`
in `REPORT.md`: if the original used gzip and the CDN doesn't already handle
it, one option for HTML at an nginx proxy is `gzip on; gzip_vary on;
proxy_buffering off;`. Keep `compress: false` off at the origin and preserve
existing proxy policy. Verify the effective value for wrappers and expressions.

Compare raw and decoded bytes with `Accept-Encoding: gzip` and `identity`,
including the first and last streamed chunks. Check live events, tiny and
already encoded responses, HEAD, 204/304 and byte ranges. Don't assume a
minimum length is known for streams. Check `Vary: Accept-Encoding`, ETag
strength and conditional requests at the actual cache boundary. Compression
must not change event latency or double-encode a response.

### Response policy outside page rendering

Check the deployed server and proxy, not only application responses. A
TRACE error can be generated before `headers()` rules apply. Page OPTIONS
can return HTML instead of rejection. A web manifest module can lose its
cache directive, automatic OPTIONS and 405 responses. Check the automatic
manifest link when a page in the same directory also specifies a manifest.
The document renders viewport colors outside the router's name deduplication;
check media variants after navigation. Compare conditional asset responses
as well: a 304 can omit validators and a missing file can return a JSON
error with a different cache policy.

### Build output ignores

When an existing ignore list names the whole `.next` tree, the migration
adds the matching `.output` pattern beside it. This covers root/app line
ignore files and owned literal ESLint, Biome and Oxlint lists. It does not
guess from variable names, rule configuration, positive include patterns,
subpaths, exceptions, or computed lists. A config that relies on
`eslint-config-next` alone gets a review flag, since that preset doesn't
ignore `.output`.

The Next 16 ESLint base and Core Web Vitals presets load a Babel parser
from `next` even for TypeScript projects. For literal JS/TS config imports
the workflow retains the project's Next version as a development dependency
and flags it. This is not an app runtime dependency. Check resolution in
the workspace that owns the config, especially for legacy `extends`, indirect
presets and strict package isolation. Replace the preset before removing its
parser; keep the project's own rules.

No source directory is added to the project's ignore policy. In particular,
the migration doesn't add an ignore for `src/start/`, `src/routes/`, or the
generated `src/routeTree.gen.ts`. Keep checking generated TypeScript and
the app's authored files; decide whether to check in `routeTree.gen.ts`
according to your project's policy.

### Next configuration

Named, explicitly type-only imports and re-exports from `next` that the
metadata stand-in doesn't export are reported at the binding. In particular,
`NextConfig` is not preserved in tests or other retained modules: config-key
and option-value checks, and contextual types for callbacks, have no equivalent
in the generated metadata module. Port target config checks to `app.config.ts`
or Vite as appropriate, or keep Next-only tests with the original Next
project. Preserve the negative tests. A partial `NextConfig` would reject valid
source cases; a permissive substitute would accept invalid ones. Installing
Next under an alias also loads its ambient declarations and ships its CLI and
optional native dependencies, so the migration does not do that. Namespace
member uses, inline `import("next")` types, and other writers' files are not
inventoried by this diagnostic.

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

For spreads that set config options, the last readable value wins, including
plain nested spreads and local imports with an unambiguous source file. Calls,
conditional values, package imports, computed keys, mutable objects and
ambiguous files still need review. The migration keeps visible settings as
unverified fallbacks and flags what the spread might change. Do not assume a
security header or login redirect survived: compare the original production
build's `.next/routes-manifest.json` with `app.config.ts` before deploying.
An import used by `next.config` can use a tsconfig alias, but aliases inside an
imported module are still flagged: Vite's config loader doesn't read them.
An import made only for side effects can change a different module's objects,
so the migration doesn't trust imported spreads alongside it. Route discovery
checks `pageExtensions` separately.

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
Erased inline TypeScript imports from `next/server` (including `.js`) are
excluded per site. This does not exempt runtime loaders in the same module,
even when the value expression is nested in a cast, `typeof` or another call.
Unknown load shapes still use the existing conservative `connection` check.
For example, the parser can recover a parenthesized bare import type
(`type R = (import('next/server').NextRequest)`) as an expression, not a type
alias. TypeScript 5.9 erases this form, but the workflow still warns if it
cannot prove the type position.
Request diagnostics parse `.ts` angle-bracket assertions as TypeScript, but
the general import rewriter still uses the JSX-capable parser. A runtime
loader in such an assertion may remain a Next.js import; use an `as` assertion
or review the import manually.

A proxy matched on a **public file** runs before Start's server entry in Nitro.
Unlike Next, `connection()`, `headers()` and `cookies()` throw there. Read the
passed request instead. The workflow warns on direct request API imports with
potentially matching public files; erased `next/server` import types are not
request API imports. The workflow does not follow arbitrary helper imports.
Wrapping this path with `createServerEntry` changed a thrown proxy error from an
empty 500 to a JSON response. Preserve error behavior before changing that path.

Run `CHROME=/path/to/chromium node tests/tools/connection-parity.mjs` for
production HTTP, overlapping requests and direct and same-document navigation.
`tests/stand-ins.test.ts` checks Start request identity and no-request rejection.

### Cookie parsing and action refresh

For a cookie field without `=`, Next reads `"true"` and Start omits the field.
For an invalid percent escape, Next omits the field and Start exposes the raw
value. Both preserve the raw `Cookie` header.

After a server action deletes a cookie, Next can render the Server Component
with a staged empty value. Start refreshes using a new request, where the
browser has already removed that cookie. Both omit it on the next browser load.

### next-intl convention limits

Only verified, installed stable releases and the literal-string plugin factory
can establish `pageExtensions` ownership. All 32 surveyed betas and 4.13.7
(the nested SWC 1.15 loader case) still refuse this proof. So do unlisted
versions, changed verified files, config functions, and ambiguous resolution.
See `../next-intl/4/README.md` for the sweep, prerequisites and assumptions.

### Open metadata differences

`node tests/tools/fixture-parity.mjs metadata-segments next` checks the
Next.js 16.4.6 fixture; omit `next` for the migrated build. Async viewport
is supported in the fixture. Compare inherited head tags, not just status
or fallback UI.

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

### Metadata field resolution

The Apple web-app options now supply capability, title, status-bar style and
startup links, including media queries. This does not merge arbitrary metadata
objects across segments. Check parent fields cleared by a child and duplicates
from an authored `<head>` separately; see `tests/metadata-fields.test.ts`.

`referrer`, `formatDetection` and `robots.googleBot` now produce distinct
named meta tags. Verify the actual response and browser policy on sensitive
pages: a meta tag is not an HTTP Referrer-Policy header, and requests already
started before a streamed tag arrives cannot be protected retroactively.

### Font stylesheet parsing

The generated build plugin consumes Google `@font-face` rules with one
literal URL and optional `format()` per face. The parser advances through
comments, faces and source tokens without overlapping whitespace repeats.
Like the previous plugin, it rejects an entire mixed sheet before fetching
any files if even one source falls outside the Google-only policy. Next's
own font-file extractor is less restrictive; do not relax this check to
salvage a partial subset. See `tests/google-fonts.test.ts`.

### Inherited metadata and convention images

Next 16.2 renders authored icons without resolving their hrefs against
`metadataBase`. An explicit icon set replaces the convention set as a unit,
even if only `apple` or `shortcut` is present. `favicon.ico` stays separate.
File convention links still use the migrated asset routes rather than Next's
fingerprinted URLs.

On normal routes the adapter uses the loaded descendants to clear inherited
Apple, format-detection, referrer and robots fields. For `og:url` it resolves
HTTP(S) bases from loaded ancestors and uses the leaf pathname and the build's
`trailingSlash` option. A URL object is not interchangeable with an authored
string: for example, without a base, only the object loses the origin's `/`.
This isn't full metadata merging: other Open Graph subfields, alternate URLs,
manual head tags, client-only segments, 404 overlays, parallel routes, and
late-streamed data need separate comparison. The router deduplicates by name,
not by field family. See `tests/metadata-fields.test.ts` for the reset and
sibling cases. Compare both the first HTML and the hydrated head on navigation.

### Session and external-store hydration

A nested server-component layout may finish hydrating later than on Next.js.
An external store can settle while that layout is still waiting. A client
component that reads the live value on its first render or hydration retry may
then render a different control than the server and trigger React error 418.
Test with the session response arriving before and after the inner layout's
script. Render the same pending state on the server and during hydration, then
show the live value (for example, with `useSyncExternalStore` and a stable
server snapshot). Do not delay authorization checks or suppress the error.

### ESLint flat config ownership

The ESLint 9 flat-config model follows private const arrays through default
ESM exports, `module.exports`, literal list spreads and helpers from
`eslint/config`. A global whole-tree ignore for `.next` can then cover the
selected app's `.output` without excluding nested or sibling projects.
Scoped lists, `basePath`, mutations, shared patterns and opaque layers may
change the meaning of an ignore or its exceptions. Review these sites by
hand. The reader does not run third-party presets or resolve custom wrappers.
Compare the active config, not just the pattern text (`tests/ignore-files.test.ts`).

`SizeLimit`, `FileSizeSuffix` and `ResponseLimit` use the same checked shapes
as Next 16.2, without importing Next's ambient declarations or a Pages API
runtime. See `tests/bare-next-types.test.ts` for positive and negative checks.
This is a type contract, not enforcement of a response-size limit at runtime.

### Generated support style

The optional ESLint step isn't an application-wide `--fix`. It does not
handle custom rule aliases, processors, legacy configs, named-specifier
sorting or moved authored files. It needs TypeScript to validate import
order changes. Keep manual review of remaining errors, especially when the
formatter disagrees. A split run (`finalize=false`, then a retry) does not
prove ownership: the marker lists paths but not initial generated bytes.
See `tests/finalize-shell.test.ts` and `tests/sort-imports.test.ts` for the
trust gate, active authored violations, and module initialization control.

### Static image imports

`tests/static-image-imports.test.ts` checks loader/config ownership and markings;
`tests/static-images.test.ts` checks dev and build resolution. The plugin is
not Next's optimizer. Vite may inline an asset or expose its public path;
there is no Next content hash, blur placeholder or optimizer cache contract.
Webpack and Turbopack can return objects even for `?url`; we cannot infer
resource-query or custom-loader semantics and don't rewrite those requests.
Next 16.2 Turbopack can report fallback 100×100 for a small AVIF whose real
size webpack reads; the adapter reports intrinsic dimensions, not that fallback.
Unreadable, extension-mismatched and dimensionless marked images fail the Vite
build rather than inventing dimensions. Check separately configured test
runners and non-Vite consumers. Metadata file conventions use a different
route and head writer; they don't go through the static-image import plugin.

Document extraction, copied attribute calculations and converted router tests
all need the marked source before a containing statement is replaced. See
`tests/static-image-imports.test.ts`. Restricted inherited TypeScript programs
keep their existing root files; this requires a resolvable config chain.
The generated ambient declaration is an explicit `files` entry because an
`exclude` can defeat even an exact `include`. The Next Jest wrapper maps the
exact marker to its existing asset mock. The plain CommonJS Jest wrapper
and the Next wrapper mirror ordinary end-anchored app mappings without
changing capture positions. Check unanchored patterns, query-sensitive
lookaheads and custom transforms manually. An authored image request using
exactly `?next-static-image` can collide with the migration marker; rename
that query in the app and its resolver before migrating. In a direct
local Vitest `defineConfig` with literal options the test-only resolver sends
marked requests through the original aliases and mocks without the app's
image plugin. With no mock, expect a Vite URL, not application dimensions.
External projects, config callbacks and computed or shared plugin lists need
manual review; the ordinary next/* alias migration is independent. Run
`NEXT_TO_START_VITEST=1 node --test tests/vitest-static-images.test.ts` for
the real mock, alias and unmocked controls (installs Vitest in a temp dir).

ESLint projects can ask for opposite `import/order` directions. The image
adapter loads its decoder on demand; it doesn't need multiple static imports
per group. The isolated `connection` adapter needs two distinct runtime entry
points; its order may still need attention. No generated rule bypass or
execution of a project's ESLint config is required to emit these files.

The writers can add or remove blank lines at owned import boundaries and
place their explicit type-only imports. They read a matching literal final
`import/order` rule in the app's flat config without executing it. Nested
groups share a rank; unsupported options, opaque final layers and unproved
resolution leave the affected placement alone.

This placement never rearranges runtime imports, including imports written
by the migration. It checks the pre- and post-edit runtime statement
sequence and keeps the original text on a mismatch. The existing route
library prefix and startup spacing policies use their historical acceptance
rules independently. Remaining rank diagnostics are not permission to sort
the app's imports.

### Inherited head and default 404
`tests/fixtures/metadata-segments` compares HTML and hydrated tags. In the default `notFound()` case the fixture preserves
Next's error title, canonical URL and page social card. On `/gone`, Start
inherits `noindex, nofollow` without Next's extra `noindex` tag. The fixture
checks both full tag lists. Direct named Next `notFound` calls on pages with
metadata and no custom boundary are flagged; indirect calls are not proven.
`tests/missing-document.test.ts` goes from a missing view to a page with its
own robots policy and back.

File icons carry their MIME type, and vector icons have `sizes="any"`.
For emitted static PNG, JPEG and single-image ICO conventions, including
Apple touch icons and the root favicon, Vite reads the local file and emits
only its dimensions for the head link. The codemod only reads source text;
its report points to this build-time check. Unreadable, oversized (over 8 MiB),
symlinked or unproved rasters keep their MIME and get a Vite warning rather
than an invented size. The check verifies type, dimensions and basic container
structure, not pixel contents. A multi-image ICO stays unsized: Next 16.2
Turbopack and webpack can select different entries. Executable image modules
and conventions behind dynamic segments do not gain size metadata here;
ambiguous URL segments are flagged instead of linked.
If the app already declares `image-size`, only the exact `2.4.0` pin is
proved. Other declarations stay unchanged and disable raster size extraction
with a report flag; the icon routes, MIME types and SVG sizes stay intact.
See `tests/convention-icons.test.ts` for the stock Next link attributes and
migration controls.

Dot-prefixed bare aliases such as `.media/*` are not relative paths. The
image adapter leaves those requests unmarked with a diagnostic: the import
keeps Vite's native type, not Next's image object.

For normal matched segments, the generated head resolves inherited social
fields after applying page title templates. The nearest layout in the page's
own source directory does not apply its template to that page. An authored
social family replaces the parent family; a convention file can add images
without erasing the parent's other fields. See `tests/metadata-social.test.ts`,
`tests/metadata-fields.test.ts` and the `metadata-segments` production probe.

Still compare social title objects and family-specific templates manually;
the stand-in models string card titles, not every structured Next title.
Check multiple images in the rendered document (Router may deduplicate tags
with the same name or property), explicit image URLs with a same-segment base
path, and custom `other` tags colliding with generated names. A projected
array alone does not establish browser parity. The Next 16.4.6 segment probe
keeps duplicate tags and the default error page in its expected results.

### Proxy script nonces

A proxy that explicitly forwards a `Content-Security-Policy` request header and returns a response policy with the same script nonce supplies Router's per-request SSR nonce. This covers a single policy with a base64 or base64url nonce in `script-src` (or `default-src` when `script-src` is absent). The policy itself is unchanged. Unlike Next, a client request header alone cannot select the nonce. Multiple policies, report-only headers, a policy only on the response, and distinct script and style nonces are not inferred. Verify hydration and the browser's policy diagnostics, including inline code authored by the app. Run `node tests/tools/proxy-nonce.mjs` with Chromium installed for the fixture's Playwright version to compare both frameworks in development and production.

### Failed server builds

The action-map check preserves errors reported by Nitro's `buildEnd`, `renderError` and `closeBundle` hooks, including a second close without an error. A later build still needs its own hand-over and stamped output. Vite 8 can close without reporting an earlier failure in another plugin's `generateBundle` or `writeBundle`; if no stamped chunk was observed, the missing-map check may still surface there. Don't infer successful output from an unreported error.

### Proxy rewrites and the server bind address

A plain same-origin page rewrite continues after the proxy, keeping the source headers, cookies and nonce. A direct request to the destination still runs its own policy. Next 16.4.6 bound to `127.0.0.1` can instead invoke the proxy twice: `NextURL` normalizes that host to `localhost`, so the server treats the rewrite as another HTTP request. We follow the single invocation measured on `localhost` and `0.0.0.0`, not that loopback exception. A proxy stripping a mount retains a permission check on the destination, not its cookies or policy on success. Config rewrites do not add a second page proxy call. Protected public files deliberately retain destination checks even when Next would serve them after a rewrite.

### Next Route annotations

Named type imports and re-exports of `Route` get a snapshot, not a new route
generator. For a proved `typedRoutes: true` App Router inventory this includes
plain redirect and rewrite source paths, static routes and dynamic segments.
If the inventory or config isn't proved (for example, wrapped configs, mixed
routers, or regexp rewrites), the migration emits Next's pre-typegen string
contract and one warning per app. **That fallback does not reject misspelled
paths.** Rebuild the application-specific union or use TanStack Router's typed
links. No existing `.next` artifacts are trusted and no config is executed to
recover these types. Unmarked value imports are not proof of a type binding.
