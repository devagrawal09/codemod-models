# @codemod-models/vue-2-to-3

A jssg codemod package that moves an app from Vue 2 to Vue 3, plus the rules it is built from, so other workflows can compose them. It reads Vue 2 code with [`@codemod-models/vue-2`](../2) and writes Vue 3 code with `codemod/ast-edit` and the model's `.vue` edits.

```sh
codemod workflow run -w path/to/vue-router-3-to-4 --target path/to/app   # first, if the app uses them
codemod workflow run -w path/to/vuex-3-to-4 --target path/to/app
codemod workflow run -w path/to/vue-2-to-3 --target path/to/app
```

The workflow finds every package on Vue 2, rewrites its `.vue`, `.js` and `.ts` files, bumps `vue` and the build packages that come with it, and returns what is left for a person as `path:line: api: reason`. Run the Vue Router and Vuex migrations first: this one installs whatever the root instance passed (`router`, `store`) with `app.use()`, and drops `Vue.use(Router)` and `Vue.use(Vuex)`.

## What it rewrites

| Vue 2 | Vue 3 |
| --- | --- |
| `new Vue({ router, store, render: h => h(App) }).$mount("#app")` | `const app = createApp(App); app.use(router); app.use(store); app.mount("#app")` |
| `Vue.component/directive/mixin/use` in the root file | `app.component/directive/mixin/use` |
| `Vue.prototype.$x = ...` | `app.config.globalProperties.$x = ...` |
| `Vue.config.productionTip`, `devtools` | dropped |
| `Vue.config.ignoredElements` | `app.config.compilerOptions.isCustomElement` |
| `Vue.filter("date", fn)` | `app.config.globalProperties.$filters = { date: fn }` |
| `{{ x \| date("LL") }}` | `{{ $filters.date(x, "LL") }}`, or `{{ date(x, "LL") }}` for a local filter |
| `filters: { ... }` | moved into `methods` |
| `Vue.nextTick`, `Vue.observable`, `Vue.extend`, `Vue.version` | `nextTick`, `reactive`, `defineComponent`, `version` imports |
| `Vue.set(o, k, v)`, `Vue.delete`, `this.$set`, `this.$delete` | `o.k = v`, `delete o.k` |
| `beforeDestroy`, `destroyed` | `beforeUnmount`, `unmounted` |
| `data: { ... }` | `data() { return { ... } }` |
| events a component emits | declared in `emits` |
| `value` prop + `input` event (or the `model` option) | `modelValue` + `update:modelValue`, and parents' explicit `:value`/`@input` on that component follow |
| `:title.sync="t"` | `v-model:title="t"` |
| `@click.native` | `@click` |
| `@keyup.13` | `@keyup.enter` |
| `@hook:mounted` | `@vue:mounted` |
| `v-on="$listeners"`, `this.$listeners` | removed (listeners come with `$attrs`), `this.$attrs` |
| `this.$scopedSlots` | `this.$slots` |
| `<template slot="x" slot-scope="p">`, `<p slot="x">` | `<template #x="p">`, `<template #x><p></template>` |
| `v-if` on a `v-for` element | a wrapping `<template v-for>` |
| `:key` on a `<template v-for>`'s child | on the `<template>` |
| `v-bind="obj"` after explicit attributes | moved first, so explicit attributes still win |
| `is="x"` on a native element | `is="vue:x"` |
| `enter-class`, `leave-class`, `.x-enter`, `.x-leave` | `enter-from-class`, `leave-from-class`, `.x-enter-from`, `.x-leave-from` |
| `<transition-group>` without `tag` | `tag="span"` (Vue 3 renders no wrapper) |
| `components: { C: () => import("./C.vue") }` | `defineAsyncComponent(() => import("./C.vue"))` |
| directive `bind`, `inserted`, `componentUpdated`, `unbind` | `beforeMount`, `mounted`, `updated`, `unmounted` |
| a watcher on an array in `data` | `deep: true` (Vue 3 fires only on replacement) |
| `render(h) { h("div", { attrs, on, domProps }) }` | `import { h }`, `render() { h("div", { id, onClick, innerHTML }) }` |
| `vue` 2, `vue-template-compiler`, `@vitejs/plugin-vue2`, `vue-loader` < 16, `@vue/test-utils` 1 | `vue` ^3.5, removed, `@vitejs/plugin-vue` (^6 on Vite 7, else ^5), `vue-loader` ^17, `@vue/test-utils` ^2 |

## What it leaves for a person

- `$on`, `$off`, `$once` and event buses (`new Vue()` with no options): Vue 3 has no instance events.
- `$children`, `$destroy`, `propsData`, `inline-template`, functional components and `<template functional>`.
- `this.$slots.x` read as an array (Vue 3's slots are functions).
- `v-model` modifiers on components, a dynamic `:slot`, `v-if` with `v-for` on one `<template>`, a directive with both `update` and `componentUpdated`.
- `Vue.use(plugin)` outside the root file, for plugins other than Vue Router, Vuex, vue-i18n and Pinia; `Vue.config.keyCodes`; more than one root instance.
- `@vue/test-utils` tests and Vue CLI settings, noted per package.

## Rules

`migrateFile(root, { models })` runs every rule on a file and returns `{ edits, manual, applied }`; `migrateText(path, text, options, rules)` runs a list of rules on text. Each rule (`RULES`, in order) reads a fresh parse of the text the rule before it left, so rules never overlap. `movedModel(root)` says whether a `.vue` file's component moves its `v-model` to `modelValue`; the workflow collects these first and passes them as `models` (by path) so parents follow.

## Tests

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
```

What jssg lacked and how the migration works around it is in [GAPS.md](GAPS.md).
