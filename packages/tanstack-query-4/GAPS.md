# jssg gaps hit by the TanStack Query 4 model

Found while building on codemod engine/2.1 (Dec 2). Each item says what the model does today.

## Callback rules and entry-point parameters

Places where declared callback rules or return-value models (the caller-walk proposal) would
replace hand-written resolution:

- **Query clients from a router context.** `loader: ({ context }) => context.queryClient.ensureQueryData(...)`
  gets its client from `createRouter({ context: { queryClient } })`. The model can't follow
  `context.queryClient` to the `new QueryClient()`, so these calls are found only as unresolved.
  A rule "the loader's first parameter's `context` is the router's `context` option" (from the
  router model) plus a caller walk would resolve them.
- **Clients passed as parameters or held on `this`.** `function prefetchTodos(qc: QueryClient)`,
  a class's `this.queryClient`, a context value. Same treatment: unresolved only. A rule
  "a parameter typed `QueryClient` is a client" needs types; a caller walk back to the argument
  would work without them.
- **Options passed through props or arguments.** `useQuery(props.options)` or a helper
  `useTodos(opts)` that spreads `opts` into `useQuery`. `optionsSourceOf` follows consts and
  functions that return `queryOptions()`, but not parameters. A caller walk would give the values
  each caller passes.
- **Custom hooks around queries.** `function useTodo(id) { return useQuery(todoOptions(id)) }` is
  found, but the hook's own callers aren't linked to the query. A return-value rule "calls of
  `useTodo` return that query's result" would let codemods follow `data` reads through it.
- **Callback parameters.** `select: (data) => ...`, `onSuccess: (data, variables, context) => ...`
  in mutations, `queryFn: ({ queryKey, signal, pageParam }) => ...`, and the positional
  `useQuery(key, fn)` whose `fn` gets the same context. Their values come from the
  query's own options. The model records the nodes; a callback rule per option would let a
  codemod rename a destructured key part or follow `context` from `onMutate` to `onError`.

## Edits

- **Replacing a range of arguments.** `toOptionsForm` replaces from the first argument to the last
  through an edit's byte offsets; ast-edit has no "replace these sibling nodes" helper.

- **`code()` adds a semicolon to a statement.** `toQueryOptions` strips it when the statement it
  inserts before has none.
- **`ensureImport()` merges into the existing import but writes `;` and single quotes for a new
  one.** The model leaves it; a formatter fixes it.
- **No "insert before this statement, with a blank line".** The model edits the inserted text to
  add one.
- **`insertAfter()` on an object property adds a line, not a list item.** `setOption` writes the
  comma and the new property as plain text, at the indentation of the last property.

## Not parsed

- `.vue` and `.svelte` files: jssg has no grammar that reads their `<script>` blocks.
