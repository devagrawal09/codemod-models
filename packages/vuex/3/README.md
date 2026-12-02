# @codemod-models/vuex-3

A Vuex 3 model for jssg: stores, their options and modules (across files), `Vue.use(Vuex)`, map
helpers, and every use of a store, in `.js`/`.ts` files and in `.vue` scripts and templates. It is
built only on jssg's public APIs (`codemod/ast-grep`, `codemod/files`, `codemod/deps`) and knows
only Vuex: Vuex is recognized through its import binding (default, namespace, named, aliased,
`require()`, the `vuex/dist/*` builds), never by bare name.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { vuex } from "@codemod-models/vuex-3";

await step("Read the store", forEachFile({ include: "src/**/*.{js,ts,vue}" }, (file) => {
  const root = parse(file, { language: file.path.endsWith(".vue") ? "html" : undefined }).root();
  const { findStoreUses, findMapHelpers } = vuex(); // throws unless the file's package is on vuex 3.x
  return findStoreUses(root).filter((u) => u.api === "dispatch").map((u) => u.fullType);
}));
```

`vuex({ checkVersion?: boolean })` checks that the nearest package.json declaring `vuex` is on 3.x
(the lockfile's version first); `checkVersion: false` skips it. Parse `.vue` files as `html`: the
helpers read their `<script>` blocks and template expressions (`.vue` reading is copied from the
Vue 2 model's reader).

## API

| Helper | Returns |
| --- | --- |
| `apiOf(node)` | The Vuex export an expression refers to (`Store`, `mapState`, `Vuex` for the module itself), or null |
| `stringValue(node)` | A string an expression holds, through `const`s and imports in other files (`LOGIN` → `"login"`) |
| `findStores(node)` | `new Vuex.Store(...)`: `{ node, calleeNode, optionsNode, typeArgumentsNode, name, file, line }` |
| `storeOf(node)` / `isStore(node)` | The store an expression is or refers to (`import store from "@/store"` too) |
| `isStoreReceiver(node)` | `this.$store`, `$store`, `vm.$store`, or a store |
| `findInstalls(node)` | `Vue.use(Vuex)`: `{ node, receiverNode, pluginNode, statementNode }` |
| `storeOptionsOf(node)` | A store's or module's options, followed through constants, spreads and imports: `stateKind` (`object`/`function`), `getters`, `mutations`, `actions` (each `{ name, keyKind, constant, handlerNode, root }`, computed keys like `[LOGIN]` resolved), `modules`, `namespaced`, `pluginNodes`, `strictNode`, `devtoolsNode` |
| `findModules(node)` | The store's tree from a store file: `{ node, path, namespace, namespaced, registeredBy, file }` |
| `storeTree()` | Every module of every store in the project, plus `registerModule()` modules |
| `moduleOf(node)` | The module whose options `node` is in (a module file knows its path and namespace) |
| `findStoreUses(node)` | Each use of a store: `{ api, receiver, type, fullType, types, constant, payloadNode, optionsNode, root, objectStyle, path, module, where }` |
| `findDynamicModules(node)` | `registerModule` / `unregisterModule` / `hasModule`: `{ method, path, moduleNode, preserveState }` |
| `findMapHelpers(node)` | `mapState` / `mapGetters` / `mapMutations` / `mapActions`: `{ helper, namespace, form, entries, section, spread }` |
| `findNamespacedHelpers(node)` | `createNamespacedHelpers("ns")`: `{ namespace, bindings, objectName }` |

`findStoreUses` covers `commit`, `dispatch`, `getters`, `state`, `watch`, `subscribe`,
`subscribeAction`, `replaceState`, `hotUpdate` and the module methods, reached through
`this.$store` / `$store` (`receiver: "instance"`, in scripts and templates), a variable or import
holding the store (`"store"`), an action's context (`"context"`: `context.commit`, `{ commit, state,
rootGetters }`), or a plugin's argument (`"plugin"`). `fullType` adds the namespace of the action a
context commit is in (unless `{ root: true }`); `types` lists each type a `cond ? A : B` (or a
variable holding one) may dispatch.

## Examples

```js
// src/store/auth.module.js
import { LOGIN } from "./actions.type"; // export const LOGIN = "login";
export default {
  namespaced: true,
  actions: { [LOGIN](context, user) { context.commit("setUser", user); } },
};
```

```ts
storeOptionsOf(moduleObject).actions[0]; // { name: "login", keyKind: "computed", constant: "LOGIN", ... }
findStoreUses(root)[0];                  // { receiver: "context", api: "commit", type: "setUser", fullType: "auth/setUser", module: ["auth"] }
```

```vue
<template><p>{{ $store.state.auth.user.name }}</p></template>
<script>
import { mapState } from "vuex";
export default { computed: mapState({ errors: (state) => state.auth.errors }) };
</script>
```

```ts
findStoreUses(root); // [{ where: "template", api: "state", path: ["auth", "user", "name"], ... }]
findMapHelpers(root)[0].entries; // [{ local: "errors", statePath: ["auth", "errors"], ... }]
```

## Not covered

- Getters' and mutations' own arguments (`(state, getters)`): reads of the state a mutation gets are
  not store uses.
- A store or module built by a function call (`createModule()`), or options computed at runtime.
- Class-component decorators (`vuex-class`, `vuex-module-decorators`): other libraries.
