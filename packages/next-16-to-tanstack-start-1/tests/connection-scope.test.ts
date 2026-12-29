import { test } from "node:test";
import assert from "node:assert/strict";
import { fixtureApp, runFixture } from "./harness.ts";

const importConnection = `import {connection} from 'next/server';`;
const handler = `export async function GET(){await connection(); return new Response('here')}`;
const page = `export default async function Home(){await connection();return <p>Ready</p>}`;

test("connection: only the live handler is covered, not a page, a root layout, or module loading", async () => {
  const run = await runFixture(fixtureApp({
    "app/page.tsx": `${importConnection}\n${page}`,
    "app/layout.tsx": `${importConnection}\nexport default async function Shell({children}) { await connection(); return <html><body>{children}</body></html> }`,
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
  assert.deepEqual(flags.map(f => f.file).sort(), ["app/layout.tsx", "app/load/route.ts", "app/page.tsx", "app/task/route.ts", "lib/alias.ts", "lib/read.ts", "lib/wrapped.ts"]);
  for (const flag of flags) {
    assert.ok(flag.line && flag.line > 0);
    assert.match(flag.why, /handler/);
    assert.match(flag.why, /render/);
  }
  assert.match(run.changes["src/start/next/server.ts"]!, /export async function connection\(/);
});
