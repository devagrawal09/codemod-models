# @codemod-models/zustand-5

A Zustand 5 model for jssg codemods: find stores, their state and actions,
middlewares, selectors (with `useShallow`), store access and writes. It knows
Zustand 5 and nothing else, and uses only public jssg APIs.

```ts
import { forEachFile, step } from "codemod/workflow";
import { parse } from "codemod/ast-grep";
import { zustand } from "@codemod-models/zustand-5";

export default async function workflow() {
  await step(forEachFile({ language: "tsx", include: ["src/**/*.{ts,tsx}"] }, (file) => {
    const root = parse(file).root();
    const { findSelectors } = zustand();
    // Selectors that return a new object every call re-render forever unless useShallow wraps them.
    for (const s of findSelectors(root)) {
      if (s.result === "container" && !s.useShallowNode && !s.equality) console.warn(s.node.text());
    }
  }));
}
```

## How it recognizes Zustand

Only through named imports from `zustand` and its entry points
(`zustand/vanilla`, `zustand/middleware`, `zustand/shallow`,
`zustand/react/shallow`, `zustand/traditional`, ...), aliased or as a
namespace. Zustand has no default exports, so a default import is not
Zustand's. A hook is a store's when the analysis resolves it to a `create` or
`createWithEqualityFn` call, in any workspace file, so `useBear` imported from
`./store` is found.

## Version check

Each helper first checks that the nearest `package.json` declaring `zustand`
puts the file on Zustand 5 (the lockfile's installed version while the range
still accepts it, else the range's minimum). Otherwise it throws, naming the
file and the declared range. `zustand({ checkVersion: false })` skips the
check. Unknown options throw.

## Read helpers

| Helper | Gives |
| --- | --- |
| `findStores(node)` | `create`, `createStore` and `createWithEqualityFn` (`zustand/traditional`) calls, curried `create<T>()(...)` as one store. Each has `api`, `bound` (a hook), `nameNode`, `typeNode`, `middlewares` (outermost first, with `optionsNode`), `creatorNode`, `setNode`, `getNode`, `stateNodes`. |
| `storeOf(node)` | The store a hook or store name refers to, across files. |
| `stateOf(store)` | `{ fields, actions }`: initial state by key, through `combine` and slices spread in from other files. |
| `findSelectors(node)` | Bound hook calls, `useStore` and `useStoreWithEqualityFn`, each with its `store`, `selectorNode` (unwrapped from `useShallow`), `useShallowNode`, the equality function (only `useStoreWithEqualityFn` and `createWithEqualityFn` hooks take one), the `keys` it reads, and its `result`: `value`, `container` (a new object or array of state values), `computed` (new values every call) or `unknown`. |
| `findStoreAccess(node)` | `getState`, `setState`, `subscribe` and `getInitialState` calls on a store. |
| `findWrites(store)` | Calls of `set` in the store's creator, with the keys each writes (from an object, an updater, or an immer draft) and whether it replaces the state. |
| `findApiCalls`, `apiOf`, `isApi` | Any Zustand export by name. |

`MODULE_OF` names the entry point each export the helpers use is imported from
(`useShallow` → `zustand/shallow`, `createWithEqualityFn` → `zustand/traditional`).

```ts
const { findStores, stateOf, findSelectors } = zustand();
// const useBear = create<Bear>()(persist((set) => ({ bears: 0, add: () => set((s) => ({ bears: s.bears + 1 })) }), { name: "b" }));
const [store] = findStores(root);   // { curried: true, typeNode: Bear, middlewares: [persist], ... }
stateOf(store);                     // { fields: Map { bears }, actions: Map { add } }

// const { a, b } = useBear(useShallow((s) => ({ a: s.a, b: s.b })));
findSelectors(root)[0];             // { useShallowNode, keys: ["a", "b"], result: "container", ... }
```

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI.
