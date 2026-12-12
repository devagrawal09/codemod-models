import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";

const workflow = new URL("../workflow.ts", import.meta.url);
const entry = "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n";
const migrate = (target: Record<string, string>) =>
  runWorkflow(workflow, { target, host: "quickjs" });

test("applying a custom class from a legacy component layer blocks the CSS upgrade", async () => {
  const run = await migrate({
    "app.css": entry +
      "@layer components { .btn { padding: 1rem; } }\n" +
      ".card { @apply btn; }\n",
  });
  assert.match(run.files["app.css"], /TODO\(tailwind-3-to-4\): .*@utility/);
  assert.ok(run.files["app.css"].includes(entry));
});

test("applying a layer class from another stylesheet also blocks the CSS upgrade", async () => {
  const run = await migrate({
    "app.css": '@import "./components.css";\n' + entry + ".card { @apply btn font-bold; }\n",
    "components.css": "@layer components { .btn { padding: 1rem; } }\n",
  });
  assert.match(run.files["app.css"], /TODO\(tailwind-3-to-4\): .*@utility/);
  assert.ok(run.files["app.css"].includes(entry));
});

test("overriding a default font size with a scalar does not inherit v4 line height", async () => {
  const run = await migrate({
    "app.css": entry,
    "tailwind.config.js": `module.exports = { theme: { extend: { fontSize: { xs: "0.7rem" } } } };`,
  });
  assert.match(run.files["app.css"], /--text-xs: 0\.7rem;\s*--text-xs--line-height: initial;/);
});
