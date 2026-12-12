// workflow.ts, end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkflow } from "codemod/testing";

test("the workflow awaits request APIs, lists what it left with a TODO in the file, and bumps next and eslint-config-next", async () => {
  const run = await runWorkflow(new URL("../workflow.ts", import.meta.url), {
    target: {
      "package.json": JSON.stringify({ name: "web", dependencies: { next: "^14.2.0", react: "^18.2.0" }, devDependencies: { "eslint-config-next": "^14.2.0" } }),
      "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }`,
      "app/client.tsx": `"use client";\nimport { cookies } from "next/headers";\nexport default function C() { return cookies().get("a"); }`,
    },
    host: "quickjs",
  });
  assert.equal(run.status, "succeeded");
  assert.deepEqual(run.changes, {
    "app/[id]/page.tsx": `export default async function Page({ params: nextParams }) { const params = await nextParams; return params.id; }`,
    "app/client.tsx": `"use client";\n/* TODO(next15-async-request): Client Component boundary; keep it synchronous and review async request API/props (React.use or server-owned access). */\nimport { cookies } from "next/headers";\nexport default function C() { return cookies().get("a"); }`,
    "package.json": JSON.stringify({ name: "web", dependencies: { next: "^15.0.0", react: "^18.2.0" }, devDependencies: { "eslint-config-next": "^15.0.0" } }),
  });
  const result = run.output as { apps: string[]; leftForYou: string[] };
  assert.deepEqual(result.apps, ["."]);
  assert.equal(result.leftForYou.length, 1);
  assert.match(result.leftForYou[0], /app\/client\.tsx:3: cookies in a client component can't be awaited/);
});

test("a target with no Next.js 14 app is left alone", async () => {
  const run = await runWorkflow(new URL("../workflow.ts", import.meta.url), {
    target: { "package.json": JSON.stringify({ name: "web", dependencies: { next: "^15.0.0" } }), "app/page.tsx": `export default function P({ params }) { return params.id; }` },
    host: "quickjs",
  });
  assert.deepEqual(run.changes, {});
});
