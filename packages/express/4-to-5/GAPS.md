# jssg gaps the migration ran into

Gaps in reading Express code are in the models' GAPS.md ([4](../4/GAPS.md),
[5](../5/GAPS.md)).

## Workflow

- **No lookup from a handler to the route that registers it.** A wildcard
  route's handler in `controllers/files.js` must have its `req.params[0]`
  reads rewritten when `routes.js` changes the path. The workflow reads every
  file in one step and rewrites in a second, carrying handler sites and edits
  by file and offset between them. A "registered by" lookup (or a caller walk
  that counts "passed as an argument") would make it one step.
- **Step captures must be JSON.** The second step's callback can't close over
  a `Set` or nodes from the first, so it gets arrays of `{ file, start }` and
  finds nodes again by kind and range. `findAll` with an unknown kind throws
  (`function` in TypeScript), so the lookup is wrapped in `try`.
- **`codemod/files` works only inside a step.** Reading a tsconfig at module
  level fails with a clear error; `namedGroups()` is defined inside the
  `forEachFile` callback.
- **`dependencies()` skips package.json files under `node_modules/`.** Node-RED
  tracks its own packages in `packages/node_modules/`; their `express`
  declarations aren't listed, so the workflow bumps only the root. The models
  read the code there (see their GAPS.md); the nested manifests need their own
  bump.

## Edits

- **An edit on a node and a template over its parent overlap.** A wildcard
  read rewritten from the first pass (`req.params[0]`) and `sendfile`'s
  `path.resolve($PATH)` around the same node collide. The migration replaces
  the whole call with every argument as a hole, so the inner edit lands in the
  copy. Response rewrites with a status do the same.
- **`code()` reads `$` as a hole.** Literal text with a `$` (a RegExp source,
  `$parent.K`) goes through plain-string `replace()`.
- **`ensureImport` writes only `import` statements.** The `path` module for
  `sendFile` comes from the model's `ensureModule`, which writes a
  `require()` in CommonJS files.

## Types

- **No way to ask which TypeScript target a file compiles for.** `tsc`
  rejects RegExp literals with named groups before ES2018. The workflow walks
  up to the nearest tsconfig.json and reads `target` (without `extends`), and
  writes `new RegExp("...")` when it's older or missing.
- **No value types for untyped JavaScript.** `res.send(a, b)` with two
  arguments whose types aren't literals can't be ordered; it's listed for a
  person.

## Against Dot's batch 5 fixtures

On Codemod 2.2.1, `app-del-and-send` is the only exact source match out of 20. All workflow runs succeed. The specs check the whole tree (including the existing workflow's Express version bump), its manual-review output, and an unchanged second run on the bumped manifest. Dot did not bump the manifest. `expected.*` preserves Dot's output; `current.*` pins each source difference below.

| Fixture | Checked difference from Dot |
| --- | --- |
| `already-noted-or-regexp` | Rewrites the string wildcard to a regex, keeping the original TODO; Dot updates the TODO and keeps the string. The existing regex and ordinary path stay unchanged. |
| `array-string-paths` | Moves the optional segment and wildcard to brace syntax rather than flagging the array. |
| `chain-route-path` | Converts the character class path into a regex rather than flagging it. |
| `commonjs-named-router` | Rewrites the optional segment to brace syntax; Dot annotates it. Both move `send(200)`. |
| `explicit-content-type-and-dynamic-param` | Rewrites both numeric sends as `sendStatus`, including the explicitly JSON-typed payload and the already-statused `send(12)`. Expands a dynamic parameter key to three lookups. Only the spread call is reported. |
| `handlers-optional-and-shadowing` | Drops optional chaining from both migrated handler calls. The shadowed `res` stays untouched in both. |
| `nested-and-unknown-status` | Migrates nested `req.param` and `res.send` applications and uses `sendStatus(299)` even though Dot declines the unrecognized status. The fallback expression now runs only if earlier lookups are nullish. |
| `nested-app-initializer` | Changes `'*'` to `'/{*splat}'` rather than annotating the wildcard. |
| `payloads-and-code-lookalikes` | Converts `send(200, data)` to `status(200).send(data)` even though Dot leaves the unknown payload alone. Object/string payloads and the route-looking string remain untouched. |
| `reassigned-handler-bindings` | Still rewrites both handler parameters' APIs after the parameters have been reassigned to wrappers. Dot leaves them alone. |
| `request-fallback` | Uses a nullish chain rather than Dot's own-property check on params and eager evaluation of `defaultId()`; the fallback now runs only on a miss. |
| `shadowed-app` | Rewrites `del`, the wildcard and `send(404)` through an `app` parameter that shadows the Express instance. Dot leaves the parameter alone. |
| `typed-router` | Compiles the inline route regex into a named capture and expands `req.param` without Dot's eager fallback/own-property guard. Both move `send(201)`. |
| `unrelated-bindings` | Rewrites a route on `createNotExpress()` and its callback's send, despite no binding to Express. The separate `service()` request remains untouched. |
| `wildcard-complex-syntax-advice` | Compiles the wildcard with `.json` suffix into a regex instead of flagging it. |
| `wildcard-mixed-array` | Compiles four entries to regexes (including the already-named wildcard); Dot keeps the array and adds advice. |
| `wildcard-named-and-regexp-unchanged` | Treats already-named, braced, and quoted Express 5 wildcards as legacy regex input. The preexisting regex stays unchanged. Dot leaves the entire file alone. |
| `wildcard-notes-already-present` | Compiles both paths to regexes despite the existing TODOs and keeps the now-stale advice; Dot does not touch them. |
| `wildcard-root-and-prefix` | Compiles root and prefix wildcards to regexes rather than writing advice in source. |

### Existing specs failing on Codemod 2.2.1

These are not Dot fixtures. They also fail when run separately from the new suite; their assertions are unchanged.

- `app.test.ts`, **an app gets the query parser for a router it mounts whose handlers read req.query**: does not insert `app.set("query parser", "extended")` ahead of `app.use("/api", require("./api"))`.
- `paths.test.ts`, **a handler in another file gets its reads rewritten**: emits `/^\/files\/(.*)\/?$/i` instead of `"/files/{*splat}"`, and the handler still reads `req.params[0]`.
- `paths.test.ts`, **reads in a function the handler hands req to are rewritten**: emits `/^\/static(?:\/(?<file>(.*)))\/?$/i` instead of `"/static/{*file}"`, and the helper still reads `req.params.file` without an array join or empty-string fallback.
