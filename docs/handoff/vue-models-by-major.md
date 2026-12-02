# Handoff: Vue models by major (Vue, Vue Router, Vuex)

## Goal

Dev: "Keep building more models for more frameworks, including non js. Test migration workflow on more oss apps." This thread's part: Vue framework models in github.com/devagrawal09/codemod-models, one community package per major (vue/2, vue/3) plus a Vue 2 → 3 migration workflow that uses both, following `/mnt/project-files/framework-models/CONVENTIONS.md`, on the jssg engine 2.1 (codemod repo branch `engine/2.1`, draft PR #2533) without changing the engine. Then test the migration on at least one real open source Vue 2 app and build it. The real app also needed Vue Router and Vuex, so those models and migrations were built too.

## Done

All on `main` of https://github.com/devagrawal09/codemod-models, authored as Dev Agrawal, no Claude attribution, no PRs:

- `f13b577` vue 2, vue 3 and vue 2-to-3; vuex 3, vuex 4 and vuex 3-to-4
- `b54f085` vue-router 3, vue-router 4 and vue-router 3-to-4
- (`bc4831e` and a later merge commit are merges of other threads' work on main)

| Package | Folder | Specs |
| --- | --- | --- |
| @codemod-models/vue-2 | packages/vue/2 | 69 |
| @codemod-models/vue-3 | packages/vue/3 | 34 |
| @codemod-models/vue-2-to-3 | packages/vue/2-to-3 | 47 (incl. 3 workflow specs) |
| @codemod-models/vue-router-3 | packages/vue-router/3 | 35 |
| @codemod-models/vue-router-4 | packages/vue-router/4 | 25 |
| @codemod-models/vue-router-3-to-4 | packages/vue-router/3-to-4 | 59 |
| @codemod-models/vuex-3 | packages/vuex/3 | 35 |
| @codemod-models/vuex-4 | packages/vuex/4 | 18 |
| @codemod-models/vuex-3-to-4 | packages/vuex/3-to-4 | 20 |

Every package has README.md (API, examples) and GAPS.md (engine gaps and workarounds). Root README rows added for all nine.

### What the models cover

- Vue 2 model: .vue files (script, script setup, template via an own tokenizer), Options API, 2.7 Composition API, global API (`Vue.*`), root instances (plugin options, event buses), components of every kind, props/data/computed/methods/watchers/hooks, `$emit` in script and template, instance members, render functions, directives, filters, slots (`v-slot` and `slot`/`slot-scope`), `v-model`/`.sync`, listeners; edits that lift back into .vue files (`lift`, `combineEdits`, option and attribute edits, `templateEdits`).
- Vue 3 model: the same for Vue 3, plus `createApp` apps (`findApps`), `emits`, `findModels`, `findModelBindings`, script setup macros.
- One canonical `.vue` reader (`packages/vue/2/src/sfc.ts`) copied byte for byte into vue/3, vuex/3, vuex/4, vue-router/3, vue-router/4. It keeps its block registry, id counter and SFC cache on `globalThis[Symbol.for("@codemod-models/vue-sfc")]` so copies loaded in one workflow don't collide. If you change it, copy it to all six.
- Vue 2 → 3 migration: about 30 rules (table in packages/vue/2-to-3/README.md): createApp, global API, filters, hooks, data, emits, v-model to modelValue (with parents following), .sync, .native, key codes, @hook:, $listeners, slot attributes, v-if with v-for, template keys, v-bind order, is="vue:", transitions, async components, directive hooks, array watchers, render functions, unused Vue import; bumps vue to ^3.5.13, removes vue-template-compiler, renames @vitejs/plugin-vue2 (^6 on Vite 7, else ^5), bumps vue-loader and @vue/test-utils; last step re-reads the result with the Vue 3 model and lists emits it couldn't name.

### Real app result

App: gothinkster vue-realworld-example-app at 116b919 (Vue 2.7, vue-router 3, vuex 3, Vite 7). Local clone `/home/user/oss/realworld-vue2` (worktree; the next commit 45064e6 is the maintainers' own Vue 3 + Pinia migration, used for comparison).

- Ran vue-router 3-to-4 (2.3s), vuex 3-to-4 (2.0s), vue 2-to-3 (2.7s): about 7s, 14 files changed, nothing left for a person.
- `npm install` and `vite build` pass on the result (needs an empty `realworld/assets/theme/styles.css`: the theme submodule isn't checked out).
- The Vue and Router changes match the maintainers' commit (createApp, filters, emits, createRouter + createWebHistory, exact-active-class). They also moved Vuex to Pinia, which no migration here does.
- Not run in a browser: the Chromium download was blocked in this environment.
- Result copy: `/home/user/oss/rw-full` (git repo with one commit per migration). These local folders do not outlive the session.

## Not done

- A second open source Vue 2 app. Most depend on Vue-2-only UI libraries (Element UI, Vuetify 2, BootstrapVue), so a build would test those libraries' absence more than the migration.
- A browser smoke run of the migrated app.
- Non-JS framework models (Dev's wider ask) were not part of this thread.
- No Vuex → Pinia migration.

## Decisions waiting on Dev

1. Second OSS app: (a) pick one without Vue-2-only UI libraries, e.g. a vue-cli app with plain components (my pick); (b) run on an Element UI app and report what blocks; (c) stop at one app.
2. One shared `.vue` reader: (a) keep copying sfc.ts into each Vue-family model (today); (b) publish it as its own package, e.g. `@codemod-models/vue-sfc`, that the models depend on (my pick: removes six copies and the globalThis registry trick; it is community code, not engine code, so it fits "no models built into jssg").
3. Order of migrations: the Vue migration expects Vue Router and Vuex to be migrated first and runs as a separate command. (a) keep three commands (today); (b) add a combined workflow package that runs all three (my pick, once a workflow can call another package's workflow or by importing their helpers).

## Calls made (worth knowing)

- Root-instance options other than components (router, store, i18n...) become `app.use(x)`.
- Global filters become `app.config.globalProperties.$filters`; local filters become methods and template calls.
- `Vue.use(Router/Vuex/VueI18n/Pinia)` outside the root file is removed (the root's app.use installs them); other plugins are left for a person.
- When a component's v-model moves to modelValue, parents' explicit `:value`/`@input` on that component follow (paths resolved for ./, ../, @/).
- `v-if` on a `v-for` element gets a wrapping `<template v-for>`; `v-bind="obj"` moves first; `<transition-group>` without tag gets `tag="span"`.
- Vue Router: link classes read from the router options are carried to `<router-link>` props; `new Vue({ router })` is left to the Vue migration. Vuex: `new Vue({ store })` likewise; TS packages that read `$store` get a `src/vuex.d.ts`.

## Resume

```sh
# engine CLI from the codemod repo, branch engine/2.1
cd ~/codemod && git checkout engine/2.1 && cargo build -p codemod   # binary at target/debug/codemod

cd ~/codemod-models && git pull && npm install
cd packages/vue/2-to-3   # or any package folder
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test tests/*.test.ts   # run from the package folder, else "pass 0"
npx tsc --noEmit -p .
~/codemod/target/debug/codemod workflow validate -w workflow.ts

# real app
git clone https://github.com/gothinkster/vue-realworld-example-app app && cd app && git checkout 116b919
git commit -qam base --allow-empty   # the CLI refuses to write over uncommitted changes
for w in vue-router/3-to-4 vuex/3-to-4 vue/2-to-3; do
  ~/codemod/target/debug/codemod workflow run -w ~/codemod-models/packages/$w --target . --no-interactive
  git add -A && git commit -qm "$w"
done
mkdir -p realworld/assets/theme && touch realworld/assets/theme/styles.css
npm install && npx vite build
```

## Known issues and engine 2.1 gaps

Full lists are in each package's GAPS.md. The main ones:

- No Vue grammar; the HTML grammar breaks on `<` inside `{{ }}` (own tokenizer).
- commitChanges rejects edits on parsed blocks (lifted to the file), and edits from several helpers or rules on one .vue file overlap (combineEdits; migrations run rule by rule on text and commit one edit per file).
- No way to detect a recovered parse (ERROR and MISSING nodes); template expressions with either are rejected.
- symbols() can't analyze parsed blocks (imports read by hand; Vuex has its own cross-file resolver).
- ensureImport/freshName treat property names as taken (`Vue.nextTick` → `nextTick2`), alias a name asked twice, and don't merge into an existing import (`importFromVue`, `importingOnce`, `unaliasPlan`).
- `remove()` leaves blank lines (`removeStatement`).
- `findAll` throws on a kind the grammar lacks (`type_identifier` in JS).
- runCallback can't select .vue files (tests use runWorkflow).
- A workflow can't run another package's workflow (three commands).
- Node ranges are UTF-8 bytes vs JS UTF-16 indexes.
- vue-router models' write helpers return Edit[]/Splice[] rather than commit changes (departure from conventions, noted in its README).
- Test harnesses write generated workflows to tests/.workflows (gitignored); the vue/2-to-3 harness writes atomically because parallel test files share one.

## Where things live

- Code: github.com/devagrawal09/codemod-models main, packages/vue/*, packages/vue-router/*, packages/vuex/*
- This doc: /mnt/project-files/handoff/vue-models-by-major.md, and docs/handoff/vue-models-by-major.md in codemod-models
- Working notes: /mnt/project-files/.task-notes/cmsg_01TSPGaAriSnWz4JvYSbfq2R8T5rctCPfYmE3gBUKxv8da/working-notes.md
- Conventions followed: /mnt/project-files/framework-models/CONVENTIONS.md; helper-agent brief: /mnt/project-files/framework-models/vue/AGENT-BRIEF-COMMON.md
- Local only (lost with the session): /home/user/oss/realworld-vue2, /home/user/oss/rw-full, /home/user/oss/rw-vue-only
