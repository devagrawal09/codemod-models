# @jssg-models/solid

A Solid model for jssg codemods: find Solid's state, effects, components and
control flow in a file, and rewrite Solid 1.x code into 2.0. It knows Solid and
nothing else, and uses only public jssg APIs.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { solid } from "@jssg-models/solid";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.tsx"] }, (file) => {
    const root = parse(file).root();
    const m = solid();
    commitChanges([
      ...m.migrateImports(root),
      ...m.findControlFlow(root).filter((f) => f.api === "Index").flatMap(m.migrateIndex),
      ...m.findEffects(root).filter((e) => e.onNode).flatMap(m.migrateEffect),
    ]);
  }));
}
```

## How it recognizes Solid

Only through imports. `createSignal` is Solid's when its local binding comes
from `solid-js` (named, aliased or namespace import), or from a workspace file
that re-exports it. A local function with the same name, or a parameter that
shadows the import, is not Solid.

## Versions

`solid()` reads the major (1 or 2) from the nearest `package.json` that
declares `solid-js`, per file, so a monorepo with both works. It uses the
installed version when there is one, else the range's minimum. Pass
`solid({ version: 1 })` to skip detection. Detection throws, naming the file,
when no `package.json` declares `solid-js`.

## Read helpers (1.x and 2.0)

| Helper | Gives |
| --- | --- |
| `apiOf(node)`, `isApi(node, name)` | Which Solid export a node refers to |
| `findApiCalls(node, names)`, `findApiElements(node, names)`, `findApiUses(node, name)` | Calls, JSX elements, any use |
| `findState(node)`, `stateOf(node)` | Signals, memos, stores, resources, projections… with getter, setter and actions nodes |
| `usesOfState(state)` | Each use as `read`, `write` or `pass` |
| `findEffects(node)` | Effects with `computeNode`, `applyNode`, and `onNode` for 1.x `on()` |
| `findLifecycle(node)` | `onMount`/`onSettled`/`onCleanup` |
| `findComponents(node)`, `componentOf(node)` | Components: capitalized functions that return JSX |
| `findPropReads(component)` | `props.x` and destructured props |
| `findControlFlow(node)` | `<For>`, `<Show>`, `<Index>`… with attributes and the function child |
| `findContexts(node)`, `findProviders(context)` | Contexts and their providers, across files |
| `findDirectiveUses(node)`, `findClassLists(node)` | `use:` directives and `classList` |
| `majorOf(node)`, `moduleFor(node, name)`, `ensureSolidImport(node, name)` | The file's major and import helpers |

## Edit helpers (1.x → 2.0)

Each returns changes for `commitChanges()` and never commits. Each throws,
naming `file:line:col`, when it can't rewrite safely, so a codemod can catch it
and leave a note instead of guessing.

| Helper | Before | After |
| --- | --- | --- |
| `migrateImports(root)` | `import { render } from "solid-js/web"`, `Suspense`, `mergeProps`, `onMount` | `@solidjs/web`, `Loading`, `merge`, `onSettled` with a block body |
| `migrateIndex(flow)` | `<Index each={rows()}>` | `<For each={rows()} keyed={false}>` |
| `migrateErrorBoundaryFallback(flow)` | `fallback={(err) => err.message}` | `err().message` |
| `migrateProvider(provider)` | `<Theme.Provider value>` | `<Theme value>` |
| `migrateClassList(el)` | `class="card" classList={{ active: on() }}` | `class={["card", { active: on() }]}` |
| `migrateDirectiveUse(use)` | `use:tooltip={opts}` | `ref={tooltip(() => opts)}` |
| `migrateEffect(effect)` | `createEffect(on(id, fn))` | `createEffect(id, fn)` |
| `toTrackedEffect(effect)` | `createEffect(() => log(a()))` | `createTrackedEffect(...)` |
| `migrateBatch(call)` | `batch(() => { ... })` | the body, then `flush()` |
| `migrateProduce(call)` | `setStore(produce(fn))` | `setStore(fn)` |
| `migrateStoreSetter(write, state)` | `setStore("user", "name", "B")` | `setStore((s) => { s.user.name = "B"; })` |
| `migrateSplitProps(call)` | `const [local, others] = splitProps(props, ["label"])` | `const others = omit(props, "label")`, `local.x` → `props.x` |
| `migrateResource(state)` | `createResource(id, fetchUser)` | async `createMemo`, `refetch()` → `refresh()` |

`migrateDestructuredProps(component)` works in either major: it turns
destructured props into `props.x` reads, with defaults through `merge` (or
`mergeProps`) and the rest through `omit` (or `splitProps`).

`RENAMED`, `MOVED_MODULES` and `REMOVED` list what 2.0 renamed, moved and
removed, with the helper (if any) for each removed export.

## Tests

```bash
CODEMOD_BINARY=/path/to/codemod npm test
```

Each spec runs a callback through the real engine with `codemod/testing`.
