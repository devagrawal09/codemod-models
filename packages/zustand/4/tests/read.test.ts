import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, ZUSTAND_4 } from "./harness.ts";

const state = `const m = zustand(); return m.findStores(root).map((s) => { const st = m.stateOf(s); return [[...st.fields.keys()], [...st.actions.keys()]]; });`;

describe("stores", () => {
  test("a create() store gives its hook name, middlewares outermost first, and its set parameter", async () => {
    const out = await read(`const [s] = zustand().findStores(root); return [s.api, s.bound, s.nameNode.text(), s.middlewares.map((m) => m.name), s.setNode.text()];`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
export const useBear = create(devtools(persist((set) => ({ bears: 0 }), { name: "bears" })));`,
    });
    assert.deepEqual(out["a.tsx"], ["create", true, "useBear", ["devtools", "persist"], "set"]);
  });

  test("a store's state splits into fields and actions", async () => {
    const out = await read(state, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";
export const useBear = create((set) => ({ bears: 0, honey: [], increase: (by) => set((s) => ({ bears: s.bears + by })), reset() { set({ bears: 0 }); } }));`,
    });
    assert.deepEqual(out["a.tsx"], [[["bears", "honey"], ["increase", "reset"]]]);
  });

  test("curried create<T>()(...) is one store with its state type", async () => {
    const out = await read(`return zustand().findStores(root).map((s) => [s.curried, s.typeNode.text(), s.stateNodes.length]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\ntype Bear = { bears: number };\nexport const useBear = create<Bear>()((set) => ({ bears: 0 }));`,
    });
    assert.deepEqual(out["a.tsx"], [[true, "Bear", 1]]);
  });

  test("combine's initial object and actions are both state", async () => {
    const out = await read(state, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nimport { combine } from "zustand/middleware";
export const useBear = create(combine({ bears: 0 }, (set) => ({ increase: () => set((s) => ({ bears: s.bears + 1 })) })));`,
    });
    assert.deepEqual(out["a.tsx"], [[["bears"], ["increase"]]]);
  });

  test("slices spread in from another file are part of the state", async () => {
    const out = await read(state, {
      ...ZUSTAND_4,
      "slices.ts": `export const createBearSlice = (set) => ({ bears: 0, addBear: () => set((s) => ({ bears: s.bears + 1 })) });`,
      "a.tsx": `import { create } from "zustand";\nimport { createBearSlice } from "./slices";
export const useBound = create((...a) => ({ fish: 0, ...createBearSlice(...a) }));`,
    });
    assert.deepEqual(out["a.tsx"], [[["fish", "bears"], ["addBear"]]]);
  });

  test("a default import is create, and a local create is not Zustand's", async () => {
    const out = await read(`return zustand().findStores(root).map((s) => s.nameNode.text());`, {
      ...ZUSTAND_4,
      "a.tsx": `import create from "zustand";\nexport const useA = create(() => ({ a: 1 }));\nfunction f() { const create = (x) => x; return create(() => ({})); }`,
    });
    assert.deepEqual(out["a.tsx"], ["useA"]);
  });

  test("a createStore store is not a hook", async () => {
    const out = await read(`return zustand().findStores(root).map((s) => [s.api, s.bound]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { createStore } from "zustand/vanilla";\nexport const store = createStore(() => ({ a: 1 }));`,
    });
    assert.deepEqual(out["a.tsx"], [["createStore", false]]);
  });
});

describe("zustand/context", () => {
  test("a default import of zustand/context is its createContext", async () => {
    const out = await read(`return zustand().findApiCalls(root, ["createContext"]).map((c) => [c.api.name, c.api.module, c.api.isDefault]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import createContext from "zustand/context";\nconst { Provider, useStore } = createContext();`,
    });
    assert.deepEqual(out["a.tsx"], [["createContext", "zustand/context", true]]);
  });
});

describe("selectors", () => {
  const selectors = `return zustand().findSelectors(root).map((s) => [s.keys, s.result]);`;
  const store = `import { create } from "zustand";\nexport const useBear = create(() => ({ bears: 0, xs: [] }));\n`;

  const cases: [string, string, unknown][] = [
    ["a member read is a value", `useBear((s) => s.bears)`, [["bears"], "value"]],
    ["a destructured read names its keys", `useBear(({ bears, xs }) => bears + xs.length)`, [["bears", "xs"], "value"]],
    ["an object literal is a container", `useBear((s) => ({ a: s.bears, b: s.xs }))`, [["bears", "xs"], "container"]],
    ["filter() makes a container", `useBear((s) => s.xs.filter(Boolean))`, [["xs"], "container"]],
    ["map() is computed", `useBear((s) => s.xs.map((x) => ({ x })))`, [["xs"], "computed"]],
    ["a call of another function is unknown", `useBear((s) => pick(s))`, [null, "unknown"]],
    ["no selector reads the whole state", `useBear()`, [null, "value"]],
  ];
  for (const [name, call, expected] of cases) {
    test(name, async () => {
      const out = await read(selectors, { ...ZUSTAND_4, "a.tsx": `${store}const x = ${call};` });
      assert.deepEqual(out["a.tsx"], [expected]);
    });
  }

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

  test("a hook imported from the store's file is found, with its store", async () => {
    const out = await read(`return zustand().findSelectors(root).map((s) => [s.api, s.store?.nameNode.text()]);`, {
      ...ZUSTAND_4,
      "store.ts": store,
      "a.tsx": `import { useBear } from "./store";\nexport const B = () => <p>{useBear((s) => s.bears)}</p>;`,
    });
    assert.deepEqual(out["a.tsx"], [["hook", "useBear"]]);
  });

  test("useStore reads a vanilla store", async () => {
    const out = await read(`return zustand().findSelectors(root).map((s) => [s.api, s.store?.api, s.keys]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { useStore } from "zustand";\nimport { createStore } from "zustand/vanilla";
const store = createStore(() => ({ a: 1 }));
const a = useStore(store, (s) => s.a);`,
    });
    assert.deepEqual(out["a.tsx"], [["useStore", "createStore", ["a"]]]);
  });
});

describe("access and writes", () => {
  test("getState, setState and subscribe outside React are store access", async () => {
    const out = await read(`return zustand().findStoreAccess(root).map((a) => a.kind);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nconst useBear = create(() => ({ bears: 0 }));
useBear.setState({ bears: 1 });\nconst n = useBear.getState().bears;\nuseBear.subscribe(console.log);`,
    });
    assert.deepEqual(out["a.tsx"], ["setState", "getState", "subscribe"]);
  });

  test("destroy() is store access", async () => {
    const out = await read(`return zustand().findStoreAccess(root).map((a) => a.kind);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nconst useBear = create(() => ({ bears: 0 }));\nuseBear.destroy();`,
    });
    assert.deepEqual(out["a.tsx"], ["destroy"]);
  });

  test("writes give the keys an object, an updater or an immer draft sets, and whether they replace", async () => {
    const out = await read(`const m = zustand(); return m.findWrites(m.findStores(root)[0]).map((w) => [w.keys, w.replace]);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nimport { immer } from "zustand/middleware/immer";
const useBear = create(immer((set) => ({
  bears: 0, fish: 0,
  a: () => set({ bears: 1 }),
  b: () => set((s) => ({ fish: s.fish + 1 })),
  c: () => set((s) => { s.bears += 1; }),
  d: () => set({ bears: 0, fish: 0 }, true),
})));`,
    });
    assert.deepEqual(out["a.tsx"], [[["bears"], false], [["fish"], false], [["bears"], false], [["bears", "fish"], true]]);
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
