// The migrate helpers: each reads Next.js 15 code and writes its Next.js 16 form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf, errorOf } from "./harness.ts";

test("middleware.ts becomes proxy.ts with a proxy export", async () => {
  const target = app({ "middleware.ts": `import { NextResponse } from "next/server";\nexport function middleware(req) { return NextResponse.next(); }` });
  const changes = await changesOf(() => commitChanges(migrateMiddlewareToProxy("middleware.ts")), target);
  assert.deepEqual(changes, {
    "middleware.ts": null,
    "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy(req) { return NextResponse.next(); }`,
  });
});

test("migrateRequestApis puts ; before a statement it starts with ( after a line with no semicolon", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  cookies().set("x", "y")\n}\n` });
  const changes = await changesOf(() => commitChanges(migrateRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  ;(await cookies()).set("x", "y")\n}\n`);
});

test("an app that isn't on Next.js 15 throws, naming the declared range", async () => {
  const target = app({ "middleware.ts": `export function middleware() {}` }, "^16.0.0");
  assert.match(await errorOf(() => migrateMiddlewareToProxy("middleware.ts"), target), /middleware\.ts: package\.json declares next \^16\.0\.0/);
});

test("unstable_cacheTag and unstable_cacheLife become cacheTag and cacheLife, with their uses", async () => {
  const target = app({ "app/x.ts": `import { unstable_cacheTag, unstable_cacheLife } from "next/cache";\nexport async function f() { "use cache"; unstable_cacheTag("a"); unstable_cacheLife("hours"); }` });
  const changes = await changesOf(() => commitChanges(migrateCacheApis(parseFile("app/x.ts").root())), target);
  assert.equal(changes["app/x.ts"], `import { cacheTag, cacheLife } from "next/cache";\nexport async function f() { "use cache"; cacheTag("a"); cacheLife("hours"); }`);
});
