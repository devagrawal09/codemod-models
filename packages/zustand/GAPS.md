# jssg gaps the Zustand model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid model's GAPS.md has the gaps
all models share (no custom crawlable lookup, no reference kind, no `majorOf`
helper).

## Lookups

- **Finding a store's hook calls means guessing which calls to resolve.**
  Resolving every call's callee would be slow, so `findSelectors` only resolves
  names that are imported from a workspace module or assigned a store in the
  file. A store reached through an object (`stores.bear(...)`) or a re-assigned
  variable is missed. A `uses of this store` lookup that jssg could crawl
  (store → hook → calls, across files) would replace the guess.
- **No value-shape analysis.** Whether a selector returns a fresh object every
  call decides whether Zustand 5 loops. The model reads the selector's own
  return expression syntactically; a selector that calls a helper is
  `unknown`. `dataflow` answering "can this expression return a new
  reference" would settle those.

## Edits

- **`code()` can't stand for an argument list.** Wrapping an argument in
  `useShallow(...)` while dropping the next argument wanted a replacement for
  the `arguments` node, but `code("($A)")` parses as a parenthesized
  expression and is refused. The model replaces the whole call instead.
- **Import rewrites collide.** Default-to-named rewrites, dropped names and
  added names all touch the same statements, and separate edits overlap. The
  model builds one plan per file and rewrites each changed statement whole
  (the Solid Router model does the same).

## Where callback rules would help

- `create(fn)`: `fn` is called with the store's `set`, `get` and API, and its
  result is the state; `useBear(selector)` calls `selector` with that state.
- Middlewares (`persist(fn, opts)`, `devtools`, `immer`, `subscribeWithSelector`)
  call `fn` with the same `set`/`get`, so state flows through them unchanged.
- `combine(initial, fn)`: the state is `initial` merged with `fn`'s result.
- `subscribe(listener)`: `listener` is called with the new and previous state.

Today the model reads these shapes syntactically and doesn't depend on rules.
