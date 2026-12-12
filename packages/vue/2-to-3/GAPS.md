# jssg gaps hit by the Vue 2 to 3 migration

Each line covers what the migration needed, the workaround, and what jssg would need. The reading gaps of [the Vue 2 model](../2/GAPS.md) apply too.

- **Edits from different rules to one `.vue` file overlap.** Every rule's block edits lift to the same holder node of the file. Workaround: rules run one after another on text: each reads a fresh `parse(lang, text)` of what the rule before it left, and the file gets one edit with the final text. Needed: edits on parsed blocks that commit together, or a transaction that reparses between edit batches.
- **`ensureImport` and `freshName` treat property names as taken.** `Vue.nextTick` makes `ensureImport({ name: "nextTick" })` import `nextTick as nextTick2`, though the property is about to be rewritten. Workaround: `importFromVue` drops the alias when no identifier of that name is declared or read. Needed: a free-name check that looks only at bindings.
- **`ensureImport` adds a separate import** instead of merging into an existing `import Vue from "vue"`. The default import is dropped later when unused, so the result is right but the new import sits last.
- **`remove()` leaves the statement's line behind.** Workaround: `removeStatement` takes the line break (and a doubled blank line) with it. Needed: a `remove(node, { line: true })`.
- **`findAll` throws on a kind its grammar lacks** (`type_identifier` in JavaScript). Workaround: try/catch per kind. Needed: an empty result.
- **A `forEachFile` callback can't capture a function declared inside `main`.** Workaround: helpers live at module level. Needed: nothing, but the error should name the fix sooner (it does).
- **A workflow can't run another package's workflow.** Vue Router 3 to 4 and Vuex 3 to 4 have to run first as separate commands. Needed: a workflow that calls another package's workflow, or a way to declare it must run before.

## Against Dot's batch 6 fixtures

On Codemod 2.2.1, 5 of 26 source files match exactly (4 of 20 SFCs, 1 of 6 JS files). All runs succeed. The specs stage Dot's HTML files as `.vue`, as its `verification/check-workflow.sh` does. They also replay the combined tree, both on the bumped Vue 3 manifest and with the manifest reset to Vue 2 to exercise the rewrite again. Both replays leave the checked source unchanged. `expected.*` is Dot's output; `current.*` pins the differences below. Dot doesn't touch the manifest; the workflow bumps it to Vue `^3.5.13` even when some manual work remains. External repository build/compiler trials are not fixture suites and were not rerun.

| Fixture | Checked difference from Dot |
| --- | --- |
| `js/export-options` | Uses `defineComponent` as Dot does, but adds an import semicolon. |
| `js/extend-constructor` | Converts the constructor to `defineComponent({})` even though `new Ctor()` remains. Dot flags it without changing the constructor. |
| `js/extend-shadow` | Migrates the actual imported Vue's `.extend`, keeps the shadowed call, and reports the remaining Vue default import instead of adding a TODO. |
| `js/extend-unattributed` | Leaves the file alone with no diagnostic; Dot inserts a TODO for the unproven `Vue` binding. |
| `js/global-filter` | Reports the global filter and the still-used default import in `leftForYou`; does not insert Dot's TODO. |
| `sfc/extend-sfc-unicode` | Same `defineComponent` conversion; adds a blank line and an import semicolon in the script block. |
| `sfc/filter-chain-with-method` | Uses original names `upper`/`pad` in the template; merging the methods into the existing TypeScript block emits malformed syntax. Dot emits valid methods with prefixed names. |
| `sfc/filter-pug` | Moves the local filter to `methods` but leaves its use in the Pug template with no warning. Dot keeps the filter and annotates both issues. |
| `sfc/filter-simple` | Uses `upper` directly instead of Dot's generated `vue3FilterUpper`. |
| `sfc/filter-this` | Converts the filter to a method and invokes it in the template despite its `this` access. Dot leaves it with a review comment. |
| `sfc/filter-unknown` | Emits `$filters.globalFilter(name)` without providing `$filters`. Dot keeps the unresolved pipe and flags it. |
| `sfc/filter-verbatim` | Rewrites the interpolation under `v-pre` (where it is literal text) and moves the filter. Dot leaves both with a review comment. |
| `sfc/listeners-ambiguous` | Replaces `v-on="$listeners"` with `v-bind="$attrs"` on a component root without checking fallthrough. Dot flags it. |
| `sfc/model-ambiguous` | Converts the custom `checked`/`change` model to the default Vue 3 contract. Dot leaves the custom contract and flags it. |
| `sfc/model-explicit-default` | Same `modelValue` conversion with double-quoted `emits` event, but no TODO or report about explicit callers outside the target. |
| `sfc/model-explicit-simple` | Same `modelValue` conversion with double-quoted `emits` event, but no TODO or report about explicit callers outside the target. |
| `sfc/model-instance-arrow` | Same arrow-instance rewrite with double-quoted `emits` event, but no TODO or report about explicit callers outside the target. |
| `sfc/model-kebab-collision` | Introduces `modelValue` alongside existing `model-value`, which collides after normalization. Dot detects the collision and leaves a TODO. |
| `sfc/model-nested-this` | Renames `this.value` in the nested ordinary function despite its different `this`, but leaves that function's `$emit('input', ...)` alone. Dot flags the whole contract. |
| `sfc/model-other-instance` | Migrates the exported model and leaves the separate object's `$emit` and `this.value` alone. Dot leaves the whole file with a review comment. |
| `sfc/native-and-sync` | Rewrites `.sync` to `v-model:value` and removes `.native` without Dot's manual-review note. |
