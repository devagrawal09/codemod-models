import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, rewrites, ZUSTAND_4 } from "./harness.ts";

/** Every 4 → 5 helper, as a codemod would run them together. */
const all = `const m = zustand();
  return { commit: [
    ...m.migrateImports(root),
    ...m.findStores(root).flatMap(m.migrateStore),
    ...m.findSelectors(root).filter(m.canMigrateSelector).flatMap(m.migrateSelector),
  ] };`;

const migrates = (before: Record<string, string>, after: Record<string, string>) => rewrites(all, { ...ZUSTAND_4, ...before }, after);

describe("imports", () => {
  test("default imports become named, and selectors that already work stay as they are", async () => {
    await migrates(
      {
        "a.tsx": `import create from "zustand";
import createStore from "zustand/vanilla";
export const useBear = create(() => ({ bears: 0 }));
export const store = createStore(() => ({ a: 1 }));
export const B = () => useBear((s) => s.bears);
`,
      },
      {
        "a.tsx": `import { create } from "zustand";
import { createStore } from "zustand/vanilla";
export const useBear = create(() => ({ bears: 0 }));
export const store = createStore(() => ({ a: 1 }));
export const B = () => useBear((s) => s.bears);
`,
      },
    );
  });

  test("zustand/context fails: 5 removed it", async () => {
    const errors = await failures(`return { commit: zustand().migrateImports(root) };`, {
      ...ZUSTAND_4,
      "a.tsx": `import createContext from "zustand/context";\nconst { Provider } = createContext();\n`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:1:1: zustand\/context is gone in 5/);
  });
});

describe("selectors", () => {
  test("shallow as the equality argument becomes useShallow around the selector", async () => {
    await migrates(
      {
        "a.tsx": `import { create } from "zustand";
import { shallow } from "zustand/shallow";
const useBear = create(() => ({ a: 1, b: 2 }));
export const B = () => useBear((s) => [s.a, s.b], shallow);
`,
      },
      {
        "a.tsx": `import { create } from "zustand";
import { useShallow } from "zustand/shallow";
const useBear = create(() => ({ a: 1, b: 2 }));
export const B = () => useBear(useShallow((s) => [s.a, s.b]));
`,
      },
    );
  });

  test("useStore with shallow keeps its store argument", async () => {
    await migrates(
      {
        "a.tsx": `import { useStore } from "zustand";
import shallow from "zustand/shallow";
import { store } from "./store";
export const B = () => useStore(store, (s) => ({ a: s.a }), shallow);
`,
      },
      {
        "a.tsx": `import { useStore } from "zustand";
import { useShallow } from "zustand/shallow";
import { store } from "./store";
export const B = () => useStore(store, useShallow((s) => ({ a: s.a })));
`,
      },
    );
  });

  test("a selector returning a new object of state values is wrapped in useShallow", async () => {
    await migrates(
      {
        "store.tsx": `import { create } from "zustand";\nexport const useBear = create(() => ({ a: 1, b: 2 }));\n`,
        "a.tsx": `import { useBear } from "./store";\nexport const B = () => { const { a, b } = useBear((s) => ({ a: s.a, b: s.b })); return a + b; };\n`,
      },
      {
        "a.tsx": `import { useShallow } from "zustand/shallow";
import { useBear } from "./store";\nexport const B = () => { const { a, b } = useBear(useShallow((s) => ({ a: s.a, b: s.b }))); return a + b; };\n`,
      },
    );
  });

  test("a selector returning new values every call fails: useShallow can't make it stable", async () => {
    const errors = await failures(`const m = zustand(); return { commit: m.findSelectors(root).flatMap(m.migrateSelector) };`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nconst useBear = create(() => ({ xs: [] }));\nconst ys = useBear((s) => s.xs.map((x) => ({ x })));\n`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:3:20: the selector returns new values on every call/);
  });
});

describe("equality functions", () => {
  test("a hook called with a custom equality function anywhere gets its store from createWithEqualityFn", async () => {
    await migrates(
      {
        "store.tsx": `import { create } from "zustand";\nexport const useBear = create(() => ({ bears: 0 }));\n`,
        "a.tsx": `import { useBear } from "./store";\nexport const B = () => useBear((s) => s.bears, (a, b) => Math.abs(a - b) < 1);\n`,
      },
      {
        "store.tsx": `import { createWithEqualityFn } from "zustand/traditional";\nexport const useBear = createWithEqualityFn(() => ({ bears: 0 }));\n`,
      },
    );
  });

  test("useStore with a custom equality function becomes useStoreWithEqualityFn", async () => {
    await migrates(
      {
        "a.tsx": `import { useStore } from "zustand";
import { store } from "./store";
export const B = () => useStore(store, (s) => s.bears, (a, b) => a === b);
`,
      },
      {
        "a.tsx": `import { useStoreWithEqualityFn } from "zustand/traditional";
import { store } from "./store";
export const B = () => useStoreWithEqualityFn(store, (s) => s.bears, (a, b) => a === b);
`,
      },
    );
  });
});

describe("upgrade problems", () => {
  test("destroy() is listed: 5 removed it and no helper rewrites it", async () => {
    const out = await read(`return zustand().findUpgradeProblems(root).map((p) => p.message);`, {
      ...ZUSTAND_4,
      "a.tsx": `import { create } from "zustand";\nconst useBear = create(() => ({ bears: 0 }));\nuseBear.destroy();\n`,
    });
    assert.deepEqual(out["a.tsx"], ["a.tsx:3:1: destroy() is gone in 5; call the unsubscribe functions subscribe() returns"]);
  });
});
