# @codemod-models/express-5

An Express 5 model for jssg codemods: apps and routers, routes, middleware,
mounts and the whole route table across files, path syntax, handlers and what
they do with `req` and `res`, settings and servers. It knows Express 5 and
nothing else, and uses only public jssg APIs. It reads CommonJS
(`require("express")`, `module.exports`, `exports.x`) as well as ES modules.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { express } from "@codemod-models/express-5";

export default async function workflow() {
  await step(forEachFile({ language: "javascript", include: ["**/*.js"] }, (file) => {
    const root = parse(file).root();
    const { findApps, routeTable } = express();
    // Every route each app serves, through routers mounted from other files.
    for (const app of findApps(root).filter((a) => a.kind === "app")) {
      for (const r of routeTable(app)) console.log(r.kind, r.methods.join(","), r.paths?.join(",") ?? "(not static)");
    }
  }));
}
```

## How it recognizes Express

Through `require("express")` and imports from `express`, under any name: the
default (`express()`), its members (`express.Router()`, `express.json()`), and
destructured or named ones (`const { Router } = require("express")`). An app
is an `express()` call and a router an `express.Router()` / `Router()` call. A
name, a chain on it (`express().use(log)`), an assignment chain
(`var app = module.exports = express()`), a variable declared empty and
assigned later (`let app; before(() => { app = express(); })`), a `require()`
or import of a module exporting it, a function returning it (`createApp()`,
or `util.createApp()` exported from another file), or a parameter typed
`Express`, `Application`, `Router` or `IRouter` all lead back to it. Relative
`require()`s are followed under `node_modules/` too, for projects that keep
their own packages there.

`express({ inferApps: true })` also reads registrations on receivers it can't
trace (an untyped `app` parameter, `args.app`, `RED.httpAdmin`) when the call
has Express's shape: a path starting with `/` (or `*`) and a `(req, res)`
handler for routes, a `/` path or a middleware for `use()`, a name and a
four-parameter callback for `param()`. `cache.get("key", (err, v) => ...)` is
not a route. Their `appNode` is null.

## Version check

Each helper first checks that the nearest `package.json` declaring `express`
puts the file on Express 5 (the lockfile's installed version while the range
still accepts it, else the range's minimum). Otherwise it throws, naming the
file and the declared range. `express({ checkVersion: false })` skips the check.
Unknown options throw.

## Paths

`parsePath(path)` reads Express 5's path syntax (path-to-regexp 8) into
tokens, and throws where Express 5 would throw when the route is added:

| Written | Token |
| --- | --- |
| `/users` | `text` (unescaped: `\\:` is `:`) |
| `/:id`, `/:"user-id"` | `param`: one segment, a string in `req.params` |
| `/*rest` | `wildcard`: one or more segments, an array in `req.params` |
| `{/:id}` | `group`: optional, and groups nest |
| `?`, `+`, `(`, `)`, `[`, `]`, `!`, a nameless `:` or `*` | throws |

`formatPath(tokens)` writes tokens back, escaping text and quoting names that
aren't identifiers. `pathParams(path)` lists the `req.params` names with
`optional` and `wildcard` marked, `isPlainPath(path)` says whether a path is
only text and `:params`, and `joinPath(...parts)` joins mount paths the way
Express does. A RegExp path is matched as written: its named groups are
`req.params`.

```ts
formatPath([{ type: "text", value: "/files" }, { type: "group", tokens: [{ type: "text", value: "/" }, { type: "wildcard", name: "rest" }] }]);
// "/files{/*rest}"
```

## Read helpers

| Helper | Gives |
| --- | --- |
| `findApps(node)` | `express()` apps and `Router()`s, with `kind`, `nameNode`, `exportName` and the router's `optionsNode`. |
| `appOf(node)`, `appNodeOf(node)` | The app or router an expression evaluates to, across files. |
| `findRoutes(node)` | Every `http.METHODS` method and `all`, on apps, routers and `route(path)`, with `method`, `methodName`, `paths` (null when not static), `routeNode`, `handlerNode` (the last) and `middlewareNodes`. `app.get(name)` with one argument is a setting, not a route. |
| `findMiddleware(node)` | `use()` calls that add functions, with `path` (`/` when none) and `handlerNodes`. |
| `findMounts(node)` | Apps and routers passed to `use()`, with `subAppNode` resolved across files. |
| `findParams(node)` | `param(name, fn)` calls, with `names` as written. |
| `findSettings(node)` | `set`, `get(name)`, `enable`, `disable`, `enabled`, `disabled`, `engine`. |
| `routeTable(app)` | Every route and middleware the app serves, through its mounts in any file, in registration order, with full paths and the `mountNodes` passed through. A router mounted twice is listed twice. |
| `findServers(node)` | `app.listen(...)` and `http.createServer(app)`. |
| `findHandlers(node)` | Functions Express calls with `req` and `res`: route handlers, middleware, error handlers (four parameters), `param()` callbacks, wherever they are defined (`router.get("/", users.list)` finds `exports.list` in `users.js`), and functions typed `Request`/`Response`, `RequestHandler` or `ErrorRequestHandler`. `async` marks async ones, whose rejections Express 5 passes to the error handlers. |
| `handlerOf(fn)`, `contextOf(node)` | The handler a function is; the innermost handler around a node. |
| `handlerFunction(arg)` | The function a handler argument evaluates to, in any workspace file. |
| `asHandler(fn, kind)` | A function as a handler of a kind, for a registration a workflow found in an earlier step. |
| `findRequestUses(handler)` | Uses of `req`: `member` (`params`, `query`, `body`, `get`, `hostname`...), `key` (`id`), `called`, `argNodes`, `written`. |
| `findResponses(handler)` | Calls through `res`, chains included, with `status` (from `status()` earlier in the chain, `sendStatus`, or `redirect(status, url)`) and `bodyNode` (the body, the URL, or the file). |
| `apiOf`, `isApi` | Any Express export by name. |

```ts
const { findHandlers, findRequestUses, findResponses } = express();
// router.get("/:id", async (req, res) => { const id = req.params.id; res.status(404).json({ id }); });
const [handler] = findHandlers(root);           // { kind: "route", async: true, reqNode: req, resNode: res, ... }
findRequestUses(handler).map((u) => [u.member, u.key]);  // [["params", "id"]]
findResponses(handler).at(-1);                  // { method: "json", status: 404, bodyNode: { id } }
```

## Edit helpers

They return edits and never commit; pass them to `commitChanges`. Each throws,
naming the file and position, where the edit isn't safe.

| Helper | Does |
| --- | --- |
| `setPath(record, path)` | Changes a route's, `use()`'s or mount's path, keeping its quote style; inserts one into a pathless `use()`. Throws on a path Express 5 can't parse. |
| `removeRoute(record)` | Removes the call's statement, or its link in a chain. |
| `addRoute(app, method, path, handler)` | Adds `app.<method>(path, handler)` after the app's last registration. Throws on a method Express 5 doesn't route. |
| `addMiddleware(app, handler, path?)` | Adds `app.use(...)` right after the app is created, before its routes. |
| `addMount(app, path, module, local)` | Requires (CommonJS) or imports the module's router and mounts it. |
| `ensureModule(node, module, local, name?)` | The local name for a module's export, adding a `require()` or import when missing. |

```js
// before
const app = express();
app.get("/a", a);
// after addMount(app, "/users", "./users", "users")
const users = require("./users");
const app = express();
app.get("/a", a);
app.use("/users", users);
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
