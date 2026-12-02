# @codemod-models/express-4

An Express 4 model for jssg codemods: apps and routers, routes, middleware,
mounts and the whole route table across files, path syntax, handlers and what
they do with `req` and `res`, settings and servers. It knows Express 4 and
nothing else, and uses only public jssg APIs. It reads CommonJS
(`require("express")`, `module.exports`, `exports.x`) as well as ES modules.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { express } from "@codemod-models/express-4";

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
puts the file on Express 4 (the lockfile's installed version while the range
still accepts it, else the range's minimum). Otherwise it throws, naming the
file and the declared range. `express({ checkVersion: false })` skips the check.
Unknown options throw.

## Paths

`parsePath(path)` reads Express 4's path syntax (path-to-regexp 0.1) into
tokens, the way Express matches it:

| Written | Token |
| --- | --- |
| `/users` | `text` |
| `/:id`, `.:ext` | `param` with `prefix` `/` or `.` |
| `/:id?` | `param`, `optional` |
| `/:path*` | `param`, `repeat` (and optional) |
| `/:id(\\d+)` | `param` with `pattern` |
| `*` | `wildcard`, numbered from 0 (`req.params[0]`) |
| `/ab?cd`, `/(cd)?` | `optionalText` |
| `/(a\|b)`, `ab+cd` | `regex` |

A `:path*` param takes one segment into `req.params.path` and the rest into
the numbered key its `restIndex` names. `pathRegExp(path, options)` builds the
exact RegExp Express 4 matches a path with, and its `keys` in `req.params`
order (`{ end: false }` for `use()`, `strict` and `sensitive` for the app's
routing settings).

`isPlainPath(path)` says whether a path is only text and plain `:params`,
`pathParams(path)` lists the names `req.params` gets, and `joinPath(...parts)`
joins mount paths the way Express does.

```ts
parsePath("/files/:name.:ext?/*");
// [text "/files", param name, param ext (prefix ".", optional), text "/", wildcard 0]
```

## Read helpers

| Helper | Gives |
| --- | --- |
| `findApps(node)` | `express()` apps and `Router()`s, with `kind`, `nameNode`, `exportName` and the router's `optionsNode`. |
| `appOf(node)`, `appNodeOf(node)` | The app or router an expression evaluates to, across files. |
| `findRoutes(node)` | Every `http.METHODS` method, `all` and the deprecated `del`, on apps, routers and `route(path)`, with `method` (`DELETE` for `del`), `methodName`, `paths` (null when not static), `routeNode`, `handlerNode` (the last) and `middlewareNodes`. `app.get(name)` with one argument is a setting, not a route. |
| `findMiddleware(node)` | `use()` calls that add functions, with `path` (`/` when none) and `handlerNodes`. |
| `findMounts(node)` | Apps and routers passed to `use()`, with `subAppNode` resolved across files. |
| `findParams(node)` | `param()` calls, with `names` (no colon), `colon` for the deprecated `param(":id")`, and `names: null` for the deprecated `param(fn)`. |
| `findSettings(node)` | `set`, `get(name)`, `enable`, `disable`, `enabled`, `disabled`, `engine`. |
| `routeTable(app)` | Every route and middleware the app serves, through its mounts in any file, in registration order, with full paths and the `mountNodes` passed through. A router mounted twice is listed twice. |
| `findServers(node)` | `app.listen(...)` and `http.createServer(app)`. |
| `findHandlers(node)` | Functions Express calls with `req` and `res`: route handlers, middleware, error handlers (four parameters), `param()` callbacks, wherever they are defined (`router.get("/", users.list)` finds `exports.list` in `users.js`), and functions typed `Request`/`Response`, `RequestHandler` or `ErrorRequestHandler`. |
| `handlerOf(fn)`, `contextOf(node)` | The handler a function is; the innermost handler around a node. |
| `handlerFunction(arg)` | The function a handler argument evaluates to, in any workspace file. |
| `asHandler(fn, kind)` | A function as a handler of a kind, for a registration a workflow found in an earlier step. |
| `findRequestUses(handler)` | Uses of `req`: `member` (`params`, `query`, `param`, `host`...), `key` (`id`, or `0` for `req.params[0]`), `called`, `argNodes`, `written`. |
| `findResponses(handler)` | Calls through `res`, chains included, with `status` (from `status()` earlier in the chain, `sendStatus`, or an old two-argument form) and `bodyNode`. `legacyForm` reads the deprecated argument orders as Express 4 does: `res.json(obj, 201)`, `res.send(404, msg)`, `res.send(204)`, `res.redirect(url, 301)`. |
| `isBack(node)` | Whether a redirect target is `"back"`. |
| `apiOf`, `isApi` | Any Express export by name. |

```ts
const { findHandlers, findRequestUses, findResponses } = express();
// router.get("/:id", (req, res) => { const id = req.param("id"); res.json(404, { id }); });
const [handler] = findHandlers(root);           // { kind: "route", reqNode: req, resNode: res, ... }
findRequestUses(handler).map((u) => u.member);  // ["param"]
findResponses(handler)[0];                      // { method: "json", status: 404, legacyForm: "status, body", bodyNode: { id } }
```

## Edit helpers

They return edits and never commit; pass them to `commitChanges`. Each throws,
naming the file and position, where the edit isn't safe.

| Helper | Does |
| --- | --- |
| `setPath(record, path)` | Changes a route's, `use()`'s or mount's path, keeping its quote style; inserts one into a pathless `use()`. |
| `removeRoute(record)` | Removes the call's statement, or its link in a chain. |
| `addRoute(app, method, path, handler)` | Adds `app.<method>(path, handler)` after the app's last registration. Throws on a method Express 4 doesn't route. |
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
