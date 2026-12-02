import { test } from "node:test";
import assert from "node:assert/strict";

import { failure, rewrite } from "./harness.ts";

const sfc = (template: string, script: string) => `<template>\n${template}\n</template>\n\n<script>\n${script}\n</script>\n`;

test("renameOption renames an option in a .vue file", async () => {
  const out = await rewrite(`const [c] = findComponents(root); commitChanges(renameOption(optionOf(c, "unmounted"), "beforeUnmount"));`, {
    "A.vue": sfc(`  <div />`, `export default {\n  unmounted() {\n    this.stop();\n  },\n};`),
  });
  assert.equal(out, sfc(`  <div />`, `export default {\n  beforeUnmount() {\n    this.stop();\n  },\n};`));
});

test("renameOption gives a shorthand property a key", async () => {
  const out = await rewrite(`const [c] = findComponents(root); commitChanges(renameOption(optionOf(c, "destroyed"), "unmounted"));`, {
    "a.js": `import { defineComponent } from "vue";\nexport default defineComponent({ destroyed });\n`,
  });
  assert.equal(out, `import { defineComponent } from "vue";\nexport default defineComponent({ unmounted: destroyed });\n`);
});

test("removeOption removes the option and its comma", async () => {
  const out = await rewrite(`const [c] = findComponents(root); commitChanges(removeOption(optionOf(c, "inheritAttrs")));`, {
    "A.vue": sfc(`  <div />`, `export default {\n  inheritAttrs: false,\n  props: ["a"],\n};`),
  });
  assert.equal(out, sfc(`  <div />`, `export default {\n  props: ["a"],\n};`));
});

test("addOption adds an option after the one named", async () => {
  const out = await rewrite(`const [c] = findComponents(root); commitChanges(addOption(c, 'emits: ["save"]', { after: "props" }));`, {
    "A.vue": sfc(`  <div />`, `export default {\n  props: ["a"],\n  data() { return {} },\n};`),
  });
  assert.equal(out, sfc(`  <div />`, `export default {\n  props: ["a"],\n  emits: ["save"],\n  data() { return {} },\n};`));
});

test("setOptionValue replaces an option's value", async () => {
  const out = await rewrite(`const [c] = findComponents(root); commitChanges(setOptionValue(optionOf(c, "name"), '"Row"'));`, {
    "A.vue": sfc(`  <div />`, `export default { name: "Card" };`),
  });
  assert.equal(out, sfc(`  <div />`, `export default { name: "Row" };`));
});

test("template edits rename, remove and add attributes", async () => {
  const out = await rewrite(
    `const [btn] = findElements(root, "Btn");
     const stop = findListeners(root, "click")[0];
     commitChanges(combineEdits(root, [
       ...renameAttribute(btn, stop.directive.attr, "@click"),
       ...removeAttribute(btn, attributeOf(btn, "title")),
       ...addAttribute(btn, "type", "button"),
     ]));`,
    { "A.vue": `<template>\n  <Btn @click.stop="go" title="end" />\n</template>\n` },
  );
  assert.equal(out, `<template>\n  <Btn @click="go" type="button" />\n</template>\n`);
});

test("replaceValue keeps an attribute's quotes valid", async () => {
  const out = await rewrite(`const [d] = findDirectives(root, "bind"); commitChanges(replaceValue(d, 'formatDate(date, "LL")'));`, {
    "A.vue": `<template>\n  <p :title="format(date, 'LL')"></p>\n</template>\n`,
  });
  assert.equal(out, `<template>\n  <p :title="formatDate(date, 'LL')"></p>\n</template>\n`);
});

test("combineEdits commits script and template edits to one file together", async () => {
  const out = await rewrite(
    `const [c] = findComponents(root);
     const [i] = findInterpolations(root);
     commitChanges(combineEdits(root, [...renameOption(optionOf(c, "destroyed"), "unmounted"), ...replaceValue(i, "total")]));`,
    { "A.vue": sfc(`  <p>{{ sum }}</p>`, `export default { destroyed() {}, mounted() {} };`) },
  );
  assert.equal(out, sfc(`  <p>{{ total }}</p>`, `export default { unmounted() {}, mounted() {} };`));
});

test("combineEdits keeps two changes to the same script", async () => {
  const out = await rewrite(
    `const [c] = findComponents(root);
     commitChanges(combineEdits(root, [...renameOption(optionOf(c, "destroyed"), "unmounted"), ...renameOption(optionOf(c, "beforeDestroy"), "beforeUnmount")]));`,
    { "A.vue": sfc(`  <p />`, `export default { beforeDestroy() {}, destroyed() {} };`) },
  );
  assert.equal(out, sfc(`  <p />`, `export default { beforeUnmount() {}, unmounted() {} };`));
});

test("combineEdits throws when two changes overlap, naming the line", async () => {
  const message = await failure(
    `const [c] = findComponents(root);
     return combineEdits(root, [...removeOption(optionOf(c, "destroyed")), ...renameOption(optionOf(c, "destroyed"), "unmounted")]);`,
    { "A.vue": sfc(`  <p />`, `export default { destroyed() {} };`) },
  );
  assert.match(message, /A\.vue:6: two changes overlap/);
});

test("an edit on a template expression's node is lifted to the file", async () => {
  const out = await rewrite(
    `const [d] = findDirectives(root, "if"); const id = d.node; commitChanges(lift(id, [id.replace("visible")]));`,
    { "A.vue": `<template>\n  <p v-if="shown">x</p>\n</template>\n` },
  );
  assert.equal(out, `<template>\n  <p v-if="visible">x</p>\n</template>\n`);
});
