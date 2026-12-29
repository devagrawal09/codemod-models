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
