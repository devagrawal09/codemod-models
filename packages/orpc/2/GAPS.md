# jssg gaps hit by the oRPC 2 model

Found while building on codemod engine/2.1 (Dec 2). Each item says what the model does today.

- **`code("key: value")` parses as a labeled statement.** Renaming a shorthand router key
  (`{ find }` → `{ lookup: find }`) can't use `code()`; the model passes plain text. jssg would
  need `code()` to parse in the place it replaces (an object property here).
- **Return types aren't followed.** A client typed by a type argument (`createORPCClient<RouterClient<AppRouter>>(link)`)
  works, one from a helper (`const client = makeClient()`) doesn't: it has no router unless the model can see a type
  annotation, a type argument or the router argument. Types (`types()`) on 2.1 would give
  `RouterClient<…>` for any expression; the model reads the syntax only.
- **Type aliases are resolved by hand.** `RouterClient<AppRouter>` → `type AppRouter = typeof appRouter`
  is walked with `symbols().definition` on the import plus a search for the alias in the defining
  file, and `typeof router` with `router` imported (`import type { router }`) gets no definition
  from the name inside `typeof`, so the model resolves the import specifier instead. A
  `definition` that worked on `type_identifier` nodes and names inside `typeof` would replace both.
- **`ensureImport` adds a semicolon in a file without them.** `setRoute` adds
  `import { openapi } from '@orpc/openapi';` to a file whose imports have no semicolons. jssg
  would need `ensureImport` to follow the file's semicolon style, as `code()` does.
- **Lazy routers are parsed by hand.** `os.lazy(() => import('./admin'))` is resolved with
  `symbols().resolveModule` and `files.read` + `parse`, then the module's `export default`.
  jssg could expose "the module a dynamic import loads" as a node.
- **Every identifier is a client candidate.** `findClientCalls` asks for each member-object
  identifier's definition, since a client can come from any file. `join` on the client's name
  would be cheaper if jssg could join on "resolves to a declaration whose value is a call of X".
- **`returnedExpression` needs one return.** Procedure factories with several `return`s
  (`if (x) return a; return b`) aren't followed; jssg's dataflow could give all returned values.

## Callback rules and entry-point parameters

Places where declared callback rules or return-value models (the caller-walk proposal) would
replace hand-written resolution:

- **Handler and middleware options.** `.handler(({ input, context, errors }) => ...)`: `input` is
  the procedure's input schema's output, `context` is the builder's context after middleware, and
  `errors` is the map `.errors()` built. The model finds `errors.CODE()` by the destructured name
  only; a rule "argument 0 of the handler is `{ input, context, errors, path, procedure, signal }`"
  would let codemods follow `input.id` back to the schema and `context.user` back to the
  middleware that set it.
- **`done({ output })` and `next({ context })` in middleware.** What a middleware adds to the context flows into later
  middleware and the handler. A rule "the value passed to `next` merges into the next callback's
  `context`" would link them.
- **Procedure factories with parameters.** `createProtectedProcedure(limit)` returns a builder
  built from `limit`; the model follows the returned chain but not which `limit` each caller
  passes. A caller walk would give the values.
- **Clients passed around.** A client received as a parameter or held in React context
  (`const client = useORPC()`) has no router; a rule for the provider's `value` would resolve it.
