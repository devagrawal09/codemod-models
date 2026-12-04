import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

const PICK = "return tanstackRouter().projects.map((p) => [p.dir, p.adapter.name, p.major]);";

test("each package that declares a router adapter is a project, with its major", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@tanstack/react-router": "^1.120.0" } }),
      "apps/admin/package.json": JSON.stringify({ name: "admin", dependencies: { "@tanstack/solid-router": "^1.130.0" } }),
      "apps/docs/package.json": JSON.stringify({ name: "docs", dependencies: { react: "^19.0.0" } }),
    },
    PICK,
  );
  assert.deepEqual(run.output, [["apps/admin", "solid", 1], ["apps/web", "react", 1]]);
});

test("a major the model doesn't cover throws, naming the manifest and the version option", async () => {
  const error = await stepError(app({}, { "@tanstack/solid-router": "2.0.0-rc.12" }), PICK);
  assert.match(error, /package\.json: @tanstack\/solid-router 2\.0\.0-rc\.12 is major 2; tanstackRouter\(\) reads TanStack Router 1\. Pass \{ checkVersion: false \}/);
});

test("{ checkVersion: false } reads a package whose declared major isn't 1", async () => {
  const run = await inStep(app({}, { "@tanstack/react-router": "latest" }), "return tanstackRouter({ checkVersion: false }).projects.map((p) => p.major);");
  assert.deepEqual(run.output, [1]);
});

test("an unknown option throws", async () => {
  assert.match(await stepError(app({}), "tanstackRouter({ checkVersoin: false } as any);"), /unknown option 'checkVersoin'/);
});

test("tsr.config.json sets the generator options, relative to its package", async () => {
  const run = await inStep(
    {
      "apps/web/package.json": JSON.stringify({ dependencies: { "@tanstack/react-router": "^1.0.0" } }),
      "apps/web/tsr.config.json": JSON.stringify({ routesDirectory: "./app/pages", quoteStyle: "double", semicolons: true }),
    },
    "const { config } = tanstackRouter().projects[0]; return [config.routesDirectory, config.generatedRouteTree, config.quoteStyle, config.semicolons];",
  );
  assert.deepEqual(run.output, ["apps/web/app/pages", "apps/web/src/routeTree.gen.ts", "double", true]);
});

test("the router plugin's options in vite.config.ts set them when there's no tsr.config.json", async () => {
  const run = await inStep(
    app({
      "vite.config.ts": `import { defineConfig } from 'vite'
import { tanstackRouter as router } from '@tanstack/router-plugin/vite'
export default defineConfig({ plugins: [router({ target: 'react', routesDirectory: './src/pages', autoCodeSplitting: true })] })
`,
    }),
    "const p = tanstackRouter().projects[0]; return [p.config.routesDirectory, p.bundlerOptions];",
  );
  assert.deepEqual(run.output, ["src/pages", { target: "react", routesDirectory: "./src/pages", autoCodeSplitting: true }]);
});

test("a routes directory set with code throws and asks for the config option", async () => {
  const error = await stepError(
    app({
      "vite.config.ts": `import { tanstackRouter } from '@tanstack/router-plugin/vite'
const dir = './src/pages'
export default { plugins: [tanstackRouter({ routesDirectory: dir })] }
`,
    }),
    "tanstackRouter();",
  );
  assert.match(error, /vite\.config\.ts: the router plugin's 'routesDirectory' isn't a literal.*config: \{ routesDirectory/);
});

test("without adapters the core model says to pass them or call an adapter model", async () => {
  assert.match(await stepError(app({}), "coreRouter({} as any);"), /pass \{ adapters \}, or call the adapter model/);
});

test("a package that declares an adapter the caller didn't pass isn't a project", async () => {
  const run = await inStep(app({}, { "@tanstack/solid-router": "^1.130.0" }), "return coreRouter({ adapters: [ADAPTERS[0]] }).projects.length;");
  assert.equal(run.output, 0);
});
