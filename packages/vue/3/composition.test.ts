import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

test("Composition API calls are found through named and namespace imports", async () => {
  const out = await read(`return findCompositionCalls(root).map((c) => c.api);`, {
    "a.ts": `import * as Vue from "vue";\nimport { useTemplateRef } from "vue";\nexport const a = Vue.ref(0);\nexport const el = useTemplateRef("el");\n`,
  });
  assert.deepEqual(out, ["ref", "useTemplateRef"]);
});

test("Vue 3's macros include defineModel, defineOptions and defineSlots", async () => {
  const out = await read(`return findSetupMacros(root).map((m) => [m.name, m.bindingNode && m.bindingNode.text()]);`, {
    "A.vue": `<script setup lang="ts">\ndefineOptions({ name: "A" });\nconst model = defineModel<string>();\nconst slots = defineSlots<{ default(): any }>();\n</script>\n`,
  });
  assert.deepEqual(out, [["defineOptions", null], ["defineModel", "model"], ["defineSlots", "slots"]]);
});

test("script setup exposes its top-level names to the template", async () => {
  const out = await read(`return findSetupBindings(root).map((b) => b.name);`, {
    "A.vue": `<script setup>\nimport Card from "./Card.vue";\nimport { ref as r } from "vue";\nconst count = r(0);\nclass Store {}\n</script>\n`,
  });
  assert.deepEqual(out, ["Card", "r", "count", "Store"]);
});
