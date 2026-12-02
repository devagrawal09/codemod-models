# @codemod-models/zustand-4

A Zustand 4 model for jssg codemods: find stores, their state and actions,
middlewares, selectors with their equality functions, store access and writes.
It knows Zustand 4 and nothing else, and uses only public jssg APIs.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { zustand } from "@codemod-models/zustand-4";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.{ts,tsx}"] }, (file) => {
    const root = parse(file).root();
    const { findStores, stateOf, findSelectors } = zustand();
    for (const store of findStores(root)) console.log(store.nameNode?.text(), [...stateOf(store).actions.keys()]);
    for (const selector of findSelectors(root)) if (selector.equality === "custom") console.log(selector.node.text());
  }));
}
```

## How it recognizes Zustand

Only through imports from `zustand` and its entry points (`zustand/vanilla`,
`zustand/middleware`, `zustand/shallow`, `zustand/traditional`,
`zustand/context`, ...): named, aliased, namespace, or default
(`import create from "zustand"` reads as `create`, `import shallow from
"zustand/shallow"` as `shallow`, `import createContext from "zustand/context"`
as `createContext`). A hook is a store's when the analysis resolves it to a
`create` call, in any workspace file, so `useBear` imported from `./store` is
found.

## Version check

Each helper first checks that the nearest `package.json` declaring `zustand`
puts the file on Zustand 4 (the lockfile's installed version while the range
still accepts it, else the range's minimum). Otherwise it throws, naming the
file and the declared range. `zustand({ checkVersion: false })` skips the
check. Unknown options throw.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findStores(node)` | `create`, `createStore` and `createWithEqualityFn` calls, curried `create<T>()(...)` as one store. Each has `api`, `bound` (a hook), `nameNode`, `typeNode`, `middlewares` (outermost first, with `optionsNode`), `creatorNode`, `setNode`, `getNode`, `stateNodes`. |
| `storeOf(node)` | The store a hook or store name refers to, across files. |
| `stateOf(store)` | `{ fields, actions }`: initial state by key, through `combine` and slices spread in from other files. |
| `findSelectors(node)` | Bound hook calls, `useStore` and `useStoreWithEqualityFn`, each with its `store`, `selectorNode` (unwrapped from `useShallow`), `equalityFnNode` and `equality` (`"shallow"`, `"custom"` or null: any hook or `useStore` takes one after the selector), the `keys` it reads, and its `result`: `value`, `container` (a new object or array of state values), `computed` (new values every call) or `unknown`. |
| `findStoreAccess(node)` | `getState`, `setState`, `subscribe`, `getInitialState` and `destroy` calls on a store. |
| `findWrites(store)` | Calls of `set` in the store's creator, with the keys each writes (from an object, an updater, or an immer draft) and whether it replaces the state. |
| `findApiCalls`, `apiOf`, `isApi` | Any Zustand export by name; `apiOf(...).isDefault` says it was a default import. |

`DEFAULT_EXPORTS` maps each entry point to the export its default import is.

```ts
const { findStores, stateOf, findSelectors } = zustand();
// import create from "zustand";
// const useBear = create(persist((set) => ({ bears: 0, add: () => set((s) => ({ bears: s.bears + 1 })) }), { name: "b" }));
const [store] = findStores(root);
stateOf(store);                     // { fields: Map { bears }, actions: Map { add } }

// const [a, b] = useBear((s) => [s.a, s.b], shallow);
findSelectors(root)[0];             // { equality: "shallow", keys: ["a", "b"], result: "container", ... }
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
