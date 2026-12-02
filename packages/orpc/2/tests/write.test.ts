import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";
import { SHOP } from "./fixture.ts";

test("renameProcedure renames the router key and the same segment in every client call that reaches that router", async () => {
  const run = await inStep(
    SHOP,
    `const m = orpc();
     commitChanges(m.renameProcedure(m.findRootRouters()[0], ["planet", "create"], "add"));`,
  );
  assert.deepEqual(
    [run.changes["src/server/planets.ts"]?.includes("  add: protectedProcedure"), run.changes["src/client/Planet.tsx"]?.includes("orpc.planet.add.mutationOptions()")],
    [true, true],
  );
});

test("renameProcedure on a shorthand key keeps the value under the new key, and leaves calls to other routers alone", async () => {
  const run = await inStep(
    app({
      "src/router.ts": `import { os } from '@orpc/server'
const find = os.handler(() => 1)
export const router = { find }
export const other = { find: os.handler(() => 2) }
`,
      "src/client.ts": `import { createRouterClient } from '@orpc/server'
import { router, other } from './router'
const a = createRouterClient(router)
const b = createRouterClient(other)
export const x = [a.find(), b.find()]
`,
    }),
    `const m = orpc();
     commitChanges(m.renameProcedure(m.findRouters(parseFile("src/router.ts"))[0], ["find"], "lookup"));`,
  );
  assert.deepEqual(run.changes, {
    "src/router.ts": `import { os } from '@orpc/server'
const find = os.handler(() => 1)
export const router = { lookup: find }
export const other = { find: os.handler(() => 2) }
`,
    "src/client.ts": `import { createRouterClient } from '@orpc/server'
import { router, other } from './router'
const a = createRouterClient(router)
const b = createRouterClient(other)
export const x = [a.lookup(), b.find()]
`,
  });
});

test("renameProcedure throws when the router has no such key", async () => {
  const error = await stepError(SHOP, `const m = orpc(); m.renameProcedure(m.findRootRouters()[0], ["planet", "delete"], "remove");`);
  assert.match(error, /renameProcedure\(\): no key 'planet\.delete' in the router at src\/server\/root\.ts:4/);
});

test("setRoute sets fields in the procedure's own openapi() meta", async () => {
  const run = await inStep(
    SHOP,
    `const m = orpc();
     commitChanges(m.setRoute(m.findProcedures(parseFile("src/server/planets.ts"))[0], { path: "'/v2/planets/{id}'", summary: "'Find a planet'" }));`,
  );
  assert.match(run.changes["src/server/planets.ts"]!, /\.meta\(openapi\(\{ method: 'GET', path: '\/v2\/planets\/\{id\}', summary: 'Find a planet' \}\)\)/);
});

test("setRoute adds .meta(openapi()) before .handler(), importing openapi, when the procedure has none of its own", async () => {
  const run = await inStep(
    app({ "src/a.ts": `import { os } from '@orpc/server'\nexport const ping = os.input(schema).handler(() => 'pong')\n` }),
    `const m = orpc();
     commitChanges(m.setRoute(m.findProcedures(parseFile("src/a.ts"))[0], { method: "'GET'", path: "'/ping'" }));`,
  );
  assert.equal(run.changes["src/a.ts"], `import { os } from '@orpc/server'\nimport { openapi } from '@orpc/openapi';\nexport const ping = os.input(schema).meta(openapi({ method: 'GET', path: '/ping' })).handler(() => 'pong')\n`);
});

test("addMiddleware adds .use() right before the handler, after the procedure's own middleware", async () => {
  const run = await inStep(
    app({ "src/a.ts": `import { os } from '@orpc/server'\nexport const ping = os.use(auth).handler(() => 'pong')\n` }),
    `const m = orpc();
     commitChanges(m.addMiddleware(m.findProcedures(parseFile("src/a.ts"))[0], "rateLimit(10)"));`,
  );
  assert.equal(run.changes["src/a.ts"], `import { os } from '@orpc/server'\nexport const ping = os.use(auth).use(rateLimit(10)).handler(() => 'pong')\n`);
});

test("addMiddleware on a contract procedure throws, pointing at its implementation", async () => {
  const error = await stepError(
    app({ "src/c.ts": `import { oc } from '@orpc/contract'\nexport const find = oc.input(schema)\n` }, { "@orpc/contract": "2.0.0-beta.54" }),
    `const m = orpc(); m.addMiddleware(m.findProcedures(parseFile("src/c.ts"))[0], "auth");`,
  );
  assert.match(error, /addMiddleware\(\): src\/c\.ts:2 is a contract procedure; add the middleware where it is implemented/);
});

test("renameErrorCode renames a code where .errors() defines it and where errors.CODE() and new ORPCError() throw it", async () => {
  const run = await inStep(
    app({
      "src/a.ts": `import { os, ORPCError } from '@orpc/server'
export const add = os.errors({ CONFLICT: { message: 'Exists' } }).handler(({ errors }) => {
  if (a) throw errors.CONFLICT()
  throw new ORPCError("CONFLICT", { message: 'taken' })
})
`,
    }),
    `commitChanges(orpc().renameErrorCode("CONFLICT", "ALREADY_EXISTS"));`,
  );
  assert.equal(run.changes["src/a.ts"], `import { os, ORPCError } from '@orpc/server'
export const add = os.errors({ ALREADY_EXISTS: { message: 'Exists' } }).handler(({ errors }) => {
  if (a) throw errors.ALREADY_EXISTS()
  throw new ORPCError("ALREADY_EXISTS", { message: 'taken' })
})
`);
});
