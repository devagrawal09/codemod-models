# @codemod-models/vue-3

A Vue 3 model for jssg: single-file components (template, `<script>`, `<script setup>`), the Options and Composition APIs, apps made with `createApp`, `emits`, multiple `v-model`s, custom directives, slots and the `<script setup>` macros, read as static data from `.vue`, `.js` and `.ts` files, with edits that go back into `.vue` files. It is built only on jssg's public APIs and knows only Vue 3: Vue is recognized through its import binding, never by bare name.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { vue } from "@codemod-models/vue-3";

await step("List undeclared events", forEachFile({ include: "src/**/*.vue" }, (file) => {
  const root = parse(file, { language: "html" }).root();
  const { findComponents, findEmitCalls, findEmits } = vue(); // throws unless the file's package is on vue 3.x
  return findComponents(root).flatMap((c) => {
    const declared = new Set(findEmits(c).map((e) => e.name));
    return findEmitCalls(c).filter((e) => e.event && !declared.has(e.event)).map((e) => e.event);
  });
}));
```

`vue({ checkVersion?: boolean })` checks that the nearest package.json declaring `vue` is on 3.x; `checkVersion: false` skips it. Parse `.vue` files as `html`.

## API

| Area | Helpers |
| --- | --- |
| The file | `sfcOf(root)`, `isSfc`, `blockOf`, `at` |
| Names | `apiOf(expr)` (`createApp`, `ref`), `findCallsTo(root, names)`, `importsOf` |
| Apps | `findApps` (`createApp`/`createSSRApp`, root component and props, chained and later calls to `use`, `component`, `directive`, `mixin`, `provide`, `mount`, `app.config.*` assignments, mount target) |
| Components | `findComponents` (kinds `sfc`, `define`, `global` for `app.component`, `inline`), `componentOf`, `findOptions`, `optionOf` |
| Options | `findProps`, `findData`, `findMembers`, `findComputed`, `findMethods`, `findWatchers`, `findLifecycleHooks` (Vue 3 names), `findLocalComponents`, `findMixins`, `findInjections`, `renderOf`, `findEmits`, `findModels` (props with a declared `update:prop`) |
| Instance | `findEmitCalls` (`this.$emit`, setup's `emit`/`ctx.emit`, `$emit` in the template), `findInstanceUses` |
| Directives | `findDirectiveDefinitions` (`app.directive` and local, with Vue 3 hook names) |
| Composition API | `findCompositionCalls`, `findSetupMacros` (`defineProps`, `defineEmits`, `defineModel`, `defineOptions`, `defineSlots`...), `findSetupBindings`, `setupOf` |
| Template | `findElements`, `findDirectives`, `findInterpolations`, `findComponentUses` (`teleport`, `suspense` are built in), `findSlotUses`, `findModelBindings` (argument, modifiers, on a component or element), `findListeners`, `attributeOf`, `directivesOf`, `attributesOf`, `parentOf`, `isNativeTag` |
| Edits | as in the Vue 2 model: `renameOption`, `removeOption`, `setOptionValue`, `replaceOption`, `addOption`, `replaceValue`, `renameAttribute`, `removeAttribute`, `addAttribute`, `templateEdits`, `lift`, `combineEdits` |

## Examples

```js
const app = createApp(App, { title: "Hi" });
app.use(router).component("Card", Card);
app.config.globalProperties.$http = http;
app.mount("#app");
```

```ts
findApps(root)[0];  // { factory: "createApp", rootNode: App, propsNode: { title }, calls: [use(router), component("Card")], config: [globalProperties.$http], mountNode: "#app" }
```

```vue
<script setup>
const props = defineProps({ modelValue: String, title: String });
const emit = defineEmits(["update:modelValue", "update:title"]);
</script>
<template><Field v-model:title.trim="title" /></template>
```

```ts
findSetupMacros(root).map((m) => m.name);          // ["defineProps", "defineEmits"]
findModelBindings(root)[0];                        // { prop: "title", modifiers: ["trim"], onComponent: true, ... }
```

## Tests

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
```

What jssg lacked and how the model works around it is in [GAPS.md](GAPS.md).
