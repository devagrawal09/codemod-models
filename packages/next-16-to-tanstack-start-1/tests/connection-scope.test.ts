import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureApp, runFixture } from "./harness.ts";

const importConnection = `import {connection} from 'next/server';`;
const handler = `export async function GET(){await connection(); return new Response('here')}`;
const page = `export default async function Home(){await connection();return <p>Ready</p>}`;

test("connection: only a direct handler is exempt from review of request and render semantics", async () => {
  const run = await runFixture(fixtureApp({
    "app/page.tsx": `${importConnection}\n${page}`,
    "app/layout.tsx": `${importConnection}\nexport default async function Shell({children}) { await connection(); return <html><body>{children}</body></html> }`,
    "proxy.ts": `${importConnection}\nexport async function proxy(){ await connection(); }`,
    "app/actions.ts": `"use server";\n${importConnection}\nexport async function update(){ await connection(); }`,
    "app/live/route.ts": `${importConnection}\n${handler}`,
    "app/load/route.ts": `${importConnection}\nconst pending = connection();\n${handler}`,
    "app/task/route.ts": `import {connection, after} from 'next/server';\nexport async function GET(){ after(async () => { await connection() }); return new Response('ok') }`,
    "lib/alias.ts": `import {connection as wait} from 'next/server.js';\nexport const pending = wait();`,
    "lib/wrapped.ts": `export {connection as wait} from 'next/server';`,
    "lib/read.ts": `import * as api from 'next/server';\nexport const call = () => api.connection();`,
    "lib/local.ts": `function connection() {}\nconnection();`,
    "lib/other.ts": `import {connection} from './other-lib';\nconnection();`,
    "lib/types.ts": `import type {connection} from 'next/server';\nexport type C = typeof connection;`,
  }));
  assert.equal(run.status, "succeeded", run.error ?? undefined);
  const flags = (run.output as { flagged: { file: string; line?: number; why: string }[] }).flagged.filter(f => f.why.includes("connection()"));
  assert.deepEqual(flags.map(f => f.file).sort(), ["app/actions.ts", "app/layout.tsx", "app/load/route.ts", "app/page.tsx", "app/task/route.ts", "lib/alias.ts", "lib/read.ts", "lib/wrapped.ts", "proxy.ts"]);
  for (const flag of flags) {
    assert.ok(flag.line && flag.line > 0);
    assert.match(flag.why, /handler/);
    assert.match(flag.why, /render/);
  }
  const server = run.changes["src/start/next/server.ts"]!;
  assert.match(server, /export const connection = createServerOnlyFn\(/);
  assert.match(server, /getRequest\(\);/);
  assert.doesNotMatch(server + run.changes["src/start/next/request.ts"], /__nextToStartConnectionContext/);
});

test("matched public files reach the proxy outside Start's request scope", async () => {
  const flags = async (matcher: string, source: string) => {
    const run = await runFixture(fixtureApp({
      "public/folio.txt": "fern",
      "proxy.ts": `${source}\nexport const config = { matcher: ['${matcher}'] };`,
    }));
    assert.equal(run.status, "succeeded", run.error ?? undefined);
    return (run.output as { flagged: { file: string; line?: number; why: string }[] }).flagged
      .filter(f => f.file === "proxy.ts" && f.why.includes("public files")).map(f => f.line);
  };
  const connection = `import { connection as wait } from 'next/server';\nexport async function proxy(){await wait()}`;
  assert.deepEqual(await flags("/folio.txt", connection), [1]);
  assert.deepEqual(await flags("/relay", connection), []);
  assert.deepEqual(await flags("/:path*", `import { headers as read, cookies } from 'next/headers';\nexport async function proxy(){await read();await cookies()}`), [1]);
  assert.deepEqual(await flags("/folio.txt", `import { NextResponse } from 'next/server';\nexport function proxy(){return NextResponse.next()}`), []);
});

test("public-file warnings follow a workspace proxy and directory index aliases", async () => {
  const app = fixtureApp({
    "public/guide/index.html": "fern",
    "proxy.ts": `import { headers } from 'next/headers';
export const config = { matcher: ['/guide'] };
export async function proxy(){await headers()}`,
  });
  const found = await Promise.all(["", "apps/web/"].map(async prefix => {
    const run = await runFixture({
      ...(prefix ? { "package.json": JSON.stringify({private:true,workspaces:["apps/*"]}) } : {}),
      ...Object.fromEntries(Object.entries(app).map(([file, text]) => [prefix + file, text])),
    });
    assert.equal(run.status, "succeeded", run.error ?? undefined);
    return (run.output as { flagged: {file: string; why: string}[] }).flagged.filter(f => f.why.includes("public files")).map(f => f.file);
  }));
  assert.deepEqual(found, [["proxy.ts"], ["apps/web/proxy.ts"]]);
});
