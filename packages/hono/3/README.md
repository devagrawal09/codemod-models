# @codemod-models/hono-3

A Hono 3 model for jssg codemods: apps, routes, middleware, mounts and the
whole route table across files, handlers and what they do with their context,
responses, RPC clients and how apps are served. It knows Hono 3 and nothing
else, and uses only public jssg APIs.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { hono } from "@codemod-models/hono-3";

export default async function workflow() {
  await step(forEachFile({ language: "typescript", include: ["src/**/*.ts"] }, (file) => {
    const root = parse(file).root();
    const { findApps, routeTable } = hono();
    // Every route each exported app serves, through route() mounts in other files.
    for (const app of findApps(root).filter((a) => a.exportName)) {
      for (const r of routeTable(app)) console.log(r.kind, r.methods.join(","), r.paths?.join(",") ?? "(not static)");
    }
  }));
}
```

## How it recognizes Hono

Only through named imports from `hono` and its entry points (`hono/factory`,
`hono/validator`, `hono/http-exception`, `hono/client`, `hono/streaming`,
`hono/nextjs`, `hono/vercel`, ...), aliased or as a namespace. An app is a `new Hono()`
expression; a name, a chain on it (`.basePath("/api")`), an import of it from
another file, or a parameter typed `Hono` all lead back to it.

## Version check

Each helper first checks that the nearest `package.json` declaring `hono` puts
the file on Hono 3 (the lockfile's installed version while the range still
accepts it, else the range's minimum). Otherwise it throws, naming the file and
the declared range. `hono({ checkVersion: false })` skips the check. Unknown
options throw.

## How paths are worked out

The model follows Hono 3's own rules, so a path it reports is the path Hono
registers:

- A route call without a path reuses the app's last path:
  `app.get("/posts", list).post(create)` registers `POST /posts`.
- `use(handler)` with no path also reuses it, `"/"` at first, so
  `app.use(logger())` on a new app runs for `/` only; `app.use("*", logger())`
  runs for every path.
- `head()` registers nothing: GET routes answer HEAD requests.
- `basePath("/api")`, and `route("/api")` without an app, make a new app
  sharing the routes, with its base merged.
- `route("/v1", sub)` copies `sub`'s routes when it runs, so routes added to
  `sub` after the mount in the same module are not served there.
- `mount("/legacy", fetch)` serves `ALL /legacy/*`.

`mergePath` is Hono's own path join.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findApps(node)` | `new Hono()` apps, with `nameNode`, `exportName`, `basePath`, `envTypeNode` (`Hono<Env>`) and `optionsNode`. |
| `appOf(node)` | The app an expression evaluates to, across files. |
| `findRoutes(node)` | `get`...`patch`, `all` and `on` calls, with `methods`, `paths`, `pathNode` (null when reused), `basePath`, `fullPaths`, `handlerNode` (the last) and `middlewareNodes`. |
| `findMiddleware(node)` | `use()` calls, with `path`, `fullPath` and `handlerNodes`. |
| `findMounts(node)` | `route()` (with `subAppNode`, resolved across files) and `mount()` calls. |
| `findErrorHandlers(node)` | `onError()` and `notFound()`. |
| `findAppUses(node)` | The app's other members: `head()`, `route(path)` without an app, `showRoutes()`, `routerName`, `handleEvent(event)`, `fetch`, `request()`, `fire()`, with `callNode` and `argNodes`. |
| `routeTable(app)` | Every route and middleware the app serves, through its mounts in any file, with full paths and the `mountNodes` passed through. |
| `mountsLookup(apps)` | App → mounted apps (`{ path, site }`), to `crawl()`. |
| `findHandlers(node)` | Functions Hono calls with a Context: route handlers and middleware (where written, or by name), `onError` (`(err, c)`), `notFound`, `createMiddleware`, `createFactory().createHandlers`, `validator` callbacks (`(value, c)`), functions with a parameter typed `Context`. |
| `handlerOf(fn)`, `contextOf(node)` | The handler a function is; the innermost handler around a node. |
| `findContextUses(handler)` | Uses of its context: `member` is `json`, `req.param`, `req.cookie`, `var.user`, `env.DB`, `cookie`, `runtime`...; `called`, `argNodes`; `member: null` when `c` is passed on. |
| `findResponses(node)` | `c.json`, `c.text`, `c.html`, `c.body`, `c.redirect`, `c.notFound`, `c.newResponse`, `c.jsonT`, `c.stream`, `c.streamText` and `hono/streaming`'s `stream`/`streamText`/`streamSSE`, with `status` (null when not given, except 302 for `redirect` and 404 for `notFound`) and `bodyNode`. |
| `findValidators(node)` | `validator(target, fn)` calls. |
| `findHttpExceptions(node)` | `new HTTPException(status, options)`. |
| `findClients(node)` | `hc<AppType>(url)` clients, with the app their type names (through `typeof` and type aliases imported from other files). |
| `findClientCalls(node)` | `client.posts[":id"].$get(...)`, with `method` and `path`. |
| `routeOf(call)` | The route table entry a client call reaches, or null. |
| `findAdapters(node)` | `handle(app)` from a platform adapter (`ADAPTERS`), with `pathNode` for the sub path `hono/nextjs` and `hono/cloudflare-pages` take (`handle(app, "/api")`), `export default app`, and `app.fetch` passed on. |
| `findApiCalls`, `apiOf`, `isApi` | Any Hono export by name. |

```ts
const { findRoutes, findHandlers, findContextUses, findResponses } = hono();
// app.get("/posts/:id", async (c) => { const id = c.req.param("id"); return c.json(await load(id), 200); });
const [route] = findRoutes(root);       // { methods: ["GET"], paths: ["/posts/:id"], fullPaths: ["/api/posts/:id"], ... }
const [handler] = findHandlers(root);   // { kind: "handler", contextNode: c, ... }
findContextUses(handler).map((u) => u.member); // ["req.param", "json"]
findResponses(root)[0];                 // { kind: "json", status: 200, bodyNode: await load(id) }
```

## Edit helpers

They return edits and never commit; pass them to `commitChanges`. Each throws,
naming the file and position, where the edit isn't safe.

| Helper | Does |
| --- | --- |
| `setPath(record, path)` | Changes a route's, `use()`'s or `route()`'s path, keeping the quote style. Throws when the call has no path of its own or registers an array. |
| `removeRoute(record)` | Removes the call's statement, or its link in a chain. Throws when the next call in the chain reuses its path. |
| `addRoute(app, { method, path, handler })` | Adds `app.get(...)` after the app's last call (`on("PURGE", ...)` for other methods). |
| `addMiddleware(app, { path?, handler })` | Adds `use(path, handler)` (`"*"` by default) before the app's routes: chained onto `new Hono()` when the routes are chained, else right after the declaration. |
| `addMount(app, { path, from, name? })` | Imports another module's app and adds `app.route(path, sub)`. |

```ts
// before
const app = new Hono().get("/a", a).post("/b", b);
// after removeRoute(findRoutes(root)[0])
const app = new Hono().post("/b", b);
// after addMiddleware(app, { handler: code("logger()") }) instead
const app = new Hono().use("*", logger()).get("/a", a).post("/b", b);
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
