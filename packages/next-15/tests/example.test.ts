// examples/inventory, end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkflow } from "codemod/testing";
import { app } from "./harness.ts";

test("the inventory example awaits a page's params reads with fix=true", async () => {
  const run = await runWorkflow(new URL("../examples/inventory/workflow.ts", import.meta.url), {
    target: app({ "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }` }),
    params: { fix: true },
    host: "quickjs",
  });
  assert.equal(run.changes["app/[id]/page.tsx"], `export default async function Page({ params }) { return (await params).id; }`);
});
