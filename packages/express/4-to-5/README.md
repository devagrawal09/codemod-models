# @codemod-models/express-4-to-5

Migrates Express 4 code to Express 5. It reads the code with
`@codemod-models/express-4` and writes Express 5 paths with
`@codemod-models/express-5`.

```sh
codemod run .   # in this directory, against a project on Express 4
codemod run . --param queryParser=simple   # take Express 5's query parser
```

`workflow.ts` finds every package on Express 4 (by its lockfile's installed
version, else its range), reads every route and handler in them, rewrites each
file, bumps `express` to `^5.1.0` (and `@types/express` to `^5.0.0` where it's
declared), and returns what it left for a person, with file and line.

It runs in two passes because a handler often lives in another file than the
route that registers it: the first reads every file's registrations and
handlers, the second rewrites each file with what the first found.

## What it rewrites

| Express 4 | Express 5 |
| --- | --- |
| `app.get("*")`, `"/files/*"` | `"/{*splat}"`, `"/files/{*splat}"`, and the handler's `req.params[0]` reads become `req.params.splat?.join("/") ?? ""` (5 gives an array of segments) |
| `"/static/:file(*)"`, `":file(.*)"` | `"/static/{*file}"`, with `req.params.file` reads joined the same way |
| `"/:id?"`, `"/:pad/:rev?/export"` | `"{/:id}"`, `"/:pad{/:rev}/export"` |
| `"/:id(\\d+)"`, `"/:path*"`, `"/ab?cd"`, `"/(a\|b)"` | A RegExp matching exactly what Express 4 matched, with named groups for named params, so `req.params` keeps its keys (`new RegExp(...)` in TypeScript files whose tsconfig targets before ES2018) |
| `` `${base}/*` ``, `prefix + "/:id?"` | The static pieces of a computed path, each rewritten alone |
| `app.del()` | `app.delete()` |
| `app.param(":id", fn)` | `app.param("id", fn)` |
| `req.param("id", d)` | `req.params.id ?? req.body?.id ?? req.query.id ?? d` |
| `req.body.name` | `req.body?.name` (5 leaves `req.body` undefined when no parser ran), unless a `req.body &&` or `if (req.body)` guards it |
| `req.params.hasOwnProperty(k)` | `Object.hasOwn(req.params, k)` (5's `req.params` has no prototype) |
| `req.acceptsCharset()`, `acceptsEncoding()`, `acceptsLanguage()` | The plural names |
| `req.host` | `req.hostname` |
| `res.json(obj, 201)`, `res.send(404, msg)`, `res.jsonp(...)` | `res.status(201).json(obj)`, `res.status(404).send(msg)` |
| `res.send(204)` | `res.sendStatus(204)` |
| `res.redirect(url, 301)` | `res.redirect(301, url)` |
| `res.redirect("back")`, `res.location("back")` | `res.redirect(req.get("Referrer") \|\| "/")` |
| `res.sendfile(p)` | `res.sendFile(path.resolve(p))`, adding the `path` import |
| `express.urlencoded()` | `express.urlencoded({ extended: true })` |
| `app._router` | `app.router` |
| An app whose handlers read `req.query` | `app.set("query parser", "extended")`, keeping nested objects (`?a[b]=1`) |
| Handlers that write `req.query` | A middleware on their app or router that makes `req.query` a plain writable value again |

```js
// before (4)
const app = express();
app.use(express.urlencoded());
app.get("/files/*", (req, res) => res.sendfile(req.params[0]));
app.get("/users/:id(\\d+)", (req, res) => res.json(req.param("id"), 200));
app.del("/users/:id?", (req, res) => res.redirect("back"));

// after (5)
const path = require("path");
const app = express();
app.use(express.urlencoded({ extended: true }));
app.get("/files/{*splat}", (req, res) => res.sendFile(path.resolve(req.params.splat?.join("/") ?? "")));
app.get(/^\/users(?:\/(?<id>\d+))\/?$/i, (req, res) => res.status(200).json(req.params.id ?? req.body?.id ?? req.query.id));
app.delete("/users{/:id}", (req, res) => res.redirect(req.get("Referrer") || "/"));
```

A wildcard keeps its string form only when every handler on the route can be
followed: the migration follows `req` into the functions a handler passes it
to, across files. When a handler can't be followed, or reads `req.params`
whole, the path takes the RegExp form instead, which keeps `req.params[0]` as
Express 4 gave it.

## Left for a person

Listed in the returned `leftForYou`, with file and line:

- `app.param(fn)`, `express.query()`, `express.static.mime`.
- `req.param()` with a name that isn't a string or a name.
- Two-argument `res.send(a, b)` whose argument types it can't tell.
- A computed path piece with Express 4 syntax that needs a RegExp.
- `req.query` writes on an app or router it can't trace.

## Parameters

- `queryParser`: `"extended"` (default) keeps Express 4's parser on apps whose
  handlers read `req.query`, or on every app when a `(req, res)` function it
  can't see registered reads it. `"simple"` takes Express 5's default.

## Helpers

`src/index.ts` exports the passes so other workflows can compose them.

| Helper | Does |
| --- | --- |
| `gatherFile(root, { namedGroups })` | Pass one for a file: path edits, handler sites, which apps read and write `req.query`, and what's left for a person. |
| `migrateFile(root, gathered, options)` | Pass two for a file, from every file's gathered records: the changes for `commitChanges()` and what's left. |
| `migrateHandler(handler, pathName)` | The request and response rewrites for one handler. |
| `planPath(path, options)` | An Express 4 path's Express 5 form: the same, a new string with how each changed key is read, or the RegExp. |
| `regexpLiteral(path, options)`, `readExpression(params, read)`, `unchanged(path)` | The pieces `planPath` uses. |

## Results on open-source apps

| App | Time | Files | Left | Tests on Express 5.3.0 |
| --- | --- | --- | --- | --- |
| Express's own examples (4.x) | 3.5s | 9 | 0 | 108/108 (with the 2-line Content-Disposition change upstream made too) |
| Etherpad | 20s | 6 + package.json | 0 | mocha 735 passing, vitest 386, ts-check: same as on 4 |
| json-server 0.17 | 3.3s | 3 + package.json | 0 | 128 passed, 1 skipped: same as on 4 |
| Node-RED 5.0.10 | 57s | 31 + package.json | 0 | 3111 of 3114 passing; the 3 are should.js asserts on `req.params`, which has no prototype in 5 |

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
