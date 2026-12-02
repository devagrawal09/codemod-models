# @codemod-models/solid-1-to-2

Migrates SolidJS 1 code to Solid 2. It is a codemod package: `workflow.ts`
runs the whole migration, and `src/` exports the helpers it is built from, so
other workflows can compose them. Helpers read with `@codemod-models/solid-1` and
write with `@codemod-models/solid-2`; the two models don't know about each other.

```bash
codemod run @codemod-models/solid-1-to-2   # or, from a checkout: codemod run migrations/solid-1-to-2
```

## The workflow

It migrates every `.ts`, `.tsx`, `.js` and `.jsx` file whose package declares
`solid-js`, before or after the version bump (it reads with
`solid({ checkVersion: false })`), in five steps:

1. **Rewrite Solid 1 APIs**: `<Index>`, `<ErrorBoundary>` fallbacks,
   `.Provider`s, `classList`, `use:` directives, `produce()`, store path
   setters, `splitProps`, `createResource`.
2. **Split effects**: `createEffect(on(deps, fn))` → `createEffect(deps, fn)`;
   a one-function `createEffect` → `createTrackedEffect`.
3. **Inline `batch()`**, with a `flush()` after it.
4. **Move modules and rename exports**: `solid-js/web` → `@solidjs/web`,
   `Suspense` → `Loading`, `onMount` → `onSettled`...
5. **Drop imports Solid 2 removed** that nothing uses any more.

A site a helper can't rewrite safely (an effect with no `on()` to split, a
store setter whose value may or may not be an object, `user.loading` on a
resource...) stays as it was, and the step's outputs list it by
`file:line:col` with the reason. Step 5 also lists removed exports a file still
uses (`createComputed`, `createMutable`...). It doesn't touch `package.json`:
bump `solid-js` and add `@solidjs/web` yourself.

## Helpers

Each returns changes for `commitChanges()` and never commits. Each throws,
naming `file:line:col`, when it can't rewrite safely. The records they take
come from `@codemod-models/solid-1`:

```ts
import { solid as solid1 } from "@codemod-models/solid-1";
import { migrateIndex } from "@codemod-models/solid-1-to-2";

const changes = solid1().findControlFlow(root).filter((f) => f.api === "Index").flatMap(migrateIndex);
```

| Helper | Before | After |
| --- | --- | --- |
| `migrateImports(root)` | `import { render } from "solid-js/web"`, `Suspense`, `mergeProps`, `onMount(() => x)` | `@solidjs/web`, `Loading`, `merge`, `onSettled(() => { x; })` |
| `migrateIndex(flow)` | `<Index each={rows()}>` | `<For each={rows()} keyed={false}>` |
| `migrateErrorBoundaryFallback(flow)` | `fallback={(err) => err.message}` | `err().message` |
| `migrateProvider(provider)` | `<Theme.Provider value>` | `<Theme value>` |
| `migrateClassList(attr)` | `class="card" classList={{ active: on() }}` | `class={["card", { active: on() }]}` |
| `migrateDirectiveUse(use)` | `use:tooltip={opts}` | `ref={tooltip(() => opts)}` |
| `migrateEffect(effect)` | `createEffect(on(id, fn))` | `createEffect(id, fn)` |
| `toTrackedEffect(effect)` | `createEffect(() => log(a()))` | `createTrackedEffect(() => log(a()))` |
| `migrateBatch(call)` | `batch(() => { a(); b(); })` | `a(); b(); flush();` |
| `migrateProduce(call)` | `setStore(produce(fn))` | `setStore(fn)` |
| `migrateStoreSetter(write, state)` | `setStore("user", "name", "B")` | `setStore((s) => { s.user.name = "B"; })` |
| `migrateSplitProps(call)` | `const [local, others] = splitProps(props, ["label"])` | `const others = omit(props, "label")`, `local.x` → `props.x` |
| `migrateResource(state)` | `createResource(id, fetchUser)` | async `createMemo`, `refetch()` → `refresh()`, `.latest` → `latest()` |
| `findDroppedImports(root)`, `removeDroppedImports(root)` | `import { batch, flush } from "solid-js"` with `batch` unused | `import { flush } from "solid-js"` |

`RENAMED`, `MOVED_MODULES` and `REMOVED` list what 2.0 renamed, moved and
removed, with the helper (if any) for each removed export.

Destructured props aren't a version change: each model has its own
`migrateDestructuredProps`.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

Each helper spec runs a callback through the real engine with
`codemod/testing`; `tests/workflow.test.ts` runs the whole workflow on a small
app.
