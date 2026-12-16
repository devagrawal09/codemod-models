import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, startDeps } from "./helpers.ts";

const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("only apps that declare @tanstack/solid-start are Start apps", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@tanstack/react-start": "^1.170.0", "@tanstack/react-router": "^1.170.0" } }),
      "apps/admin/package.json": JSON.stringify({ name: "admin", dependencies: startDeps() }),
    },
    "return tanstackSolidStart().projects.map((p) => [p.dir, p.adapter.name, p.packageName, p.era, p.router.packageName]);",
  );
  assert.deepEqual(run.output, [["apps/admin", "solid", "@tanstack/solid-start", "v1", "@tanstack/solid-router"]]);
});

test("server functions are found through imports from @tanstack/solid-start", async () => {
  const run = await inStep(
    app({
      "src/posts.ts": `import { createServerFn } from '@tanstack/solid-start'
export const getPosts = createServerFn({ method: 'GET' }).validator((page: number) => page).handler(({ data }) => [data])
`,
    }),
    `${PARSE}
     return tanstackSolidStart().findServerFns(parseFile("src/posts.ts")).map((f) => [f.name, f.method, f.validatorMethod]);`,
  );
  assert.deepEqual(run.output, [["getPosts", "GET", "validator"]]);
});

test("a new server route imports the route creator from @tanstack/solid-router", async () => {
  const run = await inStep(app({}), `commitChanges(tanstackSolidStart().addServerRoute("/api/health", { GET: "() => new Response('ok')" }));`);
  assert.deepEqual(run.changes, {
    "src/routes/api/health.ts": `import { createFileRoute } from '@tanstack/solid-router'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: () => new Response('ok'),
    },
  },
})
`,
  });
});

test("router() is the Solid router model on the app's routes", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": `import { createFileRoute, Link } from '@tanstack/solid-router'
export const Route = createFileRoute('/posts')({ component: Posts })
function Posts() {
  return <Link to="/posts">Posts</Link>
}
`,
    }),
    `${PARSE}
     const router = tanstackSolidStart().router();
     return [router.packageName, router.findRoutes().map((r) => r.id), router.findNavigations(parseFile("src/routes/posts.tsx")).map((n) => [n.kind, n.to])];`,
  );
  assert.deepEqual(run.output, ["@tanstack/solid-router", ["/posts"], [["link", "/posts"]]]);
});

test("vite.config gets Start's plugin, then Solid's with server rendering on", async () => {
  const run = await inStep(app({}), `return [vitePlugins(), apisFor("1.170.0").validator, MODULES.server, ADAPTER.earlierPackageNames];`);
  assert.deepEqual(run.output, [
    {
      imports: ['import { tanstackStart } from "@tanstack/solid-start/plugin/vite";', 'import viteSolid from "vite-plugin-solid";'],
      plugins: ["tanstackStart()", "viteSolid({ ssr: true })"],
    },
    "validator",
    "@tanstack/solid-start/server",
    [],
  ]);
});
