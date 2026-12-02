# jssg gaps hit by the Vue 2 to 3 migration

Each line covers what the migration needed, the workaround, and what jssg would need. The reading gaps of [the Vue 2 model](../2/GAPS.md) apply too.

- **Edits from different rules to one `.vue` file overlap.** Every rule's block edits lift to the same holder node of the file. Workaround: rules run one after another on text: each reads a fresh `parse(lang, text)` of what the rule before it left, and the file gets one edit with the final text. Needed: edits on parsed blocks that commit together, or a transaction that reparses between edit batches.
- **`ensureImport` and `freshName` treat property names as taken.** `Vue.nextTick` makes `ensureImport({ name: "nextTick" })` import `nextTick as nextTick2`, though the property is about to be rewritten. Workaround: `importFromVue` drops the alias when no identifier of that name is declared or read. Needed: a free-name check that looks only at bindings.
- **`ensureImport` adds a separate import** instead of merging into an existing `import Vue from "vue"`. The default import is dropped later when unused, so the result is right but the new import sits last.
- **`remove()` leaves the statement's line behind.** Workaround: `removeStatement` takes the line break (and a doubled blank line) with it. Needed: a `remove(node, { line: true })`.
- **`findAll` throws on a kind its grammar lacks** (`type_identifier` in JavaScript). Workaround: try/catch per kind. Needed: an empty result.
- **A `forEachFile` callback can't capture a function declared inside `main`.** Workaround: helpers live at module level. Needed: nothing, but the error should name the fix sooner (it does).
- **A workflow can't run another package's workflow.** Vue Router 3 to 4 and Vuex 3 to 4 have to run first as separate commands. Needed: a workflow that calls another package's workflow, or a way to declare it must run before.
