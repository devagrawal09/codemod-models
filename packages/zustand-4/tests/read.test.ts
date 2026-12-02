import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, ZUSTAND_4 } from "./harness.ts";

describe("stores", () => {
  test("a default import is create, and a local create is not Zustand's", async () => {
    const out = await read(`return zustand().findStores(root).map((s) => s.nameNode.text());`, {
      ...ZUSTAND_4,
      "a.tsx": `import create from "zustand";\nexport const useA = create(() => ({ a: 1 }));\nfunction f() { const create = (x) => x; return create(() => ({})); }`,
    });
    assert.deepEqual(out["a.tsx"], ["useA"]);
  });
});

describe("selectors", () => {
  test("shallow as the equality argument, and useShallow around the selector, are both recognized", async () => {
    const out = await read(`return zustand().findSelectors(root).map((s) => [s.equality, !!s.useShallowNode, s.selectorNode.text()]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nimport { shallow } from "zustand/shallow";\nimport { useShallow } from "zustand/react/shallow";
const useBear = create(() => ({ a: 1, b: 2 }));
const x = useBear((s) => [s.a], shallow);
const y = useBear(useShallow((s) => [s.b]));
const z = useBear((s) => s.a, (a, b) => a === b);`,
    });
    assert.deepEqual(out["a.tsx"], [["shallow", false, "(s) => [s.a]"], [null, true, "(s) => [s.b]"], ["custom", false, "(s) => s.a"]]);
  });
});

describe("versions", () => {
  test("a file declaring zustand ^4.5.7 is read", async () => {
    const out = await read(`return zustand().findStores(root).length;`, { ...ZUSTAND_4, "a.tsx": `export {};` });
    assert.equal(out["a.tsx"], 0);
  });

  for (const range of ["^3.7.0", "^5.0.0"]) {
    test(`a file declaring zustand ${range} fails, naming the file, its range and checkVersion`, async () => {
      const errors = await failures(`return zustand().findStores(root);`, {
        "package.json": JSON.stringify({ dependencies: { zustand: range } }),
        "a.tsx": `export {};`,
      });
      assert.match(errors[0] ?? "", new RegExp(`a\\.tsx: .*declares zustand \\${range}; pass zustand\\(\\{ checkVersion: false \\}\\)`));
    });
  }
});
