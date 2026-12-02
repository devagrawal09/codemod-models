import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, rewrites, SOLID_1 } from "./harness.ts";

describe("recognizing Solid's exports", () => {
  const cases: [string, string][] = [
    ["a named import", `import { createSignal } from "solid-js";\nconst [a] = createSignal(0);`],
    ["an aliased import", `import { createSignal as cs } from "solid-js";\nconst [a] = cs(0);`],
    ["a namespace import", `import * as S from "solid-js";\nconst [a] = S.createSignal(0);`],
  ];
  for (const [name, source] of cases) {
    test(`a signal created through ${name} is found`, async () => {
      const out = await read(`return solid().findState(root).map((s) => s.getterNode.text());`, {
        ...SOLID_1,
        "a.tsx": source,
      });
      assert.deepEqual(out["a.tsx"], ["a"]);
    });
  }

  test("a local function named like a Solid export is not Solid", async () => {
    const out = await read(`return solid().findState(root).length;`, {
      ...SOLID_1,
      "a.tsx": `function createSignal(v) { return [() => v]; }\nconst [a] = createSignal(0);`,
    });
    assert.equal(out["a.tsx"], 0);
  });

  test("a parameter that shadows a Solid import is not Solid", async () => {
    const out = await read(`return solid().findState(root).length;`, {
      ...SOLID_1,
      "a.tsx": `import { createSignal } from "solid-js";\nfunction f(createSignal) { return createSignal(0); }`,
    });
    assert.equal(out["a.tsx"], 0);
  });

  test("a Solid export re-exported through a workspace barrel is Solid", async () => {
    const out = await read(`return solid().findState(root).map((s) => s.api);`, {
      ...SOLID_1,
      "lib.ts": `export { createSignal } from "solid-js";`,
      "a.tsx": `import { createSignal } from "./lib";\nconst [a] = createSignal(0);`,
    });
    assert.deepEqual(out["a.tsx"], ["createSignal"]);
  });
});

describe("state", () => {
  test("a signal names its getter and setter", async () => {
    const out = await read(`const [s] = solid().findState(root); return [s.kind, s.getterNode.text(), s.setterNode.text()];`, {
      ...SOLID_1,
      "a.tsx": `import { createSignal } from "solid-js";\nconst [count, setCount] = createSignal(0);`,
    });
    assert.deepEqual(out["a.tsx"], ["signal", "count", "setCount"]);
  });

  test("uses of a signal are reads, writes or pass-alongs", async () => {
    const out = await read(
      `const m = solid(); const [s] = m.findState(root); return m.usesOfState(s).map((u) => u.kind + " " + u.node.text());`,
      {
        ...SOLID_1,
        "a.tsx": `import { createSignal } from "solid-js";
const [count, setCount] = createSignal(0);
const a = count();
setCount(1);
const C = () => <Child value={count} />;`,
      },
    );
    assert.deepEqual(out["a.tsx"], ["read count()", "pass count", "write setCount(1)"]);
  });

  test("stateOf a getter's use finds the signal", async () => {
    const out = await read(
      `const m = solid(); const use = root.find("count()").field("function"); return m.stateOf(use)?.api;`,
      { ...SOLID_1, "a.tsx": `import { createMemo } from "solid-js";\nconst count = createMemo(() => 1);\ncount();` },
    );
    assert.equal(out["a.tsx"], "createMemo");
  });

  const kinds: [string, string, string][] = [
    ["createResource", `import { createResource } from "solid-js";\nconst [user] = createResource(fetchUser);`, "resource"],
    ["createSelector", `import { createSelector } from "solid-js";\nconst isSelected = createSelector(selectedId);`, "selector"],
    ["createMutable", `import { createMutable } from "solid-js/store";\nconst state = createMutable({ n: 0 });`, "mutable"],
    ["createStore from solid-js/store", `import { createStore } from "solid-js/store";\nconst [store, setStore] = createStore({});`, "store"],
  ];
  for (const [api, source, kind] of kinds) {
    test(`${api} creates state of kind ${kind}`, async () => {
      const out = await read(`return solid().findState(root).map((s) => s.kind);`, { ...SOLID_1, "a.tsx": source });
      assert.deepEqual(out["a.tsx"], [kind]);
    });
  }

  test("a resource's destructured actions are its actions pattern", async () => {
    const out = await read(`const [s] = solid().findState(root); return [s.getterNode.text(), s.setterNode, s.actionsNode.text()];`, {
      ...SOLID_1,
      "a.tsx": `import { createResource } from "solid-js";\nconst [user, { refetch, mutate }] = createResource(id, fetchUser);`,
    });
    assert.deepEqual(out["a.tsx"], ["user", null, "{ refetch, mutate }"]);
  });

  test("a store property read is a read of the store", async () => {
    const out = await read(
      `const m = solid(); const [s] = m.findState(root); return m.usesOfState(s).map((u) => u.kind + " " + u.node.text());`,
      {
        ...SOLID_1,
        "a.tsx": `import { createStore } from "solid-js/store";
const [store, setStore] = createStore({ user: { name: "A" } });
const name = store.user.name;
setStore("user", "name", "B");`,
      },
    );
    assert.deepEqual(out["a.tsx"], ["read store.user", "write setStore(\"user\", \"name\", \"B\")"]);
  });
});

