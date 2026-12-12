import assert from "node:assert/strict";
import { test } from "node:test";
import { query, VITEST3 } from "./helpers.ts";

test("a vi imported from a local module is not Vitest's, with globals on", async () => {
  const out = await query({
    "package.json": VITEST3,
    "src/helpers.js": `export const mock = { fn: () => 1 };`,
    "src/a.test.js": `import { mock as vi } from "./helpers.js";
vi.fn();
vitest.fn();
`,
  }, "src/a.test.js", `return vt.findViUses(root).map((u) => u.node.text());`, { globals: true });
  assert.deepEqual(out, ["vitest"]);
});

test("local default and namespace imports are not Vitest globals", async () => {
  const out = await query({
    "package.json": VITEST3,
    "src/helpers.js": `export default () => {}; export const equal = () => {};`,
    "src/a.test.js": `import it, * as assert from "./helpers.js";
it("not a test", () => {});
test("real test", () => assert.equal(1, 2));
`,
  }, "src/a.test.js", `return [vt.findTests(root).map((t) => t.title), vt.exportOf(root.find("assert.equal(1, 2)").field("function").field("object"))];`, { globals: true });
  assert.deepEqual(out, [["real test"], null]);
});
