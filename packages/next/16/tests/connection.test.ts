import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("a direct request-time connection call is distinct from nested, cached and escaped uses", async () => {
  const result = await inStep(() => {
    const root = parseFile("app/api/route.ts").root();
    return next().connectionUses(root).map(({ node, handler }) => [node.range().start.line + 1, handler]);
  }, app({ "app/api/route.ts": `import {connection as wait} from 'next/server';
export async function GET() {
  await wait();
  const later = async () => await wait();
  return new Response('ok');
}
export async function POST() { 'use cache'; await wait(); }
export const detached = wait;
` }));
  assert.deepEqual(result, [[3, true], [4, false], [7, false], [8, false]]);
});

test("connection uses distinguish erased import types from value loaders in the same module", async () => {
  const result = await inStep(() => {
    const root = parseFile("lib/mixed.ts").root();
    return next().connectionUses(root).map(({ node, handler }) => [node.range().start.line + 1, node.text(), handler]);
  }, app({ "lib/mixed.ts": `export type Request = import('next/server').NextRequest;
export type Wait = ReturnType<typeof import('next/server.js').connection>;
export function path(req: import('next/server').NextRequest) { return req.nextUrl.pathname; }
export const absent = null as typeof import('next/server').connection | null;
export const pair: [import('next/server').NextRequest | null, Wait | null] = [null, null];
export const connection = 'connection';
export const untyped = typeof import('next/server');
export const wrapped = ((() => import('next/server.js'))()) as Promise<typeof import('next/server.js')>;
export const inCall = Promise.resolve(import('next/server'));
export const inAssertion = <Promise<typeof import('next/server')>>import('next/server');
export const asserted = undefined as unknown as import('next/server').NextRequest;
export const checked = asserted satisfies import('next/server').NextRequest;
export const valueChecked = import('next/server') satisfies Promise<typeof import('next/server')>;
` }));
  assert.deepEqual(result, [
    [7, "import('next/server')", false],
    [8, "import('next/server.js')", false],
    [9, "import('next/server')", false],
    [10, "import('next/server')", false],
    [13, "import('next/server')", false],
  ]);
});
