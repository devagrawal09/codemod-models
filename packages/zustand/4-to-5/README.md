# @codemod-models/zustand-4-to-5

Migrates Zustand 4 code to Zustand 5. It reads the code with
`@codemod-models/zustand-4` and writes Zustand 5 APIs, taking where each lives
from `@codemod-models/zustand-5`.

```sh
codemod run .   # in this directory, against a project on Zustand 4
```

`workflow.ts` runs every helper on each file, commits the changes, and logs
what Zustand 5 breaks that no helper rewrites (file and line for each).

## Helpers

`src/index.ts` exports the helpers so other workflows can compose them. Each
returns changes for `commitChanges()` and never commits; read the records
they take with `zustand()` from `@codemod-models/zustand-4`. They throw, naming
the file and line, when a rewrite can't be done safely; `canMigrateSelector`
says so first.

```ts
import { zustand as zustand4 } from "@codemod-models/zustand-4";
import { canMigrateSelector, migrateImports, migrateSelector, migrateStore } from "@codemod-models/zustand-4-to-5";

const { findStores, findSelectors } = zustand4();
commitChanges([
  ...migrateImports(root),
  ...findStores(root).flatMap(migrateStore),
  ...findSelectors(root).filter(canMigrateSelector).flatMap(migrateSelector),
]);
```

| Helper | Does | Leaves for a person |
| --- | --- | --- |
| `migrateImports(root)` | Default imports become named; drops `shallow`, `create` and `useStore` when every use is rewritten; adds `useShallow`, `createWithEqualityFn`, `useStoreWithEqualityFn`. Commit it with the others: they share its names. | Throws on `zustand/context`. |
| `migrateSelector(selector)` | `useBear(sel, shallow)` → `useBear(useShallow(sel))`; `useStore(api, sel, eq)` → `useStoreWithEqualityFn(api, sel, eq)`; a selector returning a new object or array of state values is wrapped in `useShallow`, since 5 re-renders forever on it. | A selector that returns new values every call (`s.xs.map(...)`), and a custom equality function on a store from outside the workspace. |
| `migrateStore(store)` | A `create` store whose hook is called with a custom equality function anywhere → `createWithEqualityFn` from `zustand/traditional`. | |
| `canMigrateSelector(selector)`, `selectorProblem(selector)` | Whether `migrateSelector` can rewrite it, and why not. | |
| `findUpgradeProblems(root)` | Lists what 5 breaks that no helper rewrites: `zustand/context`, `destroy()`, and the selectors above. | |

```ts
// before (4)
import create, { useStore } from "zustand";
import { shallow } from "zustand/shallow";
import { store } from "./store";
const useBear = create(() => ({ a: 1, b: 2 }));
const [a, b] = useBear((s) => [s.a, s.b], shallow);
const pair = useBear((s) => ({ a: s.a }));
const near = useStore(store, (s) => s.bears, (x, y) => Math.abs(x - y) < 1);

// after (5)
import { create } from "zustand";
import { useStoreWithEqualityFn } from "zustand/traditional";
import { useShallow } from "zustand/shallow";
import { store } from "./store";
const useBear = create(() => ({ a: 1, b: 2 }));
const [a, b] = useBear(useShallow((s) => [s.a, s.b]));
const pair = useBear(useShallow((s) => ({ a: s.a })));
const near = useStoreWithEqualityFn(store, (s) => s.bears, (x, y) => Math.abs(x - y) < 1);
```

Selectors whose `result` is `unknown` (a call the model can't see into) are
left alone; check them by hand. The `persist` middleware no longer writes the
initial state to storage on creation in 5, and `setState(x, true)` needs the
full state in its types; neither changes code.

## Tests

`CODEMOD_BINARY=/path/to/codemod npm test` runs every spec through the
engine/2.1 CLI; the rewrite specs run `workflow.ts` itself.
