import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, SOLID_1, SOLID_2 } from "./harness.ts";

describe("recognizing Solid's exports", () => {
  const cases: [string, string][] = [
    ["a named import", `import { createSignal } from "solid-js";\nconst [a] = createSignal(0);`],
    ["an aliased import", `import { createSignal as cs } from "solid-js";\nconst [a] = cs(0);`],
    ["a namespace import", `import * as S from "solid-js";\nconst [a] = S.createSignal(0);`],
  ];
  for (const [name, source] of cases) {
    test(`a signal created through ${name} is found`, async () => {
      const out = await read(`return solid().findState(root).map((s) => s.getterNode.text());`, {
        ...SOLID_2,
        "a.tsx": source,
      });
      assert.deepEqual(out["a.tsx"], ["a"]);
    });
  }

  test("a local function named like a Solid export is not Solid", async () => {
    const out = await read(`return solid().findState(root).length;`, {
      ...SOLID_2,
      "a.tsx": `function createSignal(v) { return [() => v]; }\nconst [a] = createSignal(0);`,
    });
    assert.equal(out["a.tsx"], 0);
  });

  test("a parameter that shadows a Solid import is not Solid", async () => {
    const out = await read(`return solid().findState(root).length;`, {
      ...SOLID_2,
      "a.tsx": `import { createSignal } from "solid-js";\nfunction f(createSignal) { return createSignal(0); }`,
    });
    assert.equal(out["a.tsx"], 0);
  });

  test("a Solid export re-exported through a workspace barrel is Solid", async () => {
    const out = await read(`return solid().findState(root).map((s) => s.api);`, {
      ...SOLID_2,
      "lib.ts": `export { createSignal } from "solid-js";`,
      "a.tsx": `import { createSignal } from "./lib";\nconst [a] = createSignal(0);`,
    });
    assert.deepEqual(out["a.tsx"], ["createSignal"]);
  });
});

describe("state", () => {
  test("a signal names its getter and setter", async () => {
    const out = await read(`const [s] = solid().findState(root); return [s.kind, s.getterNode.text(), s.setterNode.text()];`, {
      ...SOLID_2,
      "a.tsx": `import { createSignal } from "solid-js";\nconst [count, setCount] = createSignal(0);`,
    });
    assert.deepEqual(out["a.tsx"], ["signal", "count", "setCount"]);
  });

  test("uses of a signal are reads, writes or pass-alongs", async () => {
    const out = await read(
      `const m = solid(); const [s] = m.findState(root); return m.usesOfState(s).map((u) => u.kind + " " + u.node.text());`,
      {
        ...SOLID_2,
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
      { ...SOLID_2, "a.tsx": `import { createMemo } from "solid-js";\nconst count = createMemo(() => 1);\ncount();` },
    );
    assert.equal(out["a.tsx"], "createMemo");
  });
});

describe("components and props", () => {
  test("a capitalized function that returns JSX is a component; others are not", async () => {
    const out = await read(`return solid().findComponents(root).map((c) => c.nameNode.text());`, {
      ...SOLID_2,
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
        ...SOLID_2,
        "a.tsx": `function A(props) { return <p>{props.title}{props["sub-title"]}</p>; }
function B({ title, size = "md" }) { return <p class={size}>{title}</p>; }`,
      },
    );
    assert.deepEqual(out["a.tsx"], [["title", "sub-title"], ["size", "title"]]);
  });
});

describe("effects and control flow", () => {
  test("a 1.x on() effect is seen as on(), a 2.0 effect as compute and apply", async () => {
    const out = await read(
      `return solid().findEffects(root).map((e) => [!!e.onNode, e.applyNode?.text() ?? null]);`,
      {
        ...SOLID_1,
        "a.tsx": `import { createEffect, on } from "solid-js";
createEffect(on(a, (v) => log(v)));
createEffect(() => a(), (v) => log(v));`,
      },
    );
    assert.deepEqual(out["a.tsx"], [[true, null], [false, "(v) => log(v)"]]);
  });

  test("a control-flow element gives its attributes and its function child", async () => {
    const out = await read(
      `const [f] = solid().findControlFlow(root); return [f.api, f.attributes.get("each").text(), f.childFunctionNode.text()];`,
      { ...SOLID_2, "a.tsx": `import { For } from "solid-js";\nconst x = <For each={items()}>{(item) => <li>{item}</li>}</For>;` },
    );
    assert.deepEqual(out["a.tsx"], ["For", "items()", "(item) => <li>{item}</li>"]);
  });

  test("a context's 1.x providers are found in other files", async () => {
    const out = await read(
      `const m = solid(); const [ctx] = m.findContexts(root); return ctx ? m.findProviders(ctx).map((p) => p.dotProvider) : null;`,
      {
        ...SOLID_1,
        "ctx.tsx": `import { createContext } from "solid-js";\nexport const Theme = createContext("light");`,
        "app.tsx": `import { Theme } from "./ctx";\nexport const App = () => <Theme.Provider value="dark"><div /></Theme.Provider>;`,
      },
    );
    assert.deepEqual(out["ctx.tsx"], [true]);
  });
});

describe("versions", () => {
  test("the major comes from the nearest package.json that declares solid-js", async () => {
    const out = await read(`return solid().majorOf(root);`, {
      ...SOLID_2,
      "legacy/package.json": JSON.stringify({ dependencies: { "solid-js": "~1.9.3" } }),
      "legacy/a.tsx": `export {};`,
      "a.tsx": `export {};`,
    });
    assert.deepEqual(out, { "a.tsx": 2, "legacy/a.tsx": 1 });
  });

  test("without a solid-js declaration, reading the major fails and names the version option", async () => {
    const errors = await failures(`return solid().majorOf(root);`, { "a.tsx": `export {};` });
    assert.match(errors[0] ?? "", /solid\(\{ version: 1 \}\)/);
  });
});
