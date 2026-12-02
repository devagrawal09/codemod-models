# @codemod-models/vuex-4

A Vuex 4 model for jssg: stores (`createStore`, `new Store`), installs on an app, `useStore()` and
injection keys, store options and modules (across files), map helpers and every use of a store, in
`.js`/`.ts` files and in `.vue` scripts and templates, plus edit helpers that write Vuex 4 code. It is
built only on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`,
`codemod/deps`) and knows only Vuex, recognized through its import binding.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vuex } from "@codemod-models/vuex-4";

await step("Use createStore", forEachFile({ include: "src/**/*.{js,ts,vue}" }, (file) => {
  const root = parse(file, { language: file.path.endsWith(".vue") ? "html" : undefined }).root();
  const { findStores, replaceStoreConstructor } = vuex(); // throws unless the file's package is on vuex 4.x
  for (const store of findStores(root).filter((s) => s.kind === "new")) commitChanges(replaceStoreConstructor(store.node));
}));
```

`vuex({ checkVersion?: boolean })` checks that the nearest package.json declaring `vuex` is on 4.x;
`checkVersion: false` skips it (a migration writes Vuex 4 code before it bumps the manifest).

## Reading

Read helpers: `findStores`, `storeOf`,
`isStore`, `isStoreReceiver`, `storeOptionsOf`, `findModules`, `storeTree`, `moduleOf`,
`findStoreUses`, `findDynamicModules`, `findMapHelpers`, `findNamespacedHelpers`, `apiOf`,
`stringValue` (see the records in `src/stores.ts`, `src/uses.ts`, `src/helpers.ts`). What is
particular to Vuex 4:

| Helper | Returns |
| --- | --- |
| `findStores(node)` | `createStore(...)` and `new Store(...)`: `{ node, kind: "createStore" \| "new", optionsNode, typeArgumentsNode, name }` |
| `findInstalls(node)` | `app.use(store, key?)` and `store.install(app, key?)`: `{ kind, appNode, storeNode, keyNode }` |
| `findUseStores(node)` | `useStore(key?)`: `{ node, keyNode, name }` |
| `isUseStore(node)` | Whether an expression is (or a variable holds) a `useStore()` result |
| `findInjectionKeys(node)` | Keys given to `useStore()` or an install, followed to their declaration in any file, and keys declared `InjectionKey<Store<State>>`: `{ node, name, stateTypeNode, usedBy }` |
| `findComponentStoreTypes(node)` | `$store` declared in Vue's `ComponentCustomProperties`: `{ node, module, typeNode }` |
| `findStoreUses(node)` | As in every Vuex model, with `receiver: "useStore"` for `const store = useStore(); store.dispatch(...)` |

## Writing

Edit helpers return changes for `commitChanges()` and never commit; edits in a `.vue` script come
back lifted to the `.vue` file.

| Helper | Does |
| --- | --- |
| `replaceStoreConstructor(node)` | `new Store(options)` → `createStore(options)`, type arguments kept, `createStore` imported (on a `require()`d Vuex: `Vuex.createStore(options)`). Throws on anything else. |
| `importFromVuex(node, name)` | `{ name, changes }`: makes a Vuex export available in the file |
| `addComponentStoreType(path, { stateType?, stateFrom?, stateDefault? })` | A new declaration file typing `$store` for every component |

```ts
// Before
import { Store } from "vuex";
export const store = new Store<RootState>({ state: { n: 0 } });
// After replaceStoreConstructor(store.node)
import { Store, createStore } from "vuex";
export const store = createStore<RootState>({ state: { n: 0 } });
```

```ts
// addComponentStoreType("src/vuex.d.ts", { stateType: "RootState", stateFrom: "./store" })
import type { Store } from "vuex";
import type { RootState } from "./store";

declare module "vue" {
  interface ComponentCustomProperties {
    $store: Store<RootState>;
  }
}
```
