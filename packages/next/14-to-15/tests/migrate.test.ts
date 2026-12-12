// migrateRequestApis: reads Next.js 14 code and writes its Next.js 15 form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf, errorOf } from "./harness.ts";

test("a page's params and a route handler's cookies() are awaited, and their functions made async", async () => {
  const target = app({
    "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }`,
    "app/api/route.ts": `import { cookies } from "next/headers";\nexport function GET() { return new Response(cookies().get("a")?.value); }`,
  });
  const changes = await changesOf(() => {
    for (const f of ["app/[id]/page.tsx", "app/api/route.ts"]) commitChanges(migrateRequestApis(parseFile(f).root()));
  }, target);
  assert.deepEqual(changes, {
    "app/[id]/page.tsx": `export default async function Page({ params: nextParams }) { const params = await nextParams; return params.id; }`,
    "app/api/route.ts": `import { cookies } from "next/headers";\nexport async function GET() { return new Response((await cookies()).get("a")?.value); }`,
  });
});

test("a statement after one without a semicolon gets a leading ; when it starts with (await ...)", async () => {
  const target = app({ "lib/x.ts": `import { cookies } from "next/headers";\nexport async function f() {\n  const a = 1\n  cookies().set("x", "y")\n}` });
  const changes = await changesOf(() => commitChanges(migrateRequestApis(parseFile("lib/x.ts").root())), target);
  assert.equal(changes["lib/x.ts"], `import { cookies } from "next/headers";\nexport async function f() {\n  const a = 1\n  ;(await cookies()).set("x", "y")\n}`);
});

test("a file with no synchronous reads gets no edits", async () => {
  const target = app({ "app/page.tsx": `import { cookies } from "next/headers";\nexport default async function Page() { return (await cookies()).get("a"); }` });
  assert.deepEqual(await changesOf(() => commitChanges(migrateRequestApis(parseFile("app/page.tsx").root())), target), {});
});

test("requestApiTodo names a synchronous helper, and adds nothing to a file that has its TODO", async () => {
  const helper = `import { cookies } from "next/headers";\nfunction theme() { return cookies().get("t"); }\nexport async function Page() { return theme(); }\n`;
  const marked = `/* TODO(next15-async-request): look */\n${helper}`;
  const target = app({ "lib/a.ts": helper, "lib/b.ts": marked });
  const changes = await changesOf(() => {
    for (const f of ["lib/a.ts", "lib/b.ts"]) {
      const root = parseFile(f).root();
      try { commitChanges(migrateRequestApis(root)); } catch (error) { commitChanges(requestApiTodo(root, String(error))); }
    }
  }, target);
  assert.deepEqual(changes, { "lib/a.ts": `/* TODO(next15-async-request): Sync request helper; make it async and await its callers, or resolve the request value in the server caller and pass it in. */\n${helper}` });
});

test("an app that isn't on Next.js 14 throws, naming the declared range", async () => {
  const target = app({ "app/page.tsx": `import { cookies } from "next/headers";\nexport default function Page() { return cookies().get("a"); }` }, "^15.0.0");
  assert.match(await errorOf(() => migrateRequestApis(parseFile("app/page.tsx").root()), target), /app\/page\.tsx: package\.json declares next \^15\.0\.0/);
});
