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
