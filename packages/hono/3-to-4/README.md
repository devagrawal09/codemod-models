# @codemod-models/hono-3-to-4

Migrates Hono 3 code to Hono 4. It reads the code with `@codemod-models/hono-3`
and writes Hono 4 APIs, taking the entry point each one lives in from
`@codemod-models/hono-4`.

```sh
codemod run .   # in this directory, against a project on Hono 3
```

`workflow.ts` runs every helper on each file that imports Hono, commits the
changes, and logs what Hono 4 breaks that no helper rewrites and each path it
wrote into a `use()` (file and line for
each). Bump `hono` to `^4` in `package.json` yourself.

## Helpers

`src/index.ts` exports the helpers so other workflows can compose them. Each
returns changes for `commitChanges()` and never commits; read the records they
take with `hono()` from `@codemod-models/hono-3`. They throw, naming the file
and line, when a rewrite can't be done safely; each `<x>Problem` says why
first.

Helpers that add an import (`stream`, `getCookie`, `showRoutes`...) share one
import edit per file. Commit their changes together and pass them through
`unique()`, which `migrateFile` already does.

```ts
import { hono as hono3 } from "@codemod-models/hono-3";
import { contextUseProblem, migrateContextUse, migrateImports, unique } from "@codemod-models/hono-3-to-4";

const { findContextUses } = hono3();
commitChanges(unique([
  ...migrateImports(root),
  ...findContextUses(root).filter((u) => !contextUseProblem(u)).flatMap(migrateContextUse),
]));
```

| Helper | Does | Leaves for a person |
| --- | --- | --- |
| `migrateContextUse(use)` | `c.jsonT()` → `c.json()`; `c.stream(cb)`, `c.streamText(cb)` → `stream(c, cb)`, `streamText(c, cb)` from `hono/streaming`; `c.cookie()` → `setCookie(c, ...)` and `c.req.cookie()` → `getCookie(c, ...)` from `hono/cookie`; `c.runtime` → `getRuntimeKey()` from `hono/adapter`; `c.req.headers` (and `body`, `signal`...) → `c.req.raw.headers`. | `c.stream()` or `c.streamText()` given a status or headers, which 4's helpers don't take. |
| `migrateAppUse(use)` | `app.head()` is removed (it registered nothing in 3; GET answers HEAD in both); `app.route(path)` without an app → `app.basePath(path)`; `app.showRoutes()` → `showRoutes(app)` and `app.routerName` → `getRouterName(app)` from `hono/dev`; `app.handleEvent(e)` → `app.fetch(e.request, undefined, e)`. | `handleEvent()` given an expression rather than a name. |
| `migrateMiddleware(middleware)`, `middlewareWarning(middleware)` | `app.use(mw)` with no path gets the path it registered at in 3 written out (`app.use("/", mw)`, or the path of the call before it), since 4 registers it on every path. The warning names the file, line and path to review. | A path-less `use()` whose path the model can't read. |
| `migrateAdapter(adapter)` | `handle(app, "/api")` from `hono/nextjs` or `hono/cloudflare-pages` → `handle(new Hono().route("/api", app))`, the app 3 built from that path. | |
| `migrateImports(root)` | `hono/nextjs` → `hono/vercel`; the type `LambdaFunctionUrlRequestContext` from `hono/aws-lambda` → `ApiGatewayRequestContextV2`, the type it was an alias of, with its uses (keeping the local name when it's aliased or the new name is taken). | |
| `migrateFile(root)` | All of the above for one file, skipping what `findUpgradeProblems` reports. | |
| `findUpgradeProblems(root)` | Lists the cases above, and `jsonT`, `showRoutes`, `routerName`, `handleEvent` or `req.cookie` on something the model can't tie to a handler's context or an app. | |
| `findRewriteWarnings(root)` | Lists the rewrites to review: each path-less `use()` the migration wrote a path into. | |
| `unique(changes)` | Each change once. | |

```ts
// before (3)
import { Hono } from "hono";
import { handle } from "hono/nextjs";
const app = new Hono().basePath("/api");
app.use(logger());
app.get("/feed", (c) => c.streamText(async (s) => s.write(c.req.cookie("user") ?? "")));
app.head("/feed", (c) => c.body(null));
app.get("/me", (c) => c.jsonT({ runtime: c.runtime, agent: c.req.headers.get("user-agent") }));
app.showRoutes();
export const GET = handle(app, "/api");

// after (4)
import { Hono } from "hono";
import { handle } from "hono/vercel";
import { streamText } from "hono/streaming";
import { getCookie } from "hono/cookie";
import { getRuntimeKey } from "hono/adapter";
import { showRoutes } from "hono/dev";
const app = new Hono().basePath("/api");
app.use("/", logger());
app.get("/feed", (c) => streamText(c, async (s) => s.write(getCookie(c, "user") ?? "")));
app.get("/me", (c) => c.json({ runtime: getRuntimeKey(), agent: c.req.raw.headers.get("user-agent") }));
showRoutes(app);
export const GET = handle(new Hono().route("/api", app));
```

## Path-less `use()`

A path-less `app.use(mw)` ran only on the app's current path in Hono 3 (`/`
at first, or the path of the call before it), and runs on every path in
Hono 4. The migration keeps 3's behavior and logs each one, with its file and
line, because widening auth or logging to every route without telling anyone
is the worse mistake. Most code written that way meant every path, so check
each warning and change it to `"*"` where that was meant.

The path written is relative to the app's base path, as `use()` paths are in
both majors, so a sub-app gets `"/"` as well:

```ts
// before (3): runs on /api only
const api = new Hono().basePath("/api");
api.use(auth());

// after (4): still /api only. use("/api", auth()) would run on /api/api.
const api = new Hono().basePath("/api");
api.use("/", auth());
```