describe("components and props", () => {
  test("a capitalized function that returns JSX is a component; others are not", async () => {
    const out = await read(`return solid().findComponents(root).map((c) => c.nameNode.text());`, {
      ...SOLID_1,
      "a.tsx": `export function Card(props) { return <div>{props.title}</div>; }
const Row = (props) => <li />;
function helper() { return <span />; }
function Upper() { return 1; }`,
    });
    assert.deepEqual(out["a.tsx"], ["Card", "Row"]);
  });

  test("prop reads cover props.x and destructured names", async () => {
    const out = await read(
      `return solid().findComponents(root).map((c) => solid().findPropReads(c).map((r) => r.name));`,
      {
        ...SOLID_1,
        "a.tsx": `function A(props) { return <p>{props.title}{props["sub-title"]}</p>; }
function B({ title, size = "md" }) { return <p class={size}>{title}</p>; }`,
      },
    );
    assert.deepEqual(out["a.tsx"], [["title", "sub-title"], ["size", "title"]]);
  });
});

describe("effects and lifecycle", () => {
  test("an effect wrapped in on() is seen as on(), and a second argument is the initial value", async () => {
    const out = await read(`return solid().findEffects(root).map((e) => [!!e.onNode, e.optionsNode?.text() ?? null]);`, {
      ...SOLID_1,
      "a.tsx": `import { createEffect, on } from "solid-js";
createEffect(on(a, (v) => log(v)));
createEffect((prev) => a() + prev, 0);`,
    });
    assert.deepEqual(out["a.tsx"], [[true, null], [false, "0"]]);
  });

  test("createRenderEffect, createComputed and createReaction are effects", async () => {
    const out = await read(`return solid().findEffects(root).map((e) => [e.api, e.fnNode.text()]);`, {
      ...SOLID_1,
      "a.tsx": `import { createRenderEffect, createComputed, createReaction } from "solid-js";
createRenderEffect(() => a());
createComputed(() => b());
createReaction(() => c());`,
    });
    assert.deepEqual(out["a.tsx"], [["createRenderEffect", "() => a()"], ["createComputed", "() => b()"], ["createReaction", "() => c()"]]);
  });

  test("onMount, onCleanup, onError and catchError are lifecycle callbacks", async () => {
    const out = await read(`return solid().findLifecycle(root).map((l) => [l.api, l.callbackNode.text()]);`, {
      ...SOLID_1,
      "a.tsx": `import { onMount, onCleanup, onError, catchError } from "solid-js";
onMount(() => a());
onCleanup(() => b());
onError((e) => c(e));
catchError(() => d(), (e) => f(e));`,
    });
    assert.deepEqual(out["a.tsx"], [
      ["onMount", "() => a()"],
      ["onCleanup", "() => b()"],
      ["onError", "(e) => c(e)"],
      ["catchError", "() => d()"],
    ]);
  });
});

