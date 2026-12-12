import { test } from "node:test";
import assert from "node:assert/strict";

import { read, rewrite } from "./harness.ts";

test("a .vue file's blocks are read with their attributes", async () => {
  const out = await read(
    `const s = sfcOf(root); return [s.template && s.template.lang, s.script.lang, s.script.setup, s.scriptSetup && s.scriptSetup.setup, s.styles.map((x) => x.attrs)];`,
    {
      "A.vue": `<template>\n  <p>hi</p>\n</template>\n<script lang="ts">\nexport default {}\n</script>\n<script setup lang="ts">\nconst a = 1\n</script>\n<style scoped>\np { color: red }\n</style>\n`,
    },
  );
  assert.deepEqual(out, ["html", "ts", false, true, [{ scoped: true }]]);
});

test("a script node's position is reported as its line in the .vue file", async () => {
  const out = await read(`const s = sfcOf(root); return at(s.script.node.find({ rule: { kind: "pair" } }));`, {
    "src/A.vue": `<template>\n  <p>hi</p>\n</template>\n\n<script>\nexport default {\n  name: "A",\n}\n</script>\n`,
  });
  assert.equal(out, "src/A.vue:7");
});

test("a reparsed script keeps its block ID and resolves to an anonymous owner", async () => {
  const out = await read(
    `const text = "<script>export default {}</script>";
    const first = sfcOf(parse("html", text).root()).script.node;
    const second = sfcOf(parse("html", text).root()).script.node;
    const block = blockOf(second);
    return [block.id === blockOf(first).id, block.owner.getRoot().filename(), block.owner.text()];`,
    { "A.vue": "<script>export default {}</script>" },
    { options: "{ checkVersion: false }" },
  );
  assert.deepEqual(out, [true, "", "<script>export default {}</script>"]);
});

test("a template expression with < inside {{ }} is read as an expression", async () => {
  const out = await read(`return findInterpolations(root).map((i) => i.node.kind());`, {
    "A.vue": `<template>\n  <p>{{ a < b ? 1 : 2 }}</p>\n</template>\n`,
  });
  assert.deepEqual(out, ["ternary_expression"]);
});

test("text with characters outside ASCII keeps edits in place", async () => {
  const out = await rewrite(
    `const [i] = findInterpolations(root); commitChanges(replaceValue(i, "b"));`,
    { "A.vue": `<template>\n  <p>héllo — {{ a }}</p>\n</template>\n` },
  );
  assert.equal(out, `<template>\n  <p>héllo — {{ b }}</p>\n</template>\n`);
});

test("an edit made on a script node is lifted to the .vue file", async () => {
  const out = await rewrite(
    `const s = sfcOf(root); const key = s.script.node.find({ rule: { kind: "property_identifier", regex: "^beforeDestroy$" } }); commitChanges(lift(key, [key.replace("beforeUnmount")]));`,
    { "A.vue": `<template><div /></template>\n<script>\nexport default {\n  beforeDestroy() {},\n}\n</script>\n` },
  );
  assert.equal(out, `<template><div /></template>\n<script>\nexport default {\n  beforeUnmount() {},\n}\n</script>\n`);
});

test("a template written in pug is left unread", async () => {
  const out = await read(`return [sfcOf(root).template.lang, findElements(root).length];`, {
    "A.vue": `<template lang="pug">\ndiv\n  p hi\n</template>\n`,
  });
  assert.deepEqual(out, ["pug", 0]);
});
