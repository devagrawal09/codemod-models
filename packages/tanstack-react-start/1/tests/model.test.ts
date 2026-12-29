import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, startDeps } from "./helpers.ts";

const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("only apps that declare @tanstack/react-start, or its first name, are Start apps", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: startDeps() }),
      "apps/old/package.json": JSON.stringify({ name: "old", dependencies: { "@tanstack/start": "^1.100.0", "@tanstack/react-router": "^1.100.0" } }),
      "apps/admin/package.json": JSON.stringify({ name: "admin", dependencies: { "@tanstack/solid-start": "^1.170.0", "@tanstack/solid-router": "^1.170.0" } }),
    },
    "return tanstackReactStart().projects.map((p) => [p.dir, p.adapter.name, p.packageName, p.era]);",
  );
  assert.deepEqual(run.output, [
    ["apps/old", "react", "@tanstack/start", "vinxi"],
    ["apps/web", "react", "@tanstack/react-start", "v1"],
  ]);
});

test("router() is the React router model on the app's routes", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": `import { createFileRoute, Link } from '@tanstack/react-router'
export const Route = createFileRoute('/posts')({ component: Posts })
function Posts() {
  return <Link to="/posts">Posts</Link>
}
`,
    }),
    `${PARSE}
     const router = tanstackReactStart().router();
     const root = parseFile("src/routes/posts.tsx");
     return [router.packageName, router.findRoutes().map((r) => r.id), router.findNavigations(root).map((n) => [n.kind, n.to]), router.routeComponents(router.findRouteDefinitions(root)[0]).map((c) => c.component?.name)];`,
  );
  assert.deepEqual(run.output, ["@tanstack/react-router", ["/posts"], [["link", "/posts"]], ["Posts"]]);
});

test("vite.config gets Start's plugin, and the RSC plugin after it when asked", async () => {
  const run = await inStep(app({}), "return [vitePlugins(), tanstackReactStart().vitePlugins({ rsc: true })];");
  assert.deepEqual(run.output, [
    { imports: ['import { tanstackStart } from "@tanstack/react-start/plugin/vite";'], plugins: ["tanstackStart()"] },
    {
      imports: ['import { tanstackStart } from "@tanstack/react-start/plugin/vite";', 'import rsc from "@vitejs/plugin-rsc";'],
      plugins: ["tanstackStart({ rsc: { enabled: true } })", "rsc()"],
    },
  ]);
});

test("the validator method follows the version of @tanstack/react-start", async () => {
  const run = await inStep(app({}), `return [apisFor("1.140.0").validator, apisFor("1.170.0").validator, MODULES.rsc, ADAPTER.router.packageName];`);
  assert.deepEqual(run.output, ["inputValidator", "validator", "@tanstack/react-start/rsc", "@tanstack/react-router"]);
});

test("explicit server file exclusions retain Start's default node_modules exclusion", async () => {
  const run = await inStep(app({}), `return vitePlugins({ rsc: true, serverFileExclusions: ["src/util.client.ts"] }).plugins;`);
  assert.match((run.output as string[])[0]!, /excludeFiles: \["\*\*\/node_modules\/\*\*", new RegExp/);
});

test("a start entry is passed to tanstackStart as start.entry, relative to the source directory", async () => {
  const run = await inStep(app({}), `return vitePlugins({ rsc: true, startEntry: "start/next-page-request" }).plugins;`);
  assert.match((run.output as string[])[0]!, /start: \{ entry: "start\/next-page-request" \}/);
});
