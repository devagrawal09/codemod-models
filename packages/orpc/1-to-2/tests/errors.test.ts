import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, migrate } from "./helpers.ts";

const collect = async (files: Record<string, string>) => {
  const run = await inStep(app(files), `return m.collectErrorStatuses(Object.keys(${JSON.stringify(files)}).map(file));`);
  return run.step("migrate").result as { statuses: Record<string, number>; manual: string[] };
};

test("a custom code keeps oRPC 1's 500, which oRPC 2 would make 400", async () => {
  const { statuses } = await collect({ "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('OUT_OF_STOCK')\n` });
  assert.deepEqual(statuses, { OUT_OF_STOCK: 500 });
});

test("a common code whose status oRPC 2 keeps isn't listed", async () => {
  const { statuses } = await collect({ "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('NOT_FOUND')\n` });
  assert.deepEqual(statuses, {});
});

test("a status given to a thrown error or a definition is the one kept", async () => {
  const { statuses } = await collect({
    "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('RATE_LIMITED', { status: 429 })\n`,
    "src/b.ts": `import { os } from '@orpc/server'\nexport const base = os.errors({ CONFLICT: { status: 400 } })\n`,
  });
  assert.deepEqual(statuses, { CONFLICT: 400, RATE_LIMITED: 429 });
});

test("a code thrown with two statuses is reported and keeps the first", async () => {
  const { statuses, manual } = await collect({
    "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('BUSY', { status: 503 })\n`,
    "src/b.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('BUSY', { status: 429 })\n`,
  });
  assert.deepEqual(statuses, { BUSY: 503 });
  assert.match(manual[0]!, /src\/b\.ts:2: BUSY has status 429 here and 503 at src\/a\.ts:2/);
});

test("a status that isn't a number literal is reported", async () => {
  const { statuses, manual } = await collect({ "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('BUSY', { status: code })\n` });
  assert.deepEqual(statuses, {});
  assert.match(manual[0]!, /add BUSY to errorStatuses by hand/);
});

test("status is dropped from thrown errors and definitions", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { ORPCError, os } from '@orpc/server'
export const base = os.errors({ CONFLICT: { status: 400, message: 'taken' } })
throw new ORPCError('BUSY', { status: 503, message: 'later' })
` }), "stripErrorStatuses");
  assert.match(text!, /CONFLICT: \{ message: 'taken' \}/);
  assert.match(text!, /new ORPCError\('BUSY', \{ message: 'later' \}\)/);
});

test("an options object holding only status goes with it", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { ORPCError, os } from '@orpc/server'
export const base = os.errors({ CONFLICT: { status: 400 } })
throw new ORPCError('BUSY', { status: 503 })
` }), "stripErrorStatuses");
  assert.match(text!, /CONFLICT: \{\}/);
  assert.match(text!, /new ORPCError\('BUSY'\)/);
});

test("defined: true on a thrown error is reported", async () => {
  const { manual } = await migrate(app({ "src/a.ts": `import { ORPCError } from '@orpc/server'\nthrow new ORPCError('BUSY', { defined: true })\n` }), "stripErrorStatuses");
  assert.match(manual[0]!, /defined: true is gone in oRPC 2/);
});

test("a handler gets oRPC 1's statuses as errorStatuses", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { RPCHandler } from '@orpc/server/fetch'\nexport const handler = new RPCHandler(router)\n` }), "addHandlerErrorStatuses", "src/a.ts", `, { OUT_OF_STOCK: 500 }`);
  assert.match(text!, /^import \{ COMMON_ERROR_STATUSES \} from '@orpc\/server';?$/m);
  assert.match(text!, /new RPCHandler\(router, \{ errorStatuses: \{ \.\.\.COMMON_ERROR_STATUSES, OUT_OF_STOCK: 500 \} \}\)/);
});

test("an OpenAPI handler takes the constant from @orpc/openapi and keeps its options", async () => {
  const { text } = await migrate(app({ "src/a.ts": `import { OpenAPIHandler } from '@orpc/openapi/fetch'\nexport const handler = new OpenAPIHandler(router, { plugins: [] })\n` }), "addHandlerErrorStatuses", "src/a.ts", `, { OUT_OF_STOCK: 500 }`);
  assert.match(text!, /import \{ COMMON_ERROR_STATUSES \} from '@orpc\/openapi'/);
  assert.match(text!, /new OpenAPIHandler\(router, \{ plugins: \[\], errorStatuses: \{ \.\.\.COMMON_ERROR_STATUSES, OUT_OF_STOCK: 500 \} \}\)/);
});

test("a handler that sets errorStatuses already is reported", async () => {
  const { text, manual } = await migrate(app({ "src/a.ts": `import { RPCHandler } from '@orpc/server/fetch'\nexport const handler = new RPCHandler(router, { errorStatuses: {} })\n` }), "addHandlerErrorStatuses", "src/a.ts", `, { OUT_OF_STOCK: 500 }`);
  assert.equal(text, null);
  assert.match(manual[0]!, /errorStatuses is already set/);
});
