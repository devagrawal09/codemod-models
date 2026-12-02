# jssg gaps hit by the Vuex 3 model

Each line covers what the model needed, the workaround, and what jssg would need.

## Reading

- **No Vue grammar.** Stores, map helpers and `$store` live in `.vue` scripts and templates. Workaround: the Vue 2 model's reader (`src/sfc.ts`, `src/template.ts`) copied in. Needed: a Vue grammar, or an "embedded language" API that parses a block as JS and maps edits back.
- **Copies of the .vue reader don't share blocks.** A block node is found by an id in a comment marker, kept in a module-level map; two copies (the Vuex 3 model reads, the Vuex 4 model writes) number blocks from 1 each, so one copy's `blockOf()` returns another copy's block. Workaround: the registry and the SFC cache live on `globalThis` under `Symbol.for("@codemod-models/vue-sfc")`, so every copy shares one (the Vue and Vue Router models' copies should do the same). Needed: block parsing in jssg, with nodes that know their file and offset.
- **symbols() can't read a parsed block, and reads only the files of a step's language.** Store modules, type constants (`[LOGIN]`) and the imported store are in other files, reached from `.vue` blocks. Workaround: `resolveValue`/`resolveExport`/`resolveModule` in `src/syntax.ts` read declarations and import statements, open files with `codemod/files`, and resolve `@/`, `~/` and tsconfig/jsconfig `paths` aliases. Needed: `symbols()` over parsed blocks, with the bundler's aliases.
- **No constant evaluator.** Types are written as constants in another module and as `cond ? A : B`. Workaround: `stringValue` and `possibleStrings` in `src/syntax.ts`. Needed: `evaluate(node)` with an "unknown" result and a list of possible values.
- **Reverse edges across files.** A module file (`auth.module.js`) doesn't import Vuex; only the store file that imports it says it is a module, at which path and namespace. Workaround: `storeTree()` lists every file that mentions vuex or `registerModule`, walks each store's modules, and `modulesIn(root)` finds a file's modules by range in its own root. Needed: an `importers(file)` lookup, or a "modules of store" lookup a model could declare (see Callback rules).
- **Node identity across parses.** Records built from another parse of the same file can't be edited through the caller's root. Workaround: `sameNodeIn(root, node)` walks down by range and kind. Needed: `root.nodeByKey(node.key())` for nodes of parsed text too.
- **`findAll` throws on a kind its grammar lacks** (`module`, `type_identifier` in JavaScript). Workaround: per-kind try/catch where a helper reads TypeScript-only kinds. Needed: an empty result for an unknown kind, or a `hasKind(lang, kind)`.

## Callback rules

- `actions: { [type](context, payload) }`: argument 0 is the module's context (`commit`, `dispatch`, `state`, `getters`, `rootState`, `rootGetters`). A rule would let `dataflow` follow `context` into helpers an action passes it to; today only the action's own body is read.
- `mutations: { [type](state, payload) }` and `getters: { name(state, getters, rootState, rootGetters) }`: argument 0 is the module's state.
- `plugins: [fn]`: argument 0 is the store.
- `store.subscribe(fn)`: argument 0 is `{ type, payload }`, argument 1 the state. `store.watch(getter, cb)`: the getter gets the state and getters.
- `mapState({ x: (state) => ... })`: argument 0 is the (module's) state; `mapMutations({ x: (commit, ...args) => ... })` and `mapActions`: argument 0 is `commit` / `dispatch`.
