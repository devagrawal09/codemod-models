# jssg gaps the model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid models' GAPS.md has the gaps
all models share (no custom crawlable lookup, no reference kind, no helper for
a file's declared major).

## Lookups

- **Finding a store's hook calls means guessing which calls to resolve.**
  Resolving every call's callee would be slow, so `findSelectors` only resolves
  names that are imported from a workspace module or assigned a store in the
  file. A store reached through an object (`stores.bear(...)`) or a re-assigned
  variable is missed. A `uses of this store` lookup that jssg could crawl
  (store → hook → calls, across files) would replace the guess.
- **No value-shape analysis.** A selector's `result` (whether it returns a
  fresh object every call) is read from its own return expression
  syntactically; a selector that calls a helper is `unknown`. `dataflow`
  answering "can this expression return a new reference" would settle those.
- **No current file in a step.** The factory can't check the file's version
  when it is called, so each helper checks the file of the node it is given
  (once per file).

## Where callback rules would help

- `create(fn)`: `fn` is called with the store's `set`, `get` and API, and its
  result is the state; `useBear(selector)` calls `selector` with that state.
- Middlewares (`persist(fn, opts)`, `devtools`, `immer`, `subscribeWithSelector`)
  call `fn` with the same `set`/`get`, so state flows through them unchanged.
- `combine(initial, fn)`: the state is `initial` merged with `fn`'s result.
- `subscribe(listener)`: `listener` is called with the new and previous state.

Today the model reads these shapes syntactically and doesn't depend on rules.
