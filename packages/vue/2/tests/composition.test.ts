import { test } from "node:test";
import assert from "node:assert/strict";

import { read } from "./harness.ts";

test("Composition API calls are found through vue's named imports", async () => {
  const out = await read(`return findCompositionCalls(root).map((c) => c.api);`, {
    "a.js": `import { ref as r, computed, onMounted } from "vue";\nexport function useX() { const a = r(0); const b = computed(() => a.value); onMounted(() => {}); return { a, b } }\n`,
  });
  assert.deepEqual(out, ["ref", "computed", "onMounted"]);
});

test("script setup macros give their binding and type argument", async () => {
  const out = await read(`return findSetupMacros(root).map((m) => [m.name, m.bindingNode && m.bindingNode.text(), m.typeNode && m.typeNode.text()]);`, {
    "A.vue": `<script setup lang="ts">\nconst props = defineProps<{ title: string }>();\nconst emit = defineEmits(["save"]);\n</script>\n`,
  });
  assert.deepEqual(out, [["defineProps", "props", "<{ title: string }>"], ["defineEmits", "emit", null]]);
});

test("script setup exposes its top-level names to the template", async () => {
  const out = await read(`return findSetupBindings(root).map((b) => b.name);`, {
    "A.vue": `<script setup>\nimport Card from "./Card.vue";\nimport { ref } from "vue";\nconst { a, b: c } = useX();\nfunction save() {}\n</script>\n`,
  });
  assert.deepEqual(out, ["Card", "ref", "a", "c", "save"]);
});

test("a component's setup option is read", async () => {
  const out = await read(`const [c] = findComponents(root); return setupOf(c).kind();`, {
    "A.vue": `<script>\nexport default { setup(props) { return {} } }\n</script>\n`,
  });
  assert.equal(out, "method_definition");
});
