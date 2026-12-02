import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, PARSE, pkg, startDeps, stepError } from "./helpers.ts";

test("migrateValidator renames inputValidator to the validator method the app's Start version takes", async () => {
  const run = await inStep(
    app({
      "src/posts.ts": `import { createServerFn, createMiddleware } from '@tanstack/react-start'
export const auth = createMiddleware({ type: 'function' }).inputValidator((d) => d).server(({ next }) => next())
export const addPost = createServerFn({ method: 'POST' }).inputValidator((d) => d).handler(async ({ data }) => data)
`,
    }),
    `${PARSE}
     const start = tanstackStart();
     const root = parseFile("src/posts.ts");
     commitChanges([...start.findMiddlewares(root), ...start.findServerFns(root)].flatMap((x) => start.migrateValidator(x)));`,
  );
  assert.equal(
    run.changes["src/posts.ts"],
    `import { createServerFn, createMiddleware } from '@tanstack/react-start'
export const auth = createMiddleware({ type: 'function' }).validator((d) => d).server(({ next }) => next())
export const addPost = createServerFn({ method: 'POST' }).validator((d) => d).handler(async ({ data }) => data)
`,
  );
});

const MIGRATE = `${PARSE}
     const start = tanstackStart();
     const root = parseFile("src/routes/api/users.ts");
     commitChanges(start.findServerRoutes(root).flatMap((r) => start.migrateServerRoute(r)));`;

test("migrateServerRoute turns a lone createServerFileRoute into a Route with server handlers", async () => {
  const run = await inStep(
    app({
      "src/routes/api/users.ts": `import { json } from '@tanstack/react-start'
import { createServerFileRoute } from '@tanstack/react-start/server'

export const ServerRoute = createServerFileRoute('/api/users').middleware([auth]).methods({
  GET: async ({ request }) => {
    return json(await listUsers(request))
  },
})
`,
    }),
    MIGRATE,
  );
  assert.equal(
    run.changes["src/routes/api/users.ts"],
    `import { json } from '@tanstack/react-start'
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/users')({
  server: {
    middleware: [auth],
    handlers: {
      GET: async ({ request }) => {
        return json(await listUsers(request))
      },
    },
  },
})
`,
  );
});

test("migrateServerRoute adds the handlers to the file's Route and removes the ServerRoute", async () => {
  const run = await inStep(
    app({
      "src/routes/api/users.ts": `import { createFileRoute } from '@tanstack/react-router'
import { createServerFileRoute } from '@tanstack/react-start/server'

export const ServerRoute = createServerFileRoute('/api/users').methods({
  GET: async () => Response.json([]),
})

export const Route = createFileRoute('/api/users')({
  component: Users,
})
`,
    }),
    MIGRATE,
  );
  assert.equal(
    run.changes["src/routes/api/users.ts"],
    `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/users')({
  component: Users,
  server: {
    handlers: {
      GET: async () => Response.json([]),
    },
  },
})
`,
  );
});

test("migrateServerRoute throws on handlers built with a function", async () => {
  const error = await stepError(
    app({
      "src/routes/api/users.ts": `import { createServerFileRoute } from '@tanstack/react-start/server'
export const ServerRoute = createServerFileRoute('/api/users').methods((api) => ({ GET: api.handler(() => new Response('ok')) }))
`,
    }),
    MIGRATE,
  );
  assert.match(error, /src\/routes\/api\/users\.ts:2 builds its handlers with a function/);
});

test("addServerRoute creates the route file in the shape the app's Start version takes", async () => {
  const run = await inStep(
    { "package.json": "{}", ...pkg("now", {}), ...pkg("beta", {}, startDeps("^1.125.0")) },
    `const start = tanstackStart();
     commitChanges(["now", "beta"].flatMap((project) => start.addServerRoute("/api/health", { GET: "async () => new Response('ok')" }, { project })));`,
  );
  assert.deepEqual(run.changes, {
    "now/src/routes/api/health.ts": `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: async () => new Response('ok'),
    },
  },
})
`,
    "beta/src/routes/api/health.ts": `import { createServerFileRoute } from '@tanstack/react-start/server'

export const ServerRoute = createServerFileRoute('/api/health').methods({
  GET: async () => new Response('ok'),
})
`,
  });
});

test("addServerFn adds a server function with the version's validator method and imports createServerFn", async () => {
  const run = await inStep(
    app({ "src/posts.ts": `import { db } from './db'\n` }),
    `${PARSE}
     const start = tanstackStart();
     commitChanges(start.addServerFn(parseFile("src/posts.ts"), "addPost", { method: "POST", validator: "(d: { title: string }) => d", handler: "async ({ data }) => db.add(data)" }));`,
  );
  assert.equal(
    run.changes["src/posts.ts"],
    `import { db } from './db'
import { createServerFn } from '@tanstack/react-start';

export const addPost = createServerFn({ method: 'POST' })
  .validator((d: { title: string }) => d)
  .handler(async ({ data }) => db.add(data))
`,
  );
});
