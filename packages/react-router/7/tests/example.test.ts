import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";
import { framework } from "./fixtures.ts";

test("the descriptive-params example renames /users/:id to /users/:userId across the app", async () => {
  const run = await runWorkflow(new URL("../examples/descriptive-params/workflow.ts", import.meta.url), { target: framework, host: "quickjs" });
  assert.deepEqual(run.ok ? Object.keys(run.changes).sort() : run.steps.map((s) => s.error), ["app/routes.ts", "app/routes/home.tsx", "app/routes/user.tsx"]);
});
