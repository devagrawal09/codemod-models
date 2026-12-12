// Request APIs: on Next.js 14 they are synchronous, so a plain read is the normal use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("cookies(), headers() and draftMode() read synchronously are found as reads", async () => {
  const target = app({ "app/page.tsx": `import { cookies, headers, draftMode } from "next/headers";\nexport default function Page() { cookies().get("a"); headers().get("b"); return draftMode().isEnabled; }` });
  assert.deepEqual(await inStep((p) => next().findRequestApis(parseFile(p.file).root()).map((u) => `${u.api}:${u.access}`), target, { file: "app/page.tsx" }), [
    "cookies:read",
    "headers:read",
    "draftMode:read",
  ]);
});

test("params and searchParams of a page, and a route handler's context.params, are found", async () => {
  const target = app({
    "app/[id]/page.tsx": `export default function Page({ params, searchParams }) { return params.id + searchParams.q; }`,
    "app/api/[id]/route.ts": `export function GET(req, context) { return new Response(context.params.id); }`,
  });
  const found = await inStep(() => {
    const n = next();
    return ["app/[id]/page.tsx", "app/api/[id]/route.ts"].map((f) => n.findRequestApis(parseFile(f).root()).map((u) => `${u.api}:${u.access}`));
  }, target);
  assert.deepEqual(found, [["params:read", "searchParams:read"], ["params:read"]]);
});

test("connection() is 15's, so it isn't a request API here", async () => {
  const target = app({ "app/page.tsx": `import { connection } from "next/server";\nexport default async function Page() { await connection(); }` });
  assert.deepEqual(await inStep(() => next().findRequestApis(parseFile("app/page.tsx").root()), target), []);
});

test("next.config.ts is 15's, so a 14 app has no config from it", async () => {
  const target = app({ "next.config.ts": `export default { output: "standalone" };`, "app/page.tsx": "" });
  assert.equal(await inStep(() => next().appOf("app/page.tsx").configFile, target), null);
});

test("the model has no awaitRequestApis: awaiting them is a 15 change, in next-14-to-15", async () => {
  assert.equal(await inStep(() => "awaitRequestApis" in next(), app({})), false);
});
