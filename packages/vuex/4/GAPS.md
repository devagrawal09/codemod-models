# jssg gaps hit by the Vuex 4 model

Each line covers what the model needed, the workaround, and what jssg would need. The reading gaps
are the same as any Vuex model's: no Vue grammar (the `.vue` reader is copied in, with its block
registry shared on `globalThis` so another model's nodes can be lifted here), symbols() can't read a
parsed block or follow bundler aliases, no constant evaluator, no reverse "who imports this module"
edge, no node identity across parses, and `findAll` throws on a kind its grammar lacks.

## Writing

- **Node's `codemod/ast-edit` stub has no `createFile`.** The types declare `createFile`, `moveFile` and `deleteFile`, but the Node runtime stub doesn't export them, so a model that imports them can't be loaded by a Node test harness (which imports the model to list its helpers). Workaround: `addComponentStoreType` returns a `{ op: "create", path, text }` literal. Needed: the three in the Node stub (they are plain objects).
- **`ensureImport` adds a second import statement** next to a default import of the same module (`import Vuex from "vuex"` gets `import { createStore } from "vuex"` below it) instead of `import Vuex, { createStore }`. Valid, and a migration that drops the default afterwards wants it separate; noted for callers who expect a merge.
- **Edits on one `.vue` block from two helpers overlap.** Each helper lifts its own edits to the `.vue` file, so two helpers' results for the same script can't be committed together. Workaround: callers run them in stages (the 3-to-4 migration does). Needed: edits on parsed blocks that jssg lifts at commit time.
- **`ensureImport` in a CommonJS file** would add an ES import. Workaround: on a `require()`d Vuex, `replaceStoreConstructor` calls `createStore` on that binding. Needed: `ensureImport` that follows the file's module style.

## Callback rules

- `useStore(key)`: returns the store installed with `key` (`app.use(store, key)`); a rule would let `dataflow` connect a `useStore()` result to its store's options, for typed getters and state paths.
- The action, mutation, getter, plugin and map-helper arguments listed in every Vuex model's gaps.
