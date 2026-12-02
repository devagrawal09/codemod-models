import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, rewrites, SOLID_1, SOLID_2 } from "./harness.ts";

const each = (helper: string, find: string) =>
  `const m = solid(); return { commit: m.${find}(root).flatMap((x) => m.${helper}(x)) };`;

describe("migrateImports", () => {
  test("1.x subpaths move to their 2.0 modules", async () => {
    await rewrites(`return { commit: solid().migrateImports(root) };`, {
      ...SOLID_1,
      "a.tsx": `import { render } from "solid-js/web";\nimport { createStore } from "solid-js/store";\n`,
    }, {
      "a.tsx": `import { render } from "@solidjs/web";\nimport { createStore } from "solid-js";\n`,
    });
  });

  test("a renamed export takes its new name at the import and every use", async () => {
    await rewrites(`return { commit: solid().migrateImports(root) };`, {
      ...SOLID_1,
      "a.tsx": `import { Suspense } from "solid-js";\nexport const A = () => <Suspense fallback="..."><B /></Suspense>;\n`,
    }, {
      "a.tsx": `import { Loading } from "solid-js";\nexport const A = () => <Loading fallback="..."><B /></Loading>;\n`,
    });
  });

  test("a renamed export whose new name is taken keeps its local name", async () => {
    await rewrites(`return { commit: solid().migrateImports(root) };`, {
      ...SOLID_1,
      "a.tsx": `import { mergeProps } from "solid-js";\nconst merge = 1;\nmergeProps(a, b);\n`,
    }, {
      "a.tsx": `import { merge as mergeProps } from "solid-js";\nconst merge = 1;\nmergeProps(a, b);\n`,
    });
  });

  test("onMount with a concise body becomes onSettled with a block, so its value isn't cleanup", async () => {
    await rewrites(`return { commit: solid().migrateImports(root) };`, {
      ...SOLID_1,
      "a.tsx": `import { onMount } from "solid-js";\nonMount(() => el.focus());\n`,
    }, {
      "a.tsx": `import { onSettled } from "solid-js";\nonSettled(() => { el.focus(); });\n`,
    });
  });

  test("a renamed member of a namespace import is renamed", async () => {
    await rewrites(`return { commit: solid().migrateImports(root) };`, {
      ...SOLID_1,
      "a.tsx": `import * as S from "solid-js";\nconst x = <S.ErrorBoundary fallback="!"><B /></S.ErrorBoundary>;\n`,
    }, {
      "a.tsx": `import * as S from "solid-js";\nconst x = <S.Errored fallback="!"><B /></S.Errored>;\n`,
    });
  });
});

describe("control flow and JSX", () => {
  test("<Index> becomes a non-keyed <For> with the same callback", async () => {
    await rewrites(`const m = solid(); return { commit: m.findControlFlow(root).filter((f) => f.api === "Index").flatMap(m.migrateIndex) };`, {
      ...SOLID_1,
      "a.tsx": `import { Index } from "solid-js";\nconst x = <Index each={rows()}>{(row, i) => <li>{row().name}</li>}</Index>;\n`,
    }, {
      "a.tsx": `import { Index, For } from "solid-js";\nconst x = <For each={rows()} keyed={false}>{(row, i) => <li>{row().name}</li>}</For>;\n`,
    });
  });

  test("an error boundary's error parameter is read as an accessor", async () => {
    await rewrites(`const m = solid(); return { commit: m.findControlFlow(root).flatMap(m.migrateErrorBoundaryFallback) };`, {
      ...SOLID_1,
      "a.tsx": `import { ErrorBoundary } from "solid-js";\nconst x = <ErrorBoundary fallback={(err, reset) => <p onClick={reset}>{err.message}</p>}><B /></ErrorBoundary>;\n`,
    }, {
      "a.tsx": `import { ErrorBoundary } from "solid-js";\nconst x = <ErrorBoundary fallback={(err, reset) => <p onClick={reset}>{err().message}</p>}><B /></ErrorBoundary>;\n`,
    });
  });

  test("a 1.x .Provider becomes the context itself", async () => {
    await rewrites(`const m = solid(); return { commit: m.findContexts(root).flatMap((c) => m.findProviders(c)).flatMap(m.migrateProvider) };`, {
      ...SOLID_1,
      "a.tsx": `import { createContext } from "solid-js";\nconst Theme = createContext("light");\nconst x = <Theme.Provider value="dark"><B /></Theme.Provider>;\n`,
    }, {
      "a.tsx": `import { createContext } from "solid-js";\nconst Theme = createContext("light");\nconst x = <Theme value="dark"><B /></Theme>;\n`,
    });
  });

  test("classList merges into an element's class as an array", async () => {
    await rewrites(each("migrateClassList", "findClassLists"), {
      ...SOLID_1,
      "a.tsx": `const x = <div class="card" classList={{ active: on() }} />;\n`,
    }, {
      "a.tsx": `const x = <div  class={["card", { active: on() }]} />;\n`,
    });
  });

  test("a directive use becomes a ref call with the accessor 1.x passed", async () => {
    await rewrites(each("migrateDirectiveUse", "findDirectiveUses"), {
      ...SOLID_1,
      "a.tsx": `const x = <input use:tooltip={opts} />;\n`,
    }, {
      "a.tsx": `const x = <input ref={tooltip(() => opts)} />;\n`,
    });
  });
});

