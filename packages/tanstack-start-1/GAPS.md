# jssg gaps hit by the TanStack Start model

Found while building on codemod engine/2.1 (Dec 2). Each item says what the model does today. Gaps
the Router model already lists (step-only modules, `tsr generate` as a shell step, inserting an
object property) apply here too and aren't repeated.

## Callback rules and entry-point parameters

Places where declared callback rules or return-value models (the caller-walk proposal) would
replace hand-written resolution:

- **Server function calls.** `getPosts({ data })` is resolved by walking `symbols().definition`
  from the callee to its declarator and checking that the value is a `createServerFn()` chain. A
  server function passed as an argument (`useQuery({ queryFn: getPosts })`, `prefetch(getPosts)`)
  or through an object (`api.getPosts`) isn't seen as called. A rule "the value of a
  `createServerFn()` chain is a callable server function" would let callers be found the same way
  for every path.
- **`useServerFn()` results.** `const run = useServerFn(getPosts); run({ data })` is handled by
  one extra hop. A rule "`useServerFn(fn)` returns `fn`'s call signature" would cover destructured
  or passed-down results, which are missed now.
- **Handler and middleware parameters.** `.handler(({ data, context }) => ...)` gets `data` from
  the validator and `context` from the middleware chain; `.server(({ next, context }) => ...)` in
  a middleware gets `context` from the middleware before it. The model records the nodes only. A
  rule "the first parameter of a Start builder's callback is that chain's context" would let a
  codemod rename a context field or a `data` property everywhere it is read.
- **Server route handler parameters.** `GET: ({ request, params }) => ...` gets `params` from the
  route's path. Same as the Router's loaders: a callback rule would let `moveRoute` rename params
  inside handlers.
- **Validator adapters.** `.validator(zodValidator(schema))`, a Valibot schema or a plain
  function. The data type comes from another library; the model records the node only. A
  community rule from the zod model could give the shape.
- **Middleware in arrays.** `middleware: [auth, logger]` names middleware by identifier; following
  each to its `createMiddleware()` chain is the same walk as server function calls. The model
  returns the array node and leaves resolution to `symbols()`.

## Edits

- **`remove()` on a statement leaves a doubled blank line.** It takes the statement's own lines,
  so a statement with blank lines above and below leaves both. The model widens the edit by one
  newline, through the edit's byte offsets.
- **`ensureImport()` and removing the last import collide.** `ensureImport()` inserts after the
  last import; when the change also removes that import (`createServerFileRoute` going away),
  the two edits overlap and `commitChanges()` throws. The model replaces the old import with the
  new one instead. An ensureImport option to anchor elsewhere, or `commitChanges()` accepting an
  insertion at the edge of a removed range, would fix it.
- **`ensureImport()` doesn't follow the file's semicolon style.** It writes `;` in a file without
  semicolons. The model leaves it; a formatter fixes it.
- **Replacing a declaration with `code()` adds a semicolon.** To keep the file's style the model
  replaces the declarator's name and value separately instead of the statement.
- **No way to say "insert after this statement, with a blank line".** `insertAfter()` puts the
  statement on the next line; the model edits the inserted text to add a blank line.

## Not covered

- `registerGlobalMiddleware()` to `createStart({ requestMiddleware, functionMiddleware })`
  (1.132): the start entry file may not exist yet, and creating it means choosing where it goes.
- Moving a vinxi-era app's files (`app/` to `src/`) and rewriting `app.config.ts` into a vite
  config: a one-off migration the model could support with `moveFile`, not done yet.
- Handlers built with a function, as above.
- The tree footer before 1.132.
