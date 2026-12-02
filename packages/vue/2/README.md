# @codemod-models/vue-2

A Vue 2 model for jssg: single-file components (template, script, style), the Options API, the Composition API Vue 2.7 ships, the global API (`Vue.*`), root instances, custom directives, filters, slots, `v-model` and `.sync`, read as static data from `.vue`, `.js` and `.ts` files, with edits that go back into `.vue` files. It is built only on jssg's public APIs and knows only Vue 2: Vue is recognized through its import binding (default, named, namespace, aliased, `require()`), never by bare name.

```ts
import { parse } from "codemod/ast-grep";
import { commitChanges, forEachFile, step } from "codemod/workflow";
import { vue } from "@codemod-models/vue-2";

await step("Rename beforeDestroy", forEachFile({ include: "src/**/*.{vue,js,ts}" }, (file) => {
  const root = parse(file, { language: file.path.endsWith(".vue") ? "html" : undefined }).root();
  const { findComponents, optionOf, renameOption } = vue(); // throws unless the file's package is on vue 2.x
  commitChanges(findComponents(root).flatMap((c) => {
    const hook = optionOf(c, "beforeDestroy");
    return hook ? renameOption(hook, "beforeUnmount") : [];
  }));
}));
```

`vue({ checkVersion?: boolean })` checks that the nearest package.json declaring `vue` is on 2.x (the lockfile's version first, then the range); `checkVersion: false` skips it. Parse `.vue` files as `html`: the helpers read the `<script>`, `<script setup>` and `<template>` blocks themselves, and every helper's nodes carry where they are (`at(node)` gives `src/App.vue:12`).

## API

| Area | Helpers |
| --- | --- |
| The file | `sfcOf(root)` (blocks: `template`, `script`, `scriptSetup`, `styles`, `customBlocks`), `isSfc`, `blockOf`, `at` |
| Names | `apiOf(expr)` (`Vue`, `Vue.config.productionTip`, `ref`), `findCallsTo(root, paths)`, `importsOf` |
| Components | `findComponents` (kinds `sfc`, `extend`, `global`, `root`, `define`, `inline`), `componentOf`, `findOptions`, `optionOf` |
| Options | `findProps` (type, required, default, validator), `findData`, `findMembers`, `findComputed`, `findMethods`, `findWatchers` (option and `this.$watch`), `findLifecycleHooks`, `findLocalComponents` (source, async), `findMixins`, `findInjections`, `modelOf` (with Vue 2's `value`/`input` defaults), `isFunctional`, `renderOf` (the function, its `h`, its calls) |
| Instance | `findEmitCalls` (`this.$emit` in scripts, `$emit` in the template), `findInstanceUses` (`this.$x`, through `const vm = this` too) |
| Directives | `findDirectiveDefinitions` (global and local, with hooks) |
| Global API | `findGlobalApiUses(root, name?)` (calls, `Vue.config.x =`, `Vue.prototype.$x =`), `findGlobalRegistrations`, `findRootInstances` (root component, mount target, plugin options like `router` and `store`, event buses) |
| Composition API (2.7) | `findCompositionCalls`, `findSetupMacros`, `findSetupBindings`, `setupOf` |
| Template | `findElements`, `findDirectives` (values parsed as JS), `findInterpolations`, `findFilterUses`, `findComponentUses`, `findSlotUses` (`v-slot` and `slot`/`slot-scope`), `findTwoWayBindings` (`v-model`, `.sync`), `findListeners`, `attributeOf`, `directivesOf`, `attributesOf`, `parentOf`, `isNativeTag` |
| Edits | `renameOption`, `removeOption`, `setOptionValue`, `replaceOption`, `addOption`, `replaceValue`, `renameAttribute`, `removeAttribute`, `addAttribute`, `templateEdits`, `lift` (ast-edit edits on a block's nodes, as file edits), `combineEdits` (several helpers' edits to one file, as edits that commit together) |

## Examples

```vue
<template>
  <li v-for="item in items" :key="item.id">{{ item.when | date("LL") }}</li>
</template>
<script>
export default {
  props: { items: { type: Array, required: true } },
  filters: { date: formatDate },
  beforeDestroy() { this.$emit("closing"); },
};
</script>
```

```ts
findFilterUses(root)[0];           // { name: "date", inputNode: item.when, argNodes: ['"LL"'], ... }
findProps(c);                      // [{ name: "items", type: "Array", required: true, ... }]
findLifecycleHooks(c)[0].name;     // "beforeDestroy"
findEmitCalls(c)[0].event;         // "closing"
```

```js
import Vue from "vue";
Vue.prototype.$http = http;
new Vue({ router, store, render: (h) => h(App) }).$mount("#app");
```

```ts
findRootInstances(root)[0];        // { component: App, mountNode: "#app", pluginOptions: [router, store], isEventBus: false, ... }
findGlobalApiUses(root, "prototype")[0].path; // "Vue.prototype.$http"
```

## Tests

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
```

What jssg lacked and how the model works around it is in [GAPS.md](GAPS.md).
