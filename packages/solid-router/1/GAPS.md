# jssg gaps the Solid Router 1 model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid model's GAPS.md has the
lookup and version gaps both models share (no custom crawlable lookup, no
reference kind, no `majorOf` helper).

- **No current file inside a step.** The factory can't check the file's
  version when it's called, so every helper checks the file of the node it
  gets (cached per file).

## Where callback rules would help

With community-declared callback rules the model could tell `callGraph` and
`dataflow`:

- A route's `preload` (or `load`) result reaches its `component` as `props.data`.
- `<Router root={App}>`: the router renders `App` with the matched route as
  `props.children`.
- `query(fn, key)` and `cache(fn, key)`: calling the result calls `fn` with
  the same arguments.

Today the model reads these shapes syntactically and doesn't depend on rules.
