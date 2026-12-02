# jssg gaps the Solid model ran into

Things the model works around, or can't do, with today's public jssg APIs.
Each says what the model does instead.

## Lookups

- **A model can't make its own crawlable lookup.** `crawl()` only follows
  jssg's built-in lookups. "Uses of this signal's getter, through props and
  re-exports" is a natural lookup for Solid, but `usesOfState` has to walk
  `symbols().references` itself and stops at one hop.
- **No reference kind.** `references` gives nodes, so the model reads the
  parent to tell a call (`count()`), a pass (`value={count}`) and a write
  (`setCount(1)`) apart. A `{ node, kind: "call" | "read" | "write" }` shape
  would remove that guessing for every framework model.
- **`get()` is `undefined` for two different things.** A name nothing
  references and a node the analysis can't answer for look the same, so the
  model treats both as "no uses". Fine while analysis is always on in 2.1.
- **Unknown node kinds give a vague error.** A rule with a kind the grammar
  lacks (`jsx_fragment` in tsx) throws ``TypeError: `rule` is not configured
  correctly`` without naming the kind. Naming it would save every model
  author a bisect.

## Edits

- **Merging imports from two modules.** 2.0 folds `solid-js/store` into
  `solid-js`. `ensureImport` adds a name, but there's no way to say "move this
  import declaration's names into that one", so a file importing from both
  ends up with two `solid-js` imports. Valid, but untidy.
- **Inserting statements before a node needs a node.** Destructured props
  need new lines at the top of a function body; the model anchors on the
  first statement with `insertBefore`, and a component with an expression
  body has to be turned into a block first.

## Versions

- **No helper for "the major of package X for this file".** Every model
  repeats `packageOf` → `declaration` → `installed()` → `minVersion()`.
  A `dependencies().majorOf(file, "solid-js")` would make version handling
  one line and consistent across models.

## Where callback rules would help

The proposed community-declared callback rules (a model telling jssg "the
second argument of `createEffect` is called with the first's value") would
let `callGraph` and `dataflow` follow Solid's own plumbing:

- `createEffect(compute, apply)`: the value flows from `compute`'s return to
  `apply`'s first parameter.
- `createMemo(fn)`: the getter returns `fn`'s return value.
- `<For each={xs}>{(x) => ...}</For>`: `x` is an element of `xs`.
- `<Show when={v}>{(v) => ...}</Show>`: the child gets `v`'s value.
- `createResource(source, fetcher)`: `source`'s value reaches `fetcher`.

Today the model reads these shapes syntactically and doesn't depend on rules.