describe("effects", () => {
  const cases: [string, string, string][] = [
    ["one dependency", `createEffect(on(id, (v) => load(v)));`, `createEffect(id, (v) => load(v));`],
    ["a dependency array", `createEffect(on([a, b], ([x, y]) => f(x, y)));`, `createEffect(() => [a(), b()], ([x, y]) => f(x, y));`],
    ["defer", `createEffect(on(id, (v) => load(v), { defer: true }));`, `createEffect(id, (v) => load(v), { defer: true });`],
  ];
  for (const [name, before, after] of cases) {
    test(`an on() effect with ${name} splits into compute and apply`, async () => {
      await rewrites(each("migrateEffect", "findEffects"), {
        ...SOLID_1,
        "a.tsx": `import { createEffect, on } from "solid-js";\n${before}\n`,
      }, { "a.tsx": `import { createEffect, on } from "solid-js";\n${after}\n` });
    });
  }

  test("a one-function effect has no mechanical split and fails", async () => {
    const errors = await failures(each("migrateEffect", "findEffects"), {
      ...SOLID_1,
      "a.tsx": `import { createEffect } from "solid-js";\ncreateEffect(() => log(a()));\n`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:2:1: .*toTrackedEffect/);
  });

  test("toTrackedEffect keeps a one-function effect as one callback", async () => {
    await rewrites(each("toTrackedEffect", "findEffects"), {
      ...SOLID_1,
      "a.tsx": `import { createEffect } from "solid-js";\ncreateEffect(() => log(a()));\n`,
    }, { "a.tsx": `import { createEffect, createTrackedEffect } from "solid-js";\ncreateTrackedEffect(() => log(a()));\n` });
  });
});

describe("batching and stores", () => {
  test("a batch statement inlines its body and flushes after it", async () => {
    await rewrites(`const m = solid(); return { commit: m.findApiCalls(root, ["batch"]).flatMap((c) => m.migrateBatch(c.node)) };`, {
      ...SOLID_1,
      "a.tsx": `import { batch } from "solid-js";\nfunction save() {\n  batch(() => {\n    setA(1);\n    setB(2);\n  });\n}\n`,
    }, {
      "a.tsx": `import { batch, flush } from "solid-js";\nfunction save() {\n  setA(1);\n  setB(2);\n  flush();\n}\n`,
    });
  });

  test("produce() unwraps to the draft function it wraps", async () => {
    await rewrites(`const m = solid(); return { commit: m.findApiCalls(root, ["produce"]).flatMap((c) => m.migrateProduce(c.node)) };`, {
      ...SOLID_1,
      "a.tsx": `import { produce } from "solid-js/store";\nsetStore(produce((s) => { s.n++; }));\n`,
    }, { "a.tsx": `import { produce } from "solid-js/store";\nsetStore((s) => { s.n++; });\n` });
  });

  const setter = `const m = solid(); const [st] = m.findState(root);
    return { commit: m.usesOfState(st).filter((u) => u.kind === "write").flatMap((u) => m.migrateStoreSetter(u.node, st)) };`;
  const store = `import { createStore } from "solid-js/store";\nconst [store, setStore] = createStore({ user: { name: "A" }, count: 0 });\n`;
  const setterCases: [string, string, string][] = [
    ["a path and a value", `setStore("user", "name", "B");`, `setStore((s) => { s.user.name = "B"; });`],
    ["an updater", `setStore("count", (c) => c + 1);`, `setStore((s) => { s.count = s.count + 1; });`],
    ["an object, which 1.x merged", `setStore("user", { name: "B" });`, `setStore((s) => { Object.assign(s.user, { name: "B" }); });`],
  ];
  for (const [name, before, after] of setterCases) {
    test(`a path setter with ${name} becomes a draft write`, async () => {
      await rewrites(setter, { ...SOLID_1, "a.tsx": `${store}${before}\n` }, { "a.tsx": `${store}${after}\n` });
    });
  }

  test("a path setter whose value may or may not be an object fails", async () => {
    const errors = await failures(setter, { ...SOLID_1, "a.tsx": `${store}setStore("user", next);\n` });
    assert.match(errors[0] ?? "", /can't tell whether the value is an object/);
  });
});

describe("props", () => {
  test("splitProps becomes omit, and the picked group reads from props", async () => {
    await rewrites(`const m = solid(); return { commit: m.findApiCalls(root, ["splitProps"]).flatMap((c) => m.migrateSplitProps(c.node)) };`, {
      ...SOLID_1,
      "a.tsx": `import { splitProps } from "solid-js";
function Button(props) {
  const [local, others] = splitProps(props, ["label"]);
  return <button {...others}>{local.label}</button>;
}
`,
    }, {
      "a.tsx": `import { splitProps, omit } from "solid-js";
function Button(props) {
  const others = omit(props, "label");
  return <button {...others}>{props.label}</button>;
}
`,
    });
  });

  test("destructured props become props reads, with defaults merged and the rest omitted (2.0)", async () => {
    await rewrites(`const m = solid(); return { commit: m.findComponents(root).flatMap(m.migrateDestructuredProps) };`, {
      ...SOLID_2,
      "a.tsx": `function Card({ title, size = "md", ...rest }) {
  return <div class={size} {...rest}>{title}</div>;
}
`,
    }, {
      "a.tsx": `import { merge, omit } from "solid-js";
function Card(_props) {
  const props = merge({ size: "md" }, _props);
  const rest = omit(props, "title", "size");
  return <div class={props.size} {...rest}>{props.title}</div>;
}
`,
    });
  });

  test("in a 1.x file, defaults use mergeProps and the rest splitProps", async () => {
    await rewrites(`const m = solid(); return { commit: m.findComponents(root).flatMap(m.migrateDestructuredProps) };`, {
      ...SOLID_1,
      "a.tsx": `function Card({ size = "md", ...rest }) {
  return <div class={size} {...rest} />;
}
`,
    }, {
      "a.tsx": `import { mergeProps, splitProps } from "solid-js";
function Card(_props) {
  const props = mergeProps({ size: "md" }, _props);
  const [, rest] = splitProps(props, ["size"]);
  return <div class={props.size} {...rest} />;
}
`,
    });
  });
});

describe("resources", () => {
  const resource = `const m = solid(); return { commit: m.findState(root).filter((s) => s.kind === "resource").flatMap(m.migrateResource) };`;

  test("a resource with a source becomes an async memo that skips falsy sources", async () => {
    await rewrites(resource, {
      ...SOLID_1,
      "a.tsx": `import { createResource } from "solid-js";\nconst [user] = createResource(id, fetchUser);\n`,
    }, {
      "a.tsx": `import { createResource, createMemo } from "solid-js";\nconst user = createMemo(() => { const source = id(); return source == null || source === false ? undefined : fetchUser(source); });\n`,
    });
  });

  test("refetch() becomes refresh() of the memo", async () => {
    await rewrites(resource, {
      ...SOLID_1,
      "a.tsx": `import { createResource } from "solid-js";\nconst [list, { refetch }] = createResource(fetchList);\nconst reload = () => refetch();\n`,
    }, {
      "a.tsx": `import { createResource, createMemo, refresh } from "solid-js";\nconst list = createMemo(() => fetchList());\nconst reload = () => refresh(list);\n`,
    });
  });

  test("reading .loading fails: it becomes <Loading> or isPending(), not a line", async () => {
    const errors = await failures(resource, {
      ...SOLID_1,
      "a.tsx": `import { createResource } from "solid-js";\nconst [user] = createResource(fetchUser);\nconst busy = user.loading;\n`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:3:14: `user\.loading`/);
  });
});
