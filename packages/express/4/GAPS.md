# jssg gaps the model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead.

## CommonJS

Most Express code is CommonJS, and jssg's lookups are built around ES modules.

- **`symbols().definition` stops at a `require()`.** For
  `const users = require("./users")`, the definition of `users` is its own
  declarator. The model follows `symbols().imports` (which does list `require`
  edges, with the target program) and reads the target's exports itself.
- **`resolveExport()` returns null for CommonJS modules.** The model reads
  `module.exports = ...`, `exports.x = ...`, `module.exports.x = ...` and
  `module.exports = { x }` by hand, and gives up on exports built in loops or
  through `Object.assign`.
- **No definition for members.** `definition` of `users.list` is undefined. The
  model resolves `users` to a module, then `list` among its exports. Object
  members (`const ctrl = { list() {} }`) are read the same way.
- **`ensureImport` writes only `import` statements.** `ensureModule` adds a
  `const x = require("...")` itself in CommonJS files, after the last require.

## Lookups

- **The import graph leaves out everything under `node_modules/`**, a
  project's own tracked packages included (Node-RED keeps its sources in
  `packages/node_modules/`). For a relative `require()` from such a file the
  model reads and parses the target itself with `codemod/files`.

- **No reverse lookup from a function to where it is registered.** A handler
  in `controllers/users.js` doesn't know it is passed to `router.get` in
  `routes.js`. `findHandlers(node)` starts from registrations and resolves
  their arguments, so a migration that edits handlers gathers them first (step
  one) and edits each file after (step two). A function-to-callers lookup that
  includes "passed as an argument to" would make this one step.
- **Apps passed to functions.** Routes registered in `register(app)` are found
  when the parameter is typed `Express`, `Application` or `Router`. An untyped
  parameter needs walking the callers for every function the app is passed to;
  the proposed caller walk would answer it.
- **`use()` decides by type at runtime.** Express treats `use()`'s first
  argument as a path when it isn't a function. The model reads strings, RegExps
  and arrays of them as paths, and an unreadable name before a router as its
  path (`app.use(config.prefix, router)`); anything else is a handler.
- **No value-shape analysis.** A status is read when it is a literal or a const
  holding one, and the deprecated argument orders are read from what each
  argument is by its syntax; two arguments of unknown type are `"unknown"`.
