import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, pkg, startDeps, stepError } from "./helpers.ts";

test("a Start app's routes, tree and entries follow srcDirectory and the router options in vite.config", async () => {
  const run = await inStep(
    app({
      "vite.config.ts": `import { tanstackStart } from '@tanstack/react-start/plugin/vite'
export default { plugins: [tanstackStart({ srcDirectory: 'app', router: { routesDirectory: 'pages', quoteStyle: 'double' } })] }
`,
      "app/router.tsx": "export function getRouter() {}\n",
      "app/start.ts": "export const startInstance = {}\n",
    }),
    `const [p] = tanstackStart().projects;
     return { srcDirectory: p.srcDirectory, routerConfig: p.routerConfig, entries: p.entries, configSource: p.configSource };`,
  );
  assert.deepEqual(run.output, {
    srcDirectory: "app",
    routerConfig: {
      routesDirectory: "./app/pages",
      generatedRouteTree: "./app/routeTree.gen.ts",
      quoteStyle: "double",
      semicolons: false,
      indexToken: "index",
      routeToken: "route",
      routeFileIgnorePrefix: "-",
      routeFilePrefix: "",
    },
    entries: { router: "app/router.tsx", start: "app/start.ts", client: null, server: null },
    configSource: "vite.config.ts",
  });
});

// @tanstack/react-start 1.170.0 pins @tanstack/start-client-core 1.170.39, which takes .validator().
test("the version picks the era and the API shapes it expects", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      ...pkg("vinxi", {}, { "@tanstack/start": "^1.110.0" }),
      ...pkg("beta", {}, startDeps("^1.125.0")),
      ...pkg("rc", {}, startDeps("^1.140.0")),
      ...pkg("now", {}, startDeps("^1.170.20")),
      ...pkg("pinned", {}, startDeps("1.170.0")),
    },
    `return Object.fromEntries(tanstackStart().projects.map((p) => [p.dir, [p.era, p.apis.serverRoutes, p.apis.validator, p.apis.middlewareDefault]]));`,
  );
  assert.deepEqual(run.output, {
    vinxi: ["vinxi", "createAPIFileRoute", "validator", "function"],
    beta: ["vite-beta", "createServerFileRoute", "validator", "function"],
    rc: ["v1", "server.handlers", "inputValidator", "request"],
    now: ["v1", "server.handlers", "validator", "request"],
    pinned: ["v1", "server.handlers", "validator", "request"],
  });
});

test("another major throws, naming the manifest and the version option", async () => {
  const error = await stepError(app({}, { "@tanstack/solid-start": "2.0.0-rc.3", "@tanstack/solid-router": "^1.170.0" }), "tanstackStart();");
  assert.match(error, /package\.json: @tanstack\/solid-start 2\.0\.0-rc\.3 is major 2; tanstackStart\(\) reads TanStack Start 1\. Pass \{ checkVersion: false \}/);
});

test("a vinxi-era app reads its directories from app.config.ts", async () => {
  const run = await inStep(
    app(
      {
        "app.config.ts": `import { defineConfig } from '@tanstack/react-start/config'
export default defineConfig({ tsr: { appDirectory: 'src' } })
`,
        "src/router.tsx": "export function createRouter() {}\n",
        "src/ssr.tsx": "export default {}\n",
      },
      startDeps("^1.110.0"),
    ),
    `const [p] = tanstackStart().projects;
     return [p.era, p.srcDirectory, p.routerConfig.routesDirectory, p.entries];`,
  );
  assert.deepEqual(run.output, ["vinxi", "src", "./src/routes", { router: "src/router.tsx", start: null, client: null, server: "src/ssr.tsx" }]);
});

test("a router option written as code throws, naming the config", async () => {
  const error = await stepError(
    app({
      "vite.config.ts": `import { tanstackStart } from '@tanstack/react-start/plugin/vite'
const dir = 'app'
export default { plugins: [tanstackStart({ srcDirectory: dir })] }
`,
    }),
    "tanstackStart();",
  );
  assert.match(error, /vite\.config\.ts: Start's 'srcDirectory' isn't a literal/);
});

test("without adapters the core model says to pass them or call an adapter model", async () => {
  assert.match(await stepError(app({}), "coreStart({} as any);"), /pass \{ adapters \}, or call the adapter model/);
});

test("an app's router project carries the router adapter of its Start adapter", async () => {
  const run = await inStep(
    app({}, { "@tanstack/solid-start": "^1.170.0", "@tanstack/solid-router": "^1.170.0" }),
    "const [p] = tanstackStart().projects; return [p.adapter.name, p.packageName, p.router.adapter.name, p.router.packageName, p.router.bundlerOptions.target];",
  );
  assert.deepEqual(run.output, ["solid", "@tanstack/solid-start", "solid", "@tanstack/solid-router", "solid"]);
});
