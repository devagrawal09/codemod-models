import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate } from "./harness.ts";

test("$on, $off and $once are listed for a person", async () => {
  const r = await migrate({ "src/A.vue": `<template>\n  <div />\n</template>\n\n<script>\nexport default {\n  mounted() { this.$on("x", f); },\n};\n</script>\n` });
  assert.match(r.manual.join("\n"), /src\/A\.vue:7: \$on/);
});

test("$children is listed for a person", async () => {
  const r = await migrate({ "src/a.js": `export default {\n  mounted() { this.$children.forEach(f); },\n};\n` });
  assert.match(r.manual.join("\n"), /src\/a\.js:2: \$children/);
});

test("functional templates are listed for a person", async () => {
  const r = await migrate({ "src/A.vue": `<template functional>\n  <div>{{ props.a }}</div>\n</template>\n` });
  assert.match(r.manual.join("\n"), /src\/A\.vue:1: /);
});
