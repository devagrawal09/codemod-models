# @codemod-models/vuex-3-to-4

A jssg codemod package that moves an app from Vuex 3 to Vuex 4, plus the migrate helpers it is built
from, so other workflows (a Vue 2 to 3 migration) can compose them. It reads Vuex 3 code with
[`@codemod-models/vuex-3`](../3) and writes Vuex 4 code with [`@codemod-models/vuex-4`](../4),
covering each breaking change in the
[Vuex 4 migration guide](https://vuex.vuejs.org/guide/migrating-to-4-0-from-3-x.html).

```sh
codemod workflow run -w path/to/vuex-3-to-4 --target path/to/app
```

`workflow.ts` finds every package on vuex 3, then:

1. **Find what is left for a person:** `findManualSteps` on each `.vue`/`.js`/`.ts` file, before any rewrite.
2. **Declare the `$store` type:** a TypeScript package (a tsconfig.json, `.ts` files that use Vuex or
   `$store`, or `<script lang="ts">`) that reads `$store` and declares no `$store` type of its own
   gets `src/vuex.d.ts`, typed with the store's state type (`new Vuex.Store<RootState>`) when it can
   be imported, else `Store<any>` as Vuex 3 typed it.
3. **Move stores to Vuex 4:** `migrateFile` on each file that mentions vuex.
4. **Find Vuex 3 builds in HTML:** `<script src>` tags of Vuex 3 builds.
5. **Bump vuex to ^4.1.0.**

It returns `{ packages, types, leftForYou }`; `leftForYou` lists what a person still has to do, as
`file:line: api: reason`.

| Breaking change (guide) | What the migration does |
| --- | --- |
| Installation: `createStore` | `new Vuex.Store(...)` → `createStore(...)`, type arguments kept, import rewritten |
| Installation: no `Vue.use(Vuex)`; `app.use(store)` | `Vue.use(Vuex)` statements removed, with the `Vue`/`Vuex` imports nothing else uses. `new Vue({ store })` is left to the Vue 2 to 3 migration (which turns root options into `app.use(store)`) and listed |
| TypeScript: no global `this.$store` typing | The ComponentCustomProperties declaration above; Vue 2 `vue/types/vue` augmentations of `$store` and `vuex/types/vue` imports are listed |
| Bundles aligned with Vue 3 | Imports of `vuex/dist/vuex.esm.js` and the other Vuex 3 builds (and `vuex/types`) → `vuex`; build paths in config strings (`vuex$` aliases) and HTML script tags are listed |
| `createLogger` in the core module | `import createLogger from "vuex/dist/logger"` → `import { createLogger } from "vuex"` (aliases and `require()` too) |
| (internals) | Reads of store internals (`store._vm`) are listed: Vuex 4 has none of Vuex 3's |

Map helpers, `this.$store` in scripts and templates, modules, plugins and the store API are the same
in Vuex 4 and are left as they are.

```js
// Before (Vuex 3)
import Vue from "vue";
import Vuex from "vuex";

import auth from "./auth.module";

Vue.use(Vuex);

export default new Vuex.Store({
  modules: { auth },
});

// After (Vuex 4)
import { createStore } from "vuex";

import auth from "./auth.module";

export default createStore({
  modules: { auth },
});
```

## Helpers

| Helper | Does |
| --- | --- |
| `migrateFile(root)` | Every rewrite below, run in stages, as one edit for the file |
| `migrateStores(root)` | `new Vuex.Store()` → `createStore()` |
| `removeInstalls(root)` | Removes `Vue.use(Vuex)` statements |
| `removeUnusedImports(root, names)` | Removes the imports of `names` nothing uses any more |
| `migrateBuildImports(root)` | Vuex 3 build and `vuex/types` imports → `vuex` |
| `migrateLoggerImports(root)` | `vuex/dist/logger` → `createLogger` from `vuex` |
| `findManualSteps(root)` | `{ node, file, line, api, reason }` for what is left |
| `findHtmlSteps(path, text)` | Vuex 3 builds in an HTML page |
| `storeTypes(dir)` | `{ changes, notes }`: the `$store` declaration a package needs, if any |

## On RealWorld (realworld-vue2)

`src/store/index.js` becomes the Vuex 4 store above (`createStore`, no `Vue.use`, no `Vue`/`Vuex`
imports); its getters, mutations and actions across four module files, the components' map helpers
and `this.$store` uses, and `main.js`'s `store.dispatch`/`store.getters` need no change. Left:
`src/main.js:38` `new Vue({ store })`, for the Vue 2 to 3 migration. With vuex 4.1.0 installed the
app builds (`vite build`), and the migrated store loads and commits under Vuex 4.
