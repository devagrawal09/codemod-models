import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, PARSE, pkg, startDeps } from "./helpers.ts";

test("server functions record their method, validator, middleware and handler, through aliases and namespaces", async () => {
  const run = await inStep(
    app({
      "src/posts.ts": `import { createServerFn as fn } from '@tanstack/react-start'
import * as Start from '@tanstack/react-start'
import { auth } from './auth'
export const getPosts = fn().handler(async () => db.posts())
export const addPost = Start.createServerFn({ method: 'POST' })
  .middleware([auth])
  .inputValidator((d: { title: string }) => d)
  .handler(async ({ data }) => db.add(data))
function createServerFn() { return {} }
const notStart = createServerFn()
`,
    }),
    `${PARSE}
     return tanstackStart().findServerFns(parseFile("src/posts.ts")).map((f) =>
       [f.name, f.method, f.validatorMethod, f.validatorNode?.text() ?? null, f.middlewaresNode?.text() ?? null, f.handlerNode !== null]);`,
  );
  assert.deepEqual(run.output, [
    ["getPosts", "GET", null, null, null, true],
    ["addPost", "POST", "inputValidator", "(d: { title: string }) => d", "[auth]", true],
  ]);
});

test("calls of a server function are found across files, directly and through useServerFn", async () => {
  const run = await inStep(
    app({
      "src/posts.ts": `import { createServerFn } from '@tanstack/react-start'
export const getPosts = createServerFn().handler(async () => [])
`,
      "src/Posts.tsx": `import { useServerFn } from '@tanstack/react-start'
import { getPosts } from './posts'
export function Posts() {
  const load = useServerFn(getPosts)
  load({ data: 2 })
  return getPosts({ data: { page: 1 } })
}
`,
    }),
    `${PARSE}
     return tanstackStart().findServerFnCalls(parseFile("src/Posts.tsx")).map((c) => [c.kind, c.serverFn?.name ?? null, c.dataNode?.text() ?? null]);`,
  );
  assert.deepEqual(run.output, [
    ["useServerFn", "getPosts", null],
    ["call", "getPosts", "2"],
    ["call", "getPosts", "{ page: 1 }"],
  ]);
});

test("[known CLI bug] bare Start model import loses cross-file server function definitions", async () => {
  const target = app({
    "src/server.tsx": `import { createServerFn } from '@tanstack/react-start'; export const getPosts = createServerFn().handler(async () => []);`,
    "src/Posts.tsx": `import { getPosts } from './server'; export const posts = getPosts();`,
  });
  const probe = (prime: string) => `${PARSE}
    const use = parseFile("src/Posts.tsx").find("getPosts()")!.field("function")!;
    ${prime}
    return tanstackStart().serverFnOf(use)?.name ?? null;`;
  const expected = "getPosts";
  const actual = (await inStep(target, probe(""), "", [], true)).output;
  assert.notEqual(actual, expected, "CLI bug fixed: remove the expected failure");
  assert.equal(actual, null);
  assert.equal((await inStep(target, probe('symbols("tsx").definition.get(use);'), "", [], true)).output, expected);
});

test("a middleware's type is the one written, or what createMiddleware() made in the app's version", async () => {
  const MIDDLEWARE = `import { createMiddleware } from '@tanstack/react-start'
export const logging = createMiddleware().server(({ next }) => next())
export const auth = createMiddleware({ type: 'function' }).validator((d) => d).server(({ next }) => next())
`;
  const run = await inStep(
    { "package.json": "{}", ...pkg("now", { "src/m.ts": MIDDLEWARE }), ...pkg("beta", { "src/m.ts": MIDDLEWARE }, startDeps("^1.125.0")) },
    `${PARSE}
     const start = tanstackStart();
     return ["now/src/m.ts", "beta/src/m.ts"].map((f) => start.findMiddlewares(parseFile(f)).map((m) => [m.name, m.type, m.validatorMethod]));`,
  );
  assert.deepEqual(run.output, [
    [["logging", "request", null], ["auth", "function", "validator"]],
    [["logging", "function", null], ["auth", "function", "validator"]],
  ]);
});

test("server routes are found in each shape Start 1.x has used", async () => {
  const run = await inStep(
    app({
      "src/routes/api/users.ts": `import { createFileRoute } from '@tanstack/react-router'
export const Route = createFileRoute('/api/users')({
  server: { handlers: { GET: async () => Response.json([]), POST: async ({ request }) => new Response(null) } },
})
`,
      "src/routes/api/beta.ts": `import { createServerFileRoute } from '@tanstack/react-start/server'
export const ServerRoute = createServerFileRoute('/api/beta').middleware([auth]).methods({ GET: async () => new Response('ok') })
`,
      "app/routes/api/old.ts": `import { createAPIFileRoute } from '@tanstack/start/api'
export const APIRoute = createAPIFileRoute('/api/old')({ DELETE: ({ params }) => new Response(params.id) })
`,
    }),
    `${PARSE}
     const start = tanstackStart();
     return ["src/routes/api/users.ts", "src/routes/api/beta.ts", "app/routes/api/old.ts"].flatMap((f) =>
       start.findServerRoutes(parseFile(f)).map((r) => [r.kind, r.id, r.methods.map((m) => m.method), r.middlewaresNode?.text() ?? null]));`,
  );
  assert.deepEqual(run.output, [
    ["handlers", "/api/users", ["GET", "POST"], null],
    ["server-file-route", "/api/beta", ["GET"], "[auth]"],
    ["api-file-route", "/api/old", ["DELETE"], null],
  ]);
});

test("functions that run on one side, or differently on each, are found", async () => {
  const run = await inStep(
    app({
      "src/env.ts": `import { createIsomorphicFn, createServerOnlyFn, clientOnly } from '@tanstack/react-start'
export const now = createIsomorphicFn().server(() => 'server').client(() => 'client')
export const secret = createServerOnlyFn(() => process.env.SECRET)
export const storage = clientOnly(() => localStorage)
`,
    }),
    `${PARSE}
     return tanstackStart().findEnvironmentFns(parseFile("src/env.ts")).map((f) => [f.kind, f.api, f.serverNode?.text() ?? null, f.clientNode?.text() ?? null]);`,
  );
  assert.deepEqual(run.output, [
    ["isomorphic", "createIsomorphicFn", "() => 'server'", "() => 'client'"],
    ["server-only", "createServerOnlyFn", "() => process.env.SECRET", null],
    ["client-only", "clientOnly", null, "() => localStorage"],
  ]);
});
