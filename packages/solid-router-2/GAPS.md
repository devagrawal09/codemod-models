# jssg gaps the Solid Router 2 model ran into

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

- A route's `preload` result reaches its `component` as `props.data`.
- `createRouter`'s `routes[].component` is rendered by the router, so it is
  called.
- `<Router>{(props) => ...}</Router>`: the render prop is called with the
  router's props.
- `query(fn, key)`: calling the result calls `fn` with the same arguments.

Today the model reads these shapes syntactically and doesn't depend on rules.
