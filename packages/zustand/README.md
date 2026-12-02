# @jssg-models/zustand

A Zustand model for jssg codemods: find stores, their state and actions,
middlewares, selectors and writes, and rewrite Zustand 4 code into 5. It knows
Zustand and nothing else, and uses only public jssg APIs.

```ts
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { zustand } from "@jssg-models/zustand";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.{ts,tsx}"] }, (file) => {
    const root = parse(file).root();
    const m = zustand();
    commitChanges([
      ...m.migrateImports(root),
      ...m.findStores(root).flatMap(m.migrateStore),
      ...m.findSelectors(root).filter(m.canMigrateSelector).flatMap(m.migrateSelector),
    ]);
    for (const problem of m.findUpgradeProblems(root)) console.warn(problem.message);
  }));
}
```

## How it recognizes Zustand

Only through imports from `zustand` and its entry points (`zustand/vanilla`,
`zustand/middleware`, `zustand/shallow`, ...), named, aliased, namespace, or a
Zustand 4 default import (`import create from "zustand"` reads as `create`).
A hook is a store's when the analysis resolves it to a `create` call, in any
workspace file, so `useBear` imported from `./store` is found.

## Versions

`zustand()` reads the major (4 or 5) from the nearest `package.json` that
declares `zustand`, per file, using the installed version when the range still
accepts it, else the range's minimum. Pass `zustand({ version: 4 })` to skip
detection. Any other major throws, naming the manifest.

## Read helpers (4 and 5)

| Helper | Gives |
| --- | --- |
| `findStores(node)` | `create`, `createStore` and `createWithEqualityFn` calls, curried `create<T>()(...)` as one store. Each has `api`, `bound` (a hook), `nameNode`, `typeNode`, `middlewares` (outermost first, with `optionsNode`), `creatorNode`, `setNode`, `getNode`, `stateNodes`. |
| `storeOf(node)` | The store a hook or store name refers to, across files. |
| `stateOf(store)` | `{ fields, actions }`: initial state by key, through `combine` and slices spread in from other files. |
| `findSelectors(node)` | Bound hook calls, `useStore` and `useStoreWithEqualityFn`, each with its `store`, `selectorNode` (unwrapped from `useShallow`), `equality` (`"shallow"`, `"custom"` or null), the `keys` it reads, and its `result`: `value`, `container` (a new object or array of state values), `computed` (new values every call) or `unknown`. |
| `findStoreAccess(node)` | `getState`, `setState`, `subscribe`, `getInitialState` and `destroy` calls on a store. |
| `findWrites(store)` | Calls of `set` in the store's creator, with the keys each writes (from an object, an updater, or an immer draft) and whether it replaces the state. |
| `findApiCalls`, `apiOf`, `isApi` | Any Zustand export by name. |
| `majorOf(node)` | 4 or 5 for that file. |

```ts
const { findStores, stateOf, findSelectors } = zustand();
const [store] = findStores(root);   // const useBear = create(persist((set) => ({ bears: 0, add: () => ... }), { name: "b" }))
stateOf(store);                     // { fields: { bears }, actions: { add } }
findSelectors(root)[0].keys;        // useBear((s) => s.bears)  →  ["bears"]
```

## Migrating 4 to 5

Each helper returns changes for `commitChanges()` and never commits. It throws,
naming the file and line, when a rewrite can't be done safely;
`canMigrateSelector` says so first.

| Helper | Does | Leaves for a person |
| --- | --- | --- |
| `migrateImports(root)` | Default imports become named; drops `shallow`, `create` and `useStore` when every use is rewritten; adds `useShallow`, `createWithEqualityFn`, `useStoreWithEqualityFn`. Run it with the others. | Throws on `zustand/context`. |
| `migrateSelector(selector)` | `useBear(sel, shallow)` → `useBear(useShallow(sel))`; `useStore(api, sel, eq)` → `useStoreWithEqualityFn(api, sel, eq)`; a selector returning a new object or array of state values is wrapped in `useShallow`, since 5 re-renders forever on it. | A selector that returns new values every call (`s.xs.map(...)`), and a custom equality function on a store from outside the workspace. |
| `migrateStore(store)` | A `create` store whose hook is called with a custom equality function anywhere → `createWithEqualityFn` from `zustand/traditional`. | |
| `findUpgradeProblems(root)` | Lists what 5 breaks that no helper rewrites: `zustand/context`, `destroy()`, and the selectors above. | |

```ts
// before (4)
import create from "zustand";
import { shallow } from "zustand/shallow";
const [a, b] = useBear((s) => [s.a, s.b], shallow);
const pair = useBear((s) => ({ a: s.a }));

// after (5)
import { create } from "zustand";
import { useShallow } from "zustand/shallow";
const [a, b] = useBear(useShallow((s) => [s.a, s.b]));
const pair = useBear(useShallow((s) => ({ a: s.a })));
```

Selectors whose `result` is `unknown` (a call the model can't see into) are
left alone; check them by hand. The `persist` middleware no longer writes the
initial state to storage on creation in 5, and `setState(x, true)` needs the
full state in its types; neither changes code.

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
