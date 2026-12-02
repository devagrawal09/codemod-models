import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, read, rewrites, SOLID_1 } from "./harness.ts";

describe("effects and context", () => {
  test("an effect wrapped in on() is seen as on()", async () => {
    const out = await read(`return solid().findEffects(root).map((e) => [!!e.onNode, e.optionsNode?.text() ?? null]);`, {
      ...SOLID_1,
      "a.tsx": `import { createEffect, on } from "solid-js";
createEffect(on(a, (v) => log(v)));
createEffect((prev) => a() + prev, 0);`,
    });
    assert.deepEqual(out["a.tsx"], [[true, null], [false, "0"]]);
  });

  test("a context's providers are found in other files", async () => {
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
});

describe("versions", () => {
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
});

describe("props", () => {
  test("destructured props become props reads, with defaults through mergeProps and the rest through splitProps", async () => {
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