describe("control flow", () => {
  test("an <Index> gives its attributes and its function child", async () => {
    const out = await read(
      `const [f] = solid().findControlFlow(root); return [f.api, f.attributes.get("each").text(), f.childFunctionNode.text()];`,
      { ...SOLID_1, "a.tsx": `import { Index } from "solid-js";\nconst x = <Index each={rows()}>{(row, i) => <li>{row()}</li>}</Index>;` },
    );
    assert.deepEqual(out["a.tsx"], ["Index", "rows()", "(row, i) => <li>{row()}</li>"]);
  });

  test("<Suspense>, <SuspenseList> and <ErrorBoundary> are control flow", async () => {
    const out = await read(`return solid().findControlFlow(root).map((f) => f.api);`, {
      ...SOLID_1,
      "a.tsx": `import { Suspense, SuspenseList, ErrorBoundary } from "solid-js";
const x = <SuspenseList revealOrder="forwards"><ErrorBoundary fallback={(err) => err.message}><Suspense fallback="..."><B /></Suspense></ErrorBoundary></SuspenseList>;`,
    });
    assert.deepEqual(out["a.tsx"], ["SuspenseList", "ErrorBoundary", "Suspense"]);
  });

  test("a web export from solid-js/web is recognized with its module", async () => {
    const out = await read(`return solid().findApiElements(root, ["Portal"]).map((e) => e.api.module);`, {
      ...SOLID_1,
      "a.tsx": `import { Portal } from "solid-js/web";\nconst x = <Portal><B /></Portal>;`,
    });
    assert.deepEqual(out["a.tsx"], ["solid-js/web"]);
  });

  test("JSX helpers find nothing in a .ts file, whose grammar has no JSX", async () => {
    const out = await read(`const m = solid(); return [m.findControlFlow(root).length, m.findComponents(root).length, m.findClassLists(root).length];`, {
      ...SOLID_1,
      "a.ts": `import { Show } from "solid-js";\nexport const when = Show;`,
    });
    assert.deepEqual(out["a.ts"], [0, 0, 0]);
  });
});

describe("contexts, directives and classList", () => {
  test("a context names its variable and default value", async () => {
    const out = await read(`return solid().findContexts(root).map((c) => [c.nameNode.text(), c.defaultNode.text()]);`, {
      ...SOLID_1,
      "a.tsx": `import { createContext } from "solid-js";\nexport const Theme = createContext("light");`,
    });
    assert.deepEqual(out["a.tsx"], [["Theme", '"light"']]);
  });

  test("a context's <X.Provider>s are found in other files", async () => {
    const out = await read(
      `const m = solid(); const [ctx] = m.findContexts(root); return ctx ? m.findProviders(ctx).map((p) => p.valueNode.text()) : null;`,
      {
        ...SOLID_1,
        "ctx.tsx": `import { createContext } from "solid-js";\nexport const Theme = createContext("light");`,
        "app.tsx": `import { Theme } from "./ctx";\nexport const App = () => <Theme.Provider value="dark"><div /></Theme.Provider>;`,
      },
    );
    assert.deepEqual(out["ctx.tsx"], ['"dark"']);
  });

  test("only <X.Provider> provides a context, not the context as an element", async () => {
    const out = await read(`const m = solid(); const [ctx] = m.findContexts(root); return m.findProviders(ctx).length;`, {
      ...SOLID_1,
      "a.tsx": `import { createContext } from "solid-js";\nconst Theme = createContext("light");\nconst x = <Theme value="dark"><B /></Theme>;`,
    });
    assert.equal(out["a.tsx"], 0);
  });

  test("a directive use names the directive and its value, or none when bare", async () => {
    const out = await read(`return solid().findDirectiveUses(root).map((d) => [d.name, d.valueNode?.text() ?? null]);`, {
      ...SOLID_1,
      "a.tsx": `const x = <input use:autofocus use:tooltip={opts} />;`,
    });
    assert.deepEqual(out["a.tsx"], [["autofocus", null], ["tooltip", "opts"]]);
  });

  test("classList attributes are found", async () => {
    const out = await read(`return solid().findClassLists(root).map((a) => a.text());`, {
      ...SOLID_1,
      "a.tsx": `const x = <div class="card" classList={{ active: on() }} />;`,
    });
    assert.deepEqual(out["a.tsx"], ["classList={{ active: on() }}"]);
  });
});

