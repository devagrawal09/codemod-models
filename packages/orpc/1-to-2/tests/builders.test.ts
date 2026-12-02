import { test } from "node:test";
import assert from "node:assert/strict";
import { app, migrate } from "./helpers.ts";

const file = (body: string, imports = `import { os } from '@orpc/server'\n`) => app({ "src/a.ts": imports + body });

test("route() becomes meta(openapi(...))", async () => {
  const { text, packages } = await migrate(file(`export const find = os.route({ method: 'GET', path: '/planets/{id}' }).handler(() => 1)\n`), "migrateBuilders");
  assert.match(text!, /^import \{ openapi \} from '@orpc\/openapi'$/m);
  assert.match(text!, /os\.meta\(openapi\(\{ method: 'GET', path: '\/planets\/\{id\}' \}\)\)\.handler/);
  assert.deepEqual(packages, ["@orpc/openapi"]);
});

test("the openapi import follows a file that writes semicolons", async () => {
  const { text } = await migrate(file(`export const a = os.route({ path: '/a' }).handler(() => 1);\n`, `import { os } from '@orpc/server';\n`), "migrateBuilders");
  assert.match(text!, /^import \{ openapi \} from '@orpc\/openapi';$/m);
});

test("prefix() becomes meta(openapi.prefix(...))", async () => {
  const { text } = await migrate(file(`export const router = os.prefix('/planets').router({})\n`), "migrateBuilders");
  assert.match(text!, /os\.meta\(openapi\.prefix\('\/planets'\)\)\.router\(\{\}\)/);
});

test("tag() becomes meta(openapi({ tags }))", async () => {
  const { text } = await migrate(file(`export const router = os.tag('planets', 'public').router({})\n`), "migrateBuilders");
  assert.match(text!, /os\.meta\(openapi\(\{ tags: \['planets', 'public'\] \}\)\)\.router/);
});

test("several route() calls in a file share one openapi import", async () => {
  const { text } = await migrate(file(`export const a = os.route({ path: '/a' }).handler(() => 1)\nexport const b = os.route({ path: '/b' }).handler(() => 2)\n`), "migrateBuilders");
  assert.equal(text!.match(/import \{ openapi \}/g)?.length, 1);
  assert.equal(text!.match(/meta\(openapi\(/g)?.length, 2);
});

test("an existing openapi import is reused", async () => {
  const { text } = await migrate(file(`export const a = os.route({ path: '/a' }).handler(() => 1)\n`, `import { os } from '@orpc/server'\nimport { openapi as oa } from '@orpc/openapi'\n`), "migrateBuilders");
  assert.match(text!, /os\.meta\(oa\(\{ path: '\/a' \}\)\)/);
  assert.equal(text!.match(/from '@orpc\/openapi'/g)?.length, 1);
});

test("a route that sets tags after an earlier tag() is reported", async () => {
  const { manual } = await migrate(file(`export const a = os.tag('x').route({ tags: ['y'] }).handler(() => 1)\n`), "migrateBuilders");
  assert.match(manual.join("\n"), /oRPC 2 appends them/);
});

test("a middleware's concat() becomes use() and mapInput() becomes adaptInput()", async () => {
  const { text } = await migrate(file(`const auth = os.middleware(async ({ next }) => next())\nexport const both = auth.concat(log).mapInput((i: { id: string }) => i.id)\n`), "migrateBuilders");
  assert.match(text!, /auth\.use\(log\)\.adaptInput\(\(i: \{ id: string \}\) => i\.id\)/);
});

test("use(middleware, mapInput) becomes use(middleware.adaptInput(mapInput))", async () => {
  const { text } = await migrate(file(`const auth = os.middleware(async ({ next }) => next())\nexport const p = os.use(auth, (input: { id: string }) => input.id).handler(() => 1)\n`), "migrateBuilders");
  assert.match(text!, /os\.use\(auth\.adaptInput\(\(input: \{ id: string \}\) => input\.id\)\)\.handler/);
});

test("use() of an inline middleware with mapInput is reported", async () => {
  const { text, manual } = await migrate(file(`export const p = os.use(async ({ next }) => next(), (i) => i).handler(() => 1)\n`), "migrateBuilders");
  assert.equal(text, null);
  assert.match(manual[0]!, /oRPC 2 takes one middleware/);
});

test("callable() keeps working through its extension import", async () => {
  const { text, packages } = await migrate(file(`export const p = os.handler(() => 1).callable()\n`), "migrateBuilders");
  assert.match(text!, /^import '@orpc\/server\/extensions\/callable';?$/m);
  assert.match(text!, /\.callable\(\)/);
  assert.deepEqual(packages, ["@orpc/server"]);
});

test("actionable() keeps working through @orpc/next's extension", async () => {
  const { text, packages } = await migrate(file(`export const p = os.handler(() => 1).actionable()\n`), "migrateBuilders");
  assert.match(text!, /^import '@orpc\/next\/extensions\/actionable';?$/m);
  assert.deepEqual(packages, ["@orpc/next"]);
});

test("lazy() becomes os.lazy() and its import goes", async () => {
  const { text } = await migrate(file(`export const router = { planet: lazy(() => import('./planet')) }\n`, `import { os, lazy } from '@orpc/server'\n`), "migrateBuilders");
  assert.equal(text, `import { os } from '@orpc/server'\nexport const router = { planet: os.lazy(() => import('./planet')) }\n`);
});

test("lazy() without an os import turns its import into one", async () => {
  const { text } = await migrate(file(`export const router = { planet: lazy(() => import('./planet')) }\n`, `import { lazy } from '@orpc/server'\n`), "migrateBuilders");
  assert.equal(text, `import { os } from '@orpc/server'\nexport const router = { planet: os.lazy(() => import('./planet')) }\n`);
});

test("$route() is reported", async () => {
  const { manual } = await migrate(file(`export const base = os.$route({ method: 'GET' })\n`), "migrateBuilders");
  assert.match(manual[0]!, /src\/a\.ts:2: \.\$route\(\) is gone in oRPC 2/);
});
