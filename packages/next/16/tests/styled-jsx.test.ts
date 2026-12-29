import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("Next styled-jsx compiler selection distinguishes default, explicit override, disabled, and unknown", async () => {
  const ordinary = app({ "app/page.tsx": "export default () => null;" }, "16.4.6");
  const read = (files: typeof ordinary) => inStep(
    () => next().getStyledJsxCompiler(next().getAppRouterApp()), files,
  );
  assert.deepEqual(await read(ordinary), { kind: "swc", useLightningcss: false });
  assert.deepEqual(await read({ ...ordinary, "next.config.ts": "export default { experimental: { useLightningcss: true } }" }),
    { kind: "swc", useLightningcss: true });
  assert.deepEqual(await read({ ...ordinary, "next.config.ts": "export default { compiler: { styledJsx: {} }, experimental: { useLightningcss: true } }" }),
    { kind: "swc", useLightningcss: false }, "compiler.styledJsx is selected ahead of the experimental default");
  const disabled = await read({ ...ordinary, "next.config.ts": "export default {\ncompiler: { styledJsx: false }\n};" });
  assert.equal(disabled.kind, "disabled");
  assert.equal(disabled.line, 2);
  assert.equal((await read({ ...ordinary, ".babelrc": "{}" })).kind, "babel");
  assert.equal((await read({ ...ordinary, "next.config.ts": "export default { compiler: { styledJsx: process.env.COMPILE_STYLES } }" })).kind, "unknown");
});