describe("imports", () => {
  const modules: [string, string][] = [
    ["render", "solid-js/web"],
    ["produce", "solid-js/store"],
    ["createSignal", "solid-js"],
  ];
  for (const [name, module] of modules) {
    test(`${name} is imported from ${module}`, async () => {
      const out = await read(`return solid().moduleFor(${JSON.stringify(name)});`, { ...SOLID_1, "a.tsx": `export {};` });
      assert.equal(out["a.tsx"], module);
    });
  }

  test("ensureSolidImport adds the import from the export's module", async () => {
    await rewrites(`const { edit } = solid().ensureSolidImport(root, "reconcile"); return { commit: [edit] };`, {
      ...SOLID_1,
      "a.tsx": `export const x = 1;\n`,
    }, {
      "a.tsx": `import { reconcile } from "solid-js/store";\nexport const x = 1;\n`,
    });
  });
});

describe("versions", () => {
  test("the nearest package.json that declares solid-js decides each file's major", async () => {
    const errors = await failures(`return solid().findState(root).length;`, {
      ...SOLID_1,
      "next/package.json": JSON.stringify({ dependencies: { "solid-js": "^2.0.0" } }),
      "next/a.tsx": `export {};`,
      "a.tsx": `export {};`,
    });
    assert.deepEqual(errors.map((e) => e.match(/[\w/]+\.tsx/)?.[0]), ["next/a.tsx"]);
  });

  test("without a solid-js declaration, reading fails and names the checkVersion option", async () => {
    const errors = await failures(`return solid().findState(root).length;`, { "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /solid\(\{ checkVersion: false \}\)/);
  });

  test("a file whose package.json declares another major throws, naming the file and the range", async () => {
    const errors = await failures(`return solid().findState(root).length;`, {
      "package.json": JSON.stringify({ dependencies: { "solid-js": "^2.0.0" } }),
      "a.tsx": `export {};`,
    });
    assert.match(errors[0] ?? "", /a\.tsx: package\.json declares solid-js \^2\.0\.0, not Solid 1/);
  });

  test("checkVersion: false reads a file whatever its package.json declares", async () => {
    const out = await read(`return solid({ checkVersion: false }).findState(root).length;`, {
      "a.tsx": `import { createSignal } from "solid-js";\nconst [a] = createSignal(0);`,
    });
    assert.equal(out["a.tsx"], 1);
  });

  test("an unknown option throws", async () => {
    const errors = await failures(`return solid({ version: 1 }).findState(root).length;`, { ...SOLID_1, "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /unknown option `version`/);
  });
});

describe("props", () => {
  test("destructured props become props reads, with defaults through mergeProps and the rest through splitProps", async () => {
    await rewrites(`const m = solid(); return { commit: m.findComponents(root).flatMap(m.migrateDestructuredProps) };`, {
      ...SOLID_1,
      "a.tsx": `function Card({ title, size = "md", ...rest }) {
  return <div class={size} {...rest}>{title}</div>;
}
`,
    }, {
      "a.tsx": `import { mergeProps, splitProps } from "solid-js";
function Card(_props) {
  const props = mergeProps({ size: "md" }, _props);
  const [, rest] = splitProps(props, ["title", "size"]);
  return <div class={props.size} {...rest}>{props.title}</div>;
}
`,
    });
  });
});
