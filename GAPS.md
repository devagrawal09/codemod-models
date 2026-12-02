# jssg gaps the Solid Router model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead. The Solid model's GAPS.md has the
lookup and version gaps both models share (no custom crawlable lookup, no
reference kind, no `majorOf` helper).

## Edits

- **`ensureImport` doesn't see names the same commit removes.** Turning
  `<Router>` into `const Router = createRouter(...)` wants the name `Router`,
  which the import being removed still holds, so `freshName` gives `Router2`.
  The model builds one import plan per file and frees dropped names itself.
- **Removing an import overlaps an insertion after it.** `remove(importStatement)`
  covers the line end, and `ensureImport` inserts there, so `commitChanges`
  throws "edits overlap". The model writes new import statements in place of
  the removed one instead of calling `ensureImport`.
- **`code` templates aren't indented to where they land.** A two-line
  template replacing an arrow body comes out unindented; the model writes the
  indentation into the template, which is only right at one depth.
- **Moving code to module scope needs a scope check.** There's no "is this
  name visible at the top of the file" query, so the model walks each
  identifier's definition to see if it sits inside a function.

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
