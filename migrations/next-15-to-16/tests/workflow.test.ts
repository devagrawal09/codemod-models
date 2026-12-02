// workflow.ts, end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkflow } from "codemod/testing";
import { app } from "./harness.ts";

test("the workflow moves middleware, awaits request APIs, renames cache APIs and bumps next", async () => {
  const run = await runWorkflow(new URL("../workflow.ts", import.meta.url), {
    target: app({
      "middleware.ts": `export function middleware(req) {}`,
      "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }`,
      "app/data.ts": `import { unstable_cacheTag } from "next/cache";\nexport async function load() { "use cache"; unstable_cacheTag("x"); }`,
    }),
    host: "quickjs",
  });
  assert.deepEqual(run.changes, {
    "middleware.ts": null,
    "proxy.ts": `export function proxy(req) {}`,
    "app/[id]/page.tsx": `export default async function Page({ params }) { return (await params).id; }`,
    "app/data.ts": `import { cacheTag } from "next/cache";\nexport async function load() { "use cache"; cacheTag("x"); }`,
    "package.json": JSON.stringify({ name: "web", dependencies: { next: "^16.0.0", react: "^19.0.0" } }),
  });
});
