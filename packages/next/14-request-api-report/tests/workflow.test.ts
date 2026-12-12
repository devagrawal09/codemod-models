// workflow.ts, end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWorkflow } from "codemod/testing";

const pkg = (next: string) => JSON.stringify({ name: "web", dependencies: { next, react: "^18.2.0" } });

test("the report lists each request API use per route, with file, api and line, and edits nothing", async () => {
  const run = await runWorkflow(new URL("../workflow.ts", import.meta.url), {
    target: {
      "package.json": pkg("^14.2.0"),
      "app/[id]/page.tsx": `import { cookies } from "next/headers";\nexport default function Page({ params }) {\n  const theme = cookies().get("theme");\n  return params.id;\n}`,
      "app/api/route.ts": `import { headers } from "next/headers";\nexport function GET() { return new Response(headers().get("host")); }`,
      "lib/session.ts": `import { cookies } from "next/headers";\nexport async function session() { return await cookies(); }`,
      "app/about/page.tsx": `export default function About() { return null; }`,
    },
    host: "quickjs",
  });
  assert.equal(run.status, "succeeded");
  assert.deepEqual(run.changes, {});
  const output = run.output as { apps: string[]; uses: unknown[]; routes: Record<string, { api: string; line: number }[]> };
  assert.deepEqual(output.apps, ["."]);
  assert.deepEqual(output.uses, [
    { file: "app/[id]/page.tsx", route: "app:page /[id]", api: "cookies", access: "read", line: 3 },
    { file: "app/[id]/page.tsx", route: "app:page /[id]", api: "params", access: "read", line: 4 },
    { file: "app/api/route.ts", route: "app:route /api", api: "headers", access: "read", line: 2 },
    { file: "lib/session.ts", route: null, api: "cookies", access: "awaited", line: 2 },
  ]);
  assert.deepEqual(Object.keys(output.routes), ["app:page /[id]", "app:route /api", "(not a route)"]);
});

test("a target with no Next.js 14 app reports nothing", async () => {
  const run = await runWorkflow(new URL("../workflow.ts", import.meta.url), {
    target: { "package.json": pkg("^15.0.0"), "app/page.tsx": `import { cookies } from "next/headers";\nexport default function P() { return cookies().get("a"); }` },
    host: "quickjs",
  });
  assert.deepEqual(run.output, { apps: [], uses: [], routes: {} });
});
